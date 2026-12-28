import { createHmac, timingSafeEqual } from 'node:crypto';

const MIN_SECRET_LENGTH = 32;

/** Checks a hex encoded HMAC-SHA256 of the raw body. Fails closed without a proper secret. */
export function isValidSignature(body, signature, secret) {
  if (!secret || secret.length < MIN_SECRET_LENGTH) return false;
  const expected = Buffer.from(createHmac('sha256', secret).update(body).digest('hex'));
  const actual = Buffer.from(String(signature ?? '').toLowerCase());
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
