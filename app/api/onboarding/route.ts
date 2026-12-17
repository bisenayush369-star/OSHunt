import { NextResponse } from "next/server";
import { auth } from "@/components/lib/auth";
import { prisma } from "@/components/lib/prisma";
import { HttpError, fail, isSameOrigin, readJson } from "@/components/lib/security";

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max) : "";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) return fail("Unauthorized", 401);
    if (!isSameOrigin(req)) return fail("Invalid request.", 403);

    const data = await readJson(req, 4 * 1024);
    const fullName = text(data.name, 80);
    const firstName = text(data.firstName, 60) || (fullName ? fullName.split(" ")[0] : "");
    const lastName = text(data.lastName, 60) || (fullName ? fullName.split(" ").slice(1).join(" ") : "");

    // The email is deliberately not read from the request. Anyone could otherwise attach an address they do not own to
    // their account, and the account would then be handed to that address's real owner when they sign in with Google.
    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        name: fullName || session.user.name || undefined,
        firstName: firstName || undefined,
        lastName: lastName || undefined,
        newsletter: Boolean(data.newsletter),
        useCase: text(data.useCase, 60) || undefined,
        onboarded: true,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status, error.headers);
    console.error("Onboarding error:", error);
    return fail("Failed to save profile", 500);
  }
}