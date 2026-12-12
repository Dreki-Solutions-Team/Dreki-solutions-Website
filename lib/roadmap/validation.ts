import {
  ACQUISITION_CHANNELS,
  AD_BUDGET_BANDS,
  PRODUCT_TYPES,
  REVENUE_BANDS,
  ROADMAP_LONG_TEXT_MAX,
  ROADMAP_SHORT_TEXT_MAX,
  SETUP_EXCLUSIVE,
  SETUP_ITEMS,
  type AcquisitionChannel,
  type AdBudgetBand,
  type ProductType,
  type RevenueBand,
  type SetupItem,
} from "./questions.ts";

export interface RoadmapRequest {
  submissionId: string;
  productType: ProductType;
  productTypeOther: string;
  channels: AcquisitionChannel[];
  channelsOther: string;
  website: string;
  setup: SetupItem[];
  products: string;
  working: string;
  holdingBack: string;
  revenue: RevenueBand;
  averageOrder: number;
  margin: number | null;
  adBudget: AdBudgetBand;
  triedFailed: string;
  wontDo: string;
  anythingElse: string;
  firstName: string;
  businessName: string;
  email: string;
  ageConsent: true;
  /** Optional marketing-tips box. False when unchecked or left out. */
  marketingConsent: boolean;
  turnstileToken: string;
}

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/iu;
// Allows tab and newline inside long answers; rejects every other control code.
const BAD_MULTILINE = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u;
const BAD_SINGLE_LINE = /[\u0000-\u001f\u007f]/u;
const EMAIL = /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[^\s@<>()",;:]{2,}$/u;

/**
 * Normalizes a website answer. Accepts "brand.com", "www.brand.com/shop" or a
 * full https URL. Returns an https URL string or "" when it is not a usable
 * public web address.
 */
export function normalizeWebsite(input: unknown): string {
  if (typeof input !== "string") return "";
  const raw = input.trim();
  if (!raw || raw.length > 300 || /\s/u.test(raw) || BAD_SINGLE_LINE.test(raw)) {
    return "";
  }
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//iu.test(raw) ? raw : `https://${raw}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return "";
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return "";
  if (url.username || url.password) return "";
  const host = url.hostname.toLowerCase();
  if (
    !/^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/u.test(host) ||
    host === "localhost"
  ) {
    return "";
  }
  url.protocol = "https:";
  url.hash = "";
  const text = url.toString();
  return text.endsWith("/") && url.pathname === "/" && !url.search
    ? text.slice(0, -1)
    : text;
}

/** Parses "$38", "38.50" or 38 into a positive dollar amount. */
export function parseAverageOrder(input: unknown): number | null {
  const value =
    typeof input === "number"
      ? input
      : typeof input === "string" && /^\s*\$?\s*\d{1,6}(\.\d{1,2})?\s*$/u.test(input)
        ? Number(input.replace(/[$\s]/gu, ""))
        : Number.NaN;
  if (!Number.isFinite(value) || value <= 0 || value > 100_000) return null;
  return Math.round(value * 100) / 100;
}

/** Parses an optional margin percent. Returns undefined when invalid. */
export function parseMargin(input: unknown): number | null | undefined {
  if (input === null || input === undefined || input === "") return null;
  const value =
    typeof input === "number"
      ? input
      : typeof input === "string" && /^\s*\d{1,3}(\.\d{1,2})?\s*%?\s*$/u.test(input)
        ? Number(input.replace(/[%\s]/gu, ""))
        : Number.NaN;
  if (!Number.isFinite(value) || value < 0 || value > 100) return undefined;
  return Math.round(value * 10) / 10;
}

function pick<T extends string>(value: unknown, allowed: readonly T[]): T | null {
  return typeof value === "string" && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : null;
}

function pickMany<T extends string>(value: unknown, allowed: readonly T[]): T[] | null {
  if (!Array.isArray(value) || value.length === 0 || value.length > allowed.length) {
    return null;
  }
  const out: T[] = [];
  for (const item of value) {
    const chosen = pick(item, allowed);
    if (!chosen || out.includes(chosen)) return null;
    out.push(chosen);
  }
  // Keep the canonical order so stored answers read the same every time.
  return allowed.filter((option) => out.includes(option));
}

export function validateRoadmapRequest(input: unknown): RoadmapRequest | null {
  if (!input || typeof input !== "object" || Array.isArray(input)) return null;
  const raw = input as Record<string, unknown>;

  const line = (key: string, max: number) => {
    const value = raw[key];
    if (value === undefined || value === null) return "";
    if (typeof value !== "string" || BAD_SINGLE_LINE.test(value)) return null;
    const clean = value.trim().replace(/\s+/gu, " ");
    return clean.length <= max ? clean : null;
  };
  const block = (key: string, max: number) => {
    const value = raw[key];
    if (value === undefined || value === null) return "";
    if (typeof value !== "string" || BAD_MULTILINE.test(value)) return null;
    const clean = value
      .replace(/\r\n?/gu, "\n")
      .replace(/[ \t]+/gu, " ")
      .replace(/\n{3,}/gu, "\n\n")
      .trim();
    return clean.length <= max ? clean : null;
  };

  const submissionId = line("submissionId", 36);
  const productType = pick(raw.productType, PRODUCT_TYPES);
  const productTypeOther = line("productTypeOther", 120);
  const channels = pickMany(raw.channels, ACQUISITION_CHANNELS);
  const channelsOther = line("channelsOther", 120);
  const website = normalizeWebsite(raw.website);
  const setup = pickMany(raw.setup, SETUP_ITEMS);
  const products = block("products", ROADMAP_LONG_TEXT_MAX);
  const working = block("working", ROADMAP_SHORT_TEXT_MAX);
  const holdingBack = block("holdingBack", ROADMAP_LONG_TEXT_MAX);
  const revenue = pick(raw.revenue, REVENUE_BANDS);
  const averageOrder = parseAverageOrder(raw.averageOrder);
  const margin = parseMargin(raw.margin);
  const adBudget = pick(raw.adBudget, AD_BUDGET_BANDS);
  const triedFailed = block("triedFailed", ROADMAP_LONG_TEXT_MAX);
  const wontDo = block("wontDo", ROADMAP_SHORT_TEXT_MAX);
  const anythingElse = block("anythingElse", ROADMAP_LONG_TEXT_MAX);
  const firstName = line("firstName", 80);
  const businessName = line("businessName", 160);
  const email = line("email", 254)?.toLowerCase() ?? null;
  const turnstileToken = line("turnstileToken", 2_048);

  if (
    !submissionId || !UUID_V4.test(submissionId) ||
    !productType || productTypeOther === null ||
    (productType === "Other" && !productTypeOther) ||
    !channels || channelsOther === null ||
    (channels.includes("Other") && !channelsOther) ||
    !website ||
    !setup ||
    (setup.some((item) => (SETUP_EXCLUSIVE as readonly string[]).includes(item)) &&
      setup.length > 1) ||
    !products || !working || !holdingBack ||
    !revenue || averageOrder === null || margin === undefined || !adBudget ||
    !triedFailed || wontDo === null || anythingElse === null ||
    !firstName || !businessName || !email || !EMAIL.test(email) ||
    turnstileToken === null ||
    raw.ageConsent !== true ||
    (raw.marketingConsent !== undefined && typeof raw.marketingConsent !== "boolean") ||
    raw.fax !== "" ||
    typeof raw.elapsedMs !== "number" || !Number.isFinite(raw.elapsedMs) ||
    raw.elapsedMs < 20_000
  ) {
    return null;
  }

  return {
    submissionId,
    productType,
    productTypeOther: productType === "Other" ? productTypeOther : "",
    channels,
    channelsOther: channels.includes("Other") ? channelsOther : "",
    website,
    setup,
    products,
    working,
    holdingBack,
    revenue,
    averageOrder,
    margin,
    adBudget,
    triedFailed,
    wontDo,
    anythingElse,
    firstName,
    businessName,
    email,
    ageConsent: true,
    marketingConsent: raw.marketingConsent === true,
    turnstileToken,
  };
}

/** Under $10K a month is outside the paid offer. Still gets a roadmap. */
export function isUnqualified(request: Pick<RoadmapRequest, "revenue">) {
  return request.revenue === "Under $10K";
}
