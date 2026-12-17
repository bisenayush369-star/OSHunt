export const AUTH_PROVIDERS = [
  { id: "github", label: "GitHub", icon: "/github.svg" },
  { id: "google", label: "Google", icon: "/google.svg" },
] as const

export type AuthProviderId = (typeof AUTH_PROVIDERS)[number]["id"]
