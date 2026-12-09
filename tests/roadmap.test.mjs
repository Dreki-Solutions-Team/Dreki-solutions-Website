import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  normalizeWebsite,
  parseAverageOrder,
  parseMargin,
  validateRoadmapRequest,
} from "../lib/roadmap/validation.ts";
import { chooseLeak, computeFacts, formatUsd } from "../lib/roadmap/facts.ts";
import { buildRoadmapUserPrompt, ROADMAP_SYSTEM_PROMPT, ROADMAP_MODEL } from "../lib/roadmap/prompt.ts";
import {
  checkDraft,
  findBannedWords,
  hasEmDash,
  parseApprovedComment,
  renderDraftComment,
  DRAFT_MARKER,
  EMAIL_START_LINE,
  QUALIFIED_CTA,
  UNQUALIFIED_CTA,
} from "../lib/roadmap/draft.ts";
import {
  markdownToHtml,
  renderRoadmapEmail,
  unsubscribeToken,
  verifyUnsubscribeToken,
} from "../lib/roadmap/email.ts";
import { buildMime, sendGmail, GmailSendError } from "../lib/roadmap/gmail.ts";
import { mapCustomFields } from "../lib/roadmap/clickup.ts";
import { roadmapConfig, RoadmapConfigError } from "../lib/roadmap/config.ts";
import { validClickUpSignature } from "../lib/roadmap/webhook.ts";
import { generateRoadmap } from "../lib/roadmap/generate.ts";
import {
  buildTaskDescription,
  buildConsentRecord,
  createPipelineDeps,
  draftRoadmapForTask,
  parseStoredRequest,
  recordUnsubscribe,
  runRoadmapSweep,
  sendApprovedRoadmap,
  submitRoadmap,
} from "../lib/roadmap/pipeline.ts";
import { AGE_CONSENT_TEXT, DELIVERY_NOTICE_TEXT, MARKETING_CONSENT_TEXT, ROADMAP_QUESTIONS } from "../lib/roadmap/questions.ts";
import { PRIVACY_VERSION, TERMS_VERSION } from "../lib/audit/content.ts";

const payload = (overrides = {}) => ({
  submissionId: "2f3ff35d-76be-4d47-ae8b-daf6c56b44ad",
  productType: "Sauces or hot sauce",
  productTypeOther: "",
  channels: ["Posting on social, no ad spend", "Markets and events"],
  channelsOther: "",
  website: " SmokeyRidgeSauce.com ",
  setup: ["Email signup on my site"],
  products: "Best seller is Garlic Habanero, about 40% of orders. Slowest is Mango Mild. Peppers from our own farm.",
  working: "Farmers market weekends sell out.",
  holdingBack: "Nobody outside our town knows we exist.",
  revenue: "$20K to $35K",
  averageOrder: "38",
  margin: "55",
  adBudget: "$500 to $1,000",
  triedFailed: "Boosted 5 posts at $20 each last summer. Got likes, no orders.",
  wontDo: "I won't go on camera.",
  anythingElse: "",
  firstName: " Dana ",
  businessName: "Smokey Ridge Sauce",
  email: "DANA@example.com",
  ageConsent: true,
  marketingConsent: true,
  fax: "",
  elapsedMs: 240_000,
  turnstileToken: "token-123",
  ...overrides,
});

const validRequest = (overrides = {}) => {
  const data = validateRoadmapRequest(payload(overrides));
  assert.ok(data, "fixture must validate");
  return data;
};

// ---------------------------------------------------------------------------
// Validation

test("roadmap quiz has exactly 14 questions in order", () => {
  assert.equal(ROADMAP_QUESTIONS.length, 14);
  assert.deepEqual(ROADMAP_QUESTIONS.map((q) => q.number), Array.from({ length: 14 }, (_, i) => i + 1));
  assert.deepEqual(
    ROADMAP_QUESTIONS.filter((q) => !q.required).map((q) => q.number),
    [12, 13],
  );
});

test("validation normalizes a good submission", () => {
  const data = validRequest();
  assert.equal(data.website, "https://smokeyridgesauce.com");
  assert.equal(data.email, "dana@example.com");
  assert.equal(data.firstName, "Dana");
  assert.equal(data.averageOrder, 38);
  assert.equal(data.margin, 55);
  assert.equal(data.ageConsent, true);
});

test("website normalizes without https and rejects junk", () => {
  assert.equal(normalizeWebsite("smokeyridgejerky.com"), "https://smokeyridgejerky.com");
  assert.equal(normalizeWebsite("www.Brand.co/shop"), "https://www.brand.co/shop");
  assert.equal(normalizeWebsite("http://brand.com/"), "https://brand.com");
  for (const bad of ["", "not a site", "localhost", "javascript:alert(1)", "ftp://brand.com", "https://user:pw@brand.com", "brand"]) {
    assert.equal(normalizeWebsite(bad), "", bad);
  }
});

test("average order must be positive and margin 0 to 100 when given", () => {
  assert.equal(parseAverageOrder("$38.50"), 38.5);
  assert.equal(parseAverageOrder(0), null);
  assert.equal(parseAverageOrder("-5"), null);
  assert.equal(parseMargin(""), null);
  assert.equal(parseMargin("55%"), 55);
  assert.equal(parseMargin("101"), undefined);
  assert.equal(validateRoadmapRequest(payload({ averageOrder: "0" })), null);
  assert.equal(validateRoadmapRequest(payload({ margin: "120" })), null);
  assert.equal(validateRoadmapRequest(payload({ margin: "" })).margin, null);
});

test("validation rejects missing, malformed and bot submissions", () => {
  for (const key of ["products", "working", "holdingBack", "triedFailed", "firstName", "businessName", "email", "revenue", "adBudget"]) {
    assert.equal(validateRoadmapRequest(payload({ [key]: "" })), null, key);
  }
  for (const override of [
    { email: "bad" },
    { website: "nope" },
    { productType: "Other" },
    { channels: ["Other"] },
    { channels: [] },
    { setup: ["Not sure", "Meta pixel on my site"] },
    { setup: ["None of these", "Not sure"] },
    { ageConsent: false },
    { marketingConsent: "true" },
    { fax: "bot" },
    { elapsedMs: 3_000 },
    { products: "x".repeat(2_001) },
    { firstName: "Dana\r\nBcc: x@example.com" },
    { submissionId: "not-a-uuid" },
  ]) {
    assert.equal(validateRoadmapRequest(payload(override)), null, JSON.stringify(override));
  }
  assert.equal(validateRoadmapRequest(payload({ wontDo: "" })).wontDo, "");
  assert.equal(validateRoadmapRequest(payload({ productType: "Other", productTypeOther: "Granola" })).productTypeOther, "Granola");
});

// ---------------------------------------------------------------------------
// Ad Math and the One Leak

test("Ad Math uses average order x margin and bottom of budget band", () => {
  const facts = computeFacts(validRequest());
  assert.equal(facts.breakEvenCpa, 20.9);
  assert.equal(formatUsd(facts.breakEvenCpa), "$20.90");
  assert.equal(facts.monthlyBudget, 500);
  assert.equal(facts.dailyBudget, 16.67);
  assert.equal(facts.breakEvenCustomers, 23);
  assert.equal(facts.marginAssumed, false);
  assert.equal(facts.ranAdsBefore, true);
});

test("blank margin assumes 50% and $0 budget plans organic first", () => {
  const facts = computeFacts(validRequest({ margin: "", adBudget: "$0 right now" }));
  assert.equal(facts.marginAssumed, true);
  assert.equal(facts.marginUsed, 50);
  assert.equal(facts.breakEvenCpa, 19);
  assert.equal(facts.monthlyBudget, 0);
  assert.equal(facts.breakEvenCustomers, null);
});

test("One Leak follows the handoff priority order", () => {
  const leak = (overrides) => chooseLeak(validRequest(overrides));
  assert.equal(leak({ setup: ["Meta pixel on my site"], holdingBack: "Checkout keeps failing on phones." }), "checkout");
  assert.equal(leak({ setup: ["Checkout tested on a phone"], holdingBack: "Checkout is slow." }), "pixel");
  assert.equal(leak({ setup: ["Not sure"] }), "pixel");
  assert.equal(leak({ setup: ["Meta pixel on my site"] }), "no_ad_spend");
  assert.equal(
    leak({ setup: ["Meta pixel on my site"], channels: ["Posting on social, no ad spend", "Boosting posts"] }),
    "email",
    "boosting is paid reach, so the no-spend leak does not apply",
  );
  assert.equal(leak({ setup: ["Meta pixel on my site"], channels: ["Word of mouth"] }), "email");
  assert.equal(leak({ setup: ["Meta pixel on my site", "Email signup on my site"], channels: ["Word of mouth"] }), "reviews");
  assert.equal(
    leak({ setup: ["Meta pixel on my site", "Email signup on my site", "10+ reviews on my site"], channels: ["Word of mouth"], averageOrder: "24" }),
    "low_aov",
  );
  assert.equal(
    leak({ setup: ["Meta pixel on my site", "Email signup on my site", "10+ reviews on my site"], channels: ["Word of mouth"] }),
    "none",
  );
});

test("under $10K is flagged unqualified but still gets a roadmap", () => {
  assert.equal(computeFacts(validRequest({ revenue: "Under $10K" })).unqualified, true);
  assert.equal(computeFacts(validRequest()).unqualified, false);
});

test("prompt carries the computed facts, the won't-do answer and the model", () => {
  const request = validRequest();
  const prompt = buildRoadmapUserPrompt(request, computeFacts(request));
  assert.match(prompt, /\$20\.90/);
  assert.match(prompt, /\$16\.67 a day/);
  assert.match(prompt, /I won't go on camera/);
  assert.match(prompt, /do not change it/);
  assert.match(ROADMAP_MODEL, /^claude-sonnet-/);
  assert.equal(hasEmDash(ROADMAP_SYSTEM_PROMPT + prompt), false);
});

// ---------------------------------------------------------------------------
// Draft validation and the editable comment

const goodDraft = (overrides = {}) => ({
  target: "Your target is 15 new customers a month by day 90. That sits under the 23 your budget covers at break-even.",
  one_leak: "You're posting with no ad spend. Run a small paid test on the hero product.",
  ad_math: "Break-even cost per purchase is $38 x 55% = $20.90. Daily budget is $500 / 30 = $16.67 a day.",
  hero_product: "Garlic Habanero leads. Pull back on Mango Mild.",
  first_three_moves: [
    { method_step: "Storefront Check", title: "Confirm the pixel", detail: "Place a test order and check it shows once." },
    { method_step: "Hero Pick", title: "Lead with Garlic Habanero", detail: "Every ad in month one features it." },
    { method_step: "30-Day Batch", title: "Build 30 ads", detail: "Taste, use moment and maker story angles." },
  ],
  sequence: ["Days 1 to 30", "Days 31 to 60", "Days 61 to 90"].map((block) => ({
    block,
    weeks: [
      { week: "Week 1", plan: "Set up and check." },
      { week: "Week 2", plan: "Launch the test." },
      { week: "Weeks 3 to 4", plan: "Run the Weekly Cut." },
    ],
    checkpoint: "Spend vs budget, purchases, cost per purchase vs break-even.",
  })),
  mistake_to_skip: "Hitting \"Boost post\" and calling it advertising. Boosting got you likes, not orders.",
  assumptions: ["Planned at the bottom of your budget band, $500 a month."],
  missing_info: [],
  ...overrides,
});

test("a complete draft passes; em dashes are removed", () => {
  const request = validRequest();
  const facts = computeFacts(request);
  const result = checkDraft(goodDraft({ hero_product: "Garlic Habanero leads — pull back on Mango Mild." }), facts);
  assert.deepEqual(result.errors, []);
  assert.ok(result.draft);
  assert.equal(hasEmDash(JSON.stringify(result.draft)), false);
  assert.deepEqual(result.warnings, []);
});

test("structural problems are errors; style problems are warnings", () => {
  const facts = computeFacts(validRequest());
  assert.ok(checkDraft(goodDraft({ first_three_moves: [] }), facts).errors.length);
  assert.ok(checkDraft(goodDraft({ sequence: [] }), facts).errors.length);
  assert.ok(checkDraft(goodDraft({ target: "" }), facts).errors.length);
  assert.ok(checkDraft("nope", facts).errors.length);
  const styled = checkDraft(goodDraft({ target: "This will skyrocket your sales. Target 15.", ad_math: "No numbers here." }), facts);
  assert.ok(styled.draft);
  assert.ok(styled.warnings.some((w) => /Banned words/.test(w)));
  assert.ok(styled.warnings.some((w) => /\$20\.90/.test(w)));
});

test("banned word scanner catches every banned word", () => {
  assert.deepEqual(
    findBannedWords("A game-changer to unlock, skyrocket and explode growth with a secret hack from a guru. Crush it and scale."),
    ["game-changer", "unlock", "skyrocket", "explode", "secret", "hack", "guru", "crush it", "scale"],
  );
  assert.deepEqual(findBannedWords("Plain, blunt advice about your checkout."), []);
});

test("draft comment round-trips Brett's edits into the email", () => {
  const request = validRequest();
  const facts = computeFacts(request);
  const { draft } = checkDraft(goodDraft(), facts);
  const comment = renderDraftComment(draft, { firstName: "Dana", businessName: "Smokey Ridge Sauce", unqualified: false }, ["Check this"]);
  assert.ok(comment.startsWith(DRAFT_MARKER));
  assert.ok(comment.includes(EMAIL_START_LINE));
  assert.ok(comment.includes(QUALIFIED_CTA));
  assert.equal(hasEmDash(comment), false);
  const edited = comment
    .replace("Subject: Your 90-day ad roadmap for Smokey Ridge Sauce", "Subject: Dana, your roadmap")
    .replace("Garlic Habanero leads.", "Garlic Habanero leads, no question.");
  const approved = parseApprovedComment(edited);
  assert.equal(approved.subject, "Dana, your roadmap");
  assert.match(approved.body, /no question/);
  assert.doesNotMatch(approved.body, /Check this|Subject:/);
  assert.equal(parseApprovedComment("random comment"), null);
  assert.equal(parseApprovedComment(`${DRAFT_MARKER}\n${EMAIL_START_LINE}\nHi`), null);
});

test("unqualified makers get the newsletter CTA, not pricing", () => {
  const facts = computeFacts(validRequest({ revenue: "Under $10K" }));
  const { draft } = checkDraft(goodDraft(), facts);
  const comment = renderDraftComment(draft, { firstName: "Dana", businessName: "Tiny Batch", unqualified: true });
  assert.ok(comment.includes(UNQUALIFIED_CTA));
  assert.doesNotMatch(comment, /\$750|calendar\.app\.google/);
});

// ---------------------------------------------------------------------------
// Email

test("email includes unsubscribe link, postal address and disclaimer, escaped", () => {
  const { html, text } = renderRoadmapEmail("## 1. Your 90-Day Target\nAim for **15** <script>x</script>\n- one\n- two\nhttps://calendar.app.google/abc.", {
    postalAddress: "PO Box 12\nAnytown, MI 49000",
    unsubscribePage: "https://www.dreki-solutions.ai/roadmap/unsubscribe?t=abc",
    replyEmail: "brett@dreki-solutions.ai",
  });
  assert.match(html, /<h2[^>]*>1\. Your 90-Day Target<\/h2>/);
  assert.match(html, /<strong>15<\/strong>/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /<ul[^>]*><li[^>]*>one<\/li><li[^>]*>two<\/li><\/ul>/);
  assert.match(html, /href="https:\/\/calendar\.app\.google\/abc"/);
  assert.match(html, /roadmap\/unsubscribe\?t=abc/);
  assert.match(html, /PO Box 12<br>Anytown, MI 49000/);
  assert.match(text, /Unsubscribe from marketing emails: https:\/\/www\.dreki-solutions\.ai\/roadmap\/unsubscribe\?t=abc/);
  assert.match(text, /PO Box 12, Anytown, MI 49000/);
  assert.match(text, /not financial, legal or regulatory advice/);
  assert.equal(hasEmDash(html + text), false);
  assert.throws(() => renderRoadmapEmail("body", { postalAddress: "  ", unsubscribePage: "x", replyEmail: "y" }));
});

test("numbered lists render as ordered lists", () => {
  assert.match(markdownToHtml("1. First\n2. Second"), /<ol[^>]*><li[^>]*>First<\/li><li[^>]*>Second<\/li><\/ol>/);
});

test("unsubscribe tokens verify and reject tampering", () => {
  const token = unsubscribeToken("s".repeat(40), "86b1xyz");
  assert.equal(verifyUnsubscribeToken("s".repeat(40), token), "86b1xyz");
  assert.equal(verifyUnsubscribeToken("t".repeat(40), token), null);
  assert.equal(verifyUnsubscribeToken("s".repeat(40), token.replace(/.$/, "A") === token ? token + "A" : token.replace(/.$/, "A")), null);
  assert.equal(verifyUnsubscribeToken("s".repeat(40), "garbage"), null);
});

test("ClickUp webhook signature is HMAC-SHA256 hex of the raw body", () => {
  const body = '{"webhook_id":"x","event":"taskStatusUpdated","task_id":"abc"}';
  const sig = createHmac("sha256", "secret").update(body).digest("hex");
  assert.equal(validClickUpSignature("secret", body, sig), true);
  assert.equal(validClickUpSignature("secret", body + " ", sig), false);
  assert.equal(validClickUpSignature("other", body, sig), false);
  assert.equal(validClickUpSignature("secret", body, null), false);
});

// ---------------------------------------------------------------------------
// Gmail

const credentials = {
  client_id: "id",
  client_secret: "secret",
  refresh_token: "refresh",
  scope: "https://www.googleapis.com/auth/gmail.send",
  sender: "brett@dreki-solutions.ai",
};
const outgoing = (overrides = {}) => ({
  fromName: "Brett Moser",
  from: "brett@dreki-solutions.ai",
  to: "dana@example.com",
  subject: "Your roadmap",
  text: "Hello",
  html: "<p>Hello</p>",
  headers: { "List-Unsubscribe": "<https://www.dreki-solutions.ai/api/roadmap/unsubscribe?t=x>", "List-Unsubscribe-Post": "List-Unsubscribe=One-Click" },
  key: "roadmap:abc",
  ...overrides,
});

test("MIME has both parts, unsubscribe headers and refuses header injection", () => {
  const mime = buildMime(outgoing());
  assert.match(mime, /^From: "Brett Moser" <brett@dreki-solutions\.ai>\r\n/);
  assert.match(mime, /\r\nTo: dana@example\.com\r\n/);
  assert.match(mime, /\r\nList-Unsubscribe-Post: List-Unsubscribe=One-Click\r\n/);
  assert.match(mime, /multipart\/alternative/);
  assert.match(mime, /text\/plain/);
  assert.match(mime, /text\/html/);
  assert.throws(() => buildMime(outgoing({ subject: "x\r\nBcc: evil@example.com" })), GmailSendError);
  assert.throws(() => buildMime(outgoing({ to: "dana@example.com\r\nBcc: evil@example.com" })), GmailSendError);
});

test("Gmail send refuses a credential for another sender and reports uncertain sends", async () => {
  await assert.rejects(
    sendGmail({ ...credentials, sender: "brett@dreki-solutions.com" }, outgoing(), async () => { throw new Error("no call"); }),
    (error) => error instanceof GmailSendError && error.definitelyNotSent,
  );
  const calls = [];
  const ok = async (url, init) => {
    calls.push(String(url));
    if (String(url).includes("oauth2")) return Response.json({ access_token: "at" });
    assert.equal(init.headers.Authorization, "Bearer at");
    const raw = Buffer.from(JSON.parse(init.body).raw, "base64url").toString("utf8");
    assert.match(raw, /Subject: Your roadmap/);
    return Response.json({ id: "msg-1" });
  };
  assert.equal(await sendGmail(credentials, outgoing(), ok), "msg-1");
  assert.equal(calls.length, 2);
  const dropped = async (url) => {
    if (String(url).includes("oauth2")) return Response.json({ access_token: "at" });
    throw new Error("socket hang up");
  };
  await assert.rejects(sendGmail(credentials, outgoing(), dropped), (error) => error instanceof GmailSendError && !error.definitelyNotSent);
});

// ---------------------------------------------------------------------------
// Config

const env = (overrides = {}) => ({
  ROADMAP_CLICKUP_TOKEN: "pk_test",
  ROADMAP_CLICKUP_LIST_ID: "1800500000009999",
  ROADMAP_GMAIL_CREDENTIALS: JSON.stringify(credentials),
  ROADMAP_FROM_EMAIL: "brett@dreki-solutions.ai",
  ROADMAP_ALERT_EMAIL: "brett@dreki-solutions.ai",
  ROADMAP_POSTAL_ADDRESS: "PO Box 12\\nAnytown, MI 49000",
  ROADMAP_SIGNING_SECRET: "x".repeat(40),
  ANTHROPIC_API_KEY: "sk-ant-test",
  ROADMAP_CLICKUP_WEBHOOK_SECRET: "whsec",
  ...overrides,
});

test("config fails closed and names the variable", () => {
  assert.equal(roadmapConfig(env()).postalAddress, "PO Box 12\nAnytown, MI 49000");
  assert.equal(roadmapConfig(env({ ROADMAP_POSTAL_ADDRESS: "" })).postalAddress, "");
  for (const key of ["ROADMAP_CLICKUP_TOKEN", "ROADMAP_CLICKUP_LIST_ID", "ROADMAP_GMAIL_CREDENTIALS", "ROADMAP_FROM_EMAIL", "ROADMAP_SIGNING_SECRET"]) {
    assert.throws(() => roadmapConfig(env({ [key]: "" })), (error) => error instanceof RoadmapConfigError && error.variable === key);
  }
  assert.throws(() => roadmapConfig(env({ ROADMAP_CLICKUP_LIST_ID: "abc" })), RoadmapConfigError);
  assert.throws(() => roadmapConfig(env({ ANTHROPIC_API_KEY: "" }), { anthropic: true }), RoadmapConfigError);
  assert.throws(() => roadmapConfig(env({ ROADMAP_CLICKUP_WEBHOOK_SECRET: "" }), { webhook: true }), RoadmapConfigError);
});

test("custom fields map by name and skip fields that do not exist", () => {
  const fields = [
    { id: "f1", name: "Revenue band", type: "drop_down", type_config: { options: [{ id: "o1", name: "$20K to $35K" }] } },
    { id: "f2", name: "AOV", type: "currency" },
    { id: "f3", name: "Email", type: "email" },
  ];
  assert.deepEqual(mapCustomFields(fields, { "Revenue band": "$20K to $35K", AOV: 38, Email: "a@b.co", Missing: "x", "Margin %": null }), [
    { id: "f1", value: "o1" },
    { id: "f2", value: 38 },
    { id: "f3", value: "a@b.co" },
  ]);
});

// ---------------------------------------------------------------------------
// Generator with a fake Claude client

function fakeClaude(responses) {
  const calls = [];
  return {
    calls,
    beta: {
      messages: {
        create: async (params) => {
          calls.push(params);
          const next = responses.shift();
          if (next instanceof Error) throw next;
          return next;
        },
      },
    },
  };
}
const message = (body, stop_reason = "end_turn") => ({
  model: "claude-sonnet-5-5",
  stop_reason,
  stop_details: null,
  content: [{ type: "text", text: typeof body === "string" ? body : JSON.stringify(body) }],
});

test("generator sends Sonnet with JSON schema and fallback, retries once on bad JSON", async () => {
  const client = fakeClaude([message("not json"), message(goodDraft())]);
  const result = await generateRoadmap(validRequest(), client);
  assert.equal(result.attempts, 2);
  assert.equal(client.calls.length, 2);
  const first = client.calls[0];
  assert.equal(first.model, "claude-sonnet-5-5");
  assert.equal(first.fallbacks, "default");
  assert.deepEqual(first.betas, ["server-side-fallback-2026-07-01"]);
  assert.equal(first.output_config.format.type, "json_schema");
  assert.match(client.calls[1].messages[0].content, /previous response had these problems/);
});

test("generator gives up after two bad responses", async () => {
  const client = fakeClaude([message("{}"), message("", "refusal")]);
  await assert.rejects(generateRoadmap(validRequest(), client), /failed after 2 attempts/);
});

// ---------------------------------------------------------------------------
// Pipeline with a fake ClickUp

function fakeClickUp() {
  const state = { tasks: new Map(), comments: new Map(), nextId: 1, fail: false, created: [] };
  const fields = [
    { id: "rev", name: "Revenue band", type: "drop_down", type_config: { options: [{ id: "opt-under", name: "Under $10K" }, { id: "opt-20", name: "$20K to $35K" }] } },
    { id: "email", name: "Email", type: "email" },
    { id: "sent", name: "Sent at", type: "date" },
  ];
  const fetchImpl = async (url, init = {}) => {
    const { pathname, searchParams } = new URL(String(url));
    const method = init.method ?? "GET";
    const body = init.body ? JSON.parse(init.body) : undefined;
    const path = pathname.replace("/api/v2", "");
    if (state.fail) return new Response("down", { status: 503 });
    let match;
    if ((match = path.match(/^\/list\/(\d+)\/field$/))) return Response.json({ fields });
    if ((match = path.match(/^\/list\/(\d+)\/task$/)) && method === "POST") {
      const id = `t${state.nextId++}`;
      const task = { id, name: body.name, status: { status: body.status }, tags: (body.tags ?? []).map((name) => ({ name })), markdown_description: body.markdown_content, custom_fields: body.custom_fields, date_created: String(Date.now()), date_updated: String(Date.now()), url: `https://app.clickup.com/t/${id}` };
      state.tasks.set(id, task);
      state.created.push(body);
      return Response.json(task);
    }
    if ((match = path.match(/^\/list\/(\d+)\/task$/))) {
      const statuses = searchParams.getAll("statuses[]");
      return Response.json({ tasks: [...state.tasks.values()].filter((t) => statuses.includes(t.status.status)) });
    }
    if ((match = path.match(/^\/task\/([^/]+)$/)) && method === "GET") {
      const task = state.tasks.get(match[1]);
      return task ? Response.json(task) : new Response("missing", { status: 404 });
    }
    if ((match = path.match(/^\/task\/([^/]+)$/)) && method === "PUT") {
      const task = state.tasks.get(match[1]);
      task.status = { status: body.status };
      task.date_updated = String(Date.now());
      return Response.json(task);
    }
    if ((match = path.match(/^\/task\/([^/]+)\/tag\/(.+)$/))) {
      const task = state.tasks.get(match[1]);
      const tag = decodeURIComponent(match[2]);
      task.tags = task.tags.filter((t) => t.name !== tag);
      if (method === "POST") task.tags.push({ name: tag });
      return Response.json({});
    }
    if ((match = path.match(/^\/task\/([^/]+)\/comment$/))) {
      const list = state.comments.get(match[1]) ?? [];
      if (method === "POST") {
        list.push({ id: `c${list.length + 1}`, comment_text: body.comment_text, date: String(Date.now() + list.length) });
        state.comments.set(match[1], list);
        return Response.json({ id: `c${list.length}` });
      }
      return Response.json({ comments: [...list].reverse() });
    }
    if ((match = path.match(/^\/task\/([^/]+)\/field\/([^/]+)$/))) return Response.json({});
    return new Response(`unexpected ${method} ${path}`, { status: 500 });
  };
  return { state, fetchImpl };
}

function pipeline({ postal = "PO Box 12\nAnytown, MI 49000", claude = null, sendFails = null } = {}) {
  const clickup = fakeClickUp();
  const sent = [];
  const config = roadmapConfig(env({ ROADMAP_POSTAL_ADDRESS: postal }));
  const deps = createPipelineDeps(config, { fetch: clickup.fetchImpl, anthropic: claude });
  deps.sendEmail = async (email) => {
    if (sendFails) throw sendFails;
    sent.push(email);
    return `msg-${sent.length}`;
  };
  return { deps, clickup, sent };
}

test("submit creates a ClickUp task with every answer and the consent record", async () => {
  const { deps, clickup, sent } = pipeline();
  const request = validRequest();
  const result = await submitRoadmap(deps, request);
  assert.equal(result.taskId, "t1");
  const created = clickup.state.created[0];
  assert.equal(created.name, "Smokey Ridge Sauce (Dana)");
  assert.equal(created.status, "new");
  assert.deepEqual(created.tags, ["tips-opt-in"]);
  assert.deepEqual(created.custom_fields, [{ id: "rev", value: "opt-20" }, { id: "email", value: "dana@example.com" }]);
  for (const text of [AGE_CONSENT_TEXT, MARKETING_CONSENT_TEXT, DELIVERY_NOTICE_TEXT, TERMS_VERSION, PRIVACY_VERSION, "Garlic Habanero", "I won't go on camera", "https://smokeyridgesauce.com"]) {
    assert.ok(created.markdown_content.includes(text), text);
  }
  assert.doesNotMatch(created.markdown_content, /token-123/);
  assert.equal(sent.length, 0);
});

test("stored answers read back for retries", () => {
  const request = validRequest({ products: "Uses `backticks` and \"quotes\"" });
  const description = buildTaskDescription(request, buildConsentRecord(request, new Date("2026-12-09T00:00:00Z")));
  const parsed = parseStoredRequest({ id: "t1", name: "x", status: { status: "new" }, tags: [], markdown_description: description });
  assert.equal(parsed.products, request.products);
  assert.equal(parsed.email, request.email);
});

test("under $10K is tagged unqualified", async () => {
  const { deps, clickup } = pipeline();
  await submitRoadmap(deps, validRequest({ revenue: "Under $10K" }));
  assert.deepEqual(clickup.state.created[0].tags, ["unqualified", "tips-opt-in"]);
});

test("the marketing tips box is optional and a no stays a no", async () => {
  for (const marketingConsent of [false, undefined]) {
    const request = validRequest({ marketingConsent });
    assert.equal(request.marketingConsent, false);
  }
  const request = validRequest({ marketingConsent: false });
  const { deps, clickup } = pipeline();
  const result = await submitRoadmap(deps, request);
  assert.equal(result.taskId, "t1");
  const created = clickup.state.created[0];
  assert.deepEqual(created.tags, []);
  assert.match(created.markdown_content, /Checkbox 2 \(optional\) shown: "[^"]+" Value: not checked/);
  assert.match(created.markdown_content, /Marketing tips: no\. Send the roadmap only, no marketing\./);
  const parsed = parseStoredRequest({ id: "t1", name: "x", status: { status: "new" }, tags: [], markdown_description: created.markdown_content });
  assert.equal(parsed.marketingConsent, false, "a retry must not opt them in");
  const optedIn = parseStoredRequest({ id: "t2", name: "x", status: { status: "new" }, tags: [], markdown_description: buildTaskDescription(validRequest(), buildConsentRecord(validRequest(), new Date())) });
  assert.equal(optedIn.marketingConsent, true);
});

test("if ClickUp is down the answers still reach Brett by email", async () => {
  const { deps, clickup, sent } = pipeline();
  clickup.state.fail = true;
  const result = await submitRoadmap(deps, validRequest());
  assert.deepEqual(result, { taskId: null, captured: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "brett@dreki-solutions.ai");
  assert.match(sent[0].text, /Garlic Habanero/);
});

test("draft lands as a comment and moves the task to Needs review", async () => {
  const { deps, clickup } = pipeline({ claude: fakeClaude([message(goodDraft())]) });
  const request = validRequest();
  const { taskId } = await submitRoadmap(deps, request);
  assert.equal(await draftRoadmapForTask(deps, taskId), "done");
  assert.equal(clickup.state.tasks.get(taskId).status.status, "needs review");
  const [comment] = clickup.state.comments.get(taskId);
  assert.ok(comment.comment_text.startsWith("ROADMAP DRAFT"));
  for (const title of ["Your 90-Day Target", "Your One Leak", "Your Ad Math", "Your Hero Product", "Your First 3 Moves", "Your 90-Day Sequence", "The Mistake to Skip"]) {
    assert.ok(comment.comment_text.includes(title), title);
  }
  assert.equal(await draftRoadmapForTask(deps, taskId), "skipped", "a second run does nothing");
});

test("draft failure sets Error, keeps answers and alerts Brett", async () => {
  const { deps, clickup, sent } = pipeline({ claude: fakeClaude([message("x"), message("y")]) });
  const { taskId } = await submitRoadmap(deps, validRequest());
  assert.equal(await draftRoadmapForTask(deps, taskId), "error");
  const task = clickup.state.tasks.get(taskId);
  assert.equal(task.status.status, "error");
  assert.match(task.markdown_description, /Garlic Habanero/);
  assert.equal(sent.length, 1);
  assert.match(sent[0].subject, /Error/);
});

async function approvedTask(options = {}) {
  const env = pipeline({ ...options, claude: fakeClaude([message(goodDraft())]) });
  const { taskId } = await submitRoadmap(env.deps, validRequest());
  await draftRoadmapForTask(env.deps, taskId);
  env.clickup.state.tasks.get(taskId).status = { status: "approved" };
  return { ...env, taskId };
}

test("approval sends exactly one email with unsubscribe and postal address, then Sent", async () => {
  const { deps, clickup, sent, taskId } = await approvedTask();
  assert.equal(await sendApprovedRoadmap(deps, taskId), "done");
  assert.equal(await sendApprovedRoadmap(deps, taskId), "skipped");
  assert.equal(sent.length, 1);
  const email = sent[0];
  assert.equal(email.from, "brett@dreki-solutions.ai");
  assert.equal(email.to, "dana@example.com");
  assert.equal(email.subject, "Your 90-day ad roadmap for Smokey Ridge Sauce");
  assert.match(email.html, /Unsubscribe from marketing emails/);
  assert.match(email.html, /PO Box 12/);
  assert.match(email.text, /roadmap\/unsubscribe\?t=/);
  assert.match(email.headers["List-Unsubscribe"], /api\/roadmap\/unsubscribe\?t=/);
  assert.equal(hasEmDash(email.html + email.text), false);
  assert.deepEqual(findBannedWords(email.text), []);
  const task = clickup.state.tasks.get(taskId);
  assert.equal(task.status.status, "sent");
  assert.ok(task.tags.some((t) => t.name === "roadmap-sent"));
  assert.ok(!task.tags.some((t) => t.name === "roadmap-sending"));
  assert.match(clickup.state.comments.get(taskId).at(-1).comment_text, /Roadmap sent to dana@example\.com at 20\d\d-/);
});

test("no postal address means no email and an Error", async () => {
  const { deps, clickup, sent, taskId } = await approvedTask({ postal: "" });
  assert.equal(await sendApprovedRoadmap(deps, taskId), "error");
  assert.equal(sent.filter((e) => e.to === "dana@example.com").length, 0);
  assert.equal(clickup.state.tasks.get(taskId).status.status, "error");
});

test("a task that is not Approved is never emailed", async () => {
  const { deps, clickup, sent, taskId } = await approvedTask();
  clickup.state.tasks.get(taskId).status = { status: "needs review" };
  assert.equal(await sendApprovedRoadmap(deps, taskId), "skipped");
  assert.equal(sent.length, 0);
});

test("a definite Gmail failure sets Error and allows a clean retry", async () => {
  const { deps, clickup, taskId } = await approvedTask({ sendFails: new GmailSendError("auth", true) });
  assert.equal(await sendApprovedRoadmap(deps, taskId), "error");
  const task = clickup.state.tasks.get(taskId);
  assert.equal(task.status.status, "error");
  assert.ok(!task.tags.some((t) => t.name === "roadmap-sending"));
});

test("an uncertain Gmail failure keeps the sending lock so nothing resends", async () => {
  const { deps, clickup, taskId } = await approvedTask({ sendFails: new GmailSendError("timeout", false) });
  assert.equal(await sendApprovedRoadmap(deps, taskId), "error");
  const task = clickup.state.tasks.get(taskId);
  assert.ok(task.tags.some((t) => t.name === "roadmap-sending"));
  task.status = { status: "approved" };
  assert.equal(await sendApprovedRoadmap(deps, taskId), "skipped");
});

test("sweep drafts missed tasks, sends missed approvals and reminds at 12 hours", async () => {
  const claude = fakeClaude([message(goodDraft())]);
  const { deps, clickup, sent } = pipeline({ claude });
  const request = validRequest();
  const { taskId: stale } = await submitRoadmap(deps, request);
  const { taskId: waiting } = await submitRoadmap(deps, validRequest({ submissionId: "3f3ff35d-76be-4d47-ae8b-daf6c56b44ad", businessName: "Waiting Co" }));
  const hours = (n) => String(Date.now() - n * 3_600_000);
  clickup.state.tasks.get(stale).date_created = hours(1);
  Object.assign(clickup.state.tasks.get(waiting), { status: { status: "needs review" }, date_updated: hours(13) });
  const report = await runRoadmapSweep(deps);
  assert.equal(report.drafted, 1);
  assert.equal(report.reminded, 1);
  assert.equal(clickup.state.tasks.get(stale).status.status, "needs review");
  assert.ok(clickup.state.tasks.get(waiting).tags.some((t) => t.name === "review-reminded"));
  const reminder = sent.find((e) => /waiting for review/.test(e.subject));
  assert.ok(reminder);
  assert.match(reminder.text, /Waiting Co/);
  const again = await runRoadmapSweep(deps);
  assert.equal(again.reminded, 0, "one reminder per task");
});

test("unsubscribe tags the ClickUp task", async () => {
  const { deps, clickup } = pipeline();
  const { taskId } = await submitRoadmap(deps, validRequest());
  assert.equal(await recordUnsubscribe(deps, taskId), true);
  assert.ok(clickup.state.tasks.get(taskId).tags.some((t) => t.name === "unsubscribed"));
});
