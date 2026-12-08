import type { QueryCtx } from "../_generated/server";

export async function quotationActorName(ctx: Pick<QueryCtx, "db">, savedBy?: string | null) {
  const userId = savedBy ? ctx.db.normalizeId("users", savedBy) : null;
  if (!userId) return null;

  const account = await ctx.db.query("authAccounts")
    .withIndex("userIdAndProvider", q => q.eq("userId", userId).eq("provider", "password"))
    .first();
  if (!account) return null;

  const email = account.providerAccountId;
  const profile = await ctx.db.query("profiles")
    .withIndex("by_email", q => q.eq("email", email))
    .unique();
  return profile?.full_name ?? email;
}
