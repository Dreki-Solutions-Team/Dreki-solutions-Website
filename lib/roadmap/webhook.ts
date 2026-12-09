import { createHmac, timingSafeEqual } from "node:crypto";

/** ClickUp signs the raw body with HMAC-SHA256 and sends the hex digest in X-Signature. */
export function validClickUpSignature(secret: string, body: string, signature: string | null) {
  if (!secret || !signature || !/^[0-9a-f]{64}$/iu.test(signature)) return false;
  const expected = Buffer.from(createHmac("sha256", secret).update(body).digest("hex"));
  const actual = Buffer.from(signature.toLowerCase());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
