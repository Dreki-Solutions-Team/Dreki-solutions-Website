import { after } from "next/server";
import { verifyTurnstile } from "@/lib/leads/turnstile";
import { tryRoadmapConfig } from "@/lib/roadmap/config";
import { createAnthropicClient } from "@/lib/roadmap/generate";
import { createPipelineDeps, draftRoadmapForTask, submitRoadmap } from "@/lib/roadmap/pipeline";
import { validateRoadmapRequest } from "@/lib/roadmap/validation";

export const runtime = "nodejs";
export const maxDuration = 300;

const MAX_BYTES = 48 * 1024;
const attempts = new Map<string, { count: number; expires: number }>();
// Best-effort duplicate guard for retries of the same submission on this instance.
const recent = new Map<string, { taskId: string | null; expires: number }>();

const reply = (status: number, code: string) =>
  Response.json({ ok: status === 200, code }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: Request) {
  const origin = request.headers.get("origin");
  const localPreview =
    process.env.NODE_ENV === "development" &&
    origin &&
    /^http:\/\/(localhost|127\.0\.0\.1):\d+$/u.test(origin) &&
    new URL(origin).host === request.headers.get("host");
  if (origin && origin !== new URL(request.url).origin && !localPreview) {
    return reply(403, "invalid_origin");
  }
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json") {
    return reply(415, "invalid_content_type");
  }
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return reply(413, "too_large");

  const now = Date.now();
  for (const [key, entry] of attempts) if (entry.expires <= now) attempts.delete(key);
  for (const [key, entry] of recent) if (entry.expires <= now) recent.delete(key);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0].trim().slice(0, 64) || "unknown";
  const entry = attempts.get(ip) ?? { count: 0, expires: now + 600_000 };
  if (entry.count >= 5 || (!attempts.has(ip) && attempts.size >= 10_000)) {
    return reply(429, "rate_limited");
  }
  entry.count++;
  attempts.set(ip, entry);

  let payload: unknown;
  try {
    if (!request.body) return reply(400, "invalid_submission");
    const reader = request.body.getReader();
    const decoder = new TextDecoder();
    let size = 0;
    let body = "";
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > MAX_BYTES) {
        await reader.cancel();
        return reply(413, "too_large");
      }
      body += decoder.decode(value, { stream: true });
    }
    payload = JSON.parse(body + decoder.decode());
  } catch {
    return reply(400, "invalid_submission");
  }

  const data = validateRoadmapRequest(payload);
  if (!data) return reply(400, "invalid_submission");
  if (recent.has(data.submissionId)) return reply(200, "received");

  const config = tryRoadmapConfig();
  if (!config) return reply(503, "delivery_unavailable");

  const verification = await verifyTurnstile(
    data.turnstileToken || undefined,
    ip === "unknown" ? undefined : ip,
    data.submissionId,
  );
  if (!verification.ok) {
    return verification.kind === "invalid"
      ? reply(400, "verification_failed")
      : reply(503, "verification_unavailable");
  }

  const anthropic = config.anthropicKey ? createAnthropicClient(config.anthropicKey) : null;
  const deps = createPipelineDeps(config, { anthropic });
  const result = await submitRoadmap(deps, data);
  if (!result.taskId && !result.captured) return reply(502, "delivery_failed");
  recent.set(data.submissionId, { taskId: result.taskId, expires: now + 3_600_000 });

  if (result.taskId) {
    const taskId = result.taskId;
    // Draft after the response is sent. The cron sweep retries anything this misses.
    after(async () => {
      try {
        await draftRoadmapForTask(deps, taskId, data);
      } catch (error) {
        console.error("Roadmap draft failed", error instanceof Error ? error.message : error);
      }
    });
  }
  return reply(200, "received");
}
