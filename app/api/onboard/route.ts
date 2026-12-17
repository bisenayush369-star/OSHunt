import { NextResponse } from "next/server";
import { auth } from "@/components/lib/auth";
import { prisma } from "@/components/lib/prisma";
import { HttpError, fail, isSameOrigin, readJson } from "@/components/lib/security";

const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, max) : "";

export async function POST(req: Request) {
  try {
    const session = await auth();
    if (!session?.user?.id) return fail("Unauthorized - No session found", 401);
    if (!isSameOrigin(req)) return fail("Invalid request.", 403);

    const data = await readJson(req, 4 * 1024);

    await prisma.user.update({
      where: { id: session.user.id },
      data: {
        firstName: text(data.firstName, 60) || undefined,
        lastName: text(data.lastName, 60) || undefined,
        newsletter: Boolean(data.newsletter),
        useCase: text(data.useCase, 60) || undefined,
        onboarded: true, // unlocks the /hunt page
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    if (error instanceof HttpError) return fail(error.message, error.status, error.headers);
    console.error("Onboarding API error:", error);
    return fail("Internal Server Error", 500);
  }
}