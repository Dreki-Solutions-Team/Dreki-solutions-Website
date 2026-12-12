// Minimal ClickUp API v2 client for the roadmap list.
// Docs checked 2026-12-09: developer.clickup.com/reference (Create Task,
// Create Task Comment, Create Webhook) and /docs/webhooksignature.

const API = "https://api.clickup.com/api/v2";
const TIMEOUT_MS = 10_000;
const MAX_RESPONSE_BYTES = 2 * 1024 * 1024;

export type Fetch = typeof fetch;

export const STATUS = {
  new: "new",
  needsReview: "needs review",
  approved: "approved",
  sent: "sent",
  unqualified: "unqualified",
  error: "error",
} as const;

export const TAG = {
  unqualified: "unqualified",
  sending: "roadmap-sending",
  sent: "roadmap-sent",
  reminded: "review-reminded",
  unsubscribed: "unsubscribed",
  /** Checked the optional marketing-tips box. Only these may get marketing. */
  tipsOptIn: "tips-opt-in",
} as const;

export interface ClickUpField {
  id: string;
  name: string;
  type: string;
  type_config?: { options?: Array<{ id: string; name: string }> };
  value?: unknown;
}

export interface ClickUpTask {
  id: string;
  name: string;
  url?: string;
  status: { status: string };
  tags: Array<{ name: string }>;
  date_created?: string;
  date_updated?: string;
  description?: string;
  markdown_description?: string;
  custom_fields?: ClickUpField[];
}

export interface ClickUpComment {
  id: string;
  comment_text: string;
  date: string;
}

export class ClickUpError extends Error {
  readonly status?: number;
  constructor(message: string, status?: number) {
    super(message);
    this.name = "ClickUpError";
    this.status = status;
  }
}

export class ClickUpClient {
  private readonly token: string;
  private readonly request: Fetch;

  constructor(token: string, request: Fetch = fetch) {
    this.token = token;
    this.request = request;
  }

  private async call<T>(method: string, path: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await this.request(`${API}${path}`, {
        method,
        headers: {
          Authorization: this.token,
          Accept: "application/json",
          ...(body === undefined ? {} : { "Content-Type": "application/json" }),
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        redirect: "error",
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new ClickUpError(`ClickUp ${method} ${path.split("?")[0]} did not respond`);
    }
    const textBody = await readBounded(response);
    if (!response.ok) {
      throw new ClickUpError(
        `ClickUp ${method} ${path.split("?")[0]} failed with ${response.status}`,
        response.status,
      );
    }
    if (!textBody) return {} as T;
    try {
      return JSON.parse(textBody) as T;
    } catch {
      throw new ClickUpError(`ClickUp ${method} returned invalid JSON`);
    }
  }

  createTask(listId: string, body: Record<string, unknown>) {
    return this.call<ClickUpTask>("POST", `/list/${listId}/task`, body);
  }

  getTask(taskId: string) {
    return this.call<ClickUpTask>(
      "GET",
      `/task/${encodeURIComponent(taskId)}?include_markdown_description=true`,
    );
  }

  setStatus(taskId: string, status: string) {
    return this.call<ClickUpTask>("PUT", `/task/${encodeURIComponent(taskId)}`, { status });
  }

  addTag(taskId: string, tag: string) {
    return this.call<unknown>(
      "POST",
      `/task/${encodeURIComponent(taskId)}/tag/${encodeURIComponent(tag)}`,
    );
  }

  removeTag(taskId: string, tag: string) {
    return this.call<unknown>(
      "DELETE",
      `/task/${encodeURIComponent(taskId)}/tag/${encodeURIComponent(tag)}`,
    );
  }

  async comment(taskId: string, text: string) {
    return this.call<{ id: string }>("POST", `/task/${encodeURIComponent(taskId)}/comment`, {
      comment_text: text,
      notify_all: false,
    });
  }

  async comments(taskId: string): Promise<ClickUpComment[]> {
    const result = await this.call<{ comments?: ClickUpComment[] }>(
      "GET",
      `/task/${encodeURIComponent(taskId)}/comment`,
    );
    return Array.isArray(result.comments) ? result.comments : [];
  }

  async tasksInStatus(listId: string, statuses: string[], page = 0): Promise<ClickUpTask[]> {
    const query = new URLSearchParams({
      page: String(page),
      include_closed: "true",
      subtasks: "false",
      order_by: "created",
    });
    for (const status of statuses) query.append("statuses[]", status);
    const result = await this.call<{ tasks?: ClickUpTask[] }>(
      "GET",
      `/list/${listId}/task?${query}`,
    );
    return Array.isArray(result.tasks) ? result.tasks : [];
  }

  async fields(listId: string): Promise<ClickUpField[]> {
    const result = await this.call<{ fields?: ClickUpField[] }>("GET", `/list/${listId}/field`);
    return Array.isArray(result.fields) ? result.fields : [];
  }

  setField(taskId: string, fieldId: string, value: unknown) {
    return this.call<unknown>(
      "POST",
      `/task/${encodeURIComponent(taskId)}/field/${encodeURIComponent(fieldId)}`,
      { value },
    );
  }
}

async function readBounded(response: Response): Promise<string> {
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > MAX_RESPONSE_BYTES) {
      await reader.cancel();
      throw new ClickUpError("ClickUp response too large");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

export const statusOf = (task: ClickUpTask) => task.status?.status?.trim().toLowerCase() ?? "";
export const hasTag = (task: ClickUpTask, tag: string) =>
  (task.tags ?? []).some((entry) => entry.name?.toLowerCase() === tag.toLowerCase());

/**
 * Builds a create-task custom_fields array from values keyed by field name.
 * Fields Brett has not created are skipped; a missing field never blocks a
 * submission. Dropdown values are matched to option names.
 */
export function mapCustomFields(
  fields: ClickUpField[],
  values: Record<string, string | number | null | undefined>,
): Array<{ id: string; value: unknown }> {
  const out: Array<{ id: string; value: unknown }> = [];
  for (const [name, raw] of Object.entries(values)) {
    if (raw === null || raw === undefined || raw === "") continue;
    const field = fields.find((entry) => entry.name.trim().toLowerCase() === name.toLowerCase());
    if (!field) continue;
    const mapped = fieldValue(field, raw);
    if (mapped !== undefined) out.push({ id: field.id, value: mapped });
  }
  return out;
}

export function fieldValue(field: ClickUpField, raw: string | number): unknown {
  switch (field.type) {
    case "drop_down": {
      const option = field.type_config?.options?.find(
        (entry) => entry.name.trim().toLowerCase() === String(raw).trim().toLowerCase(),
      );
      return option?.id;
    }
    case "currency":
    case "number":
      return typeof raw === "number" ? raw : Number.isFinite(Number(raw)) ? Number(raw) : undefined;
    case "date":
      return typeof raw === "number" ? raw : undefined;
    case "email":
    case "url":
    case "short_text":
    case "text":
      return String(raw);
    default:
      return undefined;
  }
}
