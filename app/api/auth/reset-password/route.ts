import { NextResponse } from "next/server";
import { hashPasswordAsync } from "@/components/lib/auth";
import { prisma } from "@/components/lib/prisma";
import { passwordProblem } from "@/components/lib/password-policy";
import { HttpError, clientIp, fail, hashResetCode, isSameOrigin, readJson, revokeSessions, throttleAll, tooMany } from "@/components/lib/security";

export const runtime = "nodejs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const BAD_CODE = "That verification code is invalid or has expired.";

export async function POST(req: Request) {
  try {
    if (!isSameOrigin(req)) return fail("Invalid request.", 403);

    const body = await readJson(req, 2 * 1024);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    const code = typeof body.code === "string" ? body.code.trim() : "";
    const newPassword = typeof body.newPassword === "string" ? body.newPassword : "";

    if (!email || email.length > 254 || !EMAIL.test(email)) return fail("Enter a valid email address.", 400);
    if (!/^\d{6}$/.test(code)) return fail("Enter the 6-digit verification code you received by email.", 400);
    // The same rules as sign-up (components/lib/password-policy.ts): a reset must not be a way round them.
    const passwordIssue = passwordProblem(newPassword);
    if (passwordIssue) return fail(passwordIssue, 400);

    // A 6-digit code has only a million values, so guesses are what has to be limited: 5 per address every 15 minutes
    // and 20 per network an hour, counted whether or not the guess was right. Once the allowance is gone the code is
    // destroyed, so the next guess has to be against a new one, and new ones are limited too (see forgot-password).
    const ip = clientIp(req);
    const gate = await throttleAll([
      [`reset:email:${email}`, 5, 15 * 60_000],
      [`reset:ip:${ip}`, 20, 60 * 60_000],
    ]);
    if (!gate.ok) {
      await prisma.verificationToken.deleteMany({ where: { identifier: email } }).catch(() => undefined);
      return tooMany(gate.retryAfter, "Too many attempts. Request a new code in a few minutes.");
    }

    const stored = await prisma.verificationToken.findUnique({
      where: { identifier_token: { identifier: email, token: hashResetCode(email, code) } },
    });
    if (!stored || stored.expires < new Date()) return fail(BAD_CODE, 400);

    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (!user) return fail(BAD_CODE, 400);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPasswordAsync(newPassword), updatedAt: new Date() },
    });

    // Whoever was signed in before (a stolen session, say) is signed out. This browser signs in again with the new password.
    await revokeSessions(user.id);

    // The code is single use. Failed sign-in counts for this address are cleared too, so the person who just reset
    // is not told to wait before using the new password.
    await prisma.verificationToken.deleteMany({ where: { identifier: email } });
    await prisma.verificationToken
      .deleteMany({ where: { AND: [{ identifier: { startsWith: "throttle:login:" } }, { identifier: { endsWith: email } }] } })
      .catch(() => undefined);

    return NextResponse.json({
      success: true,
      message: "Password reset successful. You can sign in with your new password.",
    });
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status, error.headers);
    console.error("Reset password error:", error);
    return fail("Unable to reset your password right now.", 500);
  }
}

export async function GET() {
  return NextResponse.json({ ok: false, error: "Use POST to verify and reset your password." }, { status: 405 });
}