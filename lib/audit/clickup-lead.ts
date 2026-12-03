import type { AuditRequest } from "./validation.ts";

export const AUDIT_CLICKUP_WEBHOOK_URL_ENV = "N8N_AUDIT_LEAD_WEBHOOK_URL";
export const AUDIT_CLICKUP_HEADER_NAME_ENV = "N8N_AUDIT_INTAKE_HEADER";
export const AUDIT_CLICKUP_HEADER_SECRET_ENV = "N8N_AUDIT_INTAKE_SECRET";
export const AUDIT_CLICKUP_LEAD_TIMEOUT_MS = 5_000;
export const AUDIT_CLICKUP_LEAD_SOURCE = "free-audit";

const RESERVED_HEADERS = new Set(["content-type", "idempotency-key", "host", "content-length"]);

interface ClickUpLeadConfig {
  url: string;
  headerName: string;
  headerSecret: string;
}

function readClickUpLeadConfig(): ClickUpLeadConfig | null {
  const url = process.env[AUDIT_CLICKUP_WEBHOOK_URL_ENV]?.trim() ?? "";
  const headerName = process.env[AUDIT_CLICKUP_HEADER_NAME_ENV]?.trim() ?? "";
  const headerSecret = process.env[AUDIT_CLICKUP_HEADER_SECRET_ENV]?.trim() ?? "";
  if (!url || !headerName || !headerSecret) return null;
  if (RESERVED_HEADERS.has(headerName.toLowerCase())) return null;
  if (!/^[!#$%&'*+\-.^_`|~0-9A-Za-z]+$/u.test(headerName)) return null;
  if (/[\r\n]/u.test(headerSecret)) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) return null;
  } catch {
    return null;
  }
  return { url, headerName, headerSecret };
}

function leadPayload(data: AuditRequest, submittedAt: string) {
  return {
    submissionId: data.submissionId,
    firstName: data.firstName,
    lastName: data.lastName,
    email: data.email,
    phone: data.phone,
    company: data.company,
    city: data.city,
    state: data.state,
    smsConsent: data.smsConsent,
    submittedAt,
    source: AUDIT_CLICKUP_LEAD_SOURCE,
    // The existing ClickUp workflow titles the task from these three fields.
    businessName: data.company,
    owner: `${data.firstName} ${data.lastName}`,
    location: `${data.city}, ${data.state}`,
  };
}

// Posts after Resend accepts the email. Missing config, timeout, and non-2xx stay here.
export async function postAuditClickUpLead(
  data: AuditRequest,
  submittedAt = new Date().toISOString(),
): Promise<void> {
  const config = readClickUpLeadConfig();
  if (!config) {
    console.error("audit clickup lead skipped");
    return;
  }
  try {
    const response = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Idempotency-Key": `audit/${data.submissionId}`,
        [config.headerName]: config.headerSecret,
      },
      body: JSON.stringify(leadPayload(data, submittedAt)),
      redirect: "manual",
      signal: AbortSignal.timeout(AUDIT_CLICKUP_LEAD_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    if (!response.ok) {
      const status = response.status;
      console.error(Number.isInteger(status)
        ? `audit clickup lead failed: ${status}`
        : "audit clickup lead failed");
    }
  } catch (error) {
    const aborted = error instanceof Error && (error.name === "TimeoutError" || error.name === "AbortError");
    console.error(aborted ? "audit clickup lead failed: timeout" : "audit clickup lead failed");
  }
}
