import { walletPutSchema } from "@/lib/auth-schema";
import { decrypt, encrypt } from "@/server/crypto";
import { db } from "@/server/db";
import { log } from "@/server/log";
import { fail, ok, readJson, sameOrigin } from "@/server/request";
import { currentUserId } from "@/server/session";
import { sanitizeWallet } from "@/server/wallet";

// Every query below is scoped to the signed-in user's id.

/** The wallet (decrypted for its owner) and the version to send back with the next save. */
export async function GET() {
  const userId = await currentUserId();
  if (!userId) return fail(401, "signedOut");
  const [user, wallet] = await Promise.all([
    db.user.findUnique({ where: { id: userId }, select: { email: true } }),
    db.wallet.findUnique({ where: { userId } }),
  ]);
  if (!user) return fail(401, "signedOut");
  if (!wallet) return ok({ email: user.email, version: null, data: null });
  try {
    return ok({ email: user.email, version: wallet.version, data: decrypt(wallet.data, userId) });
  } catch (e) {
    log.error("wallet.decrypt.failed", { e });
    return fail(500, "server");
  }
}

/**
 * Save the whole wallet. The client names the version it last read; if another device saved
 * in between, nothing is overwritten and the client gets 409 with the newer copy.
 */
export async function PUT(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const userId = await currentUserId();
  if (!userId) return fail(401, "signedOut");
  const body = await readJson(req, walletPutSchema, 1_100_000);
  if (!body) return fail(400, "invalid");
  const clean = sanitizeWallet(body.data);
  if (!clean) return fail(400, "invalid");
  const data = encrypt(clean, userId);

  if (body.version === null) {
    try {
      const created = await db.wallet.create({ data: { userId, data }, select: { version: true } });
      return ok({ version: created.version });
    } catch {
      return conflict(userId);
    }
  }
  const { count } = await db.wallet.updateMany({ where: { userId, version: body.version }, data: { data, version: { increment: 1 } } });
  if (count === 0) return conflict(userId);
  return ok({ version: body.version + 1 });
}

/** Go back to the sample: forget the saved wallet. */
export async function DELETE(req: Request) {
  if (!sameOrigin(req)) return fail(403, "origin");
  const userId = await currentUserId();
  if (!userId) return fail(401, "signedOut");
  await db.wallet.deleteMany({ where: { userId } });
  return ok();
}

async function conflict(userId: string) {
  const wallet = await db.wallet.findUnique({ where: { userId } });
  return Response.json(
    { error: "conflict", version: wallet?.version ?? null, data: wallet ? decrypt(wallet.data, userId) : null },
    { status: 409, headers: { "Cache-Control": "no-store" } },
  );
}
