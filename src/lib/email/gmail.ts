import { SignJWT, jwtVerify } from "jose";
import { prisma } from "@/lib/db";
import { env } from "@/lib/env";
import { decryptJson, encryptJson } from "@/lib/security/crypto";
import { logActivity } from "@/lib/activity";

export const GMAIL_SCOPES = [
  "openid",
  "https://www.googleapis.com/auth/userinfo.email",
  "https://www.googleapis.com/auth/gmail.send",
];

type GmailCredentials = {
  refresh_token?: string;
  access_token?: string;
  expiry_date?: number;
  expires_in?: number;
  scope?: string;
  token_type?: string;
};

function secret() {
  return new TextEncoder().encode(env.authSecret);
}

export async function createGmailState(userId: string) {
  return new SignJWT({ sub: userId, purpose: "gmail-oauth" })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("10m")
    .sign(secret());
}

export async function verifyGmailState(state: string) {
  try {
    const { payload } = await jwtVerify(state, secret(), { algorithms: ["HS256"] });
    if (payload.purpose !== "gmail-oauth" || !payload.sub) return null;
    return payload.sub;
  } catch {
    return null;
  }
}

export function gmailConfigured() {
  return Boolean(env.google.clientId && env.google.clientSecret);
}

export function buildGmailAuthUrl(state: string) {
  if (!gmailConfigured()) {
    throw new Error("Gmail OAuth is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET.");
  }
  const params = new URLSearchParams({
    client_id: env.google.clientId,
    redirect_uri: env.google.redirectUri,
    response_type: "code",
    scope: GMAIL_SCOPES.join(" "),
    access_type: "offline",
    include_granted_scopes: "true",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGmailCode(code: string) {
  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: env.google.clientId,
      client_secret: env.google.clientSecret,
      redirect_uri: env.google.redirectUri,
      grant_type: "authorization_code",
    }),
  });
  const data = (await response.json()) as GmailCredentials & { error?: string; error_description?: string };
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.error || "Failed to exchange Google authorization code.");
  }
  return data;
}

export async function fetchGmailAddress(accessToken: string) {
  const response = await fetch("https://www.googleapis.com/oauth2/v3/userinfo", {
    headers: { authorization: `Bearer ${accessToken}` },
  });
  if (!response.ok) return null;
  const data = (await response.json()) as { email?: string };
  return data.email ?? null;
}

export async function saveGmailAccount(userId: string, email: string, credentials: GmailCredentials) {
  const encrypted = encryptJson(credentials);
  await prisma.gmailAccount.upsert({
    where: { userId },
    create: {
      userId,
      email,
      credentialsEnc: encrypted,
      scope: credentials.scope,
    },
    update: {
      email,
      credentialsEnc: encrypted,
      scope: credentials.scope,
    },
  });
  await logActivity({
    userId,
    type: "gmail.connected",
    level: "success",
    message: `Connected Gmail account ${email}`,
  });
}

async function _getGmailStatus(userId: string) {
  const account = await prisma.gmailAccount.findUnique({
    where: { userId },
    select: { email: true, connectedAt: true },
  });
  return {
    configured: gmailConfigured(),
    connected: Boolean(account),
    email: account?.email ?? null,
    connectedAt: account?.connectedAt ?? null,
  };
}
export const getGmailStatus = _getGmailStatus;

export async function disconnectGmail(userId: string) {
  await prisma.gmailAccount.deleteMany({ where: { userId } });
  await logActivity({
    userId,
    type: "gmail.disconnected",
    level: "warn",
    message: "Gmail account disconnected and stored tokens deleted",
  });
}

async function getAccessToken(userId: string): Promise<{ accessToken: string; from: string }> {
  const account = await prisma.gmailAccount.findUnique({ where: { userId } });
  if (!account) throw new Error("Gmail is not connected. Connect an account in Automation Settings.");
  const credentials = decryptJson<GmailCredentials>(account.credentialsEnc);

  if (credentials.access_token && credentials.expiry_date && credentials.expiry_date > Date.now() + 60_000) {
    return { accessToken: credentials.access_token, from: account.email };
  }
  if (!credentials.refresh_token) {
    throw new Error("Gmail authorization expired. Reconnect your Gmail account.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env.google.clientId,
      client_secret: env.google.clientSecret,
      refresh_token: credentials.refresh_token,
      grant_type: "refresh_token",
    }),
  });
  const data = (await response.json()) as GmailCredentials & { error?: string; error_description?: string };
  if (!response.ok || data.error) {
    throw new Error(data.error_description || data.error || "Could not refresh Gmail access token.");
  }

  const updated: GmailCredentials = {
    ...credentials,
    access_token: data.access_token,
    expiry_date: Date.now() + (data.expires_in ? data.expires_in * 1000 : 3500_000),
    scope: data.scope || credentials.scope,
  };
  await prisma.gmailAccount.update({
    where: { userId },
    data: { credentialsEnc: encryptJson(updated) },
  });
  return { accessToken: data.access_token ?? "", from: account.email };
}

function sanitizeFilename(name: string) {
  return name.replace(/[^a-zA-Z0-9._-]/g, "-").slice(0, 120);
}

function encodeHeader(value: string) {
  // RFC 2047 encoded word keeps non-ASCII subjects safe.
  if (/^[\x20-\x7E]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, "utf8").toString("base64")}?=`;
}

export type EmailAttachment = {
  filename: string;
  mimeType: string;
  data: Buffer;
};

export function buildMimeMessage(input: {
  from: string;
  to: string;
  subject: string;
  body: string;
  attachments?: EmailAttachment[];
  replyTo?: string;
}) {
  const boundary = `job-engineer_${Date.now().toString(36)}`;
  const lines: string[] = [];
  lines.push(`From: ${input.from}`);
  lines.push(`To: ${input.to}`);
  if (input.replyTo) lines.push(`Reply-To: ${input.replyTo}`);
  lines.push(`Subject: ${encodeHeader(input.subject)}`);
  lines.push("MIME-Version: 1.0");
  lines.push(`Date: ${new Date().toUTCString()}`);
  lines.push(`Content-Type: multipart/mixed; boundary="${boundary}"`);
  lines.push("");
  lines.push(`--${boundary}`);
  lines.push('Content-Type: text/plain; charset="UTF-8"');
  lines.push("Content-Transfer-Encoding: 8bit");
  lines.push("");
  lines.push(input.body.replace(/\r?\n/g, "\r\n"));
  lines.push("");

  for (const attachment of input.attachments ?? []) {
    lines.push(`--${boundary}`);
    lines.push(`Content-Type: ${attachment.mimeType}; name="${sanitizeFilename(attachment.filename)}"`);
    lines.push("Content-Transfer-Encoding: base64");
    lines.push(`Content-Disposition: attachment; filename="${sanitizeFilename(attachment.filename)}"`);
    lines.push("");
    const base64 = attachment.data.toString("base64").replace(/(.{76})/g, "$1\r\n");
    lines.push(base64);
    lines.push("");
  }

  lines.push(`--${boundary}--`);
  lines.push("");
  return lines.join("\r\n");
}

export async function sendGmailRaw(
  userId: string,
  message: { to: string; subject: string; body: string; attachments?: EmailAttachment[] },
) {
  const { accessToken, from } = await getAccessToken(userId);
  const mime = buildMimeMessage({
    from,
    to: message.to,
    subject: message.subject,
    body: message.body,
    attachments: message.attachments,
  });
  const raw = Buffer.from(mime, "utf8").toString("base64url");

  const response = await fetch("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
    method: "POST",
    headers: {
      authorization: `Bearer ${accessToken}`,
      "content-type": "application/json",
    },
    body: JSON.stringify({ raw }),
  });
  const data = (await response.json()) as { id?: string; error?: { message?: string } };
  if (!response.ok) {
    throw new Error(data.error?.message || `Gmail API returned HTTP ${response.status}`);
  }
  return { messageId: data.id ?? null, from };
}
