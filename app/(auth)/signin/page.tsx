"use client"

import { Suspense, useEffect, useRef, useState, type FormEvent } from "react"
import Link from "next/link"
import { getCsrfToken, signIn, useSession } from "next-auth/react"
import { useRouter, useSearchParams } from "next/navigation"
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m, type Variants } from "framer-motion"
import { Check, Crosshair, Eye, EyeOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { AuthAlert } from "@/components/auth/auth-alert"
import { AuthProviderButtons } from "@/components/auth/provider-buttons"
import { cn } from "@/components/lib/utils"
import { PASSWORD_MAX, PASSWORD_RULES as RULES, passwordProblem } from "@/components/lib/password-policy"
import "@/components/site/site.css"
import { BrandLockup } from "@/components/site/mark"

// Layout reference: framer.com/login. One small centered column (288px), logo above, flat dark background.
// Palette: accent #a8ff3e · bg #090909 · field #1a1a1a · border #262626 · text #ededed · label #a3a3a3 · muted #8a8a8a

// Set to false for OAuth-only signup (no email/password).
const PASSWORD_SIGNUP = true
// Expected: POST { name, email, password } -> 2xx on success, 409 if the email already exists. Change to match your API.
const REGISTER_ENDPOINT = "/api/register"
// POST { firstName, lastName, newsletter, useCase }. The server takes the email from the signed-in session, never from this body.
const ONBOARDING_ENDPOINT = "/api/onboarding"
// How long a Google/GitHub button plays its animation after a click, before the new tab opens (2-3 seconds).
const HOLD_MS = 2500

const USE_CASES = ["Personal projects", "School / education", "Business", "Agency or freelance work", "Other"] as const
type UseCase = (typeof USE_CASES)[number]

const ERROR_MESSAGES: Record<string, string> = {
  Configuration: "Sign-up is unavailable right now. Please try again in a few minutes.",
  OAuthAccountNotLinked: "That email is linked to a different sign-in method. Use the one you signed up with.",
  AccessDenied: "Access was denied. Try again.",
  OAuthSignin: "We couldn't start sign-up. Try again.",
  OAuthCallback: "We couldn't complete sign-up. Try again.",
  Default: "Something went wrong creating your account. Try again.",
}

// A plain ERROR_MESSAGES[code] answers ?error=constructor or ?error=__proto__ with a built-in object, and rendering that
// crashes the page. Only the keys above count.
const messageFor = (code: string | null | undefined) =>
  code && Object.prototype.hasOwnProperty.call(ERROR_MESSAGES, code) ? ERROR_MESSAGES[code] : ERROR_MESSAGES.Default

const PROVIDERS = [
  { id: "github", label: "GitHub", icon: "/github.svg" },
  { id: "google", label: "Google", icon: "/google.svg" },
] as const

type ProviderId = (typeof PROVIDERS)[number]["id"]
type Busy = ProviderId | "credentials" | "onboarding" | null

// The rules live in components/lib/password-policy.ts, so the server enforces the same ones this form shows.
const STRENGTH = ["", "bg-red-400", "bg-amber-400", "bg-lime-300", "bg-[#a8ff3e]"]
const STRENGTH_LABEL = ["", "Weak", "Fair", "Good", "Strong"]

const AUTH_PATHS = ["/login", "/signin", "/signup", "/api/auth/signin"]

function readQueryParam(params: URLSearchParams, key: string): string | null {
  for (const [paramKey, value] of params.entries()) {
    if (paramKey === key) return value
  }
  return null
}

function safeCallbackUrl(raw: string | null, depth = 0): string {
  if (!raw || depth > 3) return "/"
  let url = raw
  try {
    url = decodeURIComponent(raw)
  } catch {
    /* keep raw */
  }
  // Same-site paths only. Browsers delete tabs and line breaks inside a URL, so "/<tab>/evil.com" becomes "//evil.com", and a
  // backslash counts as a slash: refuse control characters and backslashes outright, then confirm by parsing.
  if (!url.startsWith("/") || url.startsWith("//") || /[\u0000-\u001f\u007f\\]/.test(url)) return "/"
  try {
    if (new URL(url, "http://localhost").origin !== "http://localhost") return "/"
  } catch {
    return "/"
  }
  try {
    const parsed = new URL(url, "http://localhost")
    const nested = readQueryParam(parsed.searchParams, "callbackUrl")
    if (AUTH_PATHS.includes(parsed.pathname) || (nested && parsed.pathname === "/")) {
      return nested ? safeCallbackUrl(nested, depth + 1) : "/"
    }
  } catch {
    /* malformed: fall through */
  }
  return url
}

// The login and sign-up pages link to each other, so the page the visitor was heading for travels with them.
const withCallbackUrl = (path: string, destination: string) =>
  destination === "/" ? path : `${path}?callbackUrl=${encodeURIComponent(destination)}`

// The account exists but the automatic sign-in did not go through: the login page says so (?created=1) and keeps the destination.
const loginAfterSignup = (destination: string) =>
  `/login?created=1${destination === "/" ? "" : `&callbackUrl=${encodeURIComponent(destination)}`}`

// Where an OAuth sign-up comes back to (in the new tab): THIS page, on the use-case step, so it works whatever the route
// is called (/signin, /signup, ...). It used to be a fixed "/signup?step=2", which is a 404 when the page lives elsewhere.
// The page they were heading for rides along as ?callbackUrl= and is where "Start hunting" sends them ("/" when they
// came straight to sign up). Only called from click handlers, so it always runs in the browser.
const oauthReturnUrl = (destination: string) => {
  const here = window.location.pathname
  return destination === "/" ? `${here}?step=2` : `${here}?step=2&callbackUrl=${encodeURIComponent(destination)}`
}

// Google/GitHub sign-up opens in a new tab. next-auth starts an OAuth sign-in with a form POST of { csrfToken, callbackUrl }
// to /api/auth/signin/<provider> (its own sign-in page does exactly this). We open an empty tab first and post that form
// into it, so we find out whether the browser allowed the tab: this returns false when it was blocked (the click happened
// HOLD_MS ago, and some browsers only allow a new tab right after the click), and the caller then carries on in this tab.
// The new tab carries on to `returnTo` once the provider sends the visitor back.
function openProviderInNewTab(provider: ProviderId, csrfToken: string, returnTo: string) {
  let tab: Window | null = null
  try {
    const name = `oshunt-auth-${provider}-${Date.now()}`
    tab = window.open("", name)
    if (!tab) return false
    const form = document.createElement("form")
    form.method = "POST"
    form.action = `/api/auth/signin/${provider}`
    form.target = name
    form.style.display = "none"
    for (const [field, value] of Object.entries({ csrfToken, callbackUrl: returnTo })) {
      const input = document.createElement("input")
      input.type = "hidden"
      input.name = field
      input.value = value
      form.append(input)
    }
    document.body.append(form)
    form.submit()
    // The tab has been targeted: cut its link back to this page (what rel="noopener" does for a link).
    try {
      tab.opener = null
    } catch {
      /* ignore */
    }
    // Keep the form in the page until the browser has taken the submission, then tidy up.
    window.setTimeout(() => form.remove(), 1000)
    return true
  } catch {
    try {
      tab?.close()
    } catch {
      /* ignore */
    }
    return false
  }
}

/* ---------------------------------- styles ---------------------------------- */

// Controls are 38px for mouse/trackpad and 44px on touch screens (comfortable tap target).
// The `!` makes the touch sizes win over whatever defaults the shadcn components ship with.
const control = "h-[38px] w-full rounded-[10px] [@media(pointer:coarse)]:!h-11"

const labelClass = "text-[13px] font-medium leading-none text-[#a3a3a3]"
const linkClass =
  "rounded-sm text-[#a8ff3e] underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a8ff3e]/50"
const legalLinkClass = "text-[#b3b3b3] underline underline-offset-2 transition-colors hover:text-white"

// 16px on touch keeps iOS Safari from zooming into the field on focus.
const inputClass = cn(
  control,
  "auth-field border-[#262626] bg-[#1a1a1a] px-3.5 text-[14px] text-[#ededed] shadow-none transition-[border-color,box-shadow] duration-150",
  "placeholder:text-[#858585] hover:border-[#333333] dark:bg-[#1a1a1a]",
  "focus-visible:border-[#a8ff3e]/55 focus-visible:ring-[3px] focus-visible:ring-[#a8ff3e]/15",
  "disabled:cursor-not-allowed disabled:opacity-60 [@media(pointer:coarse)]:!text-base"
)

const buttonBase = cn(
  control,
  "cursor-pointer gap-2 border px-4 text-[14px] font-medium shadow-none transition-[background-color,border-color,transform] duration-150",
  "active:scale-[0.985] focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090909]",
  "disabled:cursor-not-allowed disabled:opacity-50"
)
// White = the main action (like framer's "Continue with Google"). Dark = everything else.
const whiteButton = cn(
  buttonBase,
  "border-transparent bg-white text-[#090909] hover:bg-[#e6e6e6] focus-visible:border-transparent focus-visible:ring-white/60"
)
const darkButton = cn(
  buttonBase,
  "border-[#2a2a2a] bg-[#1a1a1a] text-[#ededed] hover:border-[#363636] hover:bg-[#222222] hover:text-white focus-visible:border-[#2a2a2a] focus-visible:ring-[#a8ff3e]/50"
)

const checkboxClass =
  "mt-px size-4 shrink-0 cursor-pointer rounded-[4px] border-[#3a3a3a] bg-[#1a1a1a] shadow-none transition-colors dark:bg-[#1a1a1a] focus-visible:border-[#a8ff3e] focus-visible:ring-[3px] focus-visible:ring-[#a8ff3e]/25 data-[state=checked]:border-[#a8ff3e] data-[state=checked]:bg-[#a8ff3e] data-[state=checked]:text-[#0a0a0a] dark:data-[state=checked]:bg-[#a8ff3e]"

// The page's only entrance motion: the blocks rise in one after another (and cross-fade between steps).
// <MotionConfig reducedMotion="user"> (see SignupPage) drops the slide for reduced-motion users and keeps a plain fade.
const group: Variants = {
  enter: {},
  center: { transition: { staggerChildren: 0.05, delayChildren: 0.05 } },
  exit: {},
}
const rise: Variants = {
  enter: { opacity: 0, y: 8 },
  center: { opacity: 1, y: 0, transition: { duration: 0.4, ease: [0.16, 1, 0.3, 1] } },
  exit: { opacity: 0, transition: { duration: 0.12 } },
}

const pageCss = `
  @keyframes logo-ping-scale {
    from { transform: scale(0.14); }
    to { transform: scale(1); }
  }
  @keyframes logo-ping-fade {
    0% { opacity: 0; }
    10% { opacity: 0.6; }
    100% { opacity: 0; }
  }
  .auth-field:-webkit-autofill,
  .auth-field:-webkit-autofill:hover,
  .auth-field:-webkit-autofill:focus {
    -webkit-text-fill-color: #ededed;
    caret-color: #ededed;
    transition: background-color 600000s 0s, color 600000s 0s;
  }
`

/* -------------------------------- components -------------------------------- */

// One lime ring "locks on" from the logo when the page opens, then the background stays plain.
const BrandMark = ({ className }: { className?: string }) => (
  <Link
    href="/"
    aria-label="OSHunt home"
    className={cn(
      "relative mx-auto flex h-10 w-fit items-center justify-center rounded-sm px-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#a8ff3e]/50 focus-visible:ring-offset-2 focus-visible:ring-offset-[#090909]",
      className
    )}
  >
    <span aria-hidden className="pointer-events-none absolute left-1/2 top-1/2 -z-10 size-[300px] -translate-x-1/2 -translate-y-1/2">
      <span className="block size-full motion-safe:animate-[logo-ping-scale_1.8s_cubic-bezier(0.16,1,0.3,1)_0.4s_1_both]">
        <span className="block size-full rounded-full border border-[#a8ff3e]/50 opacity-0 motion-safe:animate-[logo-ping-fade_1.8s_linear_0.4s_1_both]" />
      </span>
    </span>
    <BrandLockup />
  </Link>
)

// The reticle is OSHunt's loading indicator everywhere: it "locks on" (spins) while a request is in flight.
const Reticle = ({ spinning, className }: { spinning: boolean; className?: string }) => (
  <Crosshair aria-hidden className={cn("size-4", spinning && "motion-safe:animate-spin", className)} />
)

const Heading = ({ title, subtitle }: { title: string; subtitle: string }) => (
  <h1 className="text-center text-[24px] font-semibold leading-[30px] tracking-[-0.02em] text-white [text-wrap:balance]">
    {title}
    <span className="block text-[#8a8a8a]">{subtitle}</span>
  </h1>
)

const Stepper = ({ step }: { step: 1 | 2 }) => (
  <div aria-hidden className="mx-auto mb-7 flex w-fit items-center">
    {[1, 2].map((s, i) => (
      <div key={s} className="flex items-center">
        <span
          className={cn(
            "flex size-6 items-center justify-center rounded-full text-[11px] font-semibold transition-colors duration-300",
            step >= s ? "bg-[#a8ff3e] text-[#0a0a0a]" : "border border-[#2a2a2a] bg-[#1a1a1a] text-[#8a8a8a]"
          )}
        >
          {step > s ? <Check className="size-3" strokeWidth={3} /> : s}
        </span>
        {i === 0 && (
          <span className="relative h-px w-10 overflow-hidden bg-[#262626]">
            <span
              className={cn(
                "absolute inset-0 origin-left bg-[#a8ff3e] transition-transform duration-500 ease-out",
                step === 2 ? "scale-x-100" : "scale-x-0"
              )}
            />
          </span>
        )}
      </div>
    ))}
  </div>
)

function PasswordStrength({ password, score, results }: { password: string; score: number; results: Array<{ id: string; label: string; ok: boolean }> }) {
  if (!password) return null

  return (
    <AnimatePresence initial={false}>
      <m.div
        key="rules"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -4 }}
        transition={{ duration: 0.2 }}
        className="overflow-hidden"
      >
        <div aria-hidden className="mt-1.5 flex gap-1.5">
          {RULES.map((r, i) => (
            <span
              key={r.id}
              className={cn("h-1 flex-1 rounded-full transition-colors duration-300", i < score ? STRENGTH[score] : "bg-[#262626]")}
            />
          ))}
        </div>
        <p className="sr-only" aria-live="polite">
          Password strength: {STRENGTH_LABEL[score] || "Too short"}
        </p>
        <ul className="mt-2.5 grid grid-cols-2 gap-x-3 gap-y-1.5">
          {results.map((r) => (
            <li
              key={r.id}
              className={cn("flex items-center gap-2 text-[12px] transition-colors", r.ok ? "text-[#d4f5a3]" : "text-[#8a8a8a]")}
            >
              {r.ok ? (
                <Check className="size-3.5 shrink-0 text-[#a8ff3e]" strokeWidth={3} />
              ) : (
                <span className="grid size-3.5 shrink-0 place-items-center">
                  <span className="size-1 rounded-full bg-[#4a4a4a]" />
                </span>
              )}
              {r.label}
              <span className="sr-only">{r.ok ? "(met)" : "(not met)"}</span>
            </li>
          ))}
        </ul>
      </m.div>
    </AnimatePresence>
  )
}

function StepOneForm({
  busy,
  opened,
  password,
  showPassword,
  agreed,
  onOAuth,
  onSubmit,
  onPasswordChange,
  onTogglePassword,
  onAgree,
  error,
  callbackUrl,
  score,
  results,
}: {
  busy: Busy
  opened: ProviderId | null
  password: string
  showPassword: boolean
  agreed: boolean
  onOAuth: (provider: ProviderId) => void
  onSubmit: (e: FormEvent<HTMLFormElement>) => void
  onPasswordChange: (value: string) => void
  onTogglePassword: () => void
  onAgree: (checked: boolean) => void
  error: string | null
  callbackUrl: string
  score: number
  results: Array<{ id: string; label: string; ok: boolean }>
}) {
  return (
    <m.div key="step-1" variants={group} initial="enter" animate="center" exit="exit" className="flex flex-col">
      <m.div variants={rise}>
        <Heading title="Create your account" subtitle="Find issues that fit." />
      </m.div>

      <AuthAlert error={error} />

      <AuthProviderButtons busy={busy} opened={opened} onOAuth={onOAuth} whiteButton={whiteButton} darkButton={darkButton} />

      {PASSWORD_SIGNUP && (
        <>
          <m.div variants={rise} aria-hidden className="my-4 flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.08em] text-[#8a8a8a]">
            <span className="h-px flex-1 bg-[#222222]" />
            or
            <span className="h-px flex-1 bg-[#222222]" />
          </m.div>

          <m.form variants={rise} onSubmit={onSubmit} className="flex flex-col gap-3">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="name" className={labelClass}>Full name</Label>
              <Input id="name" name="name" placeholder="Jane Doe" autoComplete="name" autoCapitalize="words" maxLength={80} required disabled={busy !== null} aria-describedby={error ? "auth-error" : undefined} className={inputClass} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="email" className={labelClass}>Email address</Label>
              <Input id="email" name="email" type="email" placeholder="you@example.com" autoComplete="email" autoCapitalize="none" spellCheck={false} maxLength={254} required disabled={busy !== null} aria-describedby={error ? "auth-error" : undefined} className={inputClass} />
            </div>

            <div className="flex flex-col gap-1.5">
              <Label htmlFor="password" className={labelClass}>Password</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  maxLength={PASSWORD_MAX}
                  aria-describedby={error ? "password-rules auth-error" : "password-rules"}
                  placeholder="Create a strong password"
                  required
                  value={password}
                  onChange={(e) => onPasswordChange(e.target.value)}
                  disabled={busy !== null}
                  className={cn(inputClass, "pr-10 [@media(pointer:coarse)]:pr-11")}
                />
                <button type="button" onClick={onTogglePassword} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} className="absolute inset-y-0 right-0 flex w-10 cursor-pointer items-center justify-center rounded-r-[10px] text-[#8a8a8a] transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#a8ff3e]/50 [@media(pointer:coarse)]:w-11">
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>

              <div id="password-rules">
                <PasswordStrength password={password} score={score} results={results} />
              </div>
            </div>

            <div className="flex items-start gap-2.5 py-0.5">
              <Checkbox id="terms" checked={agreed} onCheckedChange={(v) => onAgree(v === true)} disabled={busy !== null} className={checkboxClass} />
              <Label htmlFor="terms" className="block cursor-pointer text-[13px] font-normal leading-snug text-[#a3a3a3]">
                I agree to the <Link href="/terms" className={legalLinkClass}>Terms</Link> and <Link href="/privacy" className={legalLinkClass}>Privacy Policy</Link>
              </Label>
            </div>

            <Button type="submit" disabled={!agreed || busy !== null} aria-busy={busy === "credentials"} className={cn(darkButton, busy === "credentials" && "disabled:opacity-100")}>
              <Reticle spinning={busy === "credentials"} className="text-[#a8ff3e]" />
              {busy === "credentials" ? "Creating account..." : "Create account"}
            </Button>
          </m.form>
        </>
      )}

      <m.p variants={rise} className="mt-6 text-center text-[13px] text-[#8a8a8a]">
        Already have an account? <Link href={withCallbackUrl("/login", callbackUrl)} target="_blank" rel="noopener noreferrer" className={cn(linkClass, "font-semibold")}>Log In</Link>
      </m.p>

      <m.p variants={rise} className="mt-3 text-center text-[12px] leading-relaxed text-[#8a8a8a] [text-wrap:balance]">
        By continuing with GitHub or Google you agree to our <Link href="/terms" className={legalLinkClass}>Terms</Link> and <Link href="/privacy" className={legalLinkClass}>Privacy Policy</Link>.
      </m.p>
    </m.div>
  )
}

function StepTwoForm({
  busy,
  error,
  useCase,
  newsletter,
  account,
  session,
  callbackUrl,
  onFinish,
  onUseCaseChange,
  onNewsletterChange,
}: {
  busy: Busy
  error: string | null
  useCase: UseCase | ""
  newsletter: boolean
  account: { name: string; email: string } | null
  session: ReturnType<typeof useSession>["data"]
  callbackUrl: string
  onFinish: (e: FormEvent<HTMLFormElement>) => void
  onUseCaseChange: (value: UseCase) => void
  onNewsletterChange: (value: boolean) => void
}) {
  return (
    <m.form key="step-2" variants={group} initial="enter" animate="center" exit="exit" onSubmit={onFinish} className="flex flex-col">
      <m.div variants={rise}>
        <Heading title="Personalize your hunt" subtitle="One quick question." />
      </m.div>

      <AuthAlert error={error} />

      <m.div variants={rise} className="mt-8 flex flex-col gap-2.5">
        <p id="use-case-label" className="text-[13px] font-medium leading-none text-[#d4d4d4]">What&apos;ll you use OSHunt for?</p>
        <RadioGroup value={useCase} onValueChange={(v) => onUseCaseChange(v as UseCase)} aria-labelledby="use-case-label" className="gap-0 overflow-hidden rounded-[10px] border border-[#262626]">
          {USE_CASES.map((opt, i) => {
            const id = `use-case-${i}`
            const selected = useCase === opt
            return (
              <label key={opt} htmlFor={id} className={cn("flex min-h-11 cursor-pointer items-center justify-between gap-4 px-3.5 py-2.5 transition-colors duration-150", i < USE_CASES.length - 1 && "border-b border-[#262626]", selected ? "bg-[#222222]" : "bg-[#1a1a1a] hover:bg-[#1f1f1f]")}>
                <span className={cn("text-[14px] transition-colors", selected ? "font-medium text-white" : "text-[#a3a3a3]")}>{opt}</span>
                <RadioGroupItem value={opt} id={id} className="size-[18px] border-2 border-[#3a3a3a] bg-transparent shadow-none focus-visible:border-[#a8ff3e] focus-visible:ring-[3px] focus-visible:ring-[#a8ff3e]/25 data-[state=checked]:border-[#a8ff3e] dark:bg-transparent [&_svg]:fill-[#a8ff3e] [&_svg]:stroke-[#a8ff3e]" />
              </label>
            )
          })}
        </RadioGroup>
      </m.div>

      <m.div variants={rise} className="mt-4 flex items-start gap-2.5 py-0.5">
        <Checkbox id="newsletter" checked={newsletter} onCheckedChange={(v) => onNewsletterChange(v === true)} className={checkboxClass} />
        <Label htmlFor="newsletter" className="block cursor-pointer text-[13px] font-normal leading-snug text-[#a3a3a3]">Send me OSHunt drops — no spam, ever.</Label>
      </m.div>

      <m.div variants={rise} className="mt-5">
        <Button type="submit" disabled={!useCase || busy !== null} aria-busy={busy === "onboarding"} className={cn(whiteButton, busy === "onboarding" && "disabled:opacity-100")}>
          <Reticle spinning={busy === "onboarding"} />
          {busy === "onboarding" ? "Saving profile..." : useCase ? "Start hunting" : "Select a use case first"}
        </Button>
      </m.div>
    </m.form>
  )
}

function SignupForm() {
  const params = useSearchParams()
  const router = useRouter()
  const { data: session, status } = useSession()
  const callbackUrl = safeCallbackUrl(readQueryParam(params, "callbackUrl"))
  const errorCode = params.get("error")
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState<Busy>(null)
  const [password, setPassword] = useState("")
  const [showPassword, setShowPassword] = useState(false)
  const [agreed, setAgreed] = useState(false)
  const [account, setAccount] = useState<{ name: string; email: string } | null>(null)
  const [useCase, setUseCase] = useState<UseCase | "">("")
  const [newsletter, setNewsletter] = useState(false)
  const csrfRef = useRef<string | null>(null)
  const [opened, setOpened] = useState<ProviderId | null>(null)
  const holdTimer = useRef<number | null>(null)
  const error = formError ?? (errorCode ? messageFor(errorCode) : null)

  const results = RULES.map((r) => ({ ...r, ok: r.test(password) }))
  const score = results.filter((r) => r.ok).length
  const step: 1 | 2 = account || (status === "authenticated" && params.get("step") === "2") ? 2 : 1

  useEffect(() => {
    if (PASSWORD_SIGNUP && window.matchMedia("(pointer: fine)").matches) document.getElementById("name")?.focus()
  }, [])

  useEffect(() => {
    let active = true
    getCsrfToken()
      .then((token) => {
        if (active && token) csrfRef.current = token
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!opened) return undefined
    const timer = window.setTimeout(() => setOpened(null), 4000)
    return () => window.clearTimeout(timer)
  }, [opened])

  useEffect(() => {
    return () => {
      if (holdTimer.current !== null) window.clearTimeout(holdTimer.current)
    }
  }, [])

  async function oauthInThisTab(provider: ProviderId) {
    setFormError(null)
    setBusy(provider)
    try {
      await signIn(provider, { callbackUrl: oauthReturnUrl(callbackUrl), redirect: true })
    } catch {
      setFormError(ERROR_MESSAGES.Default)
    } finally {
      setBusy(null)
    }
  }

  function launchProvider(provider: ProviderId) {
    const token = csrfRef.current
    if (token && openProviderInNewTab(provider, token, oauthReturnUrl(callbackUrl))) {
      setBusy(null)
      setOpened(provider)
      return
    }
    void oauthInThisTab(provider)
  }

  function oauth(provider: ProviderId) {
    if (busy) return
    setFormError(null)
    setOpened(null)
    setBusy(provider)
    holdTimer.current = window.setTimeout(() => {
      holdTimer.current = null
      launchProvider(provider)
    }, HOLD_MS)
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy) return
    const passwordIssue = passwordProblem(password)
    if (passwordIssue) {
      setFormError(passwordIssue)
      document.getElementById("password")?.focus()
      return
    }
    const data = new FormData(e.currentTarget)
    const email = String(data.get("email") ?? "").trim()
    const name = String(data.get("name") ?? "").trim()
    let navigating = false
    setFormError(null)
    setBusy("credentials")
    try {
      const res = await fetch(REGISTER_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, password }),
      })
      if (!res.ok) {
        const body = (await res.json().catch(() => null)) as { error?: string } | null
        setFormError(
          res.status === 409 ? "An account with that email already exists. Try signing in instead." : (body?.error ?? ERROR_MESSAGES.Default)
        )
        return
      }
      const login = await signIn("credentials", { email, password, redirect: false })
      if (login?.error) {
        navigating = true
        router.replace(loginAfterSignup(callbackUrl))
      } else {
        setAccount({ name, email })
      }
    } catch {
      setFormError(ERROR_MESSAGES.Default)
    } finally {
      if (!navigating) setBusy(null)
    }
  }

  async function finish(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!useCase || busy) return
    const [firstName = "", ...rest] = (account?.name || session?.user?.name || "").trim().split(/\s+/)
    let navigating = false
    setFormError(null)
    setBusy("onboarding")
    try {
      const res = await fetch(ONBOARDING_ENDPOINT, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          firstName,
          lastName: rest.join(" "),
          newsletter,
          useCase,
        }),
      })
      if (res.ok) {
        navigating = true
        router.replace(callbackUrl)
        router.refresh()
      } else if (res.status === 401) {
        // The session ended between the two steps. The built-in next-auth page is unstyled; use ours.
        navigating = true
        router.replace(withCallbackUrl("/login", callbackUrl))
      } else {
        setFormError("Couldn't save your profile. Give it another try in a moment.")
      }
    } catch {
      setFormError("Couldn't reach the server. Check your connection and try again.")
    } finally {
      if (!navigating) setBusy(null)
    }
  }

  if (status === "loading" && params.get("step") === "2") return null

  return (
    <div className="flex flex-col">
      <p aria-live="polite" className="sr-only">Step {step} of 2: {step === 1 ? "Create your account" : "Personalize your hunt"}</p>
      <Stepper step={step} />

      <AnimatePresence mode="wait">
        {step === 1 ? (
          <StepOneForm
            busy={busy}
            opened={opened}
            password={password}
            showPassword={showPassword}
            agreed={agreed}
            onOAuth={oauth}
            onSubmit={onSubmit}
            onPasswordChange={setPassword}
            onTogglePassword={() => setShowPassword((value) => !value)}
            onAgree={setAgreed}
            error={error}
            callbackUrl={callbackUrl}
            score={score}
            results={results}
          />
        ) : (
          <StepTwoForm
            busy={busy}
            error={error}
            useCase={useCase}
            newsletter={newsletter}
            account={account}
            session={session}
            callbackUrl={callbackUrl}
            onFinish={finish}
            onUseCaseChange={(value) => setUseCase(value)}
            onNewsletterChange={setNewsletter}
          />
        )}
      </AnimatePresence>
    </div>
  )
}

export default function SignupPage() {
  return (
    <div
      className={cn(
        "os-mono",
        "relative isolate flex min-h-dvh flex-col items-center justify-center overflow-x-clip px-4 pb-[calc(2.5rem+env(safe-area-inset-bottom))] pt-[calc(2.5rem+env(safe-area-inset-top))] text-white antialiased"
      )}
      style={{ backgroundColor: "#090909", colorScheme: "dark" }}
    >
      <MotionConfig reducedMotion="user">
        <LazyMotion features={domAnimation}>
          <main className="flex w-full max-w-[288px] flex-col">
            <BrandMark className="mb-7" />
            {/* useSearchParams() needs a Suspense boundary in the App Router */}
            <Suspense fallback={null}>
              <SignupForm />
            </Suspense>
          </main>
        </LazyMotion>
      </MotionConfig>

      <style>{pageCss}</style>
    </div>
  )
}