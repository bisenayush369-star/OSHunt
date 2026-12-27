import { NextResponse } from "next/server";
import { hashPasswordAsync } from "@/components/lib/auth";
import { prisma } from "@/components/lib/prisma";
import { HttpError, clientIp, fail, hashResetCode, isSameOrigin, passwordProblem, readJson, revokeSessions, throttleAll, tooMany } from "@/components/lib/security";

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
    if (newPassword.length < 8) return fail("Choose a new password with at least 8 characters.", 400);
    if (newPassword.length > 128) return fail("Choose a password of 128 characters or fewer.", 400);
    // Checked before the code is touched, so a refused password does not use up the code or one of the guesses below.
    const weak = passwordProblem(newPassword, { email });
    if (weak) return fail(weak, 400);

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

    // The code is used up in the same statement that checks it. Reading it first and deleting it at the end let two requests
    // that arrived together both pass; now only one of them can delete the row, and the other is told the code is no good.
    const used = await prisma.verificationToken.deleteMany({
      where: { identifier: email, token: hashResetCode(email, code), expires: { gt: new Date() } },
    });
    if (used.count !== 1) return fail(BAD_CODE, 400);

    const user = await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } });
    if (!user) return fail(BAD_CODE, 400);

    await prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPasswordAsync(newPassword), updatedAt: new Date() },
    });

    // Whoever was signed in before (a stolen session, say) is signed out. This browser signs in again with the new password.
    await revokeSessions(user.id);

    // Any other code still out for this address goes too. Failed sign-in counts are cleared as well, so the person who just
    // reset is not told to wait before using the new password.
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