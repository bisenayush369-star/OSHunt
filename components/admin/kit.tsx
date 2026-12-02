"use client";

import * as React from "react";
import { CircleAlert, Info, LoaderCircle, TriangleAlert, X, type LucideIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/admin/ui/alert";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/admin/ui/alert-dialog";
import { Avatar as UiAvatar, AvatarFallback, AvatarImage } from "@/components/admin/ui/avatar";
import { Badge } from "@/components/admin/ui/badge";
import { Button as UiButton } from "@/components/admin/ui/button";
import { Card, CardContent, CardHeader } from "@/components/admin/ui/card";
import { Input as UiInput } from "@/components/admin/ui/input";
import { Kbd as UiKbd } from "@/components/admin/ui/kbd";
import { Label } from "@/components/admin/ui/label";
import { Progress } from "@/components/admin/ui/progress";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/admin/ui/sheet";
import { Skeleton as UiSkeleton } from "@/components/admin/ui/skeleton";
import { ToggleGroup, ToggleGroupItem } from "@/components/admin/ui/toggle-group";
import { cx, initials } from "./format";

/**
 * The admin's domain layer on top of shadcn/ui (components/admin/ui, copies of the new-york-v4 source whose colour
 * classes read the scoped variables in app/admin/admin.css). It keeps the names the screens already use and adds the
 * admin's looks: tones, loading state, sizes. Nothing in here fetches data or knows about accounts or providers.
 */

/* ── Button ─────────────────────────────────────────────────────────────── */

export type ButtonVariant = "default" | "primary" | "ghost" | "danger" | "danger-solid";

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: ButtonVariant;
  size?: "md" | "sm" | "icon";
  /** Shows a spinner, sets aria-busy and ignores clicks. The label stays so the width does not jump. */
  loading?: boolean;
  /** Render the single child (a link) with the button's look instead of a <button>. */
  asChild?: boolean;
};

const BUTTON_LOOK: Record<ButtonVariant, { variant: "default" | "outline" | "ghost" | "destructive"; className: string }> = {
  default: { variant: "outline", className: "border-[color:var(--osa-line-strong)] bg-transparent text-[color:var(--osa-ink)] hover:bg-[color:var(--osa-raised)]" },
  primary: { variant: "default", className: "hover:bg-[color:#bcff6a]" },
  ghost: { variant: "ghost", className: "text-[color:var(--osa-ink-2)] hover:bg-[color:rgba(255,255,255,0.05)] hover:text-[color:var(--osa-ink)]" },
  danger: { variant: "outline", className: "border-[color:rgba(208,59,59,0.5)] bg-transparent text-[color:var(--osa-bad-text)] hover:bg-[color:rgba(208,59,59,0.12)]" },
  "danger-solid": { variant: "destructive", className: "bg-[color:var(--osa-bad)] text-white hover:bg-[color:#e04a4a]" },
};

const BUTTON_SIZE = {
  md: "h-10 rounded-xl px-4 [@media(pointer:coarse)]:min-h-11",
  sm: "h-8 rounded-[10px] px-3 text-[13px] [@media(pointer:coarse)]:min-h-10",
  icon: "size-10 rounded-xl p-0 [@media(pointer:coarse)]:size-11",
} as const;

export function Button({ variant = "default", size = "md", loading = false, asChild = false, className, children, disabled, type = "button", ...rest }: ButtonProps) {
  const look = BUTTON_LOOK[variant];
  return (
    <UiButton
      asChild={asChild}
      type={asChild ? undefined : type}
      variant={look.variant}
      aria-busy={loading || undefined}
      disabled={asChild ? undefined : disabled || loading}
      className={cx("gap-2 font-medium shadow-none", BUTTON_SIZE[size], look.className, className)}
      {...rest}
    >
      {asChild ? (
        children
      ) : (
        <>
          {loading ? <LoaderCircle className="animate-spin" aria-hidden /> : null}
          {children}
        </>
      )}
    </UiButton>
  );
}

/* ── Chip, count, status ────────────────────────────────────────────────── */

export type Tone = "neutral" | "lime" | "good" | "warn" | "serious" | "bad" | "mute";

/** Status is never colour alone: pass an icon and the chip always carries words. */
export function Chip({ tone = "neutral", icon: Icon, children, className, title }: { tone?: Tone; icon?: LucideIcon; children: React.ReactNode; className?: string; title?: string }) {
  return (
    <Badge
      variant="outline"
      title={title}
      className={cx(
        "osa-chip min-h-6 gap-1.5 border-[color:color-mix(in_srgb,var(--chip)_38%,transparent)] bg-[color:color-mix(in_srgb,var(--chip)_12%,transparent)] px-2 py-0.5 leading-[1.2] text-[color:var(--chip)]",
        tone !== "neutral" && `osa-chip--${tone}`,
        className,
      )}
    >
      {/* 12px: the shadcn Badge sizes a direct child icon itself and that rule outranks a size class. */}
      {Icon ? <Icon aria-hidden className="size-3" /> : null}
      {children}
    </Badge>
  );
}

/** Red number badge (menu items that need the owner). Includes a spoken label. */
export function Count({ n, label }: { n: number; label: string }) {
  if (n <= 0) return null;
  return (
    <span className="osa-count" role="img" aria-label={`${n} ${label}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

/* ── Segmented control (shadcn ToggleGroup, single choice) ──────────────── */

export type SegmentOption<T extends string> = { value: T; label: React.ReactNode; title?: string; disabled?: boolean };

/**
 * One choice out of a few. "range" is the big switch under a page title (the selected option is filled lime);
 * "quiet" is for the secondary switches (one surface step, the label stays white).
 */
export function Segmented<T extends string>({ value, onChange, options, label, mono = false, variant = "quiet", className }: { value: T; onChange: (value: T) => void; options: readonly SegmentOption<T>[]; label: string; mono?: boolean; variant?: "range" | "quiet"; className?: string }) {
  const range = variant === "range";
  return (
    <ToggleGroup
      type="single"
      value={value}
      // Pressing the selected option would clear a single-choice group; the screens always need one value.
      onValueChange={(next) => {
        if (next) onChange(next as T);
      }}
      aria-label={label}
      spacing={0.5}
      className={cx("max-w-full rounded-xl border border-[color:var(--osa-line)] bg-[color:rgba(255,255,255,0.035)] p-[3px] shadow-none", range && "osa-range", className)}
    >
      {options.map((o) => (
        <ToggleGroupItem
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          title={o.title}
          className={cx(
            "h-8 min-w-10 rounded-[9px] px-3 text-[13px] font-medium text-[color:var(--osa-ink-2)] shadow-none hover:bg-transparent hover:text-[color:var(--osa-ink)] [@media(pointer:coarse)]:h-10 [@media(pointer:coarse)]:min-w-11",
            "data-[state=on]:bg-[color:rgba(255,255,255,0.1)] data-[state=on]:text-[color:var(--osa-ink)] data-[state=on]:shadow-[inset_0_0_0_1px_var(--osa-line-strong)]",
            range && "h-[38px] min-w-[52px] px-[13px] text-sm data-[state=on]:bg-[color:var(--osa-lime)] data-[state=on]:text-[color:var(--osa-lime-ink)] data-[state=on]:shadow-none data-[state=on]:font-semibold",
            mono && "font-mono text-xs tracking-[0.02em]",
          )}
        >
          {o.label}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

/* ── Meter (shadcn Progress) ────────────────────────────────────────────── */

/**
 * used / max as a bar. Neutral while it is fine, amber from `warnAt` percent, red at 100% (it stays full). The fill is as wide
 * as the track and is moved with a transform, so the bar animates without animating a width.
 */
export function Meter({ value, max, label, warnAt = 80, className }: { value: number; max: number; label: string; warnAt?: number; className?: string }) {
  const pct = max > 0 ? (value / max) * 100 : 0;
  const tone = pct >= 100 ? "bad" : pct >= warnAt ? "warn" : null;
  const shown = Math.min(100, Math.max(pct > 0 ? 2 : 0, pct));
  return (
    <Progress
      value={shown}
      aria-label={label}
      aria-valuetext={`${Math.round(pct)}% used`}
      className={cx(
        "h-2 border border-[color:var(--osa-line)] bg-[color:var(--osa-raised)] [&>[data-slot=progress-indicator]]:bg-[color:var(--fill)] [&>[data-slot=progress-indicator]]:duration-300",
        tone === "bad" ? "[--fill:var(--osa-bad)]" : tone === "warn" ? "[--fill:var(--osa-warn)]" : "[--fill:var(--osa-ink-3)]",
        className,
      )}
    />
  );
}

/* ── Skeleton, spinner, empty, notice ───────────────────────────────────── */

export function Skeleton({ w, h = 14, className, radius }: { w?: number | string; h?: number | string; className?: string; radius?: number }) {
  return <UiSkeleton aria-hidden className={cx("bg-[color:var(--osa-raised)]", className)} style={{ width: w ?? "100%", height: h, borderRadius: radius }} />;
}

export function Spinner({ className }: { className?: string }) {
  return <LoaderCircle className={cx("animate-spin", className)} aria-hidden />;
}

export function EmptyState({ icon: Icon, title, children, action, className }: { icon?: LucideIcon; title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  return (
    <div className={cx("flex flex-col items-center gap-3 px-6 py-12 text-center", className)}>
      {Icon ? <Icon className="size-6 osa-faint" aria-hidden /> : null}
      <p className="text-[15px] font-medium">{title}</p>
      {children ? <p className="osa-muted max-w-[46ch] text-[13px]">{children}</p> : null}
      {action}
    </div>
  );
}

const NOTICE_ICON: Record<"bad" | "warn" | "info", LucideIcon> = { bad: CircleAlert, warn: TriangleAlert, info: Info };

/** shadcn Alert with a tone: the border and wash come from one variable, the icon always sits next to words. */
export function Notice({ tone = "info", title, children, action, className }: { tone?: "bad" | "warn" | "info"; title: string; children?: React.ReactNode; action?: React.ReactNode; className?: string }) {
  const Icon = NOTICE_ICON[tone];
  return (
    <Alert
      role={tone === "bad" ? "alert" : "status"}
      className={cx(
        `osa-notice osa-notice--${tone}`,
        "rounded-2xl border-[color:color-mix(in_srgb,var(--tone)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--tone)_9%,var(--osa-panel))] px-4 py-3 text-[color:var(--osa-ink)] has-[>svg]:grid-cols-[16px_minmax(0,1fr)] sm:has-[>svg]:grid-cols-[16px_minmax(0,1fr)_auto] [&>svg]:text-[color:var(--tone)]",
        className,
      )}
    >
      <Icon aria-hidden />
      <AlertTitle className="line-clamp-none">{title}</AlertTitle>
      {children ? <AlertDescription className="text-[13px] text-[color:var(--osa-ink-2)]">{children}</AlertDescription> : null}
      {/* Phones: the button sits under the words (the words need the width). From sm up it sits beside them. */}
      {action ? <div className="col-start-2 pt-2 sm:col-start-3 sm:row-span-2 sm:row-start-1 sm:self-center sm:pl-3 sm:pt-0">{action}</div> : null}
    </Alert>
  );
}

/* ── Panel (shadcn Card) ────────────────────────────────────────────────── */

/** The card surface as plain classes, for the few clickable cards that must be a <button> (the stat tiles). */
export const PANEL_SURFACE = "min-w-0 rounded-3xl border border-[color:var(--osa-line)] bg-[color:var(--osa-panel)] text-[color:var(--osa-ink)]";

export function Panel({ className, children, ...rest }: React.ComponentProps<"div">) {
  const named = rest["aria-labelledby"] || rest["aria-label"];
  return (
    <Card role={named ? "region" : undefined} className={cx(PANEL_SURFACE, "gap-0 py-0 shadow-none", className)} {...rest}>
      {children}
    </Card>
  );
}

/** Card header: title and a one-line hint on the left, actions on the right. */
export function PanelHead({ title, hint, actions, id, className }: { title: React.ReactNode; hint?: React.ReactNode; actions?: React.ReactNode; id?: string; className?: string }) {
  return (
    <CardHeader className={cx("flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 px-5 pb-0 pt-5 sm:px-6", className)}>
      <div className="min-w-0">
        <h2 id={id} className="osa-card-title">
          {title}
        </h2>
        {hint ? <p className="osa-card-note">{hint}</p> : null}
      </div>
      {actions ? <div className="flex flex-wrap items-center gap-2">{actions}</div> : null}
    </CardHeader>
  );
}

export function PanelBody({ className, children }: { className?: string; children: React.ReactNode }) {
  return <CardContent className={cx("flex min-w-0 flex-1 flex-col px-5 pb-5 pt-3 sm:px-6 sm:pb-6", className)}>{children}</CardContent>;
}

export function Kbd({ children }: { children: React.ReactNode }) {
  return <UiKbd className="h-6 min-w-6 rounded-md border border-[color:var(--osa-line-strong)] bg-[color:var(--osa-page)] px-1.5 font-mono text-xs font-normal text-[color:var(--osa-ink-2)]">{children}</UiKbd>;
}

/* ── Field ──────────────────────────────────────────────────────────────── */

export function Input({ className, ...rest }: React.ComponentProps<"input">) {
  return (
    <UiInput
      className={cx(
        // 16px on a phone stops iOS zooming into the field.
        "h-10 rounded-xl border-[color:var(--osa-line-strong)] bg-[color:var(--osa-page)] px-3 text-base text-[color:var(--osa-ink)] shadow-none placeholder:text-[color:var(--osa-ink-3)] hover:border-[color:rgba(255,255,255,0.24)] md:text-sm [@media(pointer:coarse)]:min-h-11",
        className,
      )}
      {...rest}
    />
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: (props: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode }) {
  const id = React.useId();
  const noteId = `${id}-note`;
  const note = error || hint;
  return (
    <div>
      <Label htmlFor={id} className="mb-2 block text-[13px] font-normal text-[color:var(--osa-ink-2)]">
        {label}
      </Label>
      {children({ id, "aria-describedby": note ? noteId : undefined, "aria-invalid": error ? true : undefined })}
      {note ? (
        <p id={noteId} className={cx("mt-2 text-[12px]", error ? "text-[color:var(--osa-bad-text)]" : "osa-faint")}>
          {note}
        </p>
      ) : null}
    </div>
  );
}

/* ── Avatar ─────────────────────────────────────────────────────────────── */

export function Avatar({ name, src, size = 32 }: { name: string; src?: string | null; size?: number }) {
  return (
    <UiAvatar aria-hidden="true" className="flex-none border border-[color:var(--osa-line-strong)] bg-[color:var(--osa-raised)]" style={{ width: size, height: size }}>
      {src ? <AvatarImage src={src} alt="" referrerPolicy="no-referrer" /> : null}
      <AvatarFallback delayMs={src ? 400 : 0} className="bg-transparent font-mono font-medium text-[color:var(--osa-ink-2)]" style={{ fontSize: Math.max(10, Math.round(size * 0.36)) }}>
        {initials(name)}
      </AvatarFallback>
    </UiAvatar>
  );
}

/* ── Focus: give it back when a dialog closes ──────────────────────────── */

/**
 * Radix returns focus to a dialog's Trigger. These dialogs open from state (a table row, the command menu), so
 * there is no Trigger and focus would fall to <body>. This remembers what had focus when the dialog opened and
 * puts it back on close. If that element is gone, focus goes to <main id="main"> so keyboard users carry on from
 * the content. If another dialog took over meanwhile (a command opened an account sheet) it leaves focus alone.
 */
export function useRestoreFocus() {
  const opener = React.useRef<HTMLElement | null>(null);
  return {
    onOpenAutoFocus: () => {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    },
    onCloseAutoFocus: (event: Event) => {
      event.preventDefault();
      const el = opener.current && opener.current.isConnected && opener.current !== document.body ? opener.current : null;
      const others = document.querySelectorAll('[role="dialog"][data-state="open"], [role="alertdialog"][data-state="open"]');
      if (Array.from(others).some((dialog) => !(el && dialog.contains(el)))) return;
      (el ?? document.getElementById("main"))?.focus();
    },
  };
}

/* ── Drawer (shadcn Sheet): right side panel on wide screens, bottom sheet on phones ───── */

export function Drawer({ open, onOpenChange, side, title, description, children }: { open: boolean; onOpenChange: (open: boolean) => void; side: "right" | "bottom"; title: string; description: string; children: React.ReactNode }) {
  const focus = useRestoreFocus();
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={side}
        showCloseButton={false}
        data-osa-portal
        className={cx(
          "gap-0 border-[color:var(--osa-line-strong)] bg-[color:var(--osa-popover)] p-0 text-[color:var(--osa-ink)] shadow-none data-[state=closed]:duration-200 data-[state=open]:duration-300",
          side === "right" ? "w-full sm:max-w-[480px]" : "max-h-[min(88dvh,calc(100dvh-24px))] rounded-t-2xl pb-[env(safe-area-inset-bottom)]",
        )}
        {...focus}
      >
        <SheetHeader className="sr-only p-0">
          <SheetTitle>{title}</SheetTitle>
          <SheetDescription>{description}</SheetDescription>
        </SheetHeader>
        {children}
      </SheetContent>
    </Sheet>
  );
}

export function DrawerClose({ label = "Close" }: { label?: string }) {
  return (
    <SheetClose asChild>
      <Button variant="ghost" size="icon" aria-label={label}>
        <X />
      </Button>
    </SheetClose>
  );
}

/* ── Confirm dialog (shadcn AlertDialog; destructive actions always ask) ── */

export function Confirm({ open, onOpenChange, title, description, confirmLabel, cancelLabel = "Cancel", tone = "danger", busy = false, onConfirm, children }: { open: boolean; onOpenChange: (open: boolean) => void; title: string; description: string; confirmLabel: string; cancelLabel?: string; tone?: "danger" | "primary"; busy?: boolean; onConfirm: () => void; children?: React.ReactNode }) {
  const focus = useRestoreFocus();
  return (
    <AlertDialog open={open} onOpenChange={(next) => (busy ? undefined : onOpenChange(next))}>
      <AlertDialogContent data-osa-portal className="max-w-[min(440px,calc(100vw-32px))] gap-0 rounded-2xl border-[color:var(--osa-line-strong)] bg-[color:var(--osa-popover)] p-5 text-[color:var(--osa-ink)] shadow-none" {...focus}>
        <AlertDialogHeader className="place-items-start gap-0 text-left">
          <AlertDialogTitle className="text-base leading-snug">{title}</AlertDialogTitle>
          <AlertDialogDescription className="osa-muted mt-2 text-sm">{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children ? <div className="mt-4">{children}</div> : null}
        <AlertDialogFooter className="mt-5 flex-row flex-wrap justify-end gap-2">
          <AlertDialogCancel asChild>
            <Button disabled={busy}>{cancelLabel}</Button>
          </AlertDialogCancel>
          <Button variant={tone === "danger" ? "danger-solid" : "primary"} loading={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

/** Words for screen readers only. */
export function SrOnly({ children }: { children: React.ReactNode }) {
  return <span className="sr-only">{children}</span>;
}
