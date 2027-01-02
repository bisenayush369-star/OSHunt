"use client";

import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { FolderGit2, Search, SearchX, Star } from "lucide-react";
import { formatCount } from "@/components/lib/discovery/utils";
import type { Repo } from "@/components/types/discovery";
import "./search-suggest.css";

const MAX_SUGGESTIONS = 5;

// Results have to hold steady this long before they're trusted as "the answer
// for what's typed". The data hook's loading flag can lag the query by a frame
// or two; without this, that gap flashes stale results or a false "no matches"
// right after each search is committed.
const SETTLE_MS = 120;

export interface SearchSuggestConfig {
  /** Repos currently loaded for the active category + filters + query. */
  repos: Repo[];
  /** The debounced query those repos were fetched for (`filters.query`). */
  committedQuery: string;
  /** True while a fresh search is in flight (`initialLoading`). */
  loading: boolean;
  /** Turn the dropdown off entirely, e.g. while the API error banner is up. */
  disabled?: boolean;
  /** Selected category label — used in the "no matches" message. */
  scopeLabel?: string;
  /** Called when a suggestion is picked. */
  onSelect: (repo: Repo) => void;
}

interface SearchBarProps {
  value: string;
  onChange: (value: string) => void;
  /** Omit to get the plain search box with no dropdown. */
  suggest?: SearchSuggestConfig;
}

/** Every typed word must show up somewhere in the repo's name, description or topics. */
function matchesQuery(repo: Repo, typed: string) {
  const haystack = `${repo.fullName} ${repo.description ?? ""} ${repo.topics.join(" ")}`.toLowerCase();
  return typed
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((term) => haystack.includes(term));
}

/** Splits a repo name around the first place the typed text matches it, for highlighting. */
function splitOnMatch(name: string, typed: string): [string, string, string] | null {
  const lower = name.toLowerCase();
  const query = typed.toLowerCase();
  for (const term of [query, ...query.split(/\s+/)]) {
    if (!term) continue;
    const at = lower.indexOf(term);
    if (at !== -1) return [name.slice(0, at), name.slice(at, at + term.length), name.slice(at + term.length)];
  }
  return null;
}

function getSuggestionItems({ enabled, suggest, typed, trusted, committed }: {
  enabled: boolean;
  suggest: SearchSuggestConfig | undefined;
  typed: string;
  trusted: boolean;
  committed: string;
}) {
  if (!enabled || !suggest || !typed) return [];
  if (trusted) return suggest.repos.slice(0, MAX_SUGGESTIONS);
  if (!committed) return [];
  return suggest.repos.filter((repo) => matchesQuery(repo, typed)).slice(0, MAX_SUGGESTIONS);
}

function SearchSuggestionItem({ repo, index, listId, typed, active, onChoose, onHover }: {
  repo: Repo;
  index: number;
  listId: string;
  typed: string;
  active: boolean;
  onChoose: (repo: Repo) => void;
  onHover: (index: number) => void;
}) {
  const parts = splitOnMatch(repo.fullName, typed);

  return (
    <li
      id={`${listId}-opt-${index}`}
      role="option"
      aria-selected={active}
      className={`search-suggest-item${active ? " active" : ""}`}
      // Keep focus in the input while clicking, so the panel doesn't close first.
      onMouseDown={(event) => event.preventDefault()}
      onMouseMove={() => onHover(index)}
      onClick={() => onChoose(repo)}
    >
      {repo.ownerAvatar ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={repo.ownerAvatar} alt="" className="search-suggest-avatar" loading="lazy" />
      ) : (
        <span className="search-suggest-avatar fallback">
          <FolderGit2 size={12} strokeWidth={1.75} aria-hidden="true" />
        </span>
      )}
      <span className="search-suggest-name" title={repo.fullName}>
        {parts ? (
          <>
            {parts[0]}
            <mark>{parts[1]}</mark>
            {parts[2]}
          </>
        ) : (
          repo.fullName
        )}
      </span>
      <span className="search-suggest-stars">
        <Star size={11} strokeWidth={2} aria-hidden="true" />
        {formatCount(repo.stars)}
      </span>
    </li>
  );
}

function SearchSuggestionPanel({ listId, items, typed, active, trusted, scopeLabel, onChoose, onHover }: {
  listId: string;
  items: Repo[];
  typed: string;
  active: number;
  trusted: boolean;
  scopeLabel: string | undefined;
  onChoose: (repo: Repo) => void;
  onHover: (index: number) => void;
}) {
  if (items.length > 0) {
    return (
      <ul id={listId} role="listbox" aria-label="Repository suggestions" className="search-suggest-list">
        {items.map((repo, index) => (
          <SearchSuggestionItem
            key={repo.id}
            repo={repo}
            index={index}
            listId={listId}
            typed={typed}
            active={index === active}
            onChoose={onChoose}
            onHover={onHover}
          />
        ))}
      </ul>
    );
  }

  if (trusted) {
    return (
      <div className="search-suggest-status" role="status">
        <SearchX size={14} strokeWidth={1.75} aria-hidden="true" />
        <span>
          No matches for &ldquo;{typed}&rdquo;
          {scopeLabel ? ` in ${scopeLabel}` : ""}
        </span>
      </div>
    );
  }

  return (
    <div className="search-suggest-status" role="status">
      <span className="search-suggest-spinner" aria-hidden="true" />
      <span>Searching…</span>
    </div>
  );
}

function searchViewState(value: string, suggest: SearchSuggestConfig | undefined, confirmed: boolean) {
  const typed = value.trim();
  const committed = (suggest?.committedQuery ?? "").trim();
  const enabled = Boolean(suggest) && !suggest?.disabled;
  const settled = typed === committed && !suggest?.loading;
  const trusted = settled && confirmed;
  const items = getSuggestionItems({ enabled, suggest, typed, trusted, committed });
  const itemsKey = items.map((repo) => repo.id).join(",");
  const showPanel = enabled && typed.length > 0;
  return { typed, committed, enabled, settled, trusted, items, itemsKey, showPanel };
}

function searchInputAccessibility({ enabled, showPanel, hasItems, listId, active }: {
  enabled: boolean;
  showPanel: boolean;
  hasItems: boolean;
  listId: string;
  active: number;
}) {
  return {
    role: enabled ? "combobox" : undefined,
    "aria-expanded": enabled ? showPanel && hasItems : undefined,
    "aria-controls": enabled && showPanel && hasItems ? listId : undefined,
    "aria-autocomplete": enabled ? ("list" as const) : undefined,
    "aria-activedescendant": showPanel && hasItems && active >= 0 ? `${listId}-opt-${active}` : undefined,
  };
}

function SearchInput({ value, onChange, onFocus, onBlur, onKeyDown, listId, enabled, showPanel, hasItems, active }: {
  value: string;
  onChange: (value: string) => void;
  onFocus: () => void;
  onBlur: () => void;
  onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => void;
  listId: string;
  enabled: boolean;
  showPanel: boolean;
  hasItems: boolean;
  active: number;
}) {
  const accessibility = searchInputAccessibility({ enabled, showPanel, hasItems, listId, active });
  return (
    <input
      type="text"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      onFocus={onFocus}
      onBlur={onBlur}
      onKeyDown={onKeyDown}
      placeholder="Search name, topic, description…"
      aria-label="Search repositories"
      autoComplete="off"
      className="search-input"
      {...accessibility}
    />
  );
}

function SearchSuggestionDropdown({ visible, listId, items, typed, active, trusted, scopeLabel, onChoose, onHover }: {
  visible: boolean;
  listId: string;
  items: Repo[];
  typed: string;
  active: number;
  trusted: boolean;
  scopeLabel: string | undefined;
  onChoose: (repo: Repo) => void;
  onHover: (index: number) => void;
}) {
  if (!visible) return null;
  return (
    <div className="search-suggest">
      <SearchSuggestionPanel
        listId={listId}
        items={items}
        typed={typed}
        active={active}
        trusted={trusted}
        scopeLabel={scopeLabel}
        onChoose={onChoose}
        onHover={onHover}
      />
    </div>
  );
}

export function SearchBar({ value, onChange, suggest }: SearchBarProps) {
  const listId = useId();
  const blurTimer = useRef<number | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [confirmed, setConfirmed] = useState(false);
  const view = searchViewState(value, suggest, confirmed);
  const { typed, enabled, settled, trusted, items, itemsKey } = view;
  const showPanel = view.showPanel && open;
  const hasItems = items.length > 0;
  const [seenKey, setSeenKey] = useState(itemsKey);
  if (seenKey !== itemsKey) {
    setSeenKey(itemsKey);
    setActive(-1);
  }
  useEffect(() => {
    const timer = window.setTimeout(() => setConfirmed(settled), settled ? SETTLE_MS : 0);
    return () => window.clearTimeout(timer);
  }, [settled]);
  useEffect(() => () => window.clearTimeout(blurTimer.current), []);

  const choose = useCallback((repo: Repo) => {
    suggest?.onSelect(repo);
    setOpen(false);
    setActive(-1);
  }, [suggest, setActive]);

  const handleKeyDown = useCallback((event: KeyboardEvent<HTMLInputElement>) => {
    if (!enabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      if (!typed) return;
      event.preventDefault();
      if (!showPanel) {
        setOpen(true);
        return;
      }
      if (!hasItems) return;
      const last = items.length - 1;
      setActive((index) => (event.key === "ArrowDown" ? (index >= last ? 0 : index + 1) : index <= 0 ? last : index - 1));
    } else if (event.key === "Enter") {
      if (!showPanel) return;
      if (active >= 0 && items[active]) {
        event.preventDefault();
        choose(items[active]);
      } else {
        setOpen(false);
      }
    } else if (event.key === "Escape" && showPanel) {
      event.preventDefault();
      setOpen(false);
      setActive(-1);
    }
  }, [enabled, typed, showPanel, hasItems, items, active, choose]);

  const handleChange = useCallback((nextValue: string) => {
    onChange(nextValue);
    setOpen(true);
    setActive(-1);
  }, [onChange, setActive]);
  const handleFocus = useCallback(() => {
    window.clearTimeout(blurTimer.current);
    setOpen(true);
  }, []);
  const handleBlur = useCallback(() => {
    // Small delay as a safety net so a click on a suggestion still lands.
    blurTimer.current = window.setTimeout(() => {
      setOpen(false);
      setActive(-1);
    }, 120);
  }, [setActive]);
  const handleSuggestionHover = useCallback((index: number) => {
    setActive((current) => (current === index ? current : index));
  }, []);

  return (
    <div className="search-wrap">
      <Search size={14} strokeWidth={2} className="search-icon" aria-hidden="true" />
      <SearchInput
        value={value}
        onChange={handleChange}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        listId={listId}
        enabled={enabled}
        showPanel={showPanel}
        hasItems={hasItems}
        active={active}
      />
      <SearchSuggestionDropdown
        visible={showPanel}
        listId={listId}
        items={items}
        typed={typed}
        active={active}
        trusted={trusted}
        scopeLabel={suggest?.scopeLabel}
        onChoose={choose}
        onHover={handleSuggestionHover}
      />
    </div>
  );
}