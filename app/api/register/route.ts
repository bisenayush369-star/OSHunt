import { NextResponse } from "next/server";
import { prisma } from "@/components/lib/prisma";
import { hashPasswordAsync } from "@/components/lib/auth";
import { getDisplayInitials } from "@/components/lib/profile";
import { HttpError, clientIp, fail, isSameOrigin, passwordProblem, readJson, throttleAll, tooMany } from "@/components/lib/security";

export const runtime = "nodejs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const escapeXml = (value: string) =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

function createInitialsAvatar(name: string) {
  const initials = escapeXml(getDisplayInitials(name, "", 2));
  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="128" height="128" viewBox="0 0 128 128" role="img" aria-label="${initials}">
      <defs>
        <linearGradient id="g" x1="0" x2="1" y1="0" y2="1">
          <stop offset="0%" stop-color="#a8ff3e"/>
          <stop offset="100%" stop-color="#62d7a5"/>
        </linearGradient>
      </defs>
      <rect width="128" height="128" rx="24" fill="#111111"/>
      <circle cx="64" cy="64" r="52" fill="url(#g)"/>
      <text x="64" y="74" text-anchor="middle" font-family="Arial, sans-serif" font-size="42" font-weight="700" fill="#090909" letter-spacing="1">${initials}</text>
    </svg>
  `;

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export async function POST(req: Request) {
  try {
    if (!isSameOrigin(req)) return fail("Invalid request.", 403);

    // Sign-ups are the cheapest way to fill the database and to squat other people's email addresses.
    const ip = clientIp(req);
    const gate = await throttleAll([
      [`register:ip:${ip}`, 5, 60 * 60_000],
      [`register:day:${ip}`, 15, 24 * 60 * 60_000],
    ]);
    if (!gate.ok) return tooMany(gate.retryAfter, "Too many sign-ups from this network. Try again later.");

    const data = await readJson(req, 4 * 1024);
    // Control characters out of the name: it ends up in emails and in the avatar.
    const name = typeof data.name === "string" ? data.name.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim() : "";
    const email = typeof data.email === "string" ? data.email.trim().toLowerCase() : "";
    const password = typeof data.password === "string" ? data.password : "";

    if (!name || !email || !password) return fail("Name, email, and password are required.", 400);
    if (name.length > 80) return fail("Use a name of 80 characters or fewer.", 400);
    if (email.length > 254 || !EMAIL.test(email)) return fail("Enter a valid email address.", 400);
    if (password.length < 8) return fail("Password must be at least 8 characters long.", 400);
    if (password.length > 128) return fail("Password must be 128 characters or fewer.", 400);
    // The sign-up form checks its own rules in the browser, but anyone can call this route directly.
    const weak = passwordProblem(password, { email, name });
    if (weak) return fail(weak, 400);

    const existing = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (existing) return fail("An account with that email already exists.", 409);

    const passwordHash = await hashPasswordAsync(password);
    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash,
        image: createInitialsAvatar(name),
        lastSeen: new Date(),
      },
    });

    return NextResponse.json({ success: true, user: { id: user.id, name: user.name, email: user.email } });
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status, error.headers);
    // Two sign-ups for one address at the same moment: the unique index decides.
    if ((error as { code?: string } | null)?.code === "P2002") return fail("An account with that email already exists.", 409);
    console.error("Register error:", error);
    return fail("Unable to create account right now.", 500);
  }
}

export async function GET() {
  return NextResponse.json({ ok: false, error: "Use POST to create a user." }, { status: 405 });
}