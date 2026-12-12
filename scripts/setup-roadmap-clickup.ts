// ClickUp setup for the roadmap pipeline.
//
//   node --env-file-if-exists=.env.local scripts/setup-roadmap-clickup.ts check
//     Confirms the list has the six statuses and shows which optional custom
//     fields exist. Changes nothing.
//
//   node --env-file-if-exists=.env.local scripts/setup-roadmap-clickup.ts webhook
//     Creates the ClickUp webhook that fires on status changes in the roadmap
//     list and prints its secret ONCE. Paste that secret into Vercel as
//     ROADMAP_CLICKUP_WEBHOOK_SECRET. Run it after the site is deployed.
//
// Needs ROADMAP_CLICKUP_TOKEN and ROADMAP_CLICKUP_LIST_ID.

export {};

const API = "https://api.clickup.com/api/v2";
const ENDPOINT = "https://www.dreki-solutions.ai/api/roadmap/clickup-webhook";
const STATUSES = ["new", "needs review", "approved", "sent", "unqualified", "error"];
const FIELDS = [
  "Product type (dropdown)",
  "Revenue band (dropdown)",
  "Ad budget band (dropdown)",
  "AOV (money)",
  "Margin % (number)",
  "Email (email)",
  "Website (website)",
  "First name (text)",
  "Business name (text)",
  "Submission ID (text)",
  "One Leak (text)",
  "Sent at (date)",
];

const token = process.env.ROADMAP_CLICKUP_TOKEN?.trim();
const listId = process.env.ROADMAP_CLICKUP_LIST_ID?.trim();
if (!token || !listId || !/^\d+$/u.test(listId)) {
  console.error("Set ROADMAP_CLICKUP_TOKEN and ROADMAP_CLICKUP_LIST_ID first.");
  process.exit(1);
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method,
    headers: { Authorization: token!, "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
    signal: AbortSignal.timeout(15_000),
  });
  if (!response.ok) throw new Error(`${method} ${path} failed with ${response.status}`);
  return (await response.json()) as T;
}

const mode = process.argv[2];
const list = await call<{ name: string; statuses?: Array<{ status: string }>; space?: { id: string } }>(
  "GET",
  `/list/${listId}`,
);

if (mode === "check") {
  const have = (list.statuses ?? []).map((s) => s.status.toLowerCase());
  console.log(`List: ${list.name} (${listId})`);
  for (const status of STATUSES) console.log(`  status "${status}": ${have.includes(status) ? "ok" : "MISSING"}`);
  const fields = await call<{ fields: Array<{ name: string; type: string }> }>("GET", `/list/${listId}/field`);
  const names = fields.fields.map((f) => f.name.toLowerCase());
  for (const field of FIELDS) {
    const name = field.replace(/ \(.*\)$/u, "").toLowerCase();
    console.log(`  field "${field}": ${names.includes(name) ? "ok" : "not created (optional)"}`);
  }
  process.exit(STATUSES.every((s) => have.includes(s)) ? 0 : 1);
}

if (mode === "webhook") {
  const teams = await call<{ teams: Array<{ id: string; name: string }> }>("GET", "/team");
  if (teams.teams.length !== 1) {
    console.error(`Expected one workspace, found ${teams.teams.length}. Set the team id in this script.`);
    process.exit(1);
  }
  const result = await call<{ id: string; webhook: { secret: string } }>(
    "POST",
    `/team/${teams.teams[0].id}/webhook`,
    { endpoint: ENDPOINT, events: ["taskStatusUpdated"], list_id: Number(listId) },
  );
  console.log(`Webhook created: ${result.id}`);
  console.log("Add this to Vercel as ROADMAP_CLICKUP_WEBHOOK_SECRET (shown once):");
  console.log(result.webhook.secret);
  process.exit(0);
}

console.error("Usage: scripts/setup-roadmap-clickup.ts check | webhook");
process.exit(1);
