import { tryRoadmapConfig } from "@/lib/roadmap/config";
import { verifyUnsubscribeToken } from "@/lib/roadmap/email";
import { createPipelineDeps, recordUnsubscribe } from "@/lib/roadmap/pipeline";

export const runtime = "nodejs";

// POST only. Mail clients send RFC 8058 one-click requests here
// (body "List-Unsubscribe=One-Click"); the /roadmap/unsubscribe page posts a
// plain form here. A GET never unsubscribes, so link scanners cannot.
export async function POST(request: Request) {
  const url = new URL(request.url);
  const token = url.searchParams.get("t");
  const fromPage = (request.headers.get("content-type") ?? "").includes("form") &&
    !(await request.clone().text()).includes("List-Unsubscribe=One-Click");
  const done = (state: "done" | "invalid" | "error", status: number) =>
    fromPage
      ? Response.redirect(new URL(`/roadmap/unsubscribe?status=${state}`, url.origin), 303)
      : new Response(state === "done" ? "Unsubscribed" : "Unsubscribe failed", {
          status,
          headers: { "Cache-Control": "no-store", "Content-Type": "text/plain; charset=utf-8" },
        });

  const config = tryRoadmapConfig();
  if (!config) return done("error", 503);
  const taskId = verifyUnsubscribeToken(config.signingSecret, token);
  if (!taskId) return done("invalid", 400);
  const recorded = await recordUnsubscribe(createPipelineDeps(config), taskId);
  return recorded ? done("done", 200) : done("error", 503);
}
