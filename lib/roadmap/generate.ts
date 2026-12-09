// Drafts a roadmap with the Claude API (Sonnet). Server-side only.
// Structured output (output_config.format) keeps the response valid JSON;
// checkDraft() then validates the content. A bad response is retried once
// with the problems listed; a second failure is reported so the task can be
// marked Error. Server-side fallback ("default") re-runs a declined request on
// the model Anthropic recommends for that refusal category.

import Anthropic from "@anthropic-ai/sdk";
import { computeFacts, type RoadmapFacts } from "./facts.ts";
import { checkDraft, ROADMAP_JSON_SCHEMA, type RoadmapDraft } from "./draft.ts";
import { buildRoadmapUserPrompt, ROADMAP_MODEL, ROADMAP_SYSTEM_PROMPT } from "./prompt.ts";
import type { RoadmapRequest } from "./validation.ts";

export class RoadmapGenerationError extends Error {
  readonly problems: string[];
  constructor(message: string, problems: string[] = []) {
    super(message);
    this.name = "RoadmapGenerationError";
    this.problems = problems;
  }
}

export interface GeneratedRoadmap {
  draft: RoadmapDraft;
  facts: RoadmapFacts;
  warnings: string[];
  attempts: number;
  model: string;
}

/** The only part of the SDK client this module calls. Tests pass a fake. */
export interface MessagesClient {
  beta: { messages: { create: Anthropic["beta"]["messages"]["create"] } };
}

export function createAnthropicClient(apiKey: string): MessagesClient {
  return new Anthropic({ apiKey, timeout: 110_000, maxRetries: 1 });
}

const STYLE_RETRY = /Banned words|promise or guarantee/iu;

export async function generateRoadmap(
  request: RoadmapRequest,
  client: MessagesClient,
): Promise<GeneratedRoadmap> {
  const facts = computeFacts(request);
  const basePrompt = buildRoadmapUserPrompt(request, facts);
  let feedback = "";
  let fallback: GeneratedRoadmap | null = null;
  let lastProblems: string[] = [];

  for (let attempt = 1; attempt <= 2; attempt++) {
    const content = feedback
      ? `${basePrompt}\n\nYour previous response had these problems. Fix all of them:\n- ${feedback}`
      : basePrompt;
    let message;
    try {
      message = await client.beta.messages.create({
        model: ROADMAP_MODEL,
        max_tokens: 16_000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: {
          effort: "medium",
          format: { type: "json_schema", schema: ROADMAP_JSON_SCHEMA },
        },
        system: [
          { type: "text", text: ROADMAP_SYSTEM_PROMPT, cache_control: { type: "ephemeral" } },
        ],
        messages: [{ role: "user", content }],
      });
    } catch (error) {
      if (error instanceof Anthropic.APIError) {
        lastProblems = [`Claude API error ${error.status ?? "without status"}`];
      } else {
        lastProblems = ["Claude API request failed"];
      }
      if (error instanceof Anthropic.AuthenticationError || error instanceof Anthropic.PermissionDeniedError) {
        break;
      }
      feedback = "";
      continue;
    }

    if (message.stop_reason === "refusal") {
      lastProblems = [`Model declined the request (${message.stop_details?.category ?? "no category"})`];
      feedback = "";
      continue;
    }
    if (message.stop_reason === "max_tokens") {
      lastProblems = ["Response hit the token limit"];
      feedback = "Your response was cut off. Keep the whole roadmap under 1,300 words.";
      continue;
    }

    const textOut = message.content
      .filter((block): block is Extract<typeof block, { type: "text" }> => block.type === "text")
      .map((block) => block.text)
      .join("");
    let parsed: unknown;
    try {
      parsed = JSON.parse(textOut);
    } catch {
      lastProblems = ["Response was not valid JSON"];
      feedback = "Return only the JSON object that matches the schema.";
      continue;
    }

    const check = checkDraft(parsed, facts);
    if (!check.draft) {
      lastProblems = check.errors;
      feedback = check.errors.join("\n- ");
      continue;
    }
    const result: GeneratedRoadmap = {
      draft: check.draft,
      facts,
      warnings: check.warnings,
      attempts: attempt,
      model: message.model ?? ROADMAP_MODEL,
    };
    const styleProblems = check.warnings.filter((warning) => STYLE_RETRY.test(warning));
    if (attempt === 1 && styleProblems.length) {
      fallback = result;
      feedback = styleProblems.join("\n- ");
      continue;
    }
    return result;
  }

  if (fallback) return fallback;
  throw new RoadmapGenerationError("Roadmap draft failed after 2 attempts", lastProblems);
}
