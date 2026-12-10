export interface GuideProgress {
  done: number[]
  total: number
}

const PREFIX = "oshunt:done:"

/** Read the interactive analysis/run-guide progress saved by the analysis page. */
export function readAllGuideProgress(): Record<string, GuideProgress> {
  if (typeof window === "undefined") return {}

  const result: Record<string, GuideProgress> = {}

  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i)
      if (!key?.startsWith(PREFIX)) continue

      const suffix = key.slice(PREFIX.length)
      const sectionMatch = /^(.*):(run|change)$/.exec(suffix)
      if (!sectionMatch) continue

      const repoKey = sectionMatch[1].toLowerCase()
      const raw = JSON.parse(window.localStorage.getItem(key) ?? "[]")
      if (!Array.isArray(raw)) continue

      const indexes = raw.filter((value): value is number => Number.isInteger(value) && value >= 0)
      if (indexes.length === 0) continue

      const previous = result[repoKey]
      const done = previous
        ? [...new Set([...previous.done, ...indexes])].sort((a, b) => a - b)
        : [...new Set(indexes)].sort((a, b) => a - b)

      result[repoKey] = {
        done,
        total: Math.max(previous?.total ?? 0, done.length),
      }
    }
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }

  return result
}
