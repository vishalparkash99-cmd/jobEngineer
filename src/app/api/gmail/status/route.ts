import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { getGmailStatus } from "@/lib/email/gmail";

export async function GET() {
  try {
    const user = await requireApiUser();
    const status = await getGmailStatus(user.id);
    return Response.json(status);
  } catch (error) {
    return jsonError(error);
  }
}
