import crypto from "crypto"
import { promisify } from "util"
import NextAuth, { CredentialsSignin } from "next-auth"
import Credentials from "next-auth/providers/credentials"
import GitHub from "next-auth/providers/github"
import Google from "next-auth/providers/google"
import { prisma } from "@/components/lib/prisma"
import { upsertGitHubConnection } from "@/components/lib/github-connection"
import { isBlocked } from "@/app/admin/lib/store"
import { clientIp, getAuthSecret, isSessionRevoked, revokeSessions, sessionsRevokedAt, throttleAll } from "@/components/lib/security"

// Throws in production when AUTH_SECRET is missing. The old "development-secret-change-me" fallback let anyone forge a session.
const nextAuthSecret = getAuthSecret()
const githubClientId = process.env.AUTH_GITHUB_ID || process.env.GITHUB_ID || process.env.GITHUB_CLIENT_ID
const githubClientSecret = process.env.AUTH_GITHUB_SECRET || process.env.GITHUB_SECRET || process.env.GITHUB_CLIENT_SECRET
const googleClientId = process.env.AUTH_GOOGLE_ID || process.env.GOOGLE_CLIENT_ID
const googleClientSecret = process.env.AUTH_GOOGLE_SECRET || process.env.GOOGLE_CLIENT_SECRET
const missingConfig: string[] = []

if (process.env.AUTH_SECRET && process.env.NEXTAUTH_SECRET && process.env.AUTH_SECRET !== process.env.NEXTAUTH_SECRET) {
  console.warn("[auth] AUTH_SECRET and NEXTAUTH_SECRET are set to different values. Using the AUTH_SECRET value to keep JWTs consistent.")
}

if (!process.env.AUTH_SECRET && !process.env.NEXTAUTH_SECRET) {
  missingConfig.push("AUTH_SECRET or NEXTAUTH_SECRET")
}
if (!process.env.AUTH_URL && !process.env.NEXTAUTH_URL) {
  missingConfig.push("AUTH_URL or NEXTAUTH_URL")
}
if (!githubClientId) missingConfig.push("GITHUB_ID or GITHUB_CLIENT_ID")
if (!githubClientSecret) missingConfig.push("GITHUB_SECRET or GITHUB_CLIENT_SECRET")

if (missingConfig.length > 0) {
  console.warn("[auth] Missing optional auth environment variables:", missingConfig.join(", "))
}

function normalizeEmail(value?: string | null) {
  return value?.trim().toLowerCase() || null
}

export function hashPassword(password: string) {
  const salt = crypto.randomBytes(16).toString("hex")
  const hash = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex")
  return `${salt}:${hash}`
}

export function verifyPassword(password: string, storedHash?: string | null) {
  if (!storedHash || !password) return false
  const [salt, hash] = storedHash.split(":")
  if (!salt || !hash) return false
  const candidate = crypto.pbkdf2Sync(password, salt, 120000, 64, "sha512").toString("hex")
  return crypto.timingSafeEqual(Buffer.from(hash, "hex"), Buffer.from(candidate, "hex"))
}

const pbkdf2 = promisify(crypto.pbkdf2)

export async function hashPasswordAsync(password: string) {
  const salt = crypto.randomBytes(16).toString("hex")
  const hash = (await pbkdf2(password, salt, 120000, 64, "sha512")).toString("hex")
  return `${salt}:${hash}`
}

export async function verifyPasswordAsync(password: string, storedHash?: string | null) {
  if (!storedHash || !password) return false
  const [salt, hash] = storedHash.split(":")
  if (!salt || !hash) return false
  const candidate = await pbkdf2(password, salt, 120000, 64, "sha512")
  const expected = Buffer.from(hash, "hex")
  return expected.length === candidate.length && crypto.timingSafeEqual(expected, candidate)
}

// A real-looking hash to spend the same time on when the email is unknown, so response time does not reveal which emails exist.
const DUMMY_HASH = `${"0".repeat(32)}:${"0".repeat(128)}`

// Auth.js hands the `code` of a thrown CredentialsSignin to the login page. Returning null instead showed "Incorrect email or password"
// to someone who was locked out, or whose sign-in was down, and they went on retyping a password that was right. The codes say nothing
// about whether an account exists: the lockout is counted before the account is looked up.
class TooManyAttempts extends CredentialsSignin {
  code = "too_many_attempts"
}
class SignInUnavailable extends CredentialsSignin {
  code = "sign_in_unavailable"
}

const providers = [
  Credentials({
    name: "Credentials",
    credentials: {
      email: { label: "Email", type: "email" },
      password: { label: "Password", type: "password" },
    },
    async authorize(credentials, request) {
      const email = normalizeEmail(String(credentials?.email ?? ""))
      const password = String(credentials?.password ?? "")

      if (!email || !password || email.length > 254 || password.length > 128) {
        return null
      }

      // Three limits, all kept in the database so they hold across serverless instances:
      // per address+email (stops guessing one account), per address (stops spraying), per email (stops a botnet).
      const ip = clientIp(request)
      const gate = await throttleAll([
        [`login:${ip}:${email}`, 8, 15 * 60_000],
        [`login:ip:${ip}`, 40, 15 * 60_000],
        [`login:email:${email}`, 60, 60 * 60_000],
      ])
      if (!gate.ok) throw new TooManyAttempts()

      try {
        const user = await prisma.user.findFirst({
          where: { email: { equals: email, mode: "insensitive" } },
          select: {
            id: true,
            name: true,
            email: true,
            image: true,
            passwordHash: true,
          },
        })

        const valid = await verifyPasswordAsync(password, user?.passwordHash ?? DUMMY_HASH)
        if (!user || !user.passwordHash || !valid) {
          return null
        }

        return {
          id: user.id,
          name: user.name ?? user.email?.split("@")[0] ?? "User",
          email: user.email ?? email,
          image: user.image ?? null,
        }
      } catch (error) {
        console.error("[auth] Credentials DB lookup failed:", error)
        throw new SignInUnavailable()
      }
    },
  }),
  ...(githubClientId && githubClientSecret
    ? [
        GitHub({
          clientId: githubClientId,
          clientSecret: githubClientSecret,
        }),
      ]
    : []),
  ...(googleClientId && googleClientSecret
    ? [
        Google({
          clientId: googleClientId,
          clientSecret: googleClientSecret,
          // Sign-in only: no offline access, so Google never hands us a refresh token to keep.
          authorization: {
            params: {
              prompt: "select_account",
            },
          },
        }),
      ]
    : []),
]

// Debug: log resolved auth-related environment values to help diagnose configuration issues in dev
if (process.env.NODE_ENV !== "production") {
  try {
    console.debug("[auth:debug] nextAuthSecret set:", Boolean(nextAuthSecret));
    console.debug("[auth:debug] NEXTAUTH_URL:", process.env.NEXTAUTH_URL || process.env.AUTH_URL);
    console.debug(
      "[auth:debug] Providers configured:",
      providers.map((provider) => {
        const data = provider as { id?: string; name?: string };
        return data.id || data.name || "unknown";
      })
    );
    console.debug("[auth:debug] githubClientId present:", Boolean(githubClientId));
    console.debug("[auth:debug] githubClientSecret present:", Boolean(githubClientSecret));
    console.debug("[auth:debug] googleClientId present:", Boolean(googleClientId));
    console.debug("[auth:debug] googleClientSecret present:", Boolean(googleClientSecret));
  } catch (e) {
    console.error("[auth:debug] failed to log auth debug info", e);
  }
}

async function ensureDbUserForOAuth(input: {
  email?: string | null;
  name?: string | null;
  image?: string | null;
  provider?: string;
  providerAccountId?: string | number | null;
  githubUsername?: string | null;
}) {
  const provider = input.provider;
  const providerAccountId = input.providerAccountId == null ? null : String(input.providerAccountId);
  const normalizedEmail = normalizeEmail(input.email);
  const githubUsername = input.provider === "github" && input.githubUsername ? input.githubUsername.trim().toLowerCase() : null;

  const reconcileUser = async (userId: string) => {
    const updates: { email?: string | null; githubUsername?: string | null; name?: string | null; image?: string | null } = {};

    const current = await prisma.user.findUnique({ where: { id: userId }, select: { email: true, githubUsername: true, name: true, image: true } });
    if (!current) return userId;

    if (normalizedEmail && current.email !== normalizedEmail) {
      updates.email = normalizedEmail;
    }
    if (githubUsername && current.githubUsername?.toLowerCase() !== githubUsername.toLowerCase()) {
      updates.githubUsername = githubUsername;
    }
    if (input.name && current.name !== input.name) {
      updates.name = input.name;
    }
    if (input.image && current.image !== input.image) {
      updates.image = input.image;
    }

    if (Object.keys(updates).length > 0) {
      try {
        await prisma.user.update({ where: { id: userId }, data: updates });
      } catch {
        // The email or GitHub username already belongs to another row. Keep the rest of the profile fresh and the sign-in working.
        const rest = { ...updates };
        delete rest.email;
        delete rest.githubUsername;
        if (Object.keys(rest).length > 0) await prisma.user.update({ where: { id: userId }, data: rest });
      }
    }

    if (provider && providerAccountId) {
      await prisma.account.upsert({
        where: {
          provider_providerAccountId: {
            provider,
            providerAccountId,
          },
        },
        // Provider tokens are not kept here. GitHub's lives encrypted in GitHubConnection; nothing else needs one.
        // Clearing them on update also wipes any plain-text copy saved by an earlier version.
        update: { userId, access_token: null, refresh_token: null, expires_at: null },
        create: { userId, type: "oauth", provider, providerAccountId },
      });
    }

    return userId;
  };

  if (provider && providerAccountId) {
    const existingAccount = await prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId,
        },
      },
      include: { user: true },
    });

    if (existingAccount?.user) {
      return reconcileUser(existingAccount.user.id);
    }
  }

  const existingUser = normalizedEmail
    ? await prisma.user.findFirst({
        where: { email: { equals: normalizedEmail, mode: "insensitive" } },
        select: { id: true, passwordHash: true },
      })
    : null;

  if (existingUser) {
    // Sign-up sends no confirmation mail, so a password on this address was never proven to belong to its owner.
    // The provider has now proven it, so that password goes. Otherwise whoever registered the address first keeps a way in.
    if (existingUser.passwordHash && provider !== "credentials") {
      const linked = await prisma.account.count({ where: { userId: existingUser.id, provider: { not: "credentials" } } });
      if (linked === 0) {
        await prisma.user.update({ where: { id: existingUser.id }, data: { passwordHash: null } });
        // Anyone already signed in with that password is signed out too; the sign-in in progress starts after this.
        await revokeSessions(existingUser.id);
        console.warn("[auth] Removed an unverified password while linking a provider account.");
      }
    }
    return reconcileUser(existingUser.id);
  }

  // There is deliberately no "same GitHub username" link here. Usernames are released and re-registered,
  // so matching on one would hand the old owner's account to whoever claims the name next.

  const newUserData = {
    email: normalizedEmail ?? undefined,
    name: input.name ?? normalizedEmail?.split("@")[0] ?? (provider ? `${provider}-user` : "New user"),
    image: input.image ?? null,
    lastSeen: new Date(),
  };
  // A GitHub username still held by an old row must not stop the new owner from signing in.
  const createdUser = await prisma.user.create({ data: { ...newUserData, githubUsername } }).catch(() =>
    prisma.user.create({ data: { ...newUserData, githubUsername: null } }),
  );

  if (provider && providerAccountId) {
    await prisma.account.upsert({
      where: {
        provider_providerAccountId: {
          provider,
          providerAccountId,
        },
      },
      update: { userId: createdUser.id, access_token: null, refresh_token: null, expires_at: null },
      create: { userId: createdUser.id, type: "oauth", provider, providerAccountId },
    });
  }

  return createdUser.id;
}

function readQueryParam(params: URLSearchParams, key: string): string | null {
  for (const [paramKey, value] of params.entries()) {
    if (paramKey === key) return value
  }
  return null
}

function safeAppPath(rawValue: string | null, fallback = "/") {
  if (!rawValue) return fallback

  let decoded = rawValue
  try {
    decoded = decodeURIComponent(rawValue)
  } catch {
    decoded = rawValue
  }

  if (!decoded.startsWith("/")) return fallback

  try {
    const parsed = new URL(decoded, "http://localhost")
    const nestedCallback = readQueryParam(parsed.searchParams, "callbackUrl")

    if (["/login", "/signin", "/api/auth/signin"].includes(parsed.pathname)) {
      if (nestedCallback) {
        return safeAppPath(nestedCallback, fallback)
      }
      return fallback
    }

    if (nestedCallback && parsed.pathname === "/") {
      return safeAppPath(nestedCallback, fallback)
    }
  } catch {
    // ignore malformed URLs and fall through to the direct path checks below
  }

  if (["/login", "/signin", "/api/auth/signin"].includes(decoded)) return fallback
  if (decoded.startsWith("/api/auth/signin?")) {
    try {
      const parsed = new URL(decoded, "http://localhost")
      const nestedCallback = readQueryParam(parsed.searchParams, "callbackUrl")
      if (nestedCallback) return safeAppPath(nestedCallback, fallback)
    } catch {
      // ignore malformed URLs
    }
    return fallback
  }

  if (decoded.startsWith("/login?") || decoded.startsWith("/signin?")) {
    try {
      const parsed = new URL(decoded, "http://localhost")
      const nestedCallback = readQueryParam(parsed.searchParams, "callbackUrl")
      if (nestedCallback) return safeAppPath(nestedCallback, fallback)
    } catch {
      // ignore malformed URLs
    }
    return fallback
  }

  return decoded
}

const nextAuth = NextAuth({
  trustHost: true,
  secret: nextAuthSecret,
  debug: process.env.NODE_ENV !== "production",
  logger: {
    debug: (...args) => {
      if (process.env.NODE_ENV !== "production") {
        console.debug("[auth]", ...args)
      }
    },
    warn: (...args) => {
      console.warn("[auth]", ...args)
    },
    error: (...args) => {
      const first = args[0]
      const message = first instanceof Error
        ? first.message
        : typeof first === "string"
          ? first
          : String(first ?? "unknown")

      if (/JWTSessionError|JWT_SESSION_ERROR|invalid.*token|session.*token/i.test(message)) {
        return
      }

      console.error("[auth]", ...args)
    },
  },
  providers,
  pages: {
    // Auth.js's own sign-in and error pages are unstyled. Every sign-in problem (denied, misconfigured, wrong provider) goes to the
    // login page instead, which has a message for each.
    signIn: "/login",
    error: "/login",
    newUser: "/hunt",
  },
  session: { strategy: "jwt", maxAge: 14 * 24 * 60 * 60 },
  cookies: {
    sessionToken: {
      name: `${process.env.NODE_ENV === "production" ? "__Secure-" : ""}next-auth.session-token`,
      options: {
        httpOnly: true,
        sameSite: "lax",
        path: "/",
        secure: process.env.NODE_ENV === "production",
      },
    },
  },
  callbacks: {
    async jwt({ token, user, account, profile }) {
      if (user?.email || (account?.provider && account?.providerAccountId)) {
        const resolvedUserId = await ensureDbUserForOAuth({
          email: user?.email,
          name: user?.name,
          image: user?.image,
          provider: account?.provider,
          providerAccountId: account?.providerAccountId ?? user?.id,
          githubUsername: account?.provider === "github" ? (profile && typeof profile === "object" && "login" in profile ? String((profile as { login?: string }).login ?? "") : null) : null,
        });

        if (resolvedUserId) token.sub = resolvedUserId;
      } else if (user?.id) {
        token.sub = String(user.id)
      }

      // When this session began. "Sign out everywhere" voids every session that began before it (see security.ts).
      if (user || account) token.loginAt = Date.now()
      if (user?.email) token.email = normalizeEmail(user.email) ?? user.email
      if (account?.provider) token.provider = account.provider
      if (profile && typeof profile === "object" && "login" in profile) {
        token.githubUsername = String((profile as { login?: string }).login ?? "")
      }
      return token
    },
    async signIn({ user, profile, account }) {
      if (account?.provider === "google" && (profile as { email_verified?: boolean } | undefined)?.email_verified !== true) {
        return false;
      }
      const email = normalizeEmail(user?.email ?? profile?.email ?? null);
      if (!email) {
        return true;
      }

      const existingUser = await prisma.user.findFirst({
        where: { email: { equals: email, mode: "insensitive" } },
        select: { id: true, blocked: true },
      });

      if (existingUser?.blocked) {
        console.warn("[auth] Blocked user attempted sign-in:", existingUser.id);
        return false;
      }

      if (existingUser?.id) {
        await prisma.user.update({
          where: { id: existingUser.id },
          data: { lastSeen: new Date() },
        }).catch(() => {});
      }

      return true;
    },
    async redirect({ url, baseUrl }) {
      if (url.startsWith("/")) {
        const safePath = safeAppPath(url)
        return `${baseUrl}${safePath}`
      }

      try {
        const parsedUrl = new URL(url)
        if (parsedUrl.origin !== baseUrl) {
          return baseUrl
        }

        if (parsedUrl.pathname === "/login") {
          const callbackUrl = readQueryParam(parsedUrl.searchParams, "callbackUrl")
          const safePath = safeAppPath(callbackUrl)
          return `${baseUrl}${safePath}`
        }

        return parsedUrl.toString()
      } catch {
        return baseUrl
      }
    },
    async session({ session, token }) {
      if (session.user) {
        const typedUser = session.user as typeof session.user & {
          id?: string;
          provider?: string;
          hasGithub?: boolean;
          github?: { username?: string; avatarUrl?: string | null; scopes?: string[] } | null;
        };

        const userId = typeof token.sub === "string" ? token.sub : "";

        typedUser.id = userId;
        typedUser.provider = typeof token.provider === "string" ? token.provider : undefined;
        typedUser.hasGithub = false;
        typedUser.github = null;
      }
      (session as { loginAt?: number }).loginAt = typeof token.loginAt === "number" ? token.loginAt : undefined;
      return session;
    },
  },
  events: {
    // After a successful sign in via any provider, if it's GitHub and
    // we received an access token from NextAuth, create/refresh the
    // `gitHubConnection` row so users don't need a separate "Connect"
    // flow just to provide a token for rate-limited GitHub fetches.
    async signIn({ user, account, profile }) {
      try {
        const githubProfile = profile as { id?: string | number; login?: string; avatar_url?: string | null; email?: string | null } | undefined;
        const googleProfile = profile as { picture?: string | null; email?: string | null } | undefined;
        const githubAccount = account as {
          provider?: string;
          providerAccountId?: string | number | null;
          access_token?: string;
          refresh_token?: string | null;
          scope?: string | null;
          expires_at?: number | null;
        } | undefined;

        const providerImage =
          account?.provider === "github" ? githubProfile?.avatar_url :
          account?.provider === "google" ? googleProfile?.picture : null;

        const resolvedUserId = await ensureDbUserForOAuth({
          email: user?.email ?? githubProfile?.email ?? googleProfile?.email,
          name: user?.name,
          image: providerImage ?? user?.image,
          provider: account?.provider,
          providerAccountId: account?.providerAccountId ?? profile?.id ?? user?.id,
          githubUsername: account?.provider === "github" ? (githubProfile?.login ?? null) : null,
        });

        if (resolvedUserId && providerImage) {
          await prisma.user.update({
            where: { id: resolvedUserId },
            data: { image: providerImage },
          });
        }

        if (account?.provider === "github" && githubAccount?.access_token && resolvedUserId) {
          const githubLogin = githubProfile?.login?.trim();
          const githubUserId = githubProfile?.id ? String(githubProfile.id) : null;

          if (githubLogin && githubUserId) {
            await prisma.user.update({
              where: { id: resolvedUserId },
              data: { githubUsername: githubLogin },
            }).catch(() => {});
          }

          await upsertGitHubConnection({
            userId: resolvedUserId,
            githubUserId: githubUserId ?? "",
            username: githubLogin ?? "",
            avatarUrl: githubProfile?.avatar_url ?? null,
            accessToken: githubAccount.access_token,
            refreshToken: githubAccount.refresh_token ?? null,
            scopes: (githubAccount.scope || "").toString().split(",").filter(Boolean),
            tokenExpiresAt: githubAccount.expires_at ? new Date(Number(githubAccount.expires_at) * 1000) : null,
          });
        }
      } catch (err) {
        // Don't block sign-in for upsert/connect failures; log for visibility
        console.error("NextAuth signIn: failed to upsert GitHub connection:", err);
      }
    },
  },
})

export const { handlers, signIn, signOut } = nextAuth

// Export the NextAuth handler as the default export so the App Router
// can import and re-export it as GET/POST in the route module.
export default nextAuth;

export async function auth() {
  try {
    const session = await nextAuth.auth();
    const userId = session?.user && typeof (session.user as { id?: string }).id === "string"
      ? (session.user as { id: string }).id
      : null;

    if (!userId) return null;

    if (await isBlocked(userId)) {
      return null;
    }

    // Signed out everywhere (after a password reset, say). The lookup is cached for a few seconds, and a database
    // hiccup must not sign everybody out, so a failed lookup lets the session through.
    try {
      const startedAt = (session as { loginAt?: number } | null)?.loginAt;
      if (isSessionRevoked(startedAt, await sessionsRevokedAt(userId))) return null;
    } catch (error) {
      console.error("[auth] Could not check for revoked sessions:", error instanceof Error ? error.message : error);
    }

    return session;
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const shouldIgnore = /JWTSessionError|jwt.*error|invalid.*token|session.*token/i.test(message)

    if (!shouldIgnore) {
      console.error("[auth] Session lookup failed; treating request as unauthenticated.", error);
    }

    return null;
  }
}