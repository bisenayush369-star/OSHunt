import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/components/lib/auth"
import { generateLLMResponse } from "@/components/lib/llmRouter"
import { HttpError, fail, isSameOrigin, readJson } from "@/components/lib/security"
import { CHAT_WORDS, buildChatSystemPrompt, normalizeLevel, wantsDetail } from "@/components/lib/gitlensePrompts"

// The GitLense chat. One question, one short answer: the prompt asks for a few sentences and this route enforces it,
// so a provider that ignores the instruction still can't send a wall of text.
// Lower or remove this if your host caps function time below it.
export const maxDuration = 60

const TIMEOUT_MS = 55_000
const MAX_BODY_BYTES = 96 * 1024
const MAX_ANALYSIS_CHARS = 20_000
const MAX_MESSAGES = 24 // the page sends at most 12
const MAX_USER_CHARS = 2_000 // matches the page's input limit
const MAX_ASSISTANT_CHARS = 4_000
const MAX_FILES = 3
/** A little over what the prompt asks for: the model is not counting, so a few extra words are fine. */
const HARD_WORDS = { short: Math.round(CHAT_WORDS.short * 1.5), detail: Math.round(CHAT_WORDS.detail * 1.4) } as const

type ChatMessage = { role: "user" | "assistant"; content: string }

// Owner and repo names are restricted to what GitHub allows, because they end up inside the system prompt.
const REPO_URL = /^(?:https?:\/\/)?(?:www\.)?github\.com\/([A-Za-z0-9][A-Za-z0-9-]{0,38})\/([A-Za-z0-9._-]{1,100}?)(?:\.git)?(?:[/?#].*)?$/i

function withTimeout<T>(work: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error("Timed out"), { code: "TIMEOUT" })), ms)
  })
  return Promise.race([work, limit]).finally(() => clearTimeout(timer))
}

/**
 * The browser owns the transcript, so it is rebuilt here rather than trusted: only user and assistant turns,
 * bounded in size and count, starting and alternating the way every provider expects.
 */
function normalizeMessages(input: unknown): ChatMessage[] {
  if (!Array.isArray(input)) return []
  const out: ChatMessage[] = []
  for (const m of input.slice(-MAX_MESSAGES)) {
    if (!m || typeof m !== "object") continue
    const { role, content } = m as Record<string, unknown>
    if ((role !== "user" && role !== "assistant") || typeof content !== "string") continue
    const body = content.trim().slice(0, role === "user" ? MAX_USER_CHARS : MAX_ASSISTANT_CHARS)
    if (!body) continue
    const last = out[out.length - 1]
    if (last && last.role === role) last.content += `\n\n${body}` // e.g. a question that failed, then a new one
    else out.push({ role, content: body })
  }
  while (out.length > 0 && out[0].role !== "user") out.shift()
  return out
}

// ── Reading the reply ────────────────────────────────────────────────────────

const words = (text: string) => (text.match(/\S+/g) ?? []).length

/** A provider that answers in the old JSON shape anyway: take the readable parts instead of showing braces. */
function fromJson(text: string): string | null {
  const t = text.trim()
  if (!t.startsWith("{")) return null
  try {
    const o = JSON.parse(t.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")) as Record<string, unknown>
    const str = (v: unknown) => (typeof v === "string" ? v.trim() : "")
    const head = str(o.tldr) || str(o.reply) || str(o.answer)
    if (!head) return null
    const steps = Array.isArray(o.steps) ? o.steps.map(str).filter(Boolean).slice(0, 4) : []
    const files = Array.isArray(o.files) ? o.files.map((f) => str((f as Record<string, unknown> | null)?.path)).filter(Boolean) : []
    return [head, steps.map((s, i) => `${i + 1}. ${s}`).join("\n"), files.length ? `FILES: ${files.join(", ")}` : ""].filter(Boolean).join("\n\n")
  } catch {
    return null
  }
}

/** Takes the `FILES:` line off the reply. A path is kept only if the analysis the model was given actually contains it. */
function takeFiles(text: string, analysis: string): { text: string; files: string[] } {
  const files: string[] = []
  const fileSet = new Set<string>()
  const rest = text.replace(/^[ \t]*FILES:[ \t]*(.*)$/gim, (_, list: string) => {
    for (const item of list.split(",")) {
      const path = item.trim().replace(/^[`'"]+|[`'"]+$/g, "").replace(/^\.?\//, "")
      if (path && path.length <= 300 && !/\s/.test(path) && analysis.includes(path) && !fileSet.has(path) && files.length < MAX_FILES) {
        files.push(path)
        fileSet.add(path)
      }
    }
    return ""
  })
  return { text: rest.replace(/\n{3,}/g, "\n\n").trim(), files }
}

/** Plain text, as the prompt asked: no headings or bold, no em dashes (the voice rule), no stray blank lines. */
function tidy(text: string): string {
  return text
    .replace(/^#{1,6}\s+/gm, "")
    .replace(/\*\*([^*\n]+)\*\*/g, "$1")
    .replace(/__([^_\n]+)__/g, "$1")
    .replace(/\s+—\s+/g, ", ")
    .replace(/—/g, ", ")
    .replace(/\r\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
}

/**
 * Keeps whole paragraphs (and whole code blocks) until the limit is reached. If even the first paragraph is too long,
 * it is cut after the last full sentence that fits. A code block is never cut: it is what the reader came to copy.
 */
function capWords(text: string, max: number): { text: string; trimmed: boolean } {
  if (words(text) <= max) return { text, trimmed: false }
  const blocks = text.split(/\n{2,}/)
  const kept: string[] = []
  let used = 0
  for (const block of blocks) {
    const n = words(block)
    if (kept.length > 0 && used + n > max) break
    if (kept.length === 0 && n > max && !block.startsWith("```")) {
      // Sentences end at punctuation followed by a space, so "wrap.ts" stays in one piece.
      let cut = ""
      for (const sentence of block.split(/(?<=[.!?])\s+/)) {
        const next = cut ? `${cut} ${sentence}` : sentence
        if (cut && words(next) > max) break
        cut = next
      }
      kept.push(words(cut) > max ? cut.split(/\s+/).slice(0, max).join(" ") : cut)
      break
    }
    kept.push(block)
    used += n
  }
  return { text: kept.join("\n\n").trim(), trimmed: true }
}

export async function POST(req: NextRequest) {
  try {
    if (!isSameOrigin(req)) return fail("Forbidden", 403)
    const session = await auth()
    const userId = session?.user?.id
    if (!userId) return fail("Unauthorized", 401)

    const body = await readJson(req, MAX_BODY_BYTES)

    const repoMatch = typeof body.repoUrl === "string" ? REPO_URL.exec(body.repoUrl.trim().slice(0, 300)) : null
    if (!repoMatch) throw new HttpError(400, "Invalid GitHub URL")
    const [, owner, repo] = repoMatch

    const history = normalizeMessages(body.messages)
    if (history.length === 0 || history[history.length - 1].role !== "user") {
      throw new HttpError(400, "No question to answer.")
    }

    const level = normalizeLevel(body.expertiseLevel)
    const analysis = typeof body.analysis === "string" ? body.analysis.slice(0, MAX_ANALYSIS_CHARS) : ""
    const detail = wantsDetail(history[history.length - 1].content)

    const systemPrompt = buildChatSystemPrompt({ level, owner, repo, analysis, detail })

    // llmRouter expects a real conversation array, not a flattened block of text.
    const { text } = await withTimeout(generateLLMResponse(history, systemPrompt), TIMEOUT_MS)
    const raw = typeof text === "string" ? text.trim() : ""

    // An empty answer receives an error without charging usage.
    if (!raw) throw new HttpError(502, "The model returned an empty answer. Try again.")

    const { text: body2, files } = takeFiles(tidy(fromJson(raw) ?? raw), analysis)
    const { text: reply, trimmed } = capWords(body2, detail ? HARD_WORDS.detail : HARD_WORDS.short)
    if (!reply) throw new HttpError(502, "The model returned an empty answer. Try again.")

    return NextResponse.json({ reply, files, trimmed }, { headers: { "Cache-Control": "no-store" } })
  } catch (err) {
    if (err instanceof HttpError) return fail(err.message, err.status, err.headers)
    const timedOut = (err as { code?: unknown } | null)?.code === "TIMEOUT"
    const info = err as { response?: { data?: unknown }; message?: string } | null
    console.error("/api/chat failed:", info?.response?.data || info?.message || "Unknown error")
    return timedOut ? fail("The answer took too long. Try again.", 504) : fail("Couldn't get an answer. Try again.", 500)
  }
}