// Runs the roadmap generator on 5 varied fake makers and writes each result to
// docs/roadmap-samples/. Uses the real Claude API, so it needs ANTHROPIC_API_KEY.
//
//   node --env-file-if-exists=.env.local scripts/roadmap-samples.ts
//   node scripts/roadmap-samples.ts --dry-run   (no API call; writes prompts and facts)
//
// Exits non-zero if any finished roadmap contains an em dash or a banned word.

import { mkdir, writeFile } from "node:fs/promises";
import { validateRoadmapRequest } from "../lib/roadmap/validation.ts";
import { computeFacts, LEAK_RULES, formatUsd } from "../lib/roadmap/facts.ts";
import { buildRoadmapUserPrompt } from "../lib/roadmap/prompt.ts";
import { createAnthropicClient, generateRoadmap } from "../lib/roadmap/generate.ts";
import {
  findBannedWords,
  hasEmDash,
  parseApprovedComment,
  renderDraftComment,
} from "../lib/roadmap/draft.ts";

const base = {
  submissionId: "",
  productTypeOther: "",
  channelsOther: "",
  anythingElse: "",
  wontDo: "",
  ageConsent: true,
  marketingConsent: true,
  fax: "",
  elapsedMs: 600_000,
  turnstileToken: "",
};

// Invented businesses. No real client, brand or result.
const makers = [
  {
    slug: "01-hot-sauce-posting-no-spend",
    productType: "Sauces or hot sauce",
    channels: ["Posting on social, no ad spend", "Markets and events", "Word of mouth"],
    website: "ridgelinehotsauce.com",
    setup: ["Meta pixel on my site", "Email signup on my site"],
    products: "Best seller is Garlic Habanero, about 40% of orders. Slowest is Mango Mild. We grow our own peppers and every batch is under 50 bottles.",
    working: "Farmers market weekends sell out. Reels of pouring sauce on wings get 3x the views.",
    holdingBack: "Nobody outside our town knows we exist. I post 3 times a week but get maybe 20 likes.",
    revenue: "$20K to $35K",
    averageOrder: "38",
    margin: "55",
    adBudget: "$500 to $1,000",
    triedFailed: "Boosted 5 posts at $20 each last summer. Got likes, no orders. Paid a freelancer $300 for posts that didn't fit our brand.",
    wontDo: "I won't go on camera. No discounts over 15%.",
    anythingElse: "Launching a holiday gift box in November.",
    firstName: "Dana",
    businessName: "Ridgeline Hot Sauce",
    email: "dana@example.com",
  },
  {
    slug: "02-jerky-under-10k-zero-budget",
    productType: "Jerky or meat snacks",
    channels: ["Markets and events", "Word of mouth"],
    website: "https://www.twopinesjerky.com/shop",
    setup: ["None of these"],
    products: "Teriyaki beef sells best. Ghost pepper sells worst. Small smokehouse, hand cut.",
    working: "Repeat buyers at the county fair.",
    holdingBack: "Not sure. I don't have time to post.",
    revenue: "Under $10K",
    averageOrder: "24",
    margin: "",
    adBudget: "$0 right now",
    triedFailed: "Nothing really. Tried a coupon code once.",
    firstName: "Marcus",
    businessName: "Two Pines Jerky",
    email: "marcus@example.com",
  },
  {
    slug: "03-nuts-checkout-broken",
    productType: "Nuts or trail mix",
    channels: ["Running Meta ads", "Retail shelves"],
    website: "orchardroastco.com",
    setup: ["Email signup on my site", "10+ reviews on my site"],
    products: "Maple pecans are 60% of sales. The spicy cashew mix barely moves. Roasted in small copper kettles.",
    working: "Grocery demos in 3 local stores.",
    holdingBack: "People add to cart on their phones but our checkout keeps timing out. Ads get clicks but no sales.",
    revenue: "$35K to $50K",
    averageOrder: "46",
    margin: "48",
    adBudget: "$1,000 to $2,500",
    triedFailed: "Ran Meta ads for two months at $900 a month and lost money. An agency ran it and sent us to the homepage.",
    firstName: "Priya",
    businessName: "Orchard Roast Co",
    email: "priya@example.com",
  },
  {
    slug: "04-popcorn-low-order-value",
    productType: "Popcorn or chips",
    channels: ["Boosting posts", "Posting on social, no ad spend"],
    website: "kettlecornkitchen.com",
    setup: ["Meta pixel on my site", "Email signup on my site", "10+ reviews on my site", "Checkout tested on a phone"],
    products: "Classic kettle corn is the best seller. Dill pickle flavor is the slowest. Popped fresh daily in small batches.",
    working: "Our TikTok of the popping kettle got 40K views.",
    holdingBack: "Orders are small. Most people buy one bag.",
    revenue: "$10K to $20K",
    averageOrder: "22",
    margin: "62",
    adBudget: "Under $500",
    triedFailed: "Boosted posts every week for a month at $25 each. Some sales but not enough to cover it.",
    wontDo: "No TikTok ads. No discounts as the only offer.",
    firstName: "Lena",
    businessName: "Kettle Corn Kitchen",
    email: "lena@example.com",
  },
  {
    slug: "05-seasoning-over-50k-vague",
    productType: "Seasonings or rubs",
    channels: ["Running Meta ads", "Retail shelves", "Other"],
    channelsOther: "Amazon",
    website: "highdesertrubs.com",
    setup: ["Not sure"],
    products: "We have a lot of rubs.",
    working: "Amazon is ok.",
    holdingBack: "Ads.",
    revenue: "Over $50K",
    averageOrder: "31",
    margin: "",
    adBudget: "Over $2,500",
    triedFailed: "Meta ads lost money.",
    wontDo: "I won't do video.",
    firstName: "Sam",
    businessName: "High Desert Rubs",
    email: "sam@example.com",
  },
];

const dryRun = process.argv.includes("--dry-run");
const outDir = new URL("../docs/roadmap-samples/", import.meta.url);
await mkdir(outDir, { recursive: true });

if (!dryRun && !process.env.ANTHROPIC_API_KEY) {
  console.error("ANTHROPIC_API_KEY is not set. Add it to .env.local, or use --dry-run.");
  process.exit(1);
}
const client = dryRun ? null : createAnthropicClient(process.env.ANTHROPIC_API_KEY!);
let failures = 0;

for (const [index, maker] of makers.entries()) {
  const { slug, ...answers } = maker;
  const request = validateRoadmapRequest({
    ...base,
    ...answers,
    submissionId: `0000000${index + 1}-0000-4000-8000-000000000000`,
  });
  if (!request) {
    console.error(`${slug}: fixture failed validation`);
    failures++;
    continue;
  }
  const facts = computeFacts(request);
  const header = [
    `# Sample ${index + 1}: ${request.businessName} (invented)`,
    "",
    `- Revenue: ${request.revenue}${facts.unqualified ? " (unqualified, newsletter CTA)" : ""}`,
    `- Break-even cost per purchase: ${formatUsd(facts.breakEvenCpa)}${facts.marginAssumed ? " (margin assumed 50%)" : ""}`,
    `- Daily budget: ${facts.monthlyBudget ? formatUsd(facts.dailyBudget) : "none yet"}`,
    `- One Leak by the method: ${LEAK_RULES[facts.leak].label}`,
    "",
  ];

  if (dryRun || !client) {
    await writeFile(new URL(`${slug}.prompt.md`, outDir), [...header, "## Prompt sent to the model", "", "```text", buildRoadmapUserPrompt(request, facts), "```", ""].join("\n"));
    console.log(`${slug}: prompt written (dry run)`);
    continue;
  }

  try {
    const result = await generateRoadmap(request, client);
    const comment = renderDraftComment(result.draft, {
      firstName: request.firstName,
      businessName: request.businessName,
      unqualified: result.facts.unqualified,
    }, result.warnings);
    const approved = parseApprovedComment(comment);
    const body = approved?.body ?? "";
    const banned = findBannedWords(body);
    const dash = hasEmDash(body);
    if (banned.length || dash || !approved) failures++;
    await writeFile(
      new URL(`${slug}.md`, outDir),
      [
        ...header,
        `- Model: ${result.model}, attempts: ${result.attempts}`,
        `- Warnings for Brett: ${result.warnings.length ? result.warnings.join(" ") : "none"}`,
        `- Em dash check: ${dash ? "FAIL" : "pass"}. Banned word check: ${banned.length ? `FAIL (${banned.join(", ")})` : "pass"}`,
        "",
        `## Subject: ${approved?.subject ?? "(missing)"}`,
        "",
        body,
        "",
      ].join("\n"),
    );
    console.log(`${slug}: ${banned.length || dash ? "CHECK FAILED" : "ok"} (${result.attempts} attempt${result.attempts === 1 ? "" : "s"})`);
  } catch (error) {
    failures++;
    console.error(`${slug}: ${error instanceof Error ? error.message : error}`);
  }
}

process.exit(failures ? 1 : 0);
