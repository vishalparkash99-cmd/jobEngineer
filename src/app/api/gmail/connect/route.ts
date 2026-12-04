import { requireApiUser, jsonError } from "@/lib/auth/guard";
import { buildGmailAuthUrl, createGmailState, gmailConfigured } from "@/lib/email/gmail";
import { env } from "@/lib/env";

export async function GET() {
  try {
    const user = await requireApiUser();
    if (!gmailConfigured()) {
      return Response.redirect(
        new URL("/settings/automation?gmail=not_configured", env.appUrl),
        302,
      );
    }
    const state = await createGmailState(user.id);
    return Response.redirect(buildGmailAuthUrl(state), 302);
  } catch (error) {
    return jsonError(error);
  }
}
