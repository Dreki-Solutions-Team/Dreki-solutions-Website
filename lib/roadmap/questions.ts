// The 14-question food maker roadmap quiz. This file is the single source of
// truth for question wording, options and consent text. The client quiz, the
// server validation, the ClickUp task and the AI prompt all read from it.

export const ROADMAP_LONG_TEXT_MAX = 2_000;
export const ROADMAP_SHORT_TEXT_MAX = 500;

export const PRODUCT_TYPES = [
  "Sauces or hot sauce",
  "Seasonings or rubs",
  "Jerky or meat snacks",
  "Nuts or trail mix",
  "Popcorn or chips",
  "Other",
] as const;

export const ACQUISITION_CHANNELS = [
  "Posting on social, no ad spend",
  "Boosting posts",
  "Running Meta ads",
  "Markets and events",
  "Retail shelves",
  "Word of mouth",
  "Other",
] as const;

export const SETUP_ITEMS = [
  "Meta pixel on my site",
  "Email signup on my site",
  "10+ reviews on my site",
  "Checkout tested on a phone",
  "Not sure",
  "None of these",
] as const;

/** Options in Q4 that cannot be combined with any other choice. */
export const SETUP_EXCLUSIVE = ["Not sure", "None of these"] as const;

export const REVENUE_BANDS = [
  "Under $10K",
  "$10K to $20K",
  "$20K to $35K",
  "$35K to $50K",
  "Over $50K",
] as const;

export const AD_BUDGET_BANDS = [
  "$0 right now",
  "Under $500",
  "$500 to $1,000",
  "$1,000 to $2,500",
  "Over $2,500",
] as const;

export type ProductType = (typeof PRODUCT_TYPES)[number];
export type AcquisitionChannel = (typeof ACQUISITION_CHANNELS)[number];
export type SetupItem = (typeof SETUP_ITEMS)[number];
export type RevenueBand = (typeof REVENUE_BANDS)[number];
export type AdBudgetBand = (typeof AD_BUDGET_BANDS)[number];

export const ROADMAP_SECTIONS = [
  { label: "Your Brand", first: 1, last: 4 },
  { label: "Your Products", first: 5, last: 7 },
  { label: "Your Numbers", first: 8, last: 10 },
  { label: "Your History", first: 11, last: 13 },
  { label: "Get Your Roadmap", first: 14, last: 14 },
] as const;

export type QuestionKind =
  | "single"
  | "multi"
  | "url"
  | "long"
  | "short"
  | "numbers"
  | "contact";

export interface QuestionDefinition {
  number: number;
  id: string;
  question: string;
  helper?: string;
  kind: QuestionKind;
  options?: readonly string[];
  required: boolean;
  placeholder?: string;
}

export const ROADMAP_QUESTIONS: readonly QuestionDefinition[] = [
  {
    number: 1,
    id: "productType",
    question: "What do you make?",
    helper: "Pick your main line. If you make two, pick the one that sells most.",
    kind: "single",
    options: PRODUCT_TYPES,
    required: true,
  },
  {
    number: 2,
    id: "channels",
    question: "How are you getting new customers right now?",
    helper: "Pick all that apply.",
    kind: "multi",
    options: ACQUISITION_CHANNELS,
    required: true,
  },
  {
    number: 3,
    id: "website",
    question: "What's your website?",
    helper: "The page where people buy. Example: \"smokeyridgejerky.com\"",
    kind: "url",
    required: true,
    placeholder: "yourbrand.com",
  },
  {
    number: 4,
    id: "setup",
    question: "Which of these do you have set up?",
    helper: "Pick all that apply. \"Not sure\" is a fine answer.",
    kind: "multi",
    options: SETUP_ITEMS,
    required: true,
  },
  {
    number: 5,
    id: "products",
    question: "Tell us about your products.",
    helper:
      "Your best seller, your slowest seller, and what makes yours different. Example: \"Best seller is our Garlic Habanero, about 40% of orders. Slowest is the Mango Mild. We use peppers from our own farm and every batch is under 50 bottles.\"",
    kind: "long",
    required: true,
  },
  {
    number: 6,
    id: "working",
    question: "What's working right now?",
    helper:
      "Even small wins count. Example: \"Farmers market weekends sell out. Our Reels of pouring sauce on wings get 3x the views.\"",
    kind: "short",
    required: true,
  },
  {
    number: 7,
    id: "holdingBack",
    question: "In your opinion, what's holding you back from more new customers?",
    helper:
      "Be honest. Example: \"Nobody outside our town knows we exist. I post 3 times a week but get maybe 20 likes.\"",
    kind: "long",
    required: true,
  },
  {
    number: 8,
    id: "revenue",
    question: "What's your monthly revenue?",
    helper:
      "Why we ask: your ad budget and targets have to fit your size. A roadmap for $12K a month looks different from one for $45K.",
    kind: "single",
    options: REVENUE_BANDS,
    required: true,
  },
  {
    number: 9,
    id: "orderAndMargin",
    question: "What's your average order, and your rough margin?",
    helper:
      "Average order is total sales divided by number of orders. Margin is optional; a guess within 10 points helps. Example: \"$38 average order, about 55% margin.\"",
    kind: "numbers",
    required: true,
  },
  {
    number: 10,
    id: "adBudget",
    question: "What can you spend on ads each month?",
    helper: "This goes to Meta, not to us. Example: \"$600.\"",
    kind: "single",
    options: AD_BUDGET_BANDS,
    required: true,
  },
  {
    number: 11,
    id: "triedFailed",
    question: "What have you tried that didn't work?",
    helper:
      "Ads, agencies, posting plans, discounts. Example: \"Boosted 5 posts at $20 each last summer. Got likes, no orders. Paid a freelancer $300 for posts that didn't fit our brand.\"",
    kind: "long",
    required: true,
  },
  {
    number: 12,
    id: "wontDo",
    question: "Is there anything you won't do?",
    helper: "Example: \"I won't go on camera. No discounts over 15%. No TikTok.\"",
    kind: "short",
    required: false,
  },
  {
    number: 13,
    id: "anythingElse",
    question: "Anything else Brett's ad agent should know?",
    helper:
      "Launches, seasons, retail deals, anything coming up. Example: \"We're launching a holiday gift box in November and just got into 4 local grocery stores.\"",
    kind: "long",
    required: false,
  },
  {
    number: 14,
    id: "contact",
    question: "Where should we send your roadmap?",
    kind: "contact",
    required: true,
  },
];

// Exact Q14 wording. Stored verbatim in every consent record.
// Box 1 is required. Box 2 (marketing tips) is optional: getting the free
// roadmap never depends on agreeing to marketing (Brett, 2026-12-09).
export const AGE_CONSENT_TEXT =
  "I'm 18 or older and I make marketing decisions for this business.";
export const MARKETING_CONSENT_TEXT =
  "Send me occasional marketing tips from Dreki Solutions. I can unsubscribe at any time.";
// Shown under the boxes. Not a checkbox: the roadmap is what they asked for.
export const DELIVERY_NOTICE_TEXT =
  "Your roadmap goes to this email. See our Privacy Policy and Terms.";
export const DELIVERY_NOTICE_PREFIX = "Your roadmap goes to this email. See our ";

export const ROADMAP_INTRO = {
  title: "Get your free 90-day ad roadmap",
  paragraphs: [
    "Answer 14 questions about your brand. Brett's ad agent builds a roadmap from your answers, and Brett reviews it before it goes out.",
    "The more detail you give, the better your roadmap. Vague answers get vague roadmaps.",
    "About 8 to 12 minutes on a phone. No call required.",
  ],
  button: "Start",
} as const;

export const ROADMAP_SUBMIT_LABEL = "Build My Roadmap";
export const ROADMAP_THANKS_MESSAGE =
  "Got it. Your roadmap arrives by email within 24 hours.";

export function sectionForQuestion(number: number) {
  return ROADMAP_SECTIONS.find(
    (section) => number >= section.first && number <= section.last,
  ) ?? ROADMAP_SECTIONS[0];
}
