import { exchangeGmailCode, fetchGmailAddress, gmailConfigured, saveGmailAccount, verifyGmailState } from "@/lib/email/gmail";
import { env } from "@/lib/env";

export const runtime = "nodejs";

function back(params: Record<string, string>) {
  const url = new URL("/settings/automation", env.appUrl);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  return Response.redirect(url, 302);
}

export async function GET(request: Request) {
  if (!gmailConfigured()) return back({ gmail: "not_configured" });
  const url = new URL(request.url);
  const error = url.searchParams.get("error");
  if (error) return back({ gmail: "denied", message: error });

  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  if (!code || !state) return back({ gmail: "failed", message: "Missing OAuth code or state." });

  const userId = await verifyGmailState(state);
  if (!userId) return back({ gmail: "failed", message: "OAuth state expired. Try connecting again." });

  try {
    const credentials = await exchangeGmailCode(code);
    if (!credentials.refresh_token) {
      return back({
        gmail: "failed",
        message: "Google did not return an offline refresh token. Remove the app's access in your Google account and reconnect.",
      });
    }
    const address = credentials.access_token
      ? await fetchGmailAddress(credentials.access_token)
      : null;
    if (!address) return back({ gmail: "failed", message: "Could not read the Gmail address." });
    await saveGmailAccount(userId, address, credentials);
    return back({ gmail: "connected" });
  } catch (err) {
    return back({
      gmail: "failed",
      message: err instanceof Error ? err.message : "Gmail connection failed.",
    });
  }
}
