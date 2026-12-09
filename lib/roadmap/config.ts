// Server-only configuration for the roadmap pipeline. Every value comes from
// the host's environment; nothing is hard-coded. A missing value fails closed
// and the error names the variable, never its value.

export const GMAIL_SEND_SCOPE = "https://www.googleapis.com/auth/gmail.send";

export interface GmailCredentials {
  client_id: string;
  client_secret: string;
  refresh_token: string;
  scope: string;
  sender: string;
}

export interface RoadmapConfig {
  clickupToken: string;
  listId: string;
  gmail: GmailCredentials;
  fromEmail: string;
  alertEmail: string;
  /** Empty until Brett adds it. Maker emails refuse to send without it. */
  postalAddress: string;
  signingSecret: string;
  anthropicKey: string;
  webhookSecret: string;
}

export class RoadmapConfigError extends Error {
  readonly variable: string;
  constructor(variable: string) {
    super(`Roadmap configuration error: ${variable} is missing or invalid`);
    this.name = "RoadmapConfigError";
    this.variable = variable;
  }
}

const EMAIL = /^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/u;

type Env = Record<string, string | undefined>;

function value(env: Env, key: string, check?: (value: string) => boolean): string {
  const raw = env[key]?.trim();
  if (!raw || /[\r\n]/u.test(raw) || (check && !check(raw))) throw new RoadmapConfigError(key);
  return raw;
}

function optional(env: Env, key: string): string {
  const raw = env[key]?.trim() ?? "";
  return /[\r]/u.test(raw) ? "" : raw;
}

export function parseGmailCredentials(raw: string | undefined): GmailCredentials {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw ?? "");
  } catch {
    throw new RoadmapConfigError("ROADMAP_GMAIL_CREDENTIALS");
  }
  const record = parsed as Record<string, unknown> | null;
  const keys = ["client_id", "client_secret", "refresh_token", "scope", "sender"] as const;
  if (!record || keys.some((key) => typeof record[key] !== "string" || !record[key])) {
    throw new RoadmapConfigError("ROADMAP_GMAIL_CREDENTIALS");
  }
  return Object.fromEntries(keys.map((key) => [key, record[key]])) as unknown as GmailCredentials;
}

/**
 * Reads the full configuration. Pass `need` to read only what one route uses,
 * so a missing webhook secret does not take the quiz offline.
 */
export function roadmapConfig(
  env: Env = process.env,
  need: { anthropic?: boolean; webhook?: boolean } = {},
): RoadmapConfig {
  const fromEmail = value(env, "ROADMAP_FROM_EMAIL", (v) => EMAIL.test(v)).toLowerCase();
  const gmail = parseGmailCredentials(env.ROADMAP_GMAIL_CREDENTIALS);
  return {
    clickupToken: value(env, "ROADMAP_CLICKUP_TOKEN"),
    listId: value(env, "ROADMAP_CLICKUP_LIST_ID", (v) => /^\d+$/u.test(v)),
    gmail,
    fromEmail,
    alertEmail: value(env, "ROADMAP_ALERT_EMAIL", (v) => EMAIL.test(v)).toLowerCase(),
    postalAddress: optional(env, "ROADMAP_POSTAL_ADDRESS").replace(/\\n/gu, "\n"),
    signingSecret: value(env, "ROADMAP_SIGNING_SECRET", (v) => v.length >= 32),
    anthropicKey: need.anthropic ? value(env, "ANTHROPIC_API_KEY") : optional(env, "ANTHROPIC_API_KEY"),
    webhookSecret: need.webhook
      ? value(env, "ROADMAP_CLICKUP_WEBHOOK_SECRET")
      : optional(env, "ROADMAP_CLICKUP_WEBHOOK_SECRET"),
  };
}

export function tryRoadmapConfig(
  env: Env = process.env,
  need: { anthropic?: boolean; webhook?: boolean } = {},
): RoadmapConfig | null {
  try {
    return roadmapConfig(env, need);
  } catch (error) {
    if (error instanceof RoadmapConfigError) {
      console.error(error.message);
      return null;
    }
    throw error;
  }
}
