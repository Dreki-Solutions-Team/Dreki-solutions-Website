// Turns the roadmap Brett approved into a branded HTML email plus a plain-text
// version, and adds the footer every marketing email must carry: a working
// unsubscribe link and the postal address (CAN-SPAM, and our Privacy Policy).

import { createHmac, timingSafeEqual } from "node:crypto";
import { ASSUMPTIONS_TITLE, MISSING_TITLE, SECTION_TITLES } from "./draft.ts";

export const SITE_ORIGIN = "https://www.dreki-solutions.ai";
export const DISCLAIMER =
  "This roadmap is general marketing guidance based on the information you provided. It is not financial, legal or regulatory advice. Targets are estimates, not guarantees.";

// ---------------------------------------------------------------------------
// Signed unsubscribe tokens. The token names the ClickUp task, so the
// unsubscribe can be recorded on the right record without exposing an email.

function signature(secret: string, taskId: string) {
  return createHmac("sha256", secret).update(`roadmap-unsubscribe:${taskId}`).digest("base64url");
}

export function unsubscribeToken(secret: string, taskId: string): string {
  return `${Buffer.from(taskId, "utf8").toString("base64url")}.${signature(secret, taskId)}`;
}

export function verifyUnsubscribeToken(secret: string, token: unknown): string | null {
  if (typeof token !== "string" || token.length > 300) return null;
  const [encoded, sig] = token.split(".");
  if (!encoded || !sig) return null;
  const taskId = Buffer.from(encoded, "base64url").toString("utf8");
  if (!/^[A-Za-z0-9_-]{1,64}$/u.test(taskId)) return null;
  const expected = Buffer.from(signature(secret, taskId));
  const actual = Buffer.from(sig);
  return expected.length === actual.length && timingSafeEqual(expected, actual) ? taskId : null;
}

export function unsubscribeUrls(secret: string, taskId: string) {
  const token = encodeURIComponent(unsubscribeToken(secret, taskId));
  return {
    page: `${SITE_ORIGIN}/roadmap/unsubscribe?t=${token}`,
    oneClick: `${SITE_ORIGIN}/api/roadmap/unsubscribe?t=${token}`,
  };
}

// ---------------------------------------------------------------------------
// Light markdown to HTML. Only what the draft uses: ## and ### headings, the
// known section titles, "- " bullets, "1. " lists, **bold**, and bare URLs.

const COLORS = {
  page: "#f4f1ea",
  card: "#fffdf8",
  ink: "#1c1b19",
  muted: "#5b574f",
  gold: "#8a6420",
  bar: "#0c0c0b",
  barText: "#e6b85b",
  rule: "#e3dccb",
};

export function escapeHtml(value: string): string {
  return value
    .replace(/&/gu, "&amp;")
    .replace(/</gu, "&lt;")
    .replace(/>/gu, "&gt;")
    .replace(/"/gu, "&quot;")
    .replace(/'/gu, "&#39;");
}

function inline(value: string): string {
  let html = escapeHtml(value);
  html = html.replace(/\*\*(.+?)\*\*/gu, "<strong>$1</strong>");
  html = html.replace(
    /\bhttps:\/\/[A-Za-z0-9.-]+(?:\/[A-Za-z0-9._~%!$&'()*+,;=:@/?#-]*)?/gu,
    (url) => {
      const trimmed = url.replace(/[.,;:!?)]+$/u, "");
      const rest = url.slice(trimmed.length);
      return `<a href="${trimmed}" style="color:${COLORS.gold};text-decoration:underline">${trimmed}</a>${rest}`;
    },
  );
  return html;
}

const KNOWN_HEADINGS = [...SECTION_TITLES, ASSUMPTIONS_TITLE, MISSING_TITLE].map((title) =>
  title.replace(/^\d\.\s*/u, "").toLowerCase(),
);

function headingLevel(line: string): { level: 2 | 3; text: string } | null {
  const trimmed = line.trim();
  const hashes = trimmed.match(/^(#{2,3})\s+(.*)$/u);
  if (hashes) return { level: hashes[1].length === 2 ? 2 : 3, text: hashes[2].trim() };
  const bare = trimmed.replace(/^\d\.\s*/u, "").toLowerCase();
  if (KNOWN_HEADINGS.includes(bare)) return { level: 2, text: trimmed };
  if (/^days \d{1,2} to \d{1,2}$/iu.test(trimmed)) return { level: 3, text: trimmed };
  return null;
}

export function markdownToHtml(markdown: string): string {
  const out: string[] = [];
  const state: { paragraph: string[]; ordered: boolean; items: string[] } = {
    paragraph: [],
    ordered: false,
    items: [],
  };
  const p = `margin:0 0 14px;font-size:16px;line-height:1.6;color:${COLORS.ink}`;

  const flushParagraph = () => {
    if (state.paragraph.length) {
      out.push(`<p style="${p}">${state.paragraph.map(inline).join("<br>")}</p>`);
    }
    state.paragraph = [];
  };
  const flushList = () => {
    if (!state.items.length) return;
    const tag = state.ordered ? "ol" : "ul";
    out.push(
      `<${tag} style="margin:0 0 14px;padding-left:22px;color:${COLORS.ink}">${state.items
        .map((item) => `<li style="margin:0 0 8px;font-size:16px;line-height:1.55">${inline(item)}</li>`)
        .join("")}</${tag}>`,
    );
    state.items = [];
  };

  for (const line of markdown.replace(/\r\n?/gu, "\n").split("\n")) {
    const heading = headingLevel(line);
    const bullet = line.match(/^\s*[-*]\s+(.*)$/u);
    const numbered = line.match(/^\s*\d{1,2}[.)]\s+(.*)$/u);
    if (!line.trim()) {
      flushParagraph();
      flushList();
    } else if (heading) {
      flushParagraph();
      flushList();
      out.push(
        heading.level === 2
          ? `<h2 style="margin:28px 0 10px;font-family:Georgia,'Times New Roman',serif;font-size:21px;line-height:1.3;color:${COLORS.gold};letter-spacing:.02em">${inline(heading.text)}</h2>`
          : `<h3 style="margin:18px 0 8px;font-size:16px;line-height:1.4;color:${COLORS.ink};text-transform:uppercase;letter-spacing:.06em">${inline(heading.text)}</h3>`,
      );
    } else if (bullet || numbered) {
      flushParagraph();
      const ordered = !bullet;
      if (state.items.length && state.ordered !== ordered) flushList();
      state.ordered = ordered;
      state.items.push((bullet ?? numbered)![1]);
    } else {
      flushList();
      state.paragraph.push(line.trim());
    }
  }
  flushParagraph();
  flushList();
  return out.join("\n");
}

export function markdownToText(markdown: string): string {
  return markdown
    .replace(/\r\n?/gu, "\n")
    .split("\n")
    .map((line) => {
      const heading = headingLevel(line);
      if (heading) return heading.level === 2 ? `\n${heading.text.toUpperCase()}` : heading.text;
      return line.replace(/\*\*(.+?)\*\*/gu, "$1");
    })
    .join("\n")
    .replace(/\n{3,}/gu, "\n\n")
    .trim();
}

export interface FooterInput {
  postalAddress: string;
  unsubscribePage: string;
  replyEmail: string;
}

export function footerText(footer: FooterInput): string {
  return [
    "--",
    "You're getting this because you asked for a free 90-day ad roadmap at dreki-solutions.ai and agreed to roadmap and marketing emails.",
    `Unsubscribe from marketing emails: ${footer.unsubscribePage} (or reply "unsubscribe").`,
    `Dreki Solutions LLC, ${footer.postalAddress.replace(/\s*\n\s*/gu, ", ")}`,
    DISCLAIMER,
  ].join("\n");
}

export function renderRoadmapEmail(body: string, footer: FooterInput) {
  if (!footer.postalAddress.trim()) {
    throw new Error("Postal address is required in every roadmap email");
  }
  const address = escapeHtml(footer.postalAddress).replace(/\s*\n\s*/gu, "<br>");
  const small = `margin:0 0 8px;font-size:12px;line-height:1.55;color:${COLORS.muted}`;
  const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="color-scheme" content="light"><title>Your 90-day ad roadmap</title></head>
<body style="margin:0;padding:0;background:${COLORS.page}">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${COLORS.page}"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:640px;background:${COLORS.card};border:1px solid ${COLORS.rule}">
<tr><td style="background:${COLORS.bar};padding:18px 28px;font-family:Georgia,'Times New Roman',serif;font-size:15px;letter-spacing:.24em;color:${COLORS.barText}">DREKI SOLUTIONS</td></tr>
<tr><td style="padding:28px;font-family:Arial,Helvetica,sans-serif">
${markdownToHtml(body)}
</td></tr>
<tr><td style="padding:18px 28px 26px;border-top:1px solid ${COLORS.rule};font-family:Arial,Helvetica,sans-serif">
<p style="${small}">You're getting this because you asked for a free 90-day ad roadmap at dreki-solutions.ai and agreed to roadmap and marketing emails.</p>
<p style="${small}"><a href="${escapeHtml(footer.unsubscribePage)}" style="color:${COLORS.gold};text-decoration:underline">Unsubscribe from marketing emails</a>, or reply "unsubscribe" to ${escapeHtml(footer.replyEmail)}.</p>
<p style="${small}">Dreki Solutions LLC<br>${address}</p>
<p style="${small}">${escapeHtml(DISCLAIMER)}</p>
</td></tr>
</table></td></tr></table>
</body></html>`;
  const text = `${markdownToText(body)}\n\n${footerText(footer)}\n`;
  return { html, text };
}
