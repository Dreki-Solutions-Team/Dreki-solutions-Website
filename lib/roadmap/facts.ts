// Deterministic roadmap facts. Ad Math and the One Leak follow fixed rules, so
// code works them out and the AI model writes around the result. That keeps
// the arithmetic exact and the leak priority identical on every roadmap.

import type { AdBudgetBand, RevenueBand } from "./questions.ts";
import type { RoadmapRequest } from "./validation.ts";
import { isUnqualified } from "./validation.ts";

export const ASSUMED_MARGIN = 50;

/**
 * Monthly planning amount for each budget band. The method uses the bottom of
 * the band. "Under $500" has no usable bottom, so it plans at $300 ($10 a
 * day), a common floor for a Meta sales test. Brett can change it here.
 */
export const BUDGET_PLANNING: Record<AdBudgetBand, { monthly: number; note: string }> = {
  "$0 right now": {
    monthly: 0,
    note: "No ad budget yet. Plan an organic start plus a small first test.",
  },
  "Under $500": {
    monthly: 300,
    note: "Planned at $300 a month ($10 a day), the low end of a workable Meta test.",
  },
  "$500 to $1,000": { monthly: 500, note: "Planned at the bottom of the band, $500 a month." },
  "$1,000 to $2,500": { monthly: 1_000, note: "Planned at the bottom of the band, $1,000 a month." },
  "Over $2,500": { monthly: 2_500, note: "Planned at the bottom of the band, $2,500 a month." },
};

export const REVENUE_FLOOR: Record<RevenueBand, number | null> = {
  "Under $10K": null,
  "$10K to $20K": 10_000,
  "$20K to $35K": 20_000,
  "$35K to $50K": 35_000,
  "Over $50K": 50_000,
};

export type LeakKey =
  | "checkout"
  | "pixel"
  | "no_ad_spend"
  | "email"
  | "reviews"
  | "low_aov"
  | "none";

export const LEAK_RULES: Record<LeakKey, { label: string; fix: string }> = {
  checkout: {
    label: "Your checkout may not take an order on a phone",
    fix: "Fix the site before any ad spend. No ads until a phone can complete an order.",
  },
  pixel: {
    label: "No Meta pixel is confirmed on your site",
    fix: "Install the Meta pixel and Conversions API before launch, and confirm a test purchase shows up once.",
  },
  no_ad_spend: {
    label: "You're posting with no ad spend",
    fix: "Run a small paid test on your hero product.",
  },
  email: {
    label: "No email signup on your site",
    fix: "Add email capture in the first 30 days.",
  },
  reviews: {
    label: "Fewer than 10 reviews on your site",
    fix: "Lean the first ads on UGC-style spots for trust.",
  },
  low_aov: {
    label: "Your average order is under $30",
    fix: "Build a bundle and lead your ads with it.",
  },
  none: {
    label: "None of the standard leaks showed up in your answers",
    fix: "Pick the single biggest leak from the answers and explain the evidence for it.",
  },
};

export interface RoadmapFacts {
  marginUsed: number;
  marginAssumed: boolean;
  breakEvenCpa: number;
  monthlyBudget: number;
  budgetNote: string;
  dailyBudget: number;
  breakEvenCustomers: number | null;
  revenueFloor: number | null;
  ordersAtRevenueFloor: number | null;
  customersFor10PercentLift: number | null;
  leak: LeakKey;
  ranAdsBefore: boolean;
  unqualified: boolean;
}

export function formatUsd(value: number): string {
  return value.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}

const roundCents = (value: number) => Math.round(value * 100) / 100;

const CHECKOUT_WORDS = /\bcheck[\s-]?out\b|\bcart\b|\bpayment|\bcan'?t (buy|order|pay)\b/iu;
const AD_HISTORY_WORDS =
  /\b(ads?|advertis\w*|boost(s|ed|ing)?|campaigns?|meta|facebook ads?|instagram ads?|ad spend)\b/iu;

export function chooseLeak(request: RoadmapRequest): LeakKey {
  const setup = request.setup as readonly string[];
  const notSure = setup.includes("Not sure");
  const none = setup.includes("None of these");
  const has = (item: string) => !notSure && !none && setup.includes(item);

  if (!has("Checkout tested on a phone") && CHECKOUT_WORDS.test(request.holdingBack)) {
    return "checkout";
  }
  if (!has("Meta pixel on my site")) return "pixel";
  const channels = request.channels as readonly string[];
  // Boosting is paid reach, so a maker who boosts is not "posting with no spend".
  if (
    channels.includes("Posting on social, no ad spend") &&
    !channels.includes("Running Meta ads") &&
    !channels.includes("Boosting posts")
  ) {
    return "no_ad_spend";
  }
  if (!has("Email signup on my site")) return "email";
  if (!has("10+ reviews on my site")) return "reviews";
  if (request.averageOrder < 30) return "low_aov";
  return "none";
}

export function computeFacts(request: RoadmapRequest): RoadmapFacts {
  const marginAssumed = request.margin === null;
  const marginUsed = request.margin ?? ASSUMED_MARGIN;
  const breakEvenCpa = roundCents(request.averageOrder * (marginUsed / 100));
  const plan = BUDGET_PLANNING[request.adBudget];
  const dailyBudget = roundCents(plan.monthly / 30);
  const breakEvenCustomers =
    breakEvenCpa > 0 && plan.monthly > 0 ? Math.floor(plan.monthly / breakEvenCpa) : null;
  const revenueFloor = REVENUE_FLOOR[request.revenue];
  const ordersAtRevenueFloor =
    revenueFloor === null ? null : Math.round(revenueFloor / request.averageOrder);
  const customersFor10PercentLift =
    revenueFloor === null ? null : Math.ceil((revenueFloor * 0.1) / request.averageOrder);
  const channels = request.channels as readonly string[];
  const ranAdsBefore =
    channels.includes("Running Meta ads") ||
    channels.includes("Boosting posts") ||
    AD_HISTORY_WORDS.test(request.triedFailed);

  return {
    marginUsed,
    marginAssumed,
    breakEvenCpa,
    monthlyBudget: plan.monthly,
    budgetNote: plan.note,
    dailyBudget,
    breakEvenCustomers,
    revenueFloor,
    ordersAtRevenueFloor,
    customersFor10PercentLift,
    leak: chooseLeak(request),
    ranAdsBefore,
    unqualified: isUnqualified(request),
  };
}
