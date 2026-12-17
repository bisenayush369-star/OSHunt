import crypto from "crypto";
import nodemailer from "nodemailer";
import { NextResponse } from "next/server";
import { prisma } from "@/components/lib/prisma";
import { HttpError, clientIp, fail, hashResetCode, isSameOrigin, readJson, throttleAll, tooMany } from "@/components/lib/security";

export const runtime = "nodejs";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** The same answer whether or not the address has an account, so this form cannot be used to find out who has one. */
const GENERIC = "If an account exists for that email, a 6-digit code has been sent.";

function createResetCode() {
  return crypto.randomInt(100000, 1000000).toString().padStart(6, "0");
}

async function sendResetCodeEmail(email: string, code: string) {
  const fromAddress = process.env.ALERT_EMAIL_USER;
  const password = process.env.ALERT_EMAIL_PASS;

  if (!fromAddress || !password) {
    throw new Error("Missing Gmail SMTP environment variables: ALERT_EMAIL_USER / ALERT_EMAIL_PASS");
  }

  const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
      user: fromAddress,
      pass: password,
    },
  });

  await transporter.sendMail({
    from: `"OSHunt Security" <${fromAddress}>`,
    to: email,
    subject: "Your OSHunt password reset code",
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; border: 1px solid #e5e7eb; border-radius: 12px; background: #111827; color: #f9fafb;">
        <h2 style="margin: 0 0 12px; color: #a8ff3e;">Password reset request</h2>
        <p style="margin: 0 0 16px; color: #d1d5db;">Use the code below to verify your account and set a new password.</p>
        <div style="padding: 18px 20px; border-radius: 10px; background: #1f2937; text-align: center; letter-spacing: 4px; font-size: 28px; font-weight: 700; color: #ffffff; margin-bottom: 16px;">${code}</div>
        <p style="margin: 0; color: #9ca3af; font-size: 14px;">This code expires in 15 minutes. If you did not ask for it, you can ignore this email.</p>
      </div>
    `,
  });
}

export async function POST(req: Request) {
  try {
    if (!isSameOrigin(req)) return fail("Invalid request.", 403);

    const ip = clientIp(req);
    const network = await throttleAll([[`forgot:ip:${ip}`, 6, 60 * 60_000]]);
    if (!network.ok) return tooMany(network.retryAfter, "Too many requests from this network. Try again later.");

    const body = await readJson(req, 2 * 1024);
    const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
    if (!email || email.length > 254 || !EMAIL.test(email)) return fail("Enter a valid email address.", 400);

    // Per address: 3 codes an hour and 6 a day. Stops mail-bombing an inbox, and stops farming fresh codes to guess at.
    // Over the limit the answer is the same success message and nothing is sent.
    const allowed = await throttleAll([
      [`forgot:email:h:${email}`, 3, 60 * 60_000],
      [`forgot:email:d:${email}`, 6, 24 * 60 * 60_000],
    ]);

    const user = allowed.ok
      ? await prisma.user.findFirst({ where: { email: { equals: email, mode: "insensitive" } }, select: { id: true } })
      : null;

    if (user) {
      const code = createResetCode();
      await prisma.verificationToken.deleteMany({ where: { identifier: email } });
      // Only a hash of the code is stored.
      await prisma.verificationToken.create({
        data: { identifier: email, token: hashResetCode(email, code), expires: new Date(Date.now() + 15 * 60 * 1000) },
      });
      try {
        await sendResetCodeEmail(email, code);
      } catch (error) {
        // Logged, not reported: an error only for real accounts would show which addresses have one.
        console.error("Forgot password: the code could not be emailed:", error instanceof Error ? error.message : error);
      }
    } else {
      // Sending mail takes a moment. Wait about as long, so the response time does not give the answer away.
      await new Promise((resolve) => setTimeout(resolve, 600 + Math.random() * 500));
    }

    return NextResponse.json({ success: true, message: GENERIC }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status, error.headers);
    console.error("Forgot password error:", error);
    return fail("Unable to send the reset code right now.", 500);
  }
}

export async function GET() {
  return NextResponse.json({ ok: false, error: "Use POST to send a reset code." }, { status: 405 });
}