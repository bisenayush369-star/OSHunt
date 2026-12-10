"use client";

import { getSession } from "next-auth/react";

export interface Me {
  id: string;
  name?: string | null;
  email?: string | null;
  image?: string | null;
}

let cachedMe: Me | undefined = undefined;
let promise: Promise<Me | undefined> | null = null;

export async function loadMe(): Promise<Me | undefined> {
  if (cachedMe) return cachedMe;
  if (promise) return promise;

  promise = (async () => {
    try {
      const session = await getSession();
      if (session?.user) {
        cachedMe = {
          id: (session.user as any).id ?? "unknown",
          name: session.user.name ?? null,
          email: session.user.email ?? null,
          image: session.user.image ?? null,
        };
        return cachedMe;
      }
      cachedMe = undefined;
      return undefined;
    } catch {
      cachedMe = undefined;
      return undefined;
    } finally {
      promise = null;
    }
  })();

  return promise;
}

export function clearMeCache() {
  cachedMe = undefined;
  promise = null;
}