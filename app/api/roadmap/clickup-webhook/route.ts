import { after } from "next/server";
import { STATUS } from "@/lib/roadmap/clickup";
import { tryRoadmapConfig } from "@/lib/roadmap/config";
import { createPipelineDeps, sendApprovedRoadmap } from "@/lib/roadmap/pipeline";
import { validClickUpSignature } from "@/lib/roadmap/webhook";

export const runtime = "nodejs";
export const maxDuration = 120;

const MAX_BYTES = 256 * 1024;
const json = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });

interface HistoryItem {
  field?: string;
  after?: { status?: string } | null;
}

export async function POST(request: Request) {
  const config = tryRoadmapConfig(process.env, { webhook: true });
  if (!config) return json(503, { ok: false });
  if (Number(request.headers.get("content-length")) > MAX_BYTES) return json(413, { ok: false });

  const body = await request.text();
  if (body.length > MAX_BYTES) return json(413, { ok: false });
  if (!validClickUpSignature(config.webhookSecret, body, request.headers.get("x-signature"))) {
    return json(401, { ok: false });
  }

  let event: { event?: string; task_id?: string; history_items?: HistoryItem[] };
  try {
    event = JSON.parse(body);
  } catch {
    return json(400, { ok: false });
  }
  const approved =
    event.event === "taskStatusUpdated" &&
    typeof event.task_id === "string" &&
    /^[A-Za-z0-9_-]{1,64}$/u.test(event.task_id) &&
    (event.history_items ?? []).some(
      (item) => item.field === "status" && item.after?.status?.trim().toLowerCase() === STATUS.approved,
    );
  if (!approved) return json(200, { ok: true, ignored: true });

  const taskId = event.task_id!;
  const deps = createPipelineDeps(config);
  // Reply fast so ClickUp does not retry. sendApprovedRoadmap re-reads the task
  // and refuses unless it is still Approved, so a duplicate event sends nothing.
  after(async () => {
    try {
      await sendApprovedRoadmap(deps, taskId);
    } catch (error) {
      console.error("Roadmap send failed", error instanceof Error ? error.message : error);
    }
  });
  return json(200, { ok: true });
}
