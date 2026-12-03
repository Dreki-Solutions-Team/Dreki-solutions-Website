import test from "node:test";
import assert from "node:assert/strict";
import { validateAuditRequest } from "../lib/audit/validation.ts";
import { buildAuditEmail, deliverAuditRequest } from "../lib/audit/delivery.ts";
import {
  AUDIT_CLICKUP_HEADER_NAME_ENV,
  AUDIT_CLICKUP_HEADER_SECRET_ENV,
  AUDIT_CLICKUP_LEAD_SOURCE,
  AUDIT_CLICKUP_LEAD_TIMEOUT_MS,
  AUDIT_CLICKUP_WEBHOOK_URL_ENV,
} from "../lib/audit/clickup-lead.ts";

const CLICKUP_ENV_NAMES = [
  AUDIT_CLICKUP_WEBHOOK_URL_ENV,
  AUDIT_CLICKUP_HEADER_NAME_ENV,
  AUDIT_CLICKUP_HEADER_SECRET_ENV,
];
const WEBHOOK_URL = "https://webhook.invalid/dreki-audit-lead";
const RESEND_URL = "https://api.resend.com/emails";
const clickUpEnv = {
  [AUDIT_CLICKUP_WEBHOOK_URL_ENV]: WEBHOOK_URL,
  [AUDIT_CLICKUP_HEADER_NAME_ENV]: "x-webhook-token",
  [AUDIT_CLICKUP_HEADER_SECRET_ENV]: "test-header-secret",
};

function isolateClickUpEnv(t, values = {}) {
  const previous = new Map(CLICKUP_ENV_NAMES.map((key) => [key, process.env[key]]));
  for (const key of CLICKUP_ENV_NAMES) {
    if (values[key] === undefined) delete process.env[key];
    else process.env[key] = values[key];
  }
  t.after(() => {
    for (const [key, value] of previous) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
}

function captureErrors(t) {
  const lines = [];
  t.mock.method(console, "error", (...args) => {
    lines.push(args.map((part) => String(part)).join(" "));
  });
  return lines;
}

function assertNoPersonalData(lines) {
  const text = lines.join("\n");
  assert.equal(/avery@example\.com|Avery|Morgan|555-0142|Example Services/iu.test(text), false);
}

function mockDeliveryFetch(t, onWebhook) {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    const requestUrl = String(url);
    calls.push({ url: requestUrl, options });
    if (requestUrl.includes("n8n.cloud") || requestUrl.includes("drekisolutions.app")) {
      throw new Error("refusing a real audit webhook");
    }
    if (requestUrl === RESEND_URL) return Response.json({ id: "message-id" });
    return onWebhook(requestUrl, options);
  });
  return calls;
}

const payload = (overrides = {}) => ({
  submissionId: "2f3ff35d-76be-4d47-ae8b-daf6c56b44ad",
  firstName: " Avery ", lastName: "Morgan", email: "AVERY@example.com",
  company: "Example Services", city: "Miami", state: "Florida",
  phone: "+1 (202) 555-0142", smsConsent: false, termsAccepted: true, website: "", elapsedMs: 3000,
  ...overrides,
});

test("audit accepts both consent choices and normalizes details", () => {
  for (const smsConsent of [false, true]) {
    const data = validateAuditRequest(payload({ smsConsent }));
    assert.equal(data.firstName, "Avery");
    assert.equal(data.email, "avery@example.com");
    assert.equal(data.smsConsent, smsConsent);
    assert.equal(data.termsAccepted, true);
  }
});

test("audit requires all fields and rejects malformed requests", () => {
  for (const key of ["firstName", "lastName", "email", "company", "city", "state", "phone", "submissionId"]) {
    assert.equal(validateAuditRequest(payload({ [key]: "" })), null, key);
  }
  for (const override of [{ email: "bad" }, { phone: "123" }, { phone: "1234567890123456" },
    { smsConsent: "true" }, { smsConsent: undefined }, { website: "bot" },
    { elapsedMs: 50 }, { elapsedMs: Infinity }, { state: "not a state" },
    { company: "bad\r\nBcc: nobody@example.com" }, { city: "x".repeat(101) }]) {
    assert.equal(validateAuditRequest(payload(override)), null);
  }
});

test("Terms agreement is required independently of optional SMS consent", () => {
  for (const smsConsent of [true, false]) {
    for (const termsAccepted of [false, undefined, "true", "on", 1]) {
      assert.equal(validateAuditRequest(payload({ smsConsent, termsAccepted })), null);
    }
    assert.ok(validateAuditRequest(payload({ smsConsent, termsAccepted: true })));
  }
});

test("email keeps consent evidence and a fixed recipient", () => {
  const data = validateAuditRequest(payload());
  const email = buildAuditEmail(data);
  assert.deepEqual(email.to, ["brett@dreki-solutions.ai"]);
  assert.equal(email.reply_to, "avery@example.com");
  assert.match(email.text, /NO — do not text/);
  assert.match(email.text, /Consent wording version: 2026-10-10\.5/);
  assert.match(email.text, /Terms and Privacy Policy agreement: YES — agreed/);
  assert.match(email.text, /Terms version: 2026-10-10\.4/);
  assert.match(email.text, /Privacy Policy version: 2026-10-26\.1/);
  assert.match(email.text, /Terms: https:\/\/www\.dreki-solutions\.ai\/terms/);
  assert.match(email.text, /Msg & data rates may apply/);
  assert.match(email.text, /Reply HELP for help\. Reply STOP to opt out\./);
  assert.match(email.text, /City: Miami/);
  assert.match(email.text, /State: Florida/);
  assert.match(buildAuditEmail({ ...data, smsConsent: true }).text, /YES — opted in/);
});

test("delivery requires provider acceptance and uses stable retry keys", async (t) => {
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.AUDIT_FROM_EMAIL;
  process.env.RESEND_API_KEY = "test-only";
  process.env.AUDIT_FROM_EMAIL = "test@example.com";
  isolateClickUpEnv(t);
  captureErrors(t);
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.AUDIT_FROM_EMAIL;
    else process.env.AUDIT_FROM_EMAIL = previousFrom;
    t.mock.restoreAll();
  });
  const data = validateAuditRequest(payload());
  const fetchMock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url, "https://api.resend.com/emails");
    assert.equal(options.headers["Idempotency-Key"], `audit/${data.submissionId}`);
    return Response.json({ id: "message-id" });
  });
  assert.equal(await deliverAuditRequest(data), true);
  fetchMock.mock.mockImplementation(async () => Response.json({ error: "failed" }, { status: 500 }));
  assert.equal(await deliverAuditRequest(data), false);
  fetchMock.mock.mockImplementation(async () => Response.json({}));
  assert.equal(await deliverAuditRequest(data), false);
  delete process.env.RESEND_API_KEY;
  assert.equal(await deliverAuditRequest(data), false);
});

function useResend(t) {
  const previousKey = process.env.RESEND_API_KEY;
  const previousFrom = process.env.AUDIT_FROM_EMAIL;
  process.env.RESEND_API_KEY = "test-only";
  process.env.AUDIT_FROM_EMAIL = "test@example.com";
  t.after(() => {
    if (previousKey === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previousKey;
    if (previousFrom === undefined) delete process.env.AUDIT_FROM_EMAIL;
    else process.env.AUDIT_FROM_EMAIL = previousFrom;
    t.mock.restoreAll();
  });
}

test("clickup lead posts after resend accepts the email", async (t) => {
  useResend(t);
  isolateClickUpEnv(t, clickUpEnv);
  const logs = captureErrors(t);
  const data = validateAuditRequest(payload());
  const before = Date.now();
  const calls = mockDeliveryFetch(t, () => new Response(null, { status: 200 }));
  assert.equal(await deliverAuditRequest(data), true);
  assert.deepEqual(calls.map((call) => call.url), [RESEND_URL, WEBHOOK_URL]);
  const lead = calls[1];
  assert.equal(lead.options.method, "POST");
  assert.equal(lead.options.redirect, "manual");
  assert.equal(lead.options.headers["Content-Type"], "application/json");
  assert.equal(lead.options.headers["Idempotency-Key"], `audit/${data.submissionId}`);
  assert.equal(lead.options.headers["x-webhook-token"], "test-header-secret");
  assert.ok(lead.options.signal instanceof AbortSignal);
  assert.equal(AUDIT_CLICKUP_LEAD_TIMEOUT_MS, 5_000);
  const body = JSON.parse(lead.options.body);
  assert.deepEqual(body, {
    submissionId: data.submissionId,
    firstName: "Avery",
    lastName: "Morgan",
    email: "avery@example.com",
    phone: "+1 (202) 555-0142",
    company: "Example Services",
    city: "Miami",
    state: "Florida",
    smsConsent: false,
    submittedAt: body.submittedAt,
    source: AUDIT_CLICKUP_LEAD_SOURCE,
    businessName: "Example Services",
    owner: "Avery Morgan",
    location: "Miami, Florida",
  });
  const sentAt = Date.parse(body.submittedAt);
  assert.equal(Number.isNaN(sentAt), false);
  assert.ok(sentAt >= before - 1_000 && sentAt <= Date.now() + 1_000);
  assert.equal(Object.hasOwn(body, "website"), false);
  assert.deepEqual(logs, []);
});

test("clickup lead is skipped when webhook env is missing", async (t) => {
  useResend(t);
  isolateClickUpEnv(t, {
    [AUDIT_CLICKUP_WEBHOOK_URL_ENV]: WEBHOOK_URL,
    [AUDIT_CLICKUP_HEADER_NAME_ENV]: "x-webhook-token",
  });
  const logs = captureErrors(t);
  const calls = mockDeliveryFetch(t, () => {
    throw new Error("webhook must not be called");
  });
  assert.equal(await deliverAuditRequest(validateAuditRequest(payload())), true);
  assert.deepEqual(calls.map((call) => call.url), [RESEND_URL]);
  assert.deepEqual(logs, ["audit clickup lead skipped"]);
  assertNoPersonalData(logs);
});

test("clickup webhook failure still reports delivery success", async (t) => {
  useResend(t);
  isolateClickUpEnv(t, clickUpEnv);
  const logs = captureErrors(t);
  const calls = mockDeliveryFetch(t, () => new Response("no", { status: 502 }));
  assert.equal(await deliverAuditRequest(validateAuditRequest(payload())), true);
  assert.deepEqual(calls.map((call) => call.url), [RESEND_URL, WEBHOOK_URL]);
  assert.deepEqual(logs, ["audit clickup lead failed: 502"]);
  assertNoPersonalData(logs);
});

test("clickup webhook timeout still reports delivery success", async (t) => {
  useResend(t);
  isolateClickUpEnv(t, clickUpEnv);
  const logs = captureErrors(t);
  const calls = mockDeliveryFetch(t, () => {
    const error = new Error("The operation was aborted due to timeout");
    error.name = "TimeoutError";
    throw error;
  });
  assert.equal(await deliverAuditRequest(validateAuditRequest(payload())), true);
  assert.deepEqual(calls.map((call) => call.url), [RESEND_URL, WEBHOOK_URL]);
  assert.deepEqual(logs, ["audit clickup lead failed: timeout"]);
  assertNoPersonalData(logs);
});

test("email failure does not call the clickup webhook", async (t) => {
  useResend(t);
  isolateClickUpEnv(t, clickUpEnv);
  const logs = captureErrors(t);
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url) => {
    const requestUrl = String(url);
    calls.push(requestUrl);
    if (requestUrl !== RESEND_URL) throw new Error("webhook must not be called");
    return Response.json({ error: "failed" }, { status: 500 });
  });
  const data = validateAuditRequest(payload());
  assert.equal(await deliverAuditRequest(data), false);
  assert.deepEqual(calls, [RESEND_URL]);
  assert.deepEqual(logs, []);
});

test("clickup lead skips a non-https webhook url", async (t) => {
  useResend(t);
  isolateClickUpEnv(t, {
    ...clickUpEnv,
    [AUDIT_CLICKUP_WEBHOOK_URL_ENV]: "http://webhook.invalid/dreki-audit-lead",
  });
  const logs = captureErrors(t);
  const calls = mockDeliveryFetch(t, () => {
    throw new Error("webhook must not be called");
  });
  assert.equal(await deliverAuditRequest(validateAuditRequest(payload())), true);
  assert.deepEqual(calls.map((call) => call.url), [RESEND_URL]);
  assert.deepEqual(logs, ["audit clickup lead skipped"]);
});

test("honeypot and invalid submissions never reach the clickup webhook", async (t) => {
  const calls = mockDeliveryFetch(t, () => {
    throw new Error("network must not be called");
  });
  assert.equal(validateAuditRequest(payload({ website: "https://spam.example" })), null);
  assert.equal(validateAuditRequest(payload({ email: "not-an-email" })), null);
  assert.equal(validateAuditRequest(payload({ elapsedMs: 50 })), null);
  assert.equal(calls.length, 0);
  t.mock.restoreAll();
});
