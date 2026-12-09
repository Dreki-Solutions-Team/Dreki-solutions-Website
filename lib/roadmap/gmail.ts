// Gmail API send for one Google account, using a stored OAuth refresh token.
// Same flow as lib/voice/delivery.mjs: exchange the refresh token at
// oauth2.googleapis.com/token, then POST users/me/messages/send with a
// base64url MIME message. Docs checked 2026-12-09.

import { createHash, randomBytes } from "node:crypto";
import { GMAIL_SEND_SCOPE, type GmailCredentials } from "./config.ts";
import type { Fetch } from "./clickup.ts";

export class GmailSendError extends Error {
  /** True when Gmail certainly did not send, so a retry is safe. */
  readonly definitelyNotSent: boolean;
  constructor(message: string, definitelyNotSent: boolean) {
    super(message);
    this.name = "GmailSendError";
    this.definitelyNotSent = definitelyNotSent;
  }
}

export interface OutgoingEmail {
  fromName: string;
  from: string;
  to: string;
  replyTo?: string;
  subject: string;
  text: string;
  html: string;
  /** Extra headers such as List-Unsubscribe. Values are checked for CR/LF. */
  headers?: Record<string, string>;
  /** Stable key so the same message keeps the same Message-ID. */
  key: string;
}

const HEADER_SAFE = /^[^\r\n]*$/u;
const ADDRESS = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/u;

export function encodeHeaderValue(value: string): string {
  const clean = value.replace(/\s+/gu, " ").trim();
  return /^[ -~]*$/u.test(clean)
    ? clean
    : `=?UTF-8?B?${Buffer.from(clean, "utf8").toString("base64")}?=`;
}

function base64Lines(content: string): string {
  return (Buffer.from(content, "utf8").toString("base64").match(/.{1,76}/gu) ?? []).join("\r\n");
}

export function buildMime(email: OutgoingEmail): string {
  for (const address of [email.from, email.to, email.replyTo ?? email.from]) {
    if (!ADDRESS.test(address)) throw new GmailSendError("Invalid email address", true);
  }
  const extra = Object.entries(email.headers ?? {});
  for (const [name, headerValue] of [["Subject", email.subject], ...extra]) {
    if (!HEADER_SAFE.test(name) || !HEADER_SAFE.test(headerValue)) {
      throw new GmailSendError("Unsafe email header", true);
    }
  }
  const domain = email.from.split("@")[1];
  const id = createHash("sha256").update(email.key).digest("hex").slice(0, 32);
  const boundary = `dreki-${randomBytes(12).toString("hex")}`;
  const fromName = encodeHeaderValue(email.fromName).replace(/"/gu, "");
  const lines = [
    `From: "${fromName}" <${email.from}>`,
    `To: ${email.to}`,
    `Reply-To: ${email.replyTo ?? email.from}`,
    `Subject: ${encodeHeaderValue(email.subject)}`,
    `Message-ID: <roadmap-${id}@${domain}>`,
    `Date: ${new Date().toUTCString()}`,
    ...extra.map(([name, headerValue]) => `${name}: ${headerValue}`),
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
    "",
    `--${boundary}`,
    "Content-Type: text/plain; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(email.text),
    `--${boundary}`,
    "Content-Type: text/html; charset=utf-8",
    "Content-Transfer-Encoding: base64",
    "",
    base64Lines(email.html),
    `--${boundary}--`,
    "",
  ];
  return lines.join("\r\n");
}

async function readJson(response: Response): Promise<Record<string, unknown>> {
  const text = await response.text();
  if (text.length > 262_144) throw new Error("Response too large");
  return text ? (JSON.parse(text) as Record<string, unknown>) : {};
}

/**
 * Sends one email and returns the Gmail message id. The credential must carry
 * exactly the gmail.send scope and name the From address as its sender.
 */
export async function sendGmail(
  credentials: GmailCredentials,
  email: OutgoingEmail,
  request: Fetch = fetch,
): Promise<string> {
  if (
    credentials.scope !== GMAIL_SEND_SCOPE ||
    credentials.sender.trim().toLowerCase() !== email.from.toLowerCase()
  ) {
    throw new GmailSendError("Gmail credential scope or sender does not match", true);
  }
  const mime = buildMime(email);

  let accessToken: string;
  try {
    const response = await request("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "refresh_token",
        client_id: credentials.client_id,
        client_secret: credentials.client_secret,
        refresh_token: credentials.refresh_token,
      }),
      redirect: "error",
      signal: AbortSignal.timeout(8_000),
    });
    const token = await readJson(response);
    if (!response.ok || typeof token.access_token !== "string" || !token.access_token) {
      throw new Error("No access token");
    }
    accessToken = token.access_token;
  } catch {
    throw new GmailSendError("Gmail authorization failed (refresh token)", true);
  }

  let response: Response;
  try {
    response = await request("https://gmail.googleapis.com/gmail/v1/users/me/messages/send", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ raw: Buffer.from(mime, "utf8").toString("base64url") }),
      redirect: "error",
      signal: AbortSignal.timeout(15_000),
    });
  } catch {
    // The request may have reached Gmail before the connection dropped.
    throw new GmailSendError("Gmail send did not confirm", false);
  }
  let receipt: Record<string, unknown> = {};
  try {
    receipt = await readJson(response);
  } catch {
    throw new GmailSendError("Gmail send response unreadable", !response.ok && response.status < 500);
  }
  if (!response.ok) {
    throw new GmailSendError(`Gmail send rejected with ${response.status}`, response.status < 500);
  }
  if (typeof receipt.id !== "string" || !receipt.id || receipt.id.length > 200) {
    throw new GmailSendError("Gmail send returned no message id", false);
  }
  return receipt.id;
}
