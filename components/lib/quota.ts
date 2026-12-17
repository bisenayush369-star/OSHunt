import { prisma } from "@/components/lib/prisma";
import { checkRateLimit } from "@/components/lib/ratelimit";

export type Tier = "free" | "pro";

export type QuotaBucket = {
  used: number;
  limit: number;
};

export type FeatureState = {
  key: string;
  locked: boolean;
  cost?: { github?: number; ai?: number };
};

export type UsageSummary = {
  tier: Tier;
  resetsAt: string;
  usage: {
    github: QuotaBucket;
    ai: QuotaBucket;
  };
  /** The most requests one user can start per minute, whatever is left in the daily allowance. */
  burst: { ai: number; github: number };
  features: FeatureState[];
};

type QuotaRecord = {
  userId: string;
  tier: Tier;
  githubCallsUsed: number;
  aiMessagesUsed: number;
  resetsAt: Date;
};

type QuotaClient = {
  findUnique: (args: { where: { userId: string } }) => Promise<QuotaRecord | null>;
  create: (args: { data: QuotaRecord }) => Promise<QuotaRecord>;
  update: (args: { where: { userId: string }; data: Partial<QuotaRecord> }) => Promise<QuotaRecord>;
  updateMany: (args: { where: Record<string, unknown>; data: Record<string, unknown> }) => Promise<{ count: number }>;
};

export const TIER_LIMITS: Record<Tier, { github: number; ai: number }> = {
  free: { github: 25, ai: 10 },
  pro: { github: 5000, ai: 500 },
};

/** Requests per minute one user can start, so a burst of parallel calls cannot spend model time before the count catches up. */
export const BURST_PER_MINUTE = { ai: 6, github: 40 } as const;

const FEATURE_DEFINITIONS = [
  { key: "git_analyzer", freeLocked: false, cost: { github: 1, ai: 1 } },
  { key: "agent_chat", freeLocked: false, cost: { ai: 1 } },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

// If the Prisma client has no `userQuota` model, counts are kept in this instance's memory instead of not being kept at all.
// It is stricter than nothing, not shared between instances: add the model (see the note in the report) for real limits.
const memoryRows = new Map<string, QuotaRecord>();
const memoryQuota: QuotaClient = {
  async findUnique({ where }) {
    const row = memoryRows.get(where.userId);
    return row ? { ...row } : null;
  },
  async create({ data }) {
    memoryRows.set(data.userId, { ...data });
    return { ...data };
  },
  async update({ where, data }) {
    const row = { ...(memoryRows.get(where.userId) as QuotaRecord), ...data };
    memoryRows.set(where.userId, row);
    return { ...row };
  },
  async updateMany({ where, data }) {
    const row = memoryRows.get(String(where.userId));
    if (!row) return { count: 0 };
    const gh = where.githubCallsUsed as number | { lte?: number } | undefined;
    const ai = where.aiMessagesUsed as number | { lte?: number } | undefined;
    const fits = (value: number, rule: typeof gh) =>
      rule === undefined || (typeof rule === "number" ? value === rule : rule.lte === undefined || value <= rule.lte);
    if (!fits(row.githubCallsUsed, gh) || !fits(row.aiMessagesUsed, ai)) return { count: 0 };
    const bump = (current: number, change: unknown) =>
      change && typeof change === "object" && "increment" in change ? current + Number((change as { increment: number }).increment) : current;
    row.githubCallsUsed = bump(row.githubCallsUsed, data.githubCallsUsed);
    row.aiMessagesUsed = bump(row.aiMessagesUsed, data.aiMessagesUsed);
    if (data.tier) row.tier = data.tier as Tier;
    if (data.resetsAt instanceof Date) row.resetsAt = data.resetsAt;
    return { count: 1 };
  },
};

let warnedMissingModel = false;
function quotaStore(): QuotaClient {
  const model = (prisma as typeof prisma & { userQuota?: QuotaClient }).userQuota;
  if (model) return model;
  if (!warnedMissingModel) {
    warnedMissingModel = true;
    console.error("[quota] The Prisma client has no UserQuota model. Limits are counted in memory only. Add the model and run prisma generate.");
  }
  return memoryQuota;
}

const hasStartedUsage = (quota: Pick<QuotaRecord, "githubCallsUsed" | "aiMessagesUsed">) =>
  quota.githubCallsUsed > 0 || quota.aiMessagesUsed > 0;

/** The user's current window: created on first sight, zeroed once it has passed, and moved to pro when the account is pro. */
async function load(userId: string, now = new Date()) {
  const user = await prisma.user.findUnique({ where: { id: userId }, select: { isPro: true } });
  if (!user) return null;

  const store = quotaStore();
  const wanted: Tier = user.isPro ? "pro" : "free";
  const nextWindow = new Date(now.getTime() + DAY_MS);

  let quota = await store.findUnique({ where: { userId } });
  if (!quota) {
    try {
      quota = await store.create({ data: { userId, tier: wanted, githubCallsUsed: 0, aiMessagesUsed: 0, resetsAt: nextWindow } });
    } catch {
      quota = await store.findUnique({ where: { userId } }); // two first requests raced
    }
    if (!quota) throw new Error("quota_unavailable");
  } else if (quota.resetsAt <= now) {
    quota = await store.update({ where: { userId }, data: { tier: wanted, githubCallsUsed: 0, aiMessagesUsed: 0, resetsAt: nextWindow } });
  } else if (user.isPro && quota.tier !== "pro") {
    quota = await store.update({ where: { userId }, data: { tier: "pro" } });
  }

  const tier: Tier = quota.tier === "pro" || user.isPro ? "pro" : "free";
  return { store, quota, tier, limits: TIER_LIMITS[tier] };
}

export async function getUsageSummary(userId: string): Promise<UsageSummary> {
  const current = await load(userId);
  if (!current) throw new Error("User not found");
  const { quota, tier, limits } = current;

  const features: FeatureState[] = FEATURE_DEFINITIONS.map((feature) => {
    const locked = tier === "free" && feature.freeLocked;
    const cost = "cost" in feature ? feature.cost : undefined;
    return { key: feature.key, locked, ...(locked ? {} : { cost }) };
  });

  return {
    tier,
    resetsAt: hasStartedUsage(quota) ? quota.resetsAt.toISOString() : "",
    usage: {
      github: { used: quota.githubCallsUsed, limit: limits.github },
      ai: { used: quota.aiMessagesUsed, limit: limits.ai },
    },
    burst: { ...BURST_PER_MINUTE },
    features,
  };
}

/** Quick yes/no before the expensive work. The count itself is only changed by `consumeQuota`. */
export async function canAffordUsage(userId: string, cost: { github?: number; ai?: number } = {}) {
  const current = await load(userId);
  if (!current) return { allowed: false, reason: "user_not_found" as const };
  const { quota, limits } = current;

  if (cost.github && quota.githubCallsUsed + cost.github > limits.github) {
    return { allowed: false, reason: "github_quota_exhausted" as const };
  }
  if (cost.ai && quota.aiMessagesUsed + cost.ai > limits.ai) {
    return { allowed: false, reason: "ai_quota_exhausted" as const };
  }

  if (cost.ai) {
    const burst = await checkRateLimit(`quota:ai:${userId}`, { limit: BURST_PER_MINUTE.ai, windowMs: 60_000 });
    if (!burst.success) return { allowed: false, reason: "too_many_requests" as const };
  }
  if (cost.github) {
    const burst = await checkRateLimit(`quota:github:${userId}`, { limit: BURST_PER_MINUTE.github, windowMs: 60_000 });
    if (!burst.success) return { allowed: false, reason: "too_many_requests" as const };
  }

  return { allowed: true, reason: null, quota };
}

/**
 * Spends the cost, or throws `github_quota_exhausted` / `ai_quota_exhausted`.
 * One conditional UPDATE does the check and the spend together, so parallel requests cannot all pass the check
 * and push the count over the limit.
 */
export async function consumeQuota(userId: string, cost: { github?: number; ai?: number } = {}) {
  const github = Math.max(0, Math.floor(cost.github ?? 0));
  const ai = Math.max(0, Math.floor(cost.ai ?? 0));

  const current = await load(userId);
  if (!current) throw new Error("User not found");
  if (!github && !ai) return { success: true };
  const { store, quota, tier, limits } = current;

  // The window starts at the first use, not when the record was made.
  if (!hasStartedUsage(quota)) {
    await store.updateMany({
      where: { userId, githubCallsUsed: 0, aiMessagesUsed: 0 },
      data: { resetsAt: new Date(Date.now() + DAY_MS) },
    });
  }

  const spent = await store.updateMany({
    where: {
      userId,
      githubCallsUsed: { lte: limits.github - github },
      aiMessagesUsed: { lte: limits.ai - ai },
    },
    data: { githubCallsUsed: { increment: github }, aiMessagesUsed: { increment: ai }, tier },
  });

  if (spent.count === 0) {
    const latest = await store.findUnique({ where: { userId } });
    throw new Error(github && (latest?.githubCallsUsed ?? 0) + github > limits.github ? "github_quota_exhausted" : "ai_quota_exhausted");
  }

  return { success: true };
}

/** What a route tells the person when `canAffordUsage` says no, or `consumeQuota` throws: a status and plain words, never the raw code. */
export function describeQuotaReason(reason: string | null | undefined): { status: number; message: string; retryAfter?: number } {
  switch (reason) {
    case "github_quota_exhausted":
      return { status: 403, message: "You've used all your GitHub lookups for this period. Your Dashboard shows when they reset." };
    case "ai_quota_exhausted":
      return { status: 403, message: "You've used all your AI answers for this period. Your Dashboard shows when they reset." };
    case "too_many_requests":
      return { status: 429, message: "Too many requests in a minute. Wait a few seconds and try again.", retryAfter: 20 };
    case "user_not_found":
      return { status: 401, message: "Your session is out of date. Sign in again." };
    default:
      return { status: 403, message: "You've reached your usage limit." };
  }
}