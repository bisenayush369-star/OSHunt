"use client"

import Link from "next/link"
import { useCallback, useEffect, useId, useMemo, useRef, useState, type ChangeEvent } from "react"
import { ArrowUpRight, ChevronDown, ChevronRight, Copy, Download, GitFork, Pencil, RefreshCw, Search, Star, Trash2, Upload } from "lucide-react"
import "@/components/site/site.css"
import Navbar from "@/components/ui/Navbar"
import { visibleColor } from "@/components/site/brand-color"
import { brandLogo } from "@/components/lib/brand-logos"
import { scoreLabel } from "@/components/types/discovery"
import { useBookmarks } from "@/components/hooks/useBookmarks"
import type { BookmarkRecord } from "@/components/types/bookmarks"
import { describeIssue, inputFromRecord } from "@/components/lib/bookmarks/adapters"
import { bookmarksApi } from "@/components/lib/bookmarks/client"
import { BOOKMARK_ROUTES } from "@/components/lib/bookmarks/config"
import { formatCount, plural, relativeTime } from "@/components/lib/bookmarks/format"
import { exportFileName, MAX_IMPORT_FILE_BYTES, parseImportText } from "@/components/lib/bookmarks/importFile"
import { dismissLegacy, fetchLegacyBookmarks, isLegacyDismissed, legacyToInput, type LegacyBookmark } from "@/components/lib/bookmarks/legacy"
import {
  BOOKMARK_SORTS,
  BOOKMARK_TABS,
  DEFAULT_SORT,
  DEFAULT_TAB,
  MAX_QUERY_LENGTH,
  SORT_LABELS,
  countKinds,
  isBookmarkSort,
  matchesWords,
  queryWords,
  sortRecords,
  type BookmarkSort,
  type BookmarkTab,
} from "@/components/lib/bookmarks/view"
import {
  NOTE_MAX,
  describeRepo,
  detailsHref,
  gitlenseHref,
  issueBodyOf,
  markdownList,
  noteOf,
  savedFromOf,
  type RepoFacts,
  type SavedFrom,
} from "@/components/lib/bookmarks/repoView"
import { readAllGuideProgress, type GuideProgress } from "@/components/lib/discovery/guide-progress"

/**
 * Everything you saved, with what it showed when you saved it. A repo opens the same details panel as Discovery (with the
 * steps to run it); an issue opens its GitLense briefing. Nothing here calls GitHub or a model until you open one.
 *
 * Suggested location: components/bookmarks/BookmarksView.tsx
 */

const FROM_LABEL: Record<SavedFrom, string> = { discovery: "Discovery", trending: "Trending" }
const SOURCES: readonly ("all" | SavedFrom)[] = ["all", "discovery", "trending"]
const SOURCE_LABEL: Record<"all" | SavedFrom, string> = { all: "All", ...FROM_LABEL }
const TAB_LABEL: Record<BookmarkTab, string> = { repos: "Repos", issues: "Issues" }
const FIELD =
  "h-9 rounded-[6px] border border-[var(--os-line2)] bg-[var(--os-inset)] px-3 font-mono text-[13px] text-[var(--os-fg)] placeholder:text-[var(--os-mut)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--os-ac)]"

interface Props {
  initialTab: BookmarkTab
  initialQuery: string
  initialSort: BookmarkSort
}

export function BookmarksView({ initialTab, initialQuery, initialSort }: Props) {
  const bm = useBookmarks()
  const { refresh } = bm
  const [tab, setTab] = useState<BookmarkTab>(initialTab)
  const [query, setQuery] = useState(initialQuery)
  const [sort, setSort] = useState<BookmarkSort>(initialSort)
  const [source, setSource] = useState<"all" | SavedFrom>("all")
  const [steps, setSteps] = useState<Record<string, GuideProgress>>({})
  const [notice, setNotice] = useState("")
  const [confirmClear, setConfirmClear] = useState(false)
  const [legacy, setLegacy] = useState<LegacyBookmark[]>([])
  const [sortOpen, setSortOpen] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const resultsRef = useRef<HTMLParagraphElement>(null)
  const legacyChecked = useRef(false)
  const savedIdsRef = useRef(bm.savedIds)
  const sortRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    savedIdsRef.current = bm.savedIds
  }, [bm.savedIds])

  const kind = tab === "repos" ? "repo" : "issue"
  const ofKind = useMemo(() => bm.items.filter(record => record.kind === kind), [bm.items, kind])
  const words = useMemo(() => queryWords(query), [query])
  const hasSources = tab === "repos" && ofKind.some(record => savedFromOf(record.snapshot) !== null)
  const shown = useMemo(() => {
    const matching = ofKind.filter(record => matchesWords(record, words) && (source === "all" || tab !== "repos" || savedFromOf(record.snapshot) === source))
    return sortRecords(matching, sort)
  }, [ofKind, words, source, sort, tab])
  const counts = useMemo(() => countKinds(bm.savedIds), [bm.savedIds])
  const filtered = words.length > 0 || (hasSources && source !== "all")

  // The tab, the search and the sort live in the address, so a reload or a shared link opens the same view.
  useEffect(() => {
    const next = new URLSearchParams()
    if (tab !== DEFAULT_TAB) next.set("tab", tab)
    if (sort !== DEFAULT_SORT) next.set("sort", sort)
    if (query) next.set("q", query)
    const search = next.toString()
    const url = `${window.location.pathname}${search ? `?${search}` : ""}`
    if (url !== `${window.location.pathname}${window.location.search}`) window.history.replaceState(window.history.state, "", url)
  }, [tab, sort, query])

  // "3 of 7 steps" on a repo comes from the ticks made in the Discovery panel, which stay in this browser.
  // They are read in a timer callback, not in the effect body, so React does not render twice in a row.
  useEffect(() => {
    const timer = setTimeout(() => setSteps(readAllGuideProgress()), 0)
    return () => clearTimeout(timer)
  }, [bm.items])

  // Offer the old single-bookmark list once, and only when something in it is not saved yet.
  useEffect(() => {
    if (!bm.ready || legacyChecked.current || isLegacyDismissed()) return
    legacyChecked.current = true
    void fetchLegacyBookmarks().then(list => {
      setLegacy(
        list.filter(item => {
          const input = legacyToInput(item)
          return input !== null && !savedIdsRef.current.has(`${input.kind}:${input.key}`)
        }),
      )
    })
  }, [bm.ready])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(""), 5000)
    return () => window.clearTimeout(timer)
  }, [notice])

  const switchTab = (next: BookmarkTab) => {
    setTab(next)
    setSource("all")
    setConfirmClear(false)
  }

  const remove = (record: BookmarkRecord) => {
    bm.remove(record.id)
    resultsRef.current?.focus()
  }

  // A note is part of the saved snapshot. The store never re-sends an item the server already has, so this goes straight to the API.
  const saveNote = useCallback(
    async (record: BookmarkRecord, note: string): Promise<string | null> => {
      const clean = note.replace(/\s+/g, " ").trim().slice(0, NOTE_MAX)
      const snapshot = { ...record.snapshot }
      if (clean) snapshot.note = clean
      else delete snapshot.note
      const result = await bookmarksApi.save({ ...inputFromRecord(record), snapshot })
      if (!result.ok) return result.status === 401 ? "Sign in again to save notes." : result.message
      await refresh()
      return null
    },
    [refresh],
  )

  const copyList = async () => {
    try {
      await navigator.clipboard.writeText(markdownList(shown))
      setNotice(`Copied ${plural(shown.length, "repo")} as a Markdown list.`)
    } catch {
      setNotice("The browser blocked copying. Allow clipboard access and try again.")
    }
  }

  const exportFile = () => {
    const url = URL.createObjectURL(new Blob([bm.exportJson()], { type: "application/json" }))
    const link = document.createElement("a")
    link.href = url
    link.download = exportFileName()
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const importFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    event.target.value = ""
    if (!file) return
    if (file.size > MAX_IMPORT_FILE_BYTES) {
      setNotice("That file is too large to import.")
      return
    }
    const parsed = parseImportText(await file.text())
    if (!parsed.ok) {
      setNotice(parsed.message)
      return
    }
    const result = await bm.importItems(parsed.inputs)
    setNotice(result ? `Imported ${plural(result.imported, "bookmark")}${result.skipped > 0 ? `, skipped ${result.skipped}` : ""}.` : "The import did not finish. Nothing was lost; try again.")
  }

  const importLegacy = async () => {
    const inputs = legacy.map(legacyToInput).filter((input): input is NonNullable<typeof input> => input !== null)
    const result = await bm.importItems(inputs)
    if (result) {
      dismissLegacy()
      setLegacy([])
      setNotice(`Imported ${plural(result.imported, "bookmark")} from your old list. Save a repo again from Discovery to keep its full card.`)
    } else {
      setNotice("The import did not finish. Nothing was lost; try again.")
    }
  }

  const clearTab = async () => {
    setConfirmClear(false)
    await bm.clear(kind)
    resultsRef.current?.focus()
  }

  const loadingFirst = bm.loading && bm.items.length === 0
  const failedFirst = bm.status === "error" && bm.items.length === 0

  useEffect(() => {
    if (!sortOpen) return
    const onPointer = (event: PointerEvent) => {
      if (!sortRef.current?.contains(event.target as Node)) setSortOpen(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSortOpen(false)
    }
    document.addEventListener("pointerdown", onPointer)
    document.addEventListener("keydown", onKey)
    return () => {
      document.removeEventListener("pointerdown", onPointer)
      document.removeEventListener("keydown", onKey)
    }
  }, [sortOpen])

  return (
    <>
      <Navbar />
      <main id="main" tabIndex={-1} className="os-sans min-h-dvh bg-[var(--os-bg)] pt-16 text-[var(--os-body)] focus:outline-none">
        <div className="os-wrap max-w-[1040px] pb-24 pt-10 sm:pt-14">
          <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
            <div>
              <h1 className="os-display mt-2 text-[26px] leading-[1.15]">Saved for later</h1>
              <p className="mt-2 max-w-[62ch] text-[13px] leading-[1.7] text-[var(--os-mut)]">
                Repos and issues you saved. Open a repo for its full details and the steps to get it running, or an issue for its briefing, without searching again.
              </p>
            </div>
            {bm.ready ? (
              <p className="os-mono text-[12px] text-[var(--os-mut)]">
                {bm.count} of {bm.limit} saved
              </p>
            ) : null}
          </header>

          {bm.unauthenticated ? (
            <div className="os-card mt-8 p-6 sm:p-8">
              <h2 className="text-[16px] font-bold text-[var(--os-fg)]">Sign in to see your bookmarks</h2>
              <p className="mt-2 max-w-[52ch] text-[13px] leading-[1.7] text-[var(--os-mut)]">Bookmarks belong to your account, so there is nothing to show until you are signed in.</p>
              <div className="mt-5 flex flex-wrap gap-2">
                <Link href={`${BOOKMARK_ROUTES.signIn}?callbackUrl=%2Fbookmarks`} className="os-btn os-btn-primary">
                  Sign in
                </Link>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-8 flex flex-wrap items-center gap-x-3 gap-y-3">
                <div className="os-seg" role="group" aria-label="Kind">
                  {BOOKMARK_TABS.map(name => (
                    <button key={name} type="button" aria-pressed={tab === name} onClick={() => switchTab(name)}>
                      {TAB_LABEL[name]} <span className="os-mono text-[var(--os-mut)]">{counts[name]}</span>
                    </button>
                  ))}
                </div>
                <label className="relative min-w-[200px] flex-1 sm:max-w-[360px]">
                  <span className="sr-only">Search your bookmarks</span>
                  <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--os-mut)]" />
                  <input
                    type="search"
                    value={query}
                    maxLength={MAX_QUERY_LENGTH}
                    onChange={event => setQuery(event.target.value)}
                    placeholder={tab === "repos" ? "Search name, topic, note" : "Search title, repo, label"}
                    className={`${FIELD} w-full pl-9`}
                  />
                </label>
                <label className="flex items-center gap-2 text-[12px] text-[var(--os-mut)]">
                  <span>Sort</span>
                  <div ref={sortRef} className="flex items-center gap-2 text-[12px] text-[var(--os-mut)]">
                    <span>Sort</span>
                    <div className="relative">
                      <button
                        type="button"
                        aria-haspopup="listbox"
                        aria-expanded={sortOpen}
                        onClick={() => setSortOpen(open => !open)}
                        className={`${FIELD} flex h-9 min-w-[150px] items-center justify-between gap-3 px-3 text-left text-[var(--os-fg)]`}
                      >
                        <span>{SORT_LABELS[sort]}</span>
                        <ChevronDown aria-hidden="true" className={`size-3.5 shrink-0 text-[var(--os-mut)] transition-transform ${sortOpen ? "rotate-180" : ""}`} />
                      </button>
                      {sortOpen ? (
                        <div
                          role="listbox"
                          aria-label="Sort bookmarks"
                          className="absolute right-0 top-full z-20 mt-1.5 w-[180px] rounded-md border border-[var(--os-line2)] bg-[var(--os-s1)] p-1.5 shadow-[0_16px_40px_-12px_rgba(0,0,0,0.85)]"
                        >
                          {BOOKMARK_SORTS.map(name => (
                            <button
                              key={name}
                              type="button"
                              role="option"
                              aria-selected={sort === name}
                              onClick={() => {
                                setSort(name)
                                setSortOpen(false)
                              }}
                              className={`os-focus flex h-9 w-full items-center rounded-[4px] px-3 text-left font-mono text-[12.5px] transition-colors ${sort === name ? "bg-[var(--os-s3)] text-[var(--os-fg)]" : "text-[var(--os-body)] hover:bg-[var(--os-s2)] hover:text-[var(--os-fg)]"}`}
                            >
                              {SORT_LABELS[name]}
                            </button>
                          ))}
                        </div>
                      ) : null}
                    </div>
                  </div>
                </label>
                {hasSources ? (
                  <div className="os-seg" role="group" aria-label="Found in">
                    {SOURCES.map(name => (
                      <button key={name} type="button" aria-pressed={source === name} onClick={() => setSource(name)}>
                        {SOURCE_LABEL[name]}
                      </button>
                    ))}
                  </div>
                ) : null}
                {tab === "repos" && shown.length > 0 ? (
                  <button type="button" className="os-btn os-btn-line os-btn-sm ml-auto" onClick={() => void copyList()}>
                    <Copy aria-hidden="true" />
                    Copy as Markdown
                  </button>
                ) : null}
              </div>

              <p ref={resultsRef} tabIndex={-1} aria-live="polite" className="os-mono mt-5 text-[12px] text-[var(--os-mut)] focus:outline-none">
                {bm.ready
                  ? filtered
                    ? `${shown.length} of ${ofKind.length} ${tab} match`
                    : plural(ofKind.length, tab === "repos" ? "repo" : "issue")
                  : " "}
                {notice ? <span className="ml-3 text-[var(--os-ac)]">{notice}</span> : null}
              </p>

              {legacy.length > 0 ? (
                <div className="os-card mt-3 flex flex-wrap items-center justify-between gap-3 p-4">
                  <p className="text-[13px] text-[var(--os-body)]">Your old bookmark list has {plural(legacy.length, "item")} that are not saved here yet.</p>
                  <div className="flex gap-2">
                    <button type="button" className="os-btn os-btn-primary os-btn-sm" onClick={() => void importLegacy()}>
                      Import them
                    </button>
                    <button
                      type="button"
                      className="os-btn os-btn-line os-btn-sm"
                      onClick={() => {
                        dismissLegacy()
                        setLegacy([])
                      }}
                    >
                      Not now
                    </button>
                  </div>
                </div>
              ) : null}

              {bm.error && bm.items.length > 0 ? (
                <div className="os-card mt-3 flex flex-wrap items-center justify-between gap-3 p-4" role="alert">
                  <p className="text-[13px] text-[var(--os-body)]">The list could not be refreshed. What you see is the last copy that loaded.</p>
                  <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={() => void refresh()}>
                    <RefreshCw aria-hidden="true" />
                    Try again
                  </button>
                </div>
              ) : null}

              {loadingFirst ? (
                <ul className="mt-3 space-y-3" aria-hidden="true">
                  {[0, 1, 2].map(i => (
                    <li key={i} className="os-skel h-[152px] border border-[var(--os-line)]" />
                  ))}
                </ul>
              ) : failedFirst ? (
                <div className="os-card mt-3 flex flex-wrap items-center justify-between gap-3 p-5" role="alert">
                  <p className="text-[13px] text-[var(--os-body)]">{bm.error ?? "Your bookmarks could not be loaded."} Nothing was changed.</p>
                  <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={() => void refresh()}>
                    <RefreshCw aria-hidden="true" />
                    Try again
                  </button>
                </div>
              ) : bm.ready && ofKind.length === 0 ? (
                <EmptyState tab={tab} />
              ) : shown.length === 0 && bm.ready ? (
                <div className="os-card mt-3 p-6">
                  <p className="text-[14px] text-[var(--os-fg]">No {tab === "repos" ? "repo" : "issue"} matches{query ? ` "${query}"` : " this filter"}.</p>
                  <button
                    type="button"
                    className="os-btn os-btn-line os-btn-sm mt-4"
                    onClick={() => {
                      setQuery("")
                      setSource("all")
                    }}
                  >
                    Clear search and filters
                  </button>
                </div>
              ) : (
                <ul className="mt-3 space-y-3">
                  {shown.map(record =>
                    record.kind === "repo" ? (
                      <RepoRow key={record.id} record={record} steps={steps[describeRepo(record).fullName.toLowerCase()]} onRemove={remove} saveNote={saveNote} />
                    ) : (
                      <IssueRow key={record.id} record={record} onRemove={remove} saveNote={saveNote} />
                    ),
                  )}
                </ul>
              )}

              {bm.ready ? (
                <section aria-label="Manage bookmarks" className="mt-10 border-t border-[var(--os-line)] pt-5">
                  {ofKind.length > 0 ? (
                    <p className="text-[12px] leading-[1.7] text-[var(--os-mut)]">
                      Rows show what was saved, so looking at them costs nothing. Opening a repo loads fresh details and uses 1 GitHub read; a briefing uses 1 GitHub read and 1 AI answer.
                    </p>
                  ) : null}
                  <div className="mt-4 flex flex-wrap items-center gap-2">
                    {bm.count > 0 ? (
                      <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={exportFile}>
                        <Download aria-hidden="true" />
                        Export JSON
                      </button>
                    ) : null}
                    <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={() => fileRef.current?.click()}>
                      <Upload aria-hidden="true" />
                      Import JSON
                    </button>
                    <input ref={fileRef} type="file" accept="application/json,.json" className="sr-only" tabIndex={-1} aria-hidden="true" onChange={event => void importFile(event)} />
                    {ofKind.length === 0 ? null : confirmClear ? (
                      <span className="ml-auto flex flex-wrap items-center gap-2">
                        <span className="text-[12.5px] text-[var(--os-body)]">Remove all {plural(ofKind.length, tab === "repos" ? "repo" : "issue")}?</span>
                        <button type="button" className="os-btn os-btn-sm border-[var(--os-danger)] text-[var(--os-danger)]" onClick={() => void clearTab()}>
                          Yes, remove
                        </button>
                        <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={() => setConfirmClear(false)}>
                          Keep them
                        </button>
                      </span>
                    ) : (
                      <button type="button" className="os-btn os-btn-line os-btn-sm ml-auto" onClick={() => setConfirmClear(true)}>
                        <Trash2 aria-hidden="true" />
                        Clear {tab}
                      </button>
                    )}
                  </div>
                </section>
              ) : null}
            </>
          )}
        </div>
      </main>
    </>
  )
}

function EmptyState({ tab }: { tab: BookmarkTab }) {
  return (
    <div className="os-card mt-3 p-6 sm:p-8">
      <h2 className="text-[16px] font-bold text-[var(--os-fg)]">{tab === "repos" ? "No repos saved yet" : "No issues saved yet"}</h2>
      <p className="mt-2 max-w-[56ch] text-[13px] leading-[1.7] text-[var(--os-mut)]">
        {tab === "repos"
          ? "Use the bookmark button on a repo in Discovery or Trending. It shows up here with its details, and you can add a note on what you plan to use it for."
          : "Use the bookmark button on an issue in Hunt. It shows up here, and one click opens its briefing in GitLense."}
      </p>
      <div className="mt-5 flex flex-wrap gap-2">
        {tab === "repos" ? (
          <>
            <Link href={BOOKMARK_ROUTES.discover} className="os-btn os-btn-primary">
              Open Discovery
            </Link>
            <Link href="/trending" className="os-btn os-btn-line">
              Open Trending
            </Link>
          </>
        ) : (
          <Link href={BOOKMARK_ROUTES.hunt} className="os-btn os-btn-primary">
            Open Hunt
          </Link>
        )}
      </div>
    </div>
  )
}

// ─── Rows ──────────────────────────────────────────────────────────────────────────────

interface RowProps {
  record: BookmarkRecord
  onRemove: (record: BookmarkRecord) => void
  saveNote: (record: BookmarkRecord, note: string) => Promise<string | null>
}

// Row links do not prefetch: a list can hold hundreds of bookmarks and each link is a different address, so prefetching
// them all would fetch a page per row before anyone asked for one.
function RepoRow({ record, steps, onRemove, saveNote }: RowProps & { steps: GuideProgress | undefined }) {
  const facts = useMemo(() => describeRepo(record), [record])
  const details = detailsHref(facts.fullName)
  const blurb = facts.blurb
  const lead = blurb?.tagline || facts.description
  const stepTotal = steps?.total ?? 0
  const stepsDone = steps ? Math.min(steps.done.length, stepTotal) : 0
  return (
    <li>
      <article className="os-card p-4 sm:p-5">
        <div className="flex items-start gap-3.5">
          <Avatar src={facts.avatar} name={facts.owner} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h2 className="min-w-0 break-words font-mono text-[15px] font-semibold leading-snug text-[var(--os-fg)]">
                {details ? (
                  <Link href={details} prefetch={false} className="-my-1 inline-block py-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--os-ac)]">
                    {facts.fullName}
                  </Link>
                ) : (
                  facts.fullName
                )}
              </h2>
              {facts.savedFrom ? <span className="os-tag">{FROM_LABEL[facts.savedFrom]}</span> : null}
              {facts.archived ? <span className="os-tag">archived</span> : null}
            </div>
            {lead ? (
              <p className="mt-1.5 line-clamp-2 text-[13px] leading-[1.65] text-[var(--os-body)]">{lead}</p>
            ) : (
              <p className="mt-1.5 text-[13px] leading-[1.65] text-[var(--os-mut)]">Saved before its details were kept. Open it to load them.</p>
            )}
            <Facts facts={facts} />
            {facts.topics.length > 0 ? <p className="os-mono mt-2 break-words text-[12px] leading-[1.7] text-[var(--os-mut)]">{facts.topics.map(topic => `#${topic}`).join("  ")}</p> : null}
            {blurb ? <BlurbDetails blurb={blurb} /> : null}
          </div>
        </div>

        <NoteField record={record} saveNote={saveNote} />

        {steps && stepsDone > 0 && details ? (
          <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-[12px] text-[var(--os-mut)]">
            <span className="os-mono">
              Run it: {stepsDone} of {stepTotal} steps done
            </span>
            <span className="grid h-1 w-32 grid-flow-col auto-cols-fr gap-[3px]" aria-hidden="true">
              {Array.from({ length: stepTotal }, (_, i) => (
                <i key={i} className={`rounded-[2px] ${i < stepsDone ? "bg-[var(--os-ac)]" : "bg-[var(--os-line2)]"}`} />
              ))}
            </span>
            <Link href={details} prefetch={false} className="os-link">
              {stepsDone === stepTotal ? "Review" : "Continue"}
            </Link>
          </div>
        ) : null}

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--os-line)] pt-4">
          {details ? (
            <Link href={details} prefetch={false} className="os-btn os-btn-primary os-btn-sm">
              Open details
            </Link>
          ) : null}
          <Link href={gitlenseHref(record.url)} prefetch={false} className="os-btn os-btn-line os-btn-sm">
            GitLense
          </Link>
          <a href={record.url} target="_blank" rel="noopener noreferrer" className="os-btn os-btn-line os-btn-sm">
            GitHub
            <ArrowUpRight aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          {facts.homepage ? (
            <a href={facts.homepage} target="_blank" rel="noopener noreferrer" className="os-btn os-btn-line os-btn-sm">
              Website
              <ArrowUpRight aria-hidden="true" />
              <span className="sr-only">(opens in a new tab)</span>
            </a>
          ) : null}
          <RemoveButton record={record} onRemove={onRemove} />
        </div>
      </article>
    </li>
  )
}

function IssueRow({ record, onRemove, saveNote }: RowProps) {
  const issue = useMemo(() => describeIssue(record), [record])
  const body = useMemo(() => issueBodyOf(record.snapshot), [record])
  const labels = issue.labels.slice(0, 5).map(label => label.name)
  return (
    <li>
      <article className="os-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
          <h2 className="min-w-0 break-words text-[15px] font-semibold leading-snug text-[var(--os-fg)]">
            <Link href={gitlenseHref(record.url)} prefetch={false} className="-my-1 inline-block py-1 underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--os-ac)]">
              {issue.title}
            </Link>
          </h2>
          {issue.state ? <span className="os-tag">{issue.state}</span> : null}
          {issue.difficulty ? <span className="os-tag">{issue.difficulty}</span> : null}
        </div>
        <p className="os-mono mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-[var(--os-mut)]">
          <span className="break-all">
            {issue.repoName}
            {issue.number !== null ? ` #${issue.number}` : ""}
          </span>
          {issue.language ? (
            <span className="inline-flex items-center gap-1.5">
              <LangMark name={issue.language} />
              {issue.language}
            </span>
          ) : null}
          {issue.comments !== null ? <span>{plural(issue.comments, "comment")}</span> : null}
          {issue.createdAt ? <span>opened {relativeTime(issue.createdAt)}</span> : null}
        </p>
        {labels.length > 0 ? <p className="os-mono mt-2 break-words text-[12px] leading-[1.7] text-[var(--os-mut)]">{labels.join("  /  ")}</p> : null}
        {body ? <p className="mt-2 line-clamp-2 text-[13px] leading-[1.65] text-[var(--os-body)]">{body}</p> : null}

        <NoteField record={record} saveNote={saveNote} />

        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-[var(--os-line)] pt-4">
          <Link href={gitlenseHref(record.url)} prefetch={false} className="os-btn os-btn-primary os-btn-sm">
            Open briefing
          </Link>
          <a href={record.url} target="_blank" rel="noopener noreferrer" className="os-btn os-btn-line os-btn-sm">
            GitHub
            <ArrowUpRight aria-hidden="true" />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
          <RemoveButton record={record} onRemove={onRemove} />
        </div>
      </article>
    </li>
  )
}

function RemoveButton({ record, onRemove }: { record: BookmarkRecord; onRemove: (record: BookmarkRecord) => void }) {
  return (
    <button
      type="button"
      className="os-btn os-btn-sm ml-auto border-transparent text-[var(--os-mut)] hover:text-[var(--os-danger)]"
      onClick={() => onRemove(record)}
      aria-label={`Remove ${record.title} from bookmarks`}
    >
      <Trash2 aria-hidden="true" />
      Remove
    </button>
  )
}

function Facts({ facts }: { facts: RepoFacts }) {
  const updated = relativeTime(facts.pushedAt)
  return (
    <p className="os-mono mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[12px] text-[var(--os-mut)]">
      {facts.stars !== null ? (
        <span className="inline-flex items-center gap-1.5">
          <Star aria-hidden="true" className="size-3.5" />
          {formatCount(facts.stars)}
          <span className="sr-only">stars</span>
        </span>
      ) : null}
      {facts.forks !== null ? (
        <span className="inline-flex items-center gap-1.5">
          <GitFork aria-hidden="true" className="size-3.5" />
          {formatCount(facts.forks)}
          <span className="sr-only">forks</span>
        </span>
      ) : null}
      {facts.language ? (
        <span className="inline-flex items-center gap-1.5">
          <LangMark name={facts.language} />
          {facts.language}
        </span>
      ) : null}
      {facts.license ? <span>{facts.license}</span> : null}
      {updated ? <span>updated {updated}</span> : null}
      {facts.score !== null ? (
        <span>
          score {facts.score} <span className="text-[var(--os-body)]">{scoreLabel(facts.score)}</span>
        </span>
      ) : null}
    </p>
  )
}

function BlurbDetails({ blurb }: { blurb: NonNullable<RepoFacts["blurb"]> }) {
  return (
    <details className="group mt-3">
      <summary className="os-mono flex w-fit cursor-pointer list-none items-center gap-1.5 text-[12px] text-[var(--os-ac)] [&::-webkit-details-marker]:hidden">
        <ChevronRight aria-hidden="true" className="size-3.5 transition-transform group-open:rotate-90" />
        What it does and who it suits
      </summary>
      <div className="mt-3 space-y-3 border-l border-[var(--os-line2)] pl-4 text-[13px] leading-[1.65] text-[var(--os-body)]">
        {blurb.whatItDoes ? <p>{blurb.whatItDoes}</p> : null}
        {blurb.whyDevsLoveIt.length > 0 ? (
          <ul className="list-disc space-y-1 pl-5">
            {blurb.whyDevsLoveIt.map(reason => (
              <li key={reason}>{reason}</li>
            ))}
          </ul>
        ) : null}
        {blurb.standoutFeature ? (
          <p>
            <span className="os-mono text-[12px] text-[var(--os-mut)]">Standout </span>
            {blurb.standoutFeature}
          </p>
        ) : null}
        {blurb.idealFor ? (
          <p>
            <span className="os-mono text-[12px] text-[var(--os-mut)]">Ideal for </span>
            {blurb.idealFor}
          </p>
        ) : null}
      </div>
    </details>
  )
}

// "Saved for": what you plan to use it for. It travels with the bookmark, so it is there on every device.
function NoteField({ record, saveNote }: { record: BookmarkRecord; saveNote: RowProps["saveNote"] }) {
  const note = noteOf(record.snapshot)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(note)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const areaId = useId()

  const open = () => {
    setDraft(note)
    setError(null)
    setEditing(true)
  }
  const submit = async () => {
    setBusy(true)
    try {
      const failure = await saveNote(record, draft)
      if (failure) setError(failure)
      else setEditing(false)
    } finally {
      setBusy(false)
    }
  }

  if (!editing) {
    return (
      <div className="mt-4 flex flex-wrap items-start gap-x-3 gap-y-1 text-[13px]">
        {note ? (
          <>
            <p className="min-w-0 flex-1 break-words leading-[1.65] text-[var(--os-body)]">
              <span className="os-mono mr-2 text-[12px] text-[var(--os-mut)]">Saved for</span>
              {note}
            </p>
            <button type="button" className="os-link os-mono inline-flex min-h-6 items-center gap-1.5 text-[12px]" onClick={open}>
              <Pencil aria-hidden="true" className="size-3.5" />
              Edit note
            </button>
          </>
        ) : (
          <button type="button" className="os-link os-mono inline-flex min-h-6 items-center text-[12px]" onClick={open}>
            Add a note: what will you use it for?
          </button>
        )}
      </div>
    )
  }
  return (
    <form
      className="mt-4"
      onSubmit={event => {
        event.preventDefault()
        void submit()
      }}
    >
      <label htmlFor={areaId} className="os-mono text-[12px] text-[var(--os-mut)]">
        Saved for
      </label>
      <textarea
        id={areaId}
        value={draft}
        onChange={event => setDraft(event.target.value)}
        maxLength={NOTE_MAX}
        rows={2}
        placeholder="e.g. auth for the invoicing app"
        className="mt-1.5 w-full resize-y rounded-[6px] border border-[var(--os-line2)] bg-[var(--os-inset)] px-3 py-2 font-mono text-[13px] leading-[1.6] text-[var(--os-fg)] placeholder:text-[var(--os-mut)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--os-ac)]"
      />
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button type="submit" className="os-btn os-btn-primary os-btn-sm" disabled={busy}>
          {busy ? "Saving" : "Save note"}
        </button>
        <button type="button" className="os-btn os-btn-line os-btn-sm" onClick={() => setEditing(false)} disabled={busy}>
          Cancel
        </button>
        <span className="os-mono ml-auto text-[12px] text-[var(--os-mut)]">
          {draft.length}/{NOTE_MAX}
        </span>
      </div>
      {error ? (
        <p role="alert" className="mt-2 text-[12.5px] text-[var(--os-danger)]">
          {error}
        </p>
      ) : null}
    </form>
  )
}

// ─── Small pieces ──────────────────────────────────────────────────────────────────────

function Avatar({ src, name }: { src: string | null; name: string }) {
  const [failed, setFailed] = useState(false)
  const letter = (name.replace(/[^A-Za-z0-9]/g, "")[0] ?? "?").toUpperCase()
  if (!src || failed) {
    return (
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-md bg-[var(--os-s3)] text-[14px] font-semibold text-[var(--os-mut)]">
        {letter}
      </span>
    )
  }
  // GitHub resizes avatars on request; twice the shown size keeps them sharp on dense screens.
  const sized = `${src}${src.includes("?") ? "&" : "?"}s=72`
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={sized} alt="" width={36} height={36} loading="lazy" decoding="async" onError={() => setFailed(true)} className="size-9 shrink-0 rounded-md bg-[var(--os-s3)] object-cover" />
  )
}

function LangMark({ name }: { name: string }) {
  const logo = brandLogo(name)
  if (!logo) return <span aria-hidden="true" className="size-3.5 shrink-0 rounded-[3px] bg-[var(--os-line3)]" />
  return (
    <svg viewBox={`0 0 ${logo.vb} ${logo.vb}`} width={14} height={14} fill={visibleColor(logo.color)} aria-hidden="true" focusable="false" className="shrink-0">
      <path d={logo.d} fillRule={logo.eo ? "evenodd" : undefined} />
    </svg>
  )
}