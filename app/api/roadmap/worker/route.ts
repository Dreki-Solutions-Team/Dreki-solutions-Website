import { timingSafeEqual } from "node:crypto";
import { tryRoadmapConfig } from "@/lib/roadmap/config";
import { createAnthropicClient } from "@/lib/roadmap/generate";
import { createPipelineDeps, runRoadmapSweep } from "@/lib/roadmap/pipeline";

export const runtime = "nodejs";
export const maxDuration = 300;

const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

// Vercel cron, every 5 minutes: drafts any task the submit route missed, sends
// any approval the webhook missed, and emails Brett when a roadmap has waited
// 12 hours for review.
export async function GET(request: Request) {
  const actual = Buffer.from(request.headers.get("authorization") || "");
  const expected = Buffer.from("Bearer " + (process.env.CRON_SECRET || ""));
  if (
    !process.env.CRON_SECRET ||
    actual.length !== expected.length ||
    !timingSafeEqual(actual, expected)
  ) {
    return json(401, { error: "Unauthorized" });
  }
  const config = tryRoadmapConfig();
  if (!config) return json(503, { ready: false });
  const anthropic = config.anthropicKey ? createAnthropicClient(config.anthropicKey) : null;
  try {
    const report = await runRoadmapSweep(createPipelineDeps(config, { anthropic }));
    return json(200, { ...report });
  } catch (error) {
    console.error("Roadmap sweep failed", error instanceof Error ? error.message : error);
    return json(500, { error: "Roadmap sweep needs retry" });
  }
}
