import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { disconnectGmail } from "@/lib/email/gmail";

export async function POST() {
  try {
    const user = await requireApiUser();
    await disconnectGmail(user.id);
    return Response.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
