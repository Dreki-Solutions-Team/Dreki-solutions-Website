// The roadmap pipeline. ClickUp is the system of record:
//   New -> Needs review -> Approved -> Sent, plus Error and Unqualified.
// Nothing reaches a maker without Brett moving the task to Approved.
// No submission is dropped: if ClickUp is down, the full answers go to Brett
// by email; if drafting or sending fails, the task goes to Error and Brett
// gets an alert.

import { PRIVACY_VERSION, TERMS_VERSION } from "../audit/content.ts";
import {
  ClickUpClient,
  hasTag,
  mapCustomFields,
  STATUS,
  statusOf,
  TAG,
  type ClickUpTask,
  type Fetch,
} from "./clickup.ts";
import type { RoadmapConfig } from "./config.ts";
import { DRAFT_MARKER, parseApprovedComment, renderDraftComment } from "./draft.ts";
import { escapeHtml, renderRoadmapEmail, unsubscribeUrls } from "./email.ts";
import { computeFacts, LEAK_RULES } from "./facts.ts";
import { generateRoadmap, type MessagesClient } from "./generate.ts";
import { GmailSendError, sendGmail, type OutgoingEmail } from "./gmail.ts";
import {
  AGE_CONSENT_TEXT,
  DELIVERY_NOTICE_TEXT,
  MARKETING_CONSENT_TEXT,
  ROADMAP_QUESTIONS,
} from "./questions.ts";
import { isUnqualified, validateRoadmapRequest, type RoadmapRequest } from "./validation.ts";

export const FROM_NAME = "Brett Moser";
export const DRAFT_RETRY_AFTER_MS = 6 * 60_000;
export const SEND_RETRY_AFTER_MS = 10 * 60_000;
export const REVIEW_REMINDER_AFTER_MS = 12 * 60 * 60_000;

export interface PipelineDeps {
  config: RoadmapConfig;
  clickup: ClickUpClient;
  sendEmail: (email: OutgoingEmail) => Promise<string>;
  anthropic: MessagesClient | null;
  now: () => Date;
}

export function createPipelineDeps(
  config: RoadmapConfig,
  options: { fetch?: Fetch; anthropic?: MessagesClient | null; now?: () => Date } = {},
): PipelineDeps {
  const request = options.fetch ?? fetch;
  return {
    config,
    clickup: new ClickUpClient(config.clickupToken, request),
    sendEmail: (email) => sendGmail(config.gmail, email, request),
    anthropic: options.anthropic ?? null,
    now: options.now ?? (() => new Date()),
  };
}

export interface ConsentRecord {
  ageConsent: { shown: string; value: boolean };
  marketingConsent: { shown: string; value: boolean };
  /** The delivery line shown under the boxes, with the Privacy and Terms links. */
  deliveryNotice: string;
  consentedAt: string;
  termsVersion: string;
  privacyVersion: string;
  formPath: string;
  submissionId: string;
}

export function buildConsentRecord(request: RoadmapRequest, now: Date): ConsentRecord {
  return {
    ageConsent: { shown: AGE_CONSENT_TEXT, value: request.ageConsent },
    marketingConsent: { shown: MARKETING_CONSENT_TEXT, value: request.marketingConsent },
    deliveryNotice: DELIVERY_NOTICE_TEXT,
    consentedAt: now.toISOString(),
    termsVersion: TERMS_VERSION,
    privacyVersion: PRIVACY_VERSION,
    formPath: "/roadmap/start",
    submissionId: request.submissionId,
  };
}

/** The answers without the one-time Turnstile token. */
function storedAnswers(request: RoadmapRequest) {
  const { turnstileToken: _token, ...rest } = request;
  void _token;
  return rest;
}

function answerLines(request: RoadmapRequest): string[] {
  const value = (id: string): string => {
    switch (id) {
      case "productType":
        return request.productType === "Other"
          ? `Other: ${request.productTypeOther}`
          : request.productType;
      case "channels":
        return request.channels
          .map((item) => (item === "Other" ? `Other: ${request.channelsOther}` : item))
          .join("; ");
      case "setup":
        return request.setup.join("; ");
      case "orderAndMargin":
        return `Average order $${request.averageOrder}. Margin ${request.margin === null ? "not given" : `${request.margin}%`}.`;
      case "contact":
        return `${request.firstName}, ${request.businessName}, ${request.email}`;
      default: {
        const answer = (request as unknown as Record<string, unknown>)[id];
        return typeof answer === "string" && answer ? answer : "Not answered";
      }
    }
  };
  return ROADMAP_QUESTIONS.map(
    (question) => `**Q${question.number}. ${question.question}**\n${value(question.id)}\n`,
  );
}

export function buildTaskDescription(request: RoadmapRequest, consent: ConsentRecord): string {
  const facts = computeFacts(request);
  const json = JSON.stringify({ answers: storedAnswers(request), consent }, null, 2).replace(
    /`/gu,
    "\\u0060",
  );
  return [
    "## Roadmap request",
    `Submitted: ${consent.consentedAt}`,
    `Submission ID: ${request.submissionId}`,
    `Revenue band: ${request.revenue}${isUnqualified(request) ? " (unqualified: under $10K, newsletter CTA)" : ""}`,
    `One Leak (by the method): ${LEAK_RULES[facts.leak].label}`,
    "",
    "## Answers",
    ...answerLines(request),
    "## Consent record",
    `- Checkbox 1 (required) shown: "${consent.ageConsent.shown}" Value: ${consent.ageConsent.value ? "checked" : "not checked"}`,
    `- Checkbox 2 (optional) shown: "${consent.marketingConsent.shown}" Value: ${consent.marketingConsent.value ? "checked" : "not checked"}`,
    `- Marketing tips: ${consent.marketingConsent.value ? "yes, opted in (tag tips-opt-in)" : "no. Send the roadmap only, no marketing."}`,
    `- Notice shown under the boxes: "${consent.deliveryNotice}"`,
    `- Recorded at (server, UTC): ${consent.consentedAt}`,
    `- Terms version: ${consent.termsVersion}`,
    `- Privacy version: ${consent.privacyVersion}`,
    `- Form: ${consent.formPath}`,
    "",
    "## Machine copy (do not edit)",
    "```json",
    json,
    "```",
  ].join("\n");
}

/** Reads the answers back from a task description for retries. */
export function parseStoredRequest(task: ClickUpTask): RoadmapRequest | null {
  const source = task.markdown_description || task.description || "";
  const match = source.match(/```json\s*\n([\s\S]*?)\n```/u);
  if (!match) return null;
  try {
    const parsed = JSON.parse(match[1]) as { answers?: Record<string, unknown> };
    if (!parsed.answers) return null;
    return validateRoadmapRequest({
      ...parsed.answers,
      fax: "",
      elapsedMs: Number.MAX_SAFE_INTEGER,
      turnstileToken: "",
      ageConsent: true,
      // Keep what they chose. A retry must never turn a "no" into a "yes".
      marketingConsent: parsed.answers.marketingConsent === true,
    });
  } catch {
    return null;
  }
}

export function taskName(request: Pick<RoadmapRequest, "businessName" | "firstName">) {
  return `${request.businessName} (${request.firstName})`;
}

// ---------------------------------------------------------------------------
// Alerts to Brett. Best effort: an alert failure is logged, never thrown.

export async function alertBrett(
  deps: PipelineDeps,
  subject: string,
  lines: string[],
  key: string,
): Promise<boolean> {
  const text = lines.join("\n");
  try {
    await deps.sendEmail({
      fromName: "Dreki roadmap pipeline",
      from: deps.config.fromEmail,
      to: deps.config.alertEmail,
      subject: `[Roadmap] ${subject}`,
      text,
      html: `<pre style="font:14px/1.5 Menlo,Consolas,monospace;white-space:pre-wrap">${escapeHtml(text)}</pre>`,
      key: `alert:${key}`,
    });
    return true;
  } catch (error) {
    console.error("Roadmap alert email failed", error instanceof Error ? error.message : error);
    return false;
  }
}

async function markError(deps: PipelineDeps, task: ClickUpTask | { id: string; name: string }, reason: string) {
  const { clickup } = deps;
  await clickup.setStatus(task.id, STATUS.error).catch(() => undefined);
  await clickup
    .comment(task.id, `Roadmap pipeline error: ${reason}\nFix the cause, then move this task to New (to redraft) or Approved (to send).`)
    .catch(() => undefined);
  const url = "url" in task && task.url ? task.url : `https://app.clickup.com/t/${task.id}`;
  await alertBrett(deps, `Error: ${task.name}`, [`Task: ${task.name}`, url, "", reason], `error:${task.id}:${reason}`);
}

// ---------------------------------------------------------------------------
// 1. Submit

export interface SubmitResult {
  taskId: string | null;
  /** True when ClickUp failed but the answers reached Brett by email. */
  captured: boolean;
}

export async function submitRoadmap(deps: PipelineDeps, request: RoadmapRequest): Promise<SubmitResult> {
  const now = deps.now();
  const consent = buildConsentRecord(request, now);
  const description = buildTaskDescription(request, consent);
  const facts = computeFacts(request);
  try {
    const fields = await deps.clickup.fields(deps.config.listId).catch(() => []);
    const task = await deps.clickup.createTask(deps.config.listId, {
      name: taskName(request),
      markdown_content: description,
      status: STATUS.new,
      tags: [
        ...(facts.unqualified ? [TAG.unqualified] : []),
        ...(request.marketingConsent ? [TAG.tipsOptIn] : []),
      ],
      notify_all: false,
      custom_fields: mapCustomFields(fields, {
        "Product type": request.productType,
        "Revenue band": request.revenue,
        "Ad budget band": request.adBudget,
        AOV: request.averageOrder,
        "Margin %": request.margin,
        Email: request.email,
        Website: request.website,
        "First name": request.firstName,
        "Business name": request.businessName,
        "Submission ID": request.submissionId,
        "One Leak": LEAK_RULES[facts.leak].label,
      }),
    });
    if (!task.id) throw new Error("ClickUp returned no task id");
    return { taskId: task.id, captured: true };
  } catch (error) {
    const reason = error instanceof Error ? error.message : "unknown error";
    const captured = await alertBrett(
      deps,
      `ClickUp failed, answers attached: ${taskName(request)}`,
      [
        `ClickUp could not save this roadmap request (${reason}).`,
        "Create the task by hand from the answers below, then move it to New.",
        "",
        description,
      ],
      `submit:${request.submissionId}`,
    );
    return { taskId: null, captured };
  }
}

// ---------------------------------------------------------------------------
// 2. Draft

export type StepResult = "done" | "skipped" | "error";

export async function draftRoadmapForTask(
  deps: PipelineDeps,
  taskId: string,
  known?: RoadmapRequest,
): Promise<StepResult> {
  const task = await deps.clickup.getTask(taskId);
  if (statusOf(task) !== STATUS.new) return "skipped";
  const request = known ?? parseStoredRequest(task);
  if (!request) {
    await markError(deps, task, "The answers in the task description could not be read.");
    return "error";
  }
  if (!deps.anthropic) {
    await markError(deps, task, "ANTHROPIC_API_KEY is not configured, so no draft was made.");
    return "error";
  }
  try {
    const generated = await generateRoadmap(request, deps.anthropic);
    const comment = renderDraftComment(
      generated.draft,
      {
        firstName: request.firstName,
        businessName: request.businessName,
        unqualified: generated.facts.unqualified,
      },
      generated.warnings,
    );
    await deps.clickup.comment(task.id, comment);
    await deps.clickup.setStatus(task.id, STATUS.needsReview);
    return "done";
  } catch (error) {
    const problems =
      error && typeof error === "object" && "problems" in error && Array.isArray(error.problems)
        ? ` ${error.problems.join(" ")}`
        : "";
    const reason = `${error instanceof Error ? error.message : "Draft failed."}${problems}`;
    await markError(deps, task, reason);
    return "error";
  }
}

// ---------------------------------------------------------------------------
// 3. Send (after Brett approves)

function findDraftComment(comments: Array<{ comment_text: string; date: string }>) {
  return [...comments]
    .filter((comment) => comment.comment_text?.includes(DRAFT_MARKER))
    .sort((a, b) => Number(b.date) - Number(a.date))[0];
}

export async function sendApprovedRoadmap(deps: PipelineDeps, taskId: string): Promise<StepResult> {
  const { clickup, config } = deps;
  const task = await clickup.getTask(taskId);
  if (statusOf(task) !== STATUS.approved) return "skipped";
  if (hasTag(task, TAG.sent)) {
    await clickup.setStatus(task.id, STATUS.sent).catch(() => undefined);
    return "skipped";
  }
  if (hasTag(task, TAG.sending)) return "skipped";
  if (!config.postalAddress.trim()) {
    await markError(deps, task, "ROADMAP_POSTAL_ADDRESS is not set. Every roadmap email must include the postal address, so nothing was sent.");
    return "error";
  }
  const request = parseStoredRequest(task);
  if (!request) {
    await markError(deps, task, "The answers in the task description could not be read, so the recipient is unknown.");
    return "error";
  }
  const draft = findDraftComment(await clickup.comments(task.id));
  const approved = draft ? parseApprovedComment(draft.comment_text) : null;
  if (!approved) {
    await markError(deps, task, `No usable "${DRAFT_MARKER}" comment with a Subject line and the email line was found.`);
    return "error";
  }

  await clickup.addTag(task.id, TAG.sending);
  const links = unsubscribeUrls(config.signingSecret, task.id);
  const { html, text } = renderRoadmapEmail(approved.body, {
    postalAddress: config.postalAddress,
    unsubscribePage: links.page,
    replyEmail: config.fromEmail,
  });
  let messageId: string;
  try {
    messageId = await deps.sendEmail({
      fromName: FROM_NAME,
      from: config.fromEmail,
      to: request.email,
      replyTo: config.fromEmail,
      subject: approved.subject,
      text,
      html,
      headers: {
        "List-Unsubscribe": `<${links.oneClick}>, <mailto:${config.fromEmail}?subject=unsubscribe>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      },
      key: `roadmap:${task.id}`,
    });
  } catch (error) {
    const sure = error instanceof GmailSendError && error.definitelyNotSent;
    if (sure) await clickup.removeTag(task.id, TAG.sending).catch(() => undefined);
    await markError(
      deps,
      task,
      sure
        ? `Gmail did not send (${error instanceof Error ? error.message : "unknown"}).`
        : `Gmail may have sent this email but did not confirm. Check the Sent folder for "${approved.subject}" before trying again. To resend, remove the ${TAG.sending} tag and move the task to Approved.`,
    );
    return "error";
  }

  const sentAt = deps.now();
  await clickup.addTag(task.id, TAG.sent).catch(() => undefined);
  await clickup.removeTag(task.id, TAG.sending).catch(() => undefined);
  await clickup
    .comment(task.id, `Roadmap sent to ${request.email} at ${sentAt.toISOString()}. Gmail message id: ${messageId}`)
    .catch(() => undefined);
  const fields = await clickup.fields(config.listId).catch(() => []);
  const sentField = mapCustomFields(fields, { "Sent at": sentAt.getTime() })[0];
  if (sentField) await clickup.setField(task.id, sentField.id, sentField.value).catch(() => undefined);
  await clickup.setStatus(task.id, STATUS.sent).catch(async () => {
    await alertBrett(deps, `Sent but status not updated: ${task.name}`, [
      `The roadmap went to ${request.email}, but ClickUp would not move the task to Sent. Move it by hand. Do not re-approve it.`,
    ], `sent-status:${task.id}`);
  });
  return "done";
}

// ---------------------------------------------------------------------------
// 4. Sweep (cron): retry missed drafts and sends, remind Brett at 12 hours.

export interface SweepReport {
  drafted: number;
  sent: number;
  reminded: number;
  stuckSends: number;
  failures: number;
}

const age = (now: number, stamp: string | undefined) => (stamp ? now - Number(stamp) : 0);

export async function runRoadmapSweep(deps: PipelineDeps): Promise<SweepReport> {
  const { clickup, config } = deps;
  const now = deps.now().getTime();
  const report: SweepReport = { drafted: 0, sent: 0, reminded: 0, stuckSends: 0, failures: 0 };

  const tally = (result: StepResult, key: "drafted" | "sent") => {
    if (result === "done") report[key]++;
    if (result === "error") report.failures++;
  };

  const fresh = await clickup.tasksInStatus(config.listId, [STATUS.new]);
  for (const task of fresh.filter((t) => age(now, t.date_created) > DRAFT_RETRY_AFTER_MS).slice(0, 3)) {
    tally(await draftRoadmapForTask(deps, task.id).catch(() => "error" as const), "drafted");
  }

  const approved = await clickup.tasksInStatus(config.listId, [STATUS.approved]);
  for (const task of approved.filter((t) => age(now, t.date_updated) > SEND_RETRY_AFTER_MS).slice(0, 5)) {
    if (hasTag(task, TAG.sending)) {
      report.stuckSends++;
      await markError(deps, task, `A send started but never finished. Check the Gmail Sent folder before resending. To resend, remove the ${TAG.sending} tag and move the task to Approved.`);
      continue;
    }
    tally(await sendApprovedRoadmap(deps, task.id).catch(() => "error" as const), "sent");
  }

  const waiting = await clickup.tasksInStatus(config.listId, [STATUS.needsReview]);
  const overdue = waiting.filter(
    (task) => !hasTag(task, TAG.reminded) && age(now, task.date_updated) > REVIEW_REMINDER_AFTER_MS,
  );
  if (overdue.length) {
    const lines = [
      `${overdue.length} roadmap${overdue.length === 1 ? "" : "s"} waiting over 12 hours for review. The public promise is 24 hours.`,
      "",
      ...overdue.map((task) => `- ${task.name}: ${task.url ?? `https://app.clickup.com/t/${task.id}`}`),
    ];
    const ok = await alertBrett(deps, `${overdue.length} waiting for review`, lines, `remind:${overdue.map((t) => t.id).join(",")}`);
    if (ok) {
      for (const task of overdue) await clickup.addTag(task.id, TAG.reminded).catch(() => undefined);
      report.reminded = overdue.length;
    }
  }
  return report;
}

// ---------------------------------------------------------------------------
// 5. Unsubscribe

export async function recordUnsubscribe(deps: PipelineDeps, taskId: string): Promise<boolean> {
  const at = deps.now().toISOString();
  try {
    await deps.clickup.addTag(taskId, TAG.unsubscribed);
    await deps.clickup
      .comment(taskId, `Unsubscribed from marketing emails via the email link at ${at}. Do not send marketing tips to this address.`)
      .catch(() => undefined);
    return true;
  } catch {
    return alertBrett(
      deps,
      "Unsubscribe not recorded in ClickUp",
      [`Task ${taskId} asked to unsubscribe at ${at}.`, `Add the "${TAG.unsubscribed}" tag by hand within 10 business days.`],
      `unsub:${taskId}`,
    );
  }
}
