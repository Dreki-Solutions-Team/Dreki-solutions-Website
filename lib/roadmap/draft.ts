// The roadmap draft: the JSON shape the model returns, its validation, and the
// editable text Brett reviews in ClickUp. Whatever Brett leaves in that ClickUp
// comment is what gets emailed, so the email is rendered from the comment.

import { BANNED_WORDS, METHOD_STEPS, MISTAKES } from "./prompt.ts";
import { formatUsd, type RoadmapFacts } from "./facts.ts";

export interface RoadmapMove {
  method_step: (typeof METHOD_STEPS)[number];
  title: string;
  detail: string;
}

export interface RoadmapWeek {
  week: string;
  plan: string;
}

export interface RoadmapBlock {
  block: string;
  weeks: RoadmapWeek[];
  checkpoint: string;
}

export interface RoadmapDraft {
  target: string;
  one_leak: string;
  ad_math: string;
  hero_product: string;
  first_three_moves: RoadmapMove[];
  sequence: RoadmapBlock[];
  mistake_to_skip: string;
  assumptions: string[];
  missing_info: string[];
}

const text = { type: "string" } as const;

/** JSON schema sent as output_config.format. */
export const ROADMAP_JSON_SCHEMA = {
  type: "object",
  additionalProperties: false,
  required: [
    "target",
    "one_leak",
    "ad_math",
    "hero_product",
    "first_three_moves",
    "sequence",
    "mistake_to_skip",
    "assumptions",
    "missing_info",
  ],
  properties: {
    target: text,
    one_leak: text,
    ad_math: text,
    hero_product: text,
    first_three_moves: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["method_step", "title", "detail"],
        properties: {
          method_step: { type: "string", enum: [...METHOD_STEPS] },
          title: text,
          detail: text,
        },
      },
    },
    sequence: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        required: ["block", "weeks", "checkpoint"],
        properties: {
          block: text,
          weeks: {
            type: "array",
            items: {
              type: "object",
              additionalProperties: false,
              required: ["week", "plan"],
              properties: { week: text, plan: text },
            },
          },
          checkpoint: text,
        },
      },
    },
    mistake_to_skip: text,
    assumptions: { type: "array", items: text },
    missing_info: { type: "array", items: text },
  },
} as const;

export const SECTION_TITLES = [
  "1. Your 90-Day Target",
  "2. Your One Leak",
  "3. Your Ad Math",
  "4. Your Hero Product",
  "5. Your First 3 Moves",
  "6. Your 90-Day Sequence",
  "7. The Mistake to Skip",
] as const;
export const ASSUMPTIONS_TITLE = "Assumptions I made";
export const MISSING_TITLE = "What would sharpen this";

const EM_DASH = /—/gu;
const BANNED_PATTERNS: Array<[string, RegExp]> = BANNED_WORDS.map((word) => {
  const stem: Record<string, string> = {
    unlock: "unlock\\w*",
    skyrocket: "skyrocket\\w*",
    explode: "explod(e|es|ed|ing)",
    secret: "secrets?",
    hack: "hack(s|ed|ing)?",
    scale: "scal(e|es|ed|ing)",
    guru: "gurus?",
  };
  const body = stem[word] ?? word.replace(/[-\s]/gu, "[-\\s]");
  return [word, new RegExp(`\\b${body}\\b`, "iu")];
});
const PROMISE_PATTERNS = [
  /\bguarantee/iu,
  /\byou will (get|make|sell|earn|see)\b/iu,
  /\byou'll (get|make|sell|earn|see) \d/iu,
  /\bdouble your (sales|revenue)\b/iu,
  /\bsell out\b/iu,
];

/** Banned words found in a piece of copy. Used for drafts and page copy tests. */
export function findBannedWords(copy: string): string[] {
  return BANNED_PATTERNS.filter(([, pattern]) => pattern.test(copy)).map(([word]) => word);
}

export function hasEmDash(copy: string): boolean {
  return /—/u.test(copy);
}

/** Replaces em dashes with commas so a single stray dash never blocks a draft. */
export function removeEmDashes(copy: string): string {
  return copy
    .replace(/\s*—\s*/gu, ", ")
    .replace(/,\s*,/gu, ",")
    .replace(/,\s*([.!?])/gu, "$1");
}

function cleanString(value: unknown, max: number): string | null {
  if (typeof value !== "string") return null;
  const clean = removeEmDashes(value.replace(/\r\n?/gu, "\n")).trim();
  return clean && clean.length <= max ? clean : null;
}

export interface DraftCheck {
  draft: RoadmapDraft | null;
  errors: string[];
  warnings: string[];
}

/**
 * Validates and normalizes a parsed model response. Errors mean the draft is
 * unusable and should be retried. Warnings go to Brett with the draft.
 */
export function checkDraft(input: unknown, facts: RoadmapFacts): DraftCheck {
  const errors: string[] = [];
  const warnings: string[] = [];
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return { draft: null, errors: ["Response was not a JSON object."], warnings };
  }
  const raw = input as Record<string, unknown>;
  const field = (key: keyof RoadmapDraft, max = 3_000) => {
    const value = cleanString(raw[key], max);
    if (!value) errors.push(`Section "${key}" is missing, empty or too long.`);
    return value ?? "";
  };
  const strings = (key: "assumptions" | "missing_info") => {
    const value = raw[key];
    if (!Array.isArray(value) || value.length > 12) {
      errors.push(`"${key}" must be a list of up to 12 items.`);
      return [];
    }
    return value
      .map((item) => cleanString(item, 500))
      .filter((item): item is string => Boolean(item));
  };

  const target = field("target");
  const oneLeak = field("one_leak");
  const adMath = field("ad_math");
  const heroProduct = field("hero_product");
  const mistake = field("mistake_to_skip");

  const moves: RoadmapMove[] = [];
  const rawMoves = raw.first_three_moves;
  if (!Array.isArray(rawMoves) || rawMoves.length !== 3) {
    errors.push("first_three_moves must have exactly 3 moves.");
  } else {
    for (const item of rawMoves) {
      const move = item as Record<string, unknown>;
      const step = METHOD_STEPS.find((name) => name === move?.method_step);
      const title = cleanString(move?.title, 160);
      const detail = cleanString(move?.detail, 1_200);
      if (!step || !title || !detail) {
        errors.push("Each move needs a method step, a title and detail.");
        continue;
      }
      moves.push({ method_step: step, title, detail });
    }
    const order = moves.map((move) => METHOD_STEPS.indexOf(move.method_step));
    const checkoutFirst =
      facts.leak === "checkout" &&
      moves[0]?.method_step === "Storefront Check" &&
      moves[1]?.method_step === "Storefront Fix";
    const ascending = order.every((value, index) => index === 0 || value > order[index - 1]);
    if (moves.length === 3 && !ascending && !checkoutFirst) {
      warnings.push("The 3 moves are not in method order. Check them before approving.");
    }
  }

  const sequence: RoadmapBlock[] = [];
  const rawSequence = raw.sequence;
  if (!Array.isArray(rawSequence) || rawSequence.length !== 3) {
    errors.push("sequence must have exactly 3 blocks of 30 days.");
  } else {
    for (const item of rawSequence) {
      const block = item as Record<string, unknown>;
      const name = cleanString(block?.block, 60);
      const checkpoint = cleanString(block?.checkpoint, 1_000);
      const weeks = Array.isArray(block?.weeks) ? block.weeks : [];
      const cleanWeeks = weeks
        .map((week) => {
          const entry = week as Record<string, unknown>;
          const label = cleanString(entry?.week, 40);
          const plan = cleanString(entry?.plan, 800);
          return label && plan ? { week: label, plan } : null;
        })
        .filter((week): week is RoadmapWeek => Boolean(week));
      if (!name || !checkpoint || cleanWeeks.length < 2 || cleanWeeks.length > 6) {
        errors.push("Each 30-day block needs a name, 2 to 6 weeks and a checkpoint.");
        continue;
      }
      sequence.push({ block: name, weeks: cleanWeeks, checkpoint });
    }
  }

  const assumptions = strings("assumptions");
  const missing = strings("missing_info");

  if (errors.length) return { draft: null, errors, warnings };

  const draft: RoadmapDraft = {
    target,
    one_leak: oneLeak,
    ad_math: adMath,
    hero_product: heroProduct,
    first_three_moves: moves,
    sequence,
    mistake_to_skip: mistake,
    assumptions,
    missing_info: missing,
  };

  const allText = draftPlainText(draft);
  const banned = findBannedWords(allText);
  if (banned.length) warnings.push(`Banned words found: ${banned.join(", ")}.`);
  if (PROMISE_PATTERNS.some((pattern) => pattern.test(allText))) {
    warnings.push("Possible promise or guarantee language. Reword before approving.");
  }
  if (!adMath.includes(formatUsd(facts.breakEvenCpa))) {
    warnings.push(`Ad Math does not show the break-even figure ${formatUsd(facts.breakEvenCpa)}.`);
  }
  if (facts.monthlyBudget > 0 && !adMath.includes(formatUsd(facts.dailyBudget))) {
    warnings.push(`Ad Math does not show the daily budget ${formatUsd(facts.dailyBudget)}.`);
  }
  if (!/\btarget\b/iu.test(target)) {
    warnings.push("The 90-Day Target section never calls the number a target.");
  }
  if (!MISTAKES.some((mistakeName) => sharesKeyWords(mistakeName, mistake))) {
    warnings.push("The Mistake to Skip may not come from the approved list.");
  }
  return { draft, errors, warnings };
}

function sharesKeyWords(listed: string, written: string) {
  const words = listed.toLowerCase().match(/[a-z]{5,}/gu) ?? [];
  const lower = written.toLowerCase();
  return words.filter((word) => lower.includes(word)).length >= 2;
}

export function draftPlainText(draft: RoadmapDraft): string {
  return [
    draft.target,
    draft.one_leak,
    draft.ad_math,
    draft.hero_product,
    ...draft.first_three_moves.flatMap((move) => [move.title, move.detail]),
    ...draft.sequence.flatMap((block) => [
      block.block,
      ...block.weeks.flatMap((week) => [week.week, week.plan]),
      block.checkpoint,
    ]),
    draft.mistake_to_skip,
    ...draft.assumptions,
    ...draft.missing_info,
  ].join("\n");
}

// ---------------------------------------------------------------------------
// Closing call to action. Code adds it, so prices never come from the model.

export const BOOKING_URL = "https://calendar.app.google/HBD8k78nVmoQrwpx5";
export const NEWSLETTER_URL = "https://www.dreki-solutions.ai/newsletter";

export const QUALIFIED_CTA = [
  `Want me to run this for you? Book a 15-minute call: ${BOOKING_URL}`,
  "The first 3 makers get founding pilot pricing: $750 a month for 90 days, no minimum. After that it's $1,000 a month, no minimum. You pay Meta for ad spend directly, $500 or more a month.",
  "Rather run it yourself? Go for it. This roadmap is yours.",
  "Brett Moser, Dreki Solutions",
].join("\n\n");

export const UNQUALIFIED_CTA = [
  `Want more plain tips like these? Read the Dreki Dispatch: ${NEWSLETTER_URL}`,
  "Run this plan at your own pace. This roadmap is yours.",
  "Brett Moser, Dreki Solutions",
].join("\n\n");

// ---------------------------------------------------------------------------
// The ClickUp comment Brett edits.

export const DRAFT_MARKER = "ROADMAP DRAFT";
export const EMAIL_START_LINE = "=== EMAIL STARTS BELOW THIS LINE ===";

export interface DraftContext {
  firstName: string;
  businessName: string;
  unqualified: boolean;
}

export function defaultSubject(context: Pick<DraftContext, "businessName">) {
  return `Your 90-day ad roadmap for ${context.businessName}`;
}

export function renderDraftComment(
  draft: RoadmapDraft,
  context: DraftContext,
  warnings: string[] = [],
): string {
  const lines: string[] = [
    `${DRAFT_MARKER}. Edit anything below the email line, then move this task to Approved. What you leave here is what gets emailed. Keep the Subject line. The unsubscribe line, postal address and disclaimer are added at send time.`,
  ];
  if (warnings.length) {
    lines.push("", "Check before approving:", ...warnings.map((warning) => `- ${warning}`));
  }
  lines.push(
    "",
    EMAIL_START_LINE,
    `Subject: ${defaultSubject(context)}`,
    "",
    `Hi ${context.firstName},`,
    "",
    `Here's your 90-day Meta ad roadmap for ${context.businessName}, built from your answers. I reviewed it before it went out.`,
    "",
    `## ${SECTION_TITLES[0]}`,
    draft.target,
    "",
    `## ${SECTION_TITLES[1]}`,
    draft.one_leak,
    "",
    `## ${SECTION_TITLES[2]}`,
    draft.ad_math,
    "",
    `## ${SECTION_TITLES[3]}`,
    draft.hero_product,
    "",
    `## ${SECTION_TITLES[4]}`,
  );
  draft.first_three_moves.forEach((move, index) => {
    lines.push(`**Move ${index + 1}. ${move.method_step}: ${move.title}**`, move.detail, "");
  });
  lines.push(`## ${SECTION_TITLES[5]}`);
  for (const block of draft.sequence) {
    lines.push(`### ${block.block}`);
    for (const week of block.weeks) lines.push(`- ${week.week}: ${week.plan}`);
    lines.push(`Checkpoint: ${block.checkpoint}`, "");
  }
  lines.push(`## ${SECTION_TITLES[6]}`, draft.mistake_to_skip, "");
  if (draft.assumptions.length) {
    lines.push(`## ${ASSUMPTIONS_TITLE}`, ...draft.assumptions.map((item) => `- ${item}`), "");
  }
  if (draft.missing_info.length) {
    lines.push(`## ${MISSING_TITLE}`, ...draft.missing_info.map((item) => `- ${item}`), "");
  }
  lines.push(context.unqualified ? UNQUALIFIED_CTA : QUALIFIED_CTA);
  return lines.join("\n");
}

export interface ApprovedEmail {
  subject: string;
  body: string;
}

/** Pulls the subject and body Brett approved out of the draft comment. */
export function parseApprovedComment(commentText: string): ApprovedEmail | null {
  const normalized = commentText.replace(/\r\n?/gu, "\n");
  if (!normalized.includes(DRAFT_MARKER)) return null;
  const start = normalized.indexOf(EMAIL_START_LINE);
  if (start < 0) return null;
  const rest = normalized.slice(start + EMAIL_START_LINE.length).split("\n");
  let subject = "";
  const body: string[] = [];
  for (const line of rest) {
    if (!subject && !body.some((entry) => entry.trim()) && /^\s*subject\s*:/iu.test(line)) {
      subject = line.replace(/^\s*subject\s*:\s*/iu, "").trim();
      continue;
    }
    body.push(line);
  }
  const text = body.join("\n").trim();
  if (!subject || text.length < 200 || subject.length > 200 || /[\r\n]/u.test(subject)) {
    return null;
  }
  return { subject: removeEmDashes(subject), body: removeEmDashes(text) };
}

export const EM_DASH_PATTERN = EM_DASH;
