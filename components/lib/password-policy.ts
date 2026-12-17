/**
 * One password policy for the whole app. The sign-up form, the reset form and the two server routes
 * (/api/register and /api/auth/reset-password) all import it, so the rules a visitor is shown are the rules the
 * server enforces. Plain functions only: safe to import from both browser and server code.
 */
export const PASSWORD_MAX = 128

export const PASSWORD_RULES = [
  { id: "len", label: "8+ characters", test: (p: string) => p.length >= 8 },
  { id: "case", label: "Upper & lower case", test: (p: string) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
  { id: "num", label: "A number", test: (p: string) => /\d/.test(p) },
  { id: "sym", label: "A symbol", test: (p: string) => /[^A-Za-z0-9]/.test(p) },
]

export const PASSWORD_HINT = "Use 8+ characters with upper and lower case, a number and a symbol."

/** The sentence to show when a password is not allowed, or null when it is fine. */
export function passwordProblem(password: string): string | null {
  if (password.length > PASSWORD_MAX) return `Use a password of ${PASSWORD_MAX} characters or fewer.`
  return PASSWORD_RULES.every((rule) => rule.test(password)) ? null : PASSWORD_HINT
}