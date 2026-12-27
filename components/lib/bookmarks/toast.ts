import { TOAST_MS } from "./config";

/**
 * A tiny toast store (no library needed). `toast()` can be called from anywhere in the browser.
 *
 * Something has to draw the toasts. If a `<BookmarkToaster />` is mounted it does (it subscribes below).
 * If nothing is mounted, this file draws them itself, straight into <body>, so "Saved to bookmarks",
 * "Sign in to save" and "Couldn't save" are never invisible. Mount a toaster later and it takes over.
 */

export type ToastTone = "info" | "success" | "error";

export interface ToastAction {
  label: string;
  /** Run something (Undo, Retry). The toast closes afterwards. */
  onClick?: () => void;
  /** Or navigate somewhere (Sign in, View). */
  href?: string;
}

export interface ToastItem {
  id: number;
  tone: ToastTone;
  message: string;
  description?: string;
  action?: ToastAction;
  /** Milliseconds. The timer pauses while the toast is hovered or focused. */
  duration: number;
}

export interface ToastInput {
  tone?: ToastTone;
  message: string;
  description?: string;
  action?: ToastAction;
  duration?: number;
}

const MAX_VISIBLE = 3;
const EMPTY: readonly ToastItem[] = [];

let toasts: readonly ToastItem[] = EMPTY;
let nextId = 1;
const listeners = new Set<() => void>();

let toasterCount = 0;

/** True when a React toaster is mounted (it registers, or at least subscribes). */
function externalToasterMounted(): boolean {
  return toasterCount > 0 || listeners.size > 0;
}

function emit(): void {
  for (const listener of [...listeners]) listener();
  syncBuiltIn();
}

/** <BookmarkToaster /> calls this while it is mounted: the built-in toaster steps aside. */
export function registerToaster(): () => void {
  toasterCount++;
  syncBuiltIn();
  return () => {
    toasterCount--;
    syncBuiltIn();
  };
}

export function toast(input: ToastInput): number {
  const tone = input.tone ?? "info";
  const item: ToastItem = {
    id: nextId++,
    tone,
    message: input.message,
    description: input.description,
    action: input.action,
    duration: input.duration ?? (tone === "error" ? TOAST_MS.error : TOAST_MS.info),
  };
  // The same message again replaces the old copy instead of stacking up.
  toasts = [...toasts.filter((t) => !(t.message === item.message && t.tone === tone)), item].slice(-MAX_VISIBLE);
  emit();
  return item.id;
}

export function dismissToast(id: number): void {
  if (!toasts.some((t) => t.id === id)) return;
  toasts = toasts.filter((t) => t.id !== id);
  emit();
}

export function subscribeToasts(listener: () => void): () => void {
  listeners.add(listener);
  syncBuiltIn();
  return () => {
    listeners.delete(listener);
    syncBuiltIn();
  };
}

export const getToasts = (): readonly ToastItem[] => toasts;
export const getServerToasts = (): readonly ToastItem[] => EMPTY;

/** For tests. */
export function resetToastsForTests(): void {
  toasts = EMPTY;
  listeners.clear();
  toasterCount = 0;
  removeBuiltIn();
}

// ── Built-in toaster ─────────────────────────────────────────────────────────────────────────────
// Plain DOM, no React, so it works on every page without touching app/layout.tsx. Text is always set with
// textContent (never innerHTML) and links are limited to this site or https.
// Icons are from Lucide (ISC licence).

interface Live {
  el: HTMLElement;
  timer: ReturnType<typeof setTimeout> | null;
  /** Milliseconds of display time left. */
  left: number;
  /** When the running timer started. */
  since: number;
  /** Pointer or keyboard focus is on the toast: the timer is paused. */
  held: number;
}

const STYLE_ID = "oshunt-toast-style";
const ROOT_ID = "oshunt-toast-root";
const LEAVE_MS = 140;
const SAFE_HREF = /^(\/(?!\/)|https:\/\/)/;
const SVG_NS = "http://www.w3.org/2000/svg";

const CSS = `
#${ROOT_ID}{position:fixed;z-index:2147483000;left:0;right:0;bottom:0;display:flex;flex-direction:column;align-items:center;gap:8px;padding:0 16px calc(16px + env(safe-area-inset-bottom,0px));pointer-events:none}
@media (min-width:640px){#${ROOT_ID}{left:auto;right:0;align-items:flex-end;padding:0 20px 20px}}
.ostoast{pointer-events:auto;display:flex;align-items:center;gap:10px;box-sizing:border-box;width:min(100%,400px);padding:12px;border:1px solid rgba(255,255,255,.2);border-radius:6px;background:#131315;color:#f4f4f5;font-family:inherit;font-size:13px;font-weight:500;line-height:1.45;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:ostoast-in 180ms cubic-bezier(.23,1,.32,1)}
.ostoast[data-tone=error]{border-color:rgba(251,113,133,.55)}
.ostoast[data-leaving]{opacity:0;transform:translateY(4px);transition:opacity ${LEAVE_MS}ms ease,transform ${LEAVE_MS}ms ease}
.ostoast[data-desc]{align-items:flex-start}
.ostoast-icon{flex:none;width:18px;height:18px;color:#f4f4f5}
.ostoast[data-desc] .ostoast-icon{margin-top:1px}
.ostoast[data-tone=error] .ostoast-icon{color:#fb7185}
.ostoast-body{flex:1;min-width:0}
.ostoast-title{margin:0;font-weight:600;color:#fff;overflow-wrap:anywhere}
.ostoast-desc{margin:2px 0 0;font-weight:400;color:#a1a1aa;overflow-wrap:anywhere}
.ostoast-action{flex:none;display:inline-flex;align-items:center;justify-content:center;min-height:28px;padding:0 10px;border:1px solid rgba(255,255,255,.22);border-radius:6px;background:transparent;color:#fff;font-family:inherit;font-size:12px;font-weight:600;line-height:1;text-decoration:none;cursor:pointer;touch-action:manipulation;transition:transform 120ms cubic-bezier(.23,1,.32,1),background-color 120ms ease}
.ostoast-action:active,.ostoast-close:active{transform:scale(.97)}
.ostoast-close{flex:none;display:inline-flex;align-items:center;justify-content:center;width:28px;height:28px;margin:-4px -4px -4px 0;border:0;border-radius:6px;background:transparent;color:#a1a1aa;cursor:pointer;touch-action:manipulation;transition:transform 120ms cubic-bezier(.23,1,.32,1),color 120ms ease}
.ostoast-close svg{width:14px;height:14px}
@media (hover:hover) and (pointer:fine){.ostoast-action:hover{background:rgba(255,255,255,.08)}.ostoast-close:hover{color:#fff}}
.ostoast-action:focus-visible,.ostoast-close:focus-visible{outline:2px solid #fff;outline-offset:2px}
@keyframes ostoast-in{from{opacity:0;transform:translateY(8px)}to{opacity:1;transform:none}}
@media (prefers-reduced-motion:reduce){.ostoast{animation:none}.ostoast[data-leaving]{transition:none}}
`;

const ICON_PATHS: Record<ToastTone | "close", string[]> = {
  success: ["path:M20 6 9 17l-5-5"],
  error: ["circle:12,12,10", "path:M12 8v4", "path:M12 16h.01"],
  info: ["circle:12,12,10", "path:M12 16v-4", "path:M12 8h.01"],
  close: ["path:M18 6 6 18", "path:m6 6 12 12"],
};

const live = new Map<number, Live>();
let rootEl: HTMLElement | null = null;

function svg(kind: ToastTone | "close", className: string): SVGSVGElement {
  const el = document.createElementNS(SVG_NS, "svg");
  el.setAttribute("viewBox", "0 0 24 24");
  el.setAttribute("fill", "none");
  el.setAttribute("stroke", "currentColor");
  el.setAttribute("stroke-width", "2");
  el.setAttribute("stroke-linecap", "round");
  el.setAttribute("stroke-linejoin", "round");
  el.setAttribute("aria-hidden", "true");
  if (className) el.setAttribute("class", className);
  for (const part of ICON_PATHS[kind]) {
    const [type, value] = [part.slice(0, part.indexOf(":")), part.slice(part.indexOf(":") + 1)];
    if (type === "circle") {
      const [cx, cy, r] = value.split(",");
      const circle = document.createElementNS(SVG_NS, "circle");
      circle.setAttribute("cx", cx);
      circle.setAttribute("cy", cy);
      circle.setAttribute("r", r);
      el.appendChild(circle);
    } else {
      const path = document.createElementNS(SVG_NS, "path");
      path.setAttribute("d", value);
      el.appendChild(path);
    }
  }
  return el;
}

function ensureRoot(): HTMLElement {
  if (!document.getElementById(STYLE_ID)) {
    const style = document.createElement("style");
    style.id = STYLE_ID;
    style.textContent = CSS;
    document.head.appendChild(style);
  }
  if (rootEl && rootEl.isConnected) return rootEl;
  const existing = document.getElementById(ROOT_ID);
  if (existing) {
    rootEl = existing;
    return existing;
  }
  const root = document.createElement("div");
  root.id = ROOT_ID;
  root.setAttribute("role", "region");
  root.setAttribute("aria-label", "Notifications");
  document.body.appendChild(root);
  rootEl = root;
  return root;
}

function startTimer(id: number, entry: Live, durationFallback: number): void {
  if (entry.timer || entry.held > 0) return;
  const wait = entry.left > 0 ? entry.left : durationFallback;
  entry.since = Date.now();
  entry.timer = setTimeout(() => {
    entry.timer = null;
    dismissToast(id);
  }, wait);
}

function pauseTimer(entry: Live): void {
  if (!entry.timer) return;
  clearTimeout(entry.timer);
  entry.timer = null;
  entry.left = Math.max(400, entry.left - (Date.now() - entry.since));
}

function build(item: ToastItem): HTMLElement {
  const el = document.createElement("div");
  el.className = "ostoast";
  el.dataset.tone = item.tone;
  el.setAttribute("role", item.tone === "error" ? "alert" : "status");

  el.appendChild(svg(item.tone, "ostoast-icon"));

  const body = document.createElement("div");
  body.className = "ostoast-body";
  const title = document.createElement("p");
  title.className = "ostoast-title";
  title.textContent = item.message;
  body.appendChild(title);
  if (item.description) {
    el.setAttribute("data-desc", "");
    const desc = document.createElement("p");
    desc.className = "ostoast-desc";
    desc.textContent = item.description;
    body.appendChild(desc);
  }
  el.appendChild(body);

  const action = item.action;
  if (action) {
    if (action.href && SAFE_HREF.test(action.href)) {
      const link = document.createElement("a");
      link.className = "ostoast-action";
      link.href = action.href;
      link.textContent = action.label;
      link.addEventListener("click", () => dismissToast(item.id));
      el.appendChild(link);
    } else if (action.onClick) {
      const run = action.onClick;
      const button = document.createElement("button");
      button.type = "button";
      button.className = "ostoast-action";
      button.textContent = action.label;
      button.addEventListener("click", () => {
        try {
          run();
        } finally {
          dismissToast(item.id);
        }
      });
      el.appendChild(button);
    }
  }

  const close = document.createElement("button");
  close.type = "button";
  close.className = "ostoast-close";
  close.setAttribute("aria-label", "Dismiss notification");
  close.appendChild(svg("close", ""));
  close.addEventListener("click", () => dismissToast(item.id));
  el.appendChild(close);

  return el;
}

function openLive(host: HTMLElement, item: ToastItem): void {
  const el = build(item);
  const entry: Live = { el, timer: null, left: item.duration, since: 0, held: 0 };
  const hold = () => {
    entry.held++;
    pauseTimer(entry);
  };
  const release = () => {
    entry.held = Math.max(0, entry.held - 1);
    if (entry.held === 0) startTimer(item.id, entry, item.duration);
  };
  el.addEventListener("pointerenter", (event) => {
    if (event.pointerType === "mouse") hold();
  });
  el.addEventListener("pointerleave", (event) => {
    if (event.pointerType === "mouse") release();
  });
  el.addEventListener("focusin", hold);
  el.addEventListener("focusout", release);
  live.set(item.id, entry);
  host.appendChild(el);
  if (item.duration > 0) startTimer(item.id, entry, item.duration);
}

function closeLive(id: number): void {
  const entry = live.get(id);
  if (!entry) return;
  live.delete(id);
  if (entry.timer) clearTimeout(entry.timer);
  entry.el.setAttribute("data-leaving", "");
  setTimeout(() => entry.el.remove(), LEAVE_MS);
}

function removeBuiltIn(): void {
  if (typeof document === "undefined") return;
  for (const entry of live.values()) if (entry.timer) clearTimeout(entry.timer);
  live.clear();
  document.getElementById(ROOT_ID)?.remove();
  rootEl = null;
}

/** Bring what is on screen in line with the store. Does nothing while a React toaster is mounted. */
function syncBuiltIn(): void {
  if (typeof document === "undefined") return;
  if (externalToasterMounted()) {
    removeBuiltIn();
    return;
  }
  if (toasts.length === 0 && live.size === 0) return;

  const host = ensureRoot();
  for (const id of [...live.keys()]) {
    if (!toasts.some((t) => t.id === id)) closeLive(id);
  }
  for (const item of toasts) {
    if (!live.has(item.id)) openLive(host, item);
  }
}