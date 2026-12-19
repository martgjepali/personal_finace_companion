import { fail, ok } from "@/server/request";
import { currentUser } from "@/server/session";

/** Who is signed in and whether they've been let in yet (the waiting screen asks this). */
export async function GET() {
  const user = await currentUser();
  if (!user || user.status === "disabled") return fail(401, "signedOut");
  return ok({ email: user.email, role: user.role, status: user.status, mustChangePassword: user.mustChangePassword });
}
