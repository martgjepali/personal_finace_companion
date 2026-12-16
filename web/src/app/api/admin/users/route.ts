import { db } from "@/server/db";
import { ok } from "@/server/request";
import { adminUser } from "@/server/session";

/**
 * Everyone with an account, newest first. Admins see emails and dates only: wallets are
 * encrypted per person and never leave this route.
 */
export async function GET() {
  const { user, error } = await adminUser();
  if (error) return error;
  const users = await db.user.findMany({
    orderBy: { createdAt: "desc" },
    take: 1000,
    select: {
      id: true,
      email: true,
      role: true,
      status: true,
      createdAt: true,
      approvedAt: true,
      lastLoginAt: true,
      aiInterestAt: true,
      wallet: { select: { updatedAt: true } },
    },
  });
  return ok({
    me: user.id,
    users: users.map(({ wallet, ...u }) => ({ ...u, walletSavedAt: wallet?.updatedAt ?? null })),
  });
}
