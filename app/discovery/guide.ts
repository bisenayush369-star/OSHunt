// Turns a repository's top-level setup files into "how do I start using this" steps. Plain rules, no model.
//
// Only what is in the files is used: a package name, a port, the *names* of environment variables (never their
// values, which in a careless repository can be real secrets). Every name that reaches a command is checked
// against a strict pattern first, so a repository cannot put text such as `x; rm -rf ~` into a command a visitor
// copies. Nothing here throws: a file that cannot be read simply adds nothing, and what could not be checked is
// said in `notes`, so a missing step is never mistaken for "nothing to do".
//
// Suggested location: components/lib/discovery/guide.ts

import { INSTALL, type RepoFacts } from "@/components/lib/repoFacts"
import type { ReadmeStart } from "@/components/lib/readme-insight"

// ─── What the page receives ────────────────────────────────────────────────

/** Is this name published on a package registry? `null` means the registry could not be asked. */
export type Published = { found: true; version: string } | { found: false } | null

export type GuideStep = { label: string; commands: string[] }

/** One way to start: from a registry, with Docker, or from source. The fastest working way comes first. */
export type GuideWay = {
  id: "npm" | "pypi" | "go" | "docker" | "source"
  title: string
  note: string | null
  steps: GuideStep[]
}

export type Guide = {
  ways: GuideWay[]
  /** The example environment file and the variable names in it. Never the values. */
  env: { file: string; names: string[] } | null
  /** Host ports a compose file publishes. */
  ports: number[]
  services: string[]
  /** What could not be read or checked, in plain words. */
  notes: string[]
  /** The README's own start section, to show next to the steps and always named as the README's. */
  readme: ReadmeStart | null
}

// ─── What the parsers return ───────────────────────────────────────────────

type PackageInfo = {
  name: string | null
  private: boolean
  /** Code to import: main, module, exports or types. */
  library: boolean
  /** Commands the package installs, such as `create-spine`. */
  bins: string[]
  /** Which of dev, start, serve, preview, build and test the scripts define. Names only; script bodies are never copied. */
  scripts: string[]
  manager: "npm" | "pnpm" | "yarn" | "bun" | null
  node: string | null
}
type PyInfo = { name: string | null; python: string | null; scripts: string[] }
type GoInfo = { module: string; go: string | null }
type ComposeInfo = { ports: number[]; services: string[] }

export type GuideInput = {
  fullName: string
  language: string | null
  /** Names at the top level of the repository. */
  files: string[]
  facts: RepoFacts
  pkg: PackageInfo | null
  env: { file: string; names: string[] } | null
  compose: ({ file: string } & ComposeInfo) | null
  goMod: GoInfo | null
  py: PyInfo | null
  /** Directories under cmd/, for a Go program that has no main.go at the top. */
  cmdDirs: string[]
  published: { npm: Published; pypi: Published }
  readmeStart: ReadmeStart | null
}

// ─── Shape checks ──────────────────────────────────────────────────────────
// Anything that ends up in a command or a sentence passes one of these first.

type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null && !Array.isArray(v)

const NPM_NAME = /^(?:@[A-Za-z0-9][A-Za-z0-9._~-]*\/)?[A-Za-z0-9][A-Za-z0-9._~-]*$/
const COMMAND_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/
const PY_NAME = /^[A-Za-z0-9](?:[A-Za-z0-9._-]{0,98}[A-Za-z0-9])?$/
const GO_MODULE = /^[A-Za-z0-9][A-Za-z0-9._~/-]{0,199}$/
const FILE_NAME = /^\.?[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/
const REPO_FULL_NAME = /^[A-Za-z0-9._-]{1,100}\/[A-Za-z0-9._-]{1,100}$/
// Shown in a sentence only, never placed in a command.
const VERSION_RANGE = /^[0-9A-Za-z.<>=!~^*,| +-]{1,40}$/

const RUN_SCRIPTS = ["dev", "start", "serve", "preview", "build", "test"] as const

const npmName = (v: unknown) => (typeof v === "string" && v.length <= 214 && NPM_NAME.test(v) ? v : null)
const goModule = (v: string) => (GO_MODULE.test(v) && !v.includes("..") ? v : null)
const pyName = (v: string | null) => (v && PY_NAME.test(v) ? v : null)
const versionRange = (v: unknown) => (typeof v === "string" && VERSION_RANGE.test(v) ? v : null)

// A TOML or YAML value in quotes, read without a parser.
function quoted(value: string): string | null {
  const m = /^"([^"\n]*)"|^'([^'\n]*)'/.exec(value.trim())
  return m ? (m[1] ?? m[2] ?? null) : null
}

// ─── Parsers ───────────────────────────────────────────────────────────────

export function parsePackageJson(text: string): PackageInfo | null {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    return null // cut off at the size limit, or not JSON: "could not tell"
  }
  if (!isObj(raw)) return null
  const json: Obj = raw

  const name = npmName(json.name)
  const bare = name ? name.slice(name.lastIndexOf("/") + 1) : null
  const bin = json.bin
  const bins = (typeof bin === "string" ? (bare ? [bare] : []) : isObj(bin) ? Object.keys(bin) : []).filter(b => COMMAND_NAME.test(b)).slice(0, 6)
  const scriptBodies = isObj(json.scripts) ? json.scripts : null
  const scripts: string[] = scriptBodies ? RUN_SCRIPTS.filter(s => typeof scriptBodies[s] === "string") : []
  const pm = typeof json.packageManager === "string" ? /^(npm|pnpm|yarn|bun)@/.exec(json.packageManager) : null

  return {
    name,
    private: json.private === true,
    library: ["main", "module", "exports", "types", "typings"].some(k => json[k] !== undefined),
    bins,
    scripts,
    manager: pm ? (pm[1] as PackageInfo["manager"]) : null,
    node: isObj(json.engines) ? versionRange(json.engines.node) : null,
  }
}

export function parsePyproject(text: string): PyInfo | null {
  try {
    let section = ""
    let name: string | null = null
    let python: string | null = null
    const scripts: string[] = []
    for (const rawLine of text.slice(0, 60_000).split(/\r?\n/)) {
      const line = rawLine.trim()
      if (!line || line.startsWith("#")) continue
      const head = /^\[\[?\s*([^\]]+?)\s*\]\]?$/.exec(line)
      if (head) {
        section = head[1]
        continue
      }
      const kv = /^([A-Za-z0-9_.-]+)\s*=\s*(.*)$/.exec(line)
      if (!kv) continue
      const [, key, value] = kv
      if ((section === "project" || section === "tool.poetry") && key === "name" && !name) name = pyName(quoted(value))
      else if (section === "project" && key === "requires-python") python = versionRange(quoted(value))
      else if (section === "tool.poetry.dependencies" && key === "python") python = versionRange(quoted(value))
      else if ((section === "project.scripts" || section === "tool.poetry.scripts") && COMMAND_NAME.test(key) && scripts.length < 6) scripts.push(key)
    }
    return name || scripts.length ? { name, python, scripts } : null
  } catch {
    return null
  }
}

export function parseGoMod(text: string): GoInfo | null {
  const mod = /^\s*module\s+"?([^\s"]+)"?\s*(?:\/\/.*)?$/m.exec(text.slice(0, 20_000))
  const module = mod ? goModule(mod[1]) : null
  if (!module) return null
  const go = /^\s*go\s+(\d+\.\d+(?:\.\d+)?)\s*$/m.exec(text.slice(0, 20_000))
  return { module, go: go ? go[1] : null }
}

/** Names only. A value in an example file can be a real secret that someone committed by mistake, so it is never read out. */
export function parseEnvNames(text: string): string[] {
  const names = new Set<string>()
  for (const line of text.slice(0, 60_000).split(/\r?\n/)) {
    const m = /^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]{0,63})\s*=/.exec(line)
    if (m) names.add(m[1])
    if (names.size >= 40) break
  }
  return [...names]
}

/** Service names and the host ports a compose file publishes, read line by line (no YAML parser). */
export function parseCompose(text: string): ComposeInfo {
  const ports = new Set<number>()
  const services: string[] = []
  try {
    let inServices = false
    let childIndent = -1
    for (const raw of text.slice(0, 60_000).split(/\r?\n/)) {
      const body = raw.replace(/\s+#.*$/, "").trim()
      if (!body || body.startsWith("#")) continue
      const indent = raw.length - raw.trimStart().length
      if (indent === 0) {
        inServices = /^services\s*:$/.test(body)
        childIndent = -1
        continue
      }
      if (!inServices) continue
      if (childIndent === -1 && !body.startsWith("-")) childIndent = indent
      if (indent === childIndent) {
        const svc = /^["']?([A-Za-z0-9][A-Za-z0-9._-]{0,59})["']?\s*:$/.exec(body)
        if (svc && services.length < 8) services.push(svc[1])
        continue
      }
      // "3000:3000", 8080:80, "127.0.0.1:5432:5432/tcp", or the long form's `published: 8080`
      const short = /^-\s*["']?(?:[0-9.]+:)?(\d{1,5})(?:-\d{1,5})?:\d{1,5}(?:-\d{1,5})?(?:\/(?:tcp|udp))?["']?$/.exec(body)
      const long = /^published\s*:\s*["']?(\d{1,5})["']?$/.exec(body)
      const port = Number((short ?? long)?.[1])
      if (port >= 1 && port <= 65535 && ports.size < 8) ports.add(port)
    }
  } catch {
    // keep whatever was read before the problem
  }
  return { ports: [...ports], services }
}

// ─── The guide ─────────────────────────────────────────────────────────────

// `example.env`, `.env.example` and `.env.local.example` all become the file the project actually reads.
function envTarget(file: string) {
  const stripped = file.replace(/[._-]?(example|sample|template|dist|default)$/i, "")
  return /^\.env(\.[A-Za-z0-9_-]+)?$/.test(stripped) ? stripped : ".env"
}

function runCommand(manager: string | null, pkg: PackageInfo | null, hasGoMain: boolean, goCmd: string | null): string | null {
  if (manager === "npm" || manager === "pnpm" || manager === "yarn" || manager === "bun") {
    const script = (["dev", "start", "serve"] as const).find(s => pkg?.scripts.includes(s))
    if (!script) return null
    if (manager === "npm") return script === "start" ? "npm start" : `npm run ${script}`
    return manager === "bun" ? `bun run ${script}` : `${manager} ${script}`
  }
  if (manager === "cargo") return "cargo run"
  if (manager === "go") return hasGoMain ? "go run ." : goCmd ? `go run ./cmd/${goCmd}` : null
  return null
}

/**
 * Builds the guide. The npm and PyPI checks use the same condition the route uses to ask the registries
 * (a public package that exposes code or a command; a named Python project), so a `null` answer here means the
 * registry could not be reached, not that nobody asked.
 */
export function buildGuide(input: GuideInput): Guide {
  const { fullName, files, facts, pkg, env, compose, goMod, py, published } = input
  const ways: GuideWay[] = []
  const notes: string[] = []
  const lower = new Set(files.map(f => f.toLowerCase()))
  const repoOk = REPO_FULL_NAME.test(fullName)
  const repoName = repoOk ? fullName.slice(fullName.indexOf("/") + 1) : ""
  const cmds = input.cmdDirs.filter(d => COMMAND_NAME.test(d)).slice(0, 3)
  const hasGoMain = lower.has("main.go")

  const envFile = env && FILE_NAME.test(env.file) ? env.file : null
  const envSteps: GuideStep[] = envFile && envTarget(envFile) !== envFile ? [{ label: "Create the environment file", commands: [`cp ${envFile} ${envTarget(envFile)}`] }] : []

  // npm
  if (pkg?.name && !pkg.private && (pkg.library || pkg.bins.length)) {
    const hit = published.npm
    if (hit?.found) {
      const cli = pkg.bins.length > 0
      ways.push({
        id: "npm",
        title: cli ? "Run it from npm" : "Add it to a project from npm",
        note: `Version ${hit.version} is on npm.${cli ? ` It installs the ${pkg.bins.length === 1 ? "command" : "commands"} ${pkg.bins.join(", ")}.` : ""}`,
        steps: cli
          ? [
              { label: "Run it without installing", commands: [`npx ${pkg.name}`] },
              { label: "Or install it globally", commands: [`npm install -g ${pkg.name}`] },
            ]
          : [{ label: "Install it", commands: [`npm install ${pkg.name}`] }],
      })
    } else if (hit) notes.push(`${pkg.name} is not published on npm, so use it from source.`)
    else notes.push("npm could not be checked right now, so no npm step is shown.")
  }

  // PyPI
  if (py?.name) {
    const hit = published.pypi
    if (hit?.found) {
      const cli = py.scripts.length > 0
      ways.push({
        id: "pypi",
        title: cli ? "Install the command from PyPI" : "Install it from PyPI",
        note: `Version ${hit.version} is on PyPI.${py.python ? ` Needs Python ${py.python}.` : ""}${cli ? ` It installs the ${py.scripts.length === 1 ? "command" : "commands"} ${py.scripts.join(", ")}.` : ""}`,
        steps: [{ label: "Install it", commands: [cli ? `pipx install ${py.name}` : `pip install ${py.name}`] }],
      })
    } else if (hit) notes.push(`${py.name} is not published on PyPI, so use it from source.`)
    else notes.push("PyPI could not be checked right now, so no pip step is shown.")
  }

  // Go
  if (goMod) {
    const program = hasGoMain || cmds.length > 0
    ways.push({
      id: "go",
      title: program ? "Install it with Go" : "Add it to a Go project",
      note: goMod.go ? `Needs Go ${goMod.go} or newer.` : null,
      steps: [
        program
          ? { label: "Install it", commands: hasGoMain ? [`go install ${goMod.module}@latest`] : cmds.map(d => `go install ${goMod.module}/cmd/${d}@latest`) }
          : { label: "Add it", commands: [`go get ${goMod.module}`] },
      ],
    })
  }

  // Docker
  if (compose) {
    const bits = [compose.services.length ? `Starts ${compose.services.join(", ")}.` : "", compose.ports.length ? `Listens on ${compose.ports.length === 1 ? "port" : "ports"} ${compose.ports.join(", ")}.` : ""].filter(Boolean)
    ways.push({
      id: "docker",
      title: "Run it with Docker",
      note: bits.join(" ") || null,
      steps: [...envSteps, { label: "Start it", commands: ["docker compose up"] }],
    })
  }

  // From source, when there is something to install or run
  const manager = facts.manager && Object.prototype.hasOwnProperty.call(INSTALL, facts.manager) ? facts.manager : pkg ? (pkg.manager ?? "npm") : null
  if (repoOk && (manager || goMod || py)) {
    const steps: GuideStep[] = [{ label: "Get the code", commands: [`git clone https://github.com/${fullName}.git`, `cd ${repoName}`] }, ...envSteps]
    if (manager) steps.push({ label: "Install what it needs", commands: [INSTALL[manager]] })
    const run = runCommand(manager, pkg, hasGoMain, cmds[0] ?? null)
    if (run) steps.push({ label: "Run it", commands: [run] })
    else if (manager) notes.push("No run command was found in the top-level files. The README says how to start it.")
    ways.push({ id: "source", title: "Build it from source", note: pkg?.node ? `Needs Node ${pkg.node}.` : null, steps })
  }

  if (!ways.length) {
    notes.push("No package.json, pyproject.toml, go.mod, compose file or build file was found at the top level, so there is nothing to install here. It may be a list, a dataset or documentation: open the README.")
  }

  const start = input.readmeStart
  return {
    ways,
    env: envFile && env ? { file: envFile, names: env.names.slice(0, 40) } : null,
    ports: compose?.ports ?? [],
    services: compose?.services ?? [],
    notes: [...new Set(notes)].slice(0, 6).map(n => n.slice(0, 220)),
    readme: start && start.lines.length ? { from: start.from.slice(0, 80), lines: start.lines.slice(0, 12).map(l => l.slice(0, 200)) } : null,
  }
}
