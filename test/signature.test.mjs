import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { test } from 'node:test';
import { isValidSignature } from '../src/signature.js';

const SECRET = 'x'.repeat(32);
const sign = (body, secret = SECRET) => createHmac('sha256', secret).update(body).digest('hex');

test('accepts the signature of the exact body', () => {
  assert.equal(isValidSignature('{"ä":1}', sign('{"ä":1}'), SECRET), true);
});

test('rejects changed bodies, wrong secrets and missing signatures', () => {
  assert.equal(isValidSignature('changed', sign('body'), SECRET), false);
  assert.equal(isValidSignature('body', sign('body', 'y'.repeat(32)), SECRET), false);
  assert.equal(isValidSignature('body', undefined, SECRET), false);
  assert.equal(isValidSignature('body', 'ä'.repeat(64), SECRET), false);
});

test('rejects everything if the secret is missing or too short', () => {
  assert.equal(isValidSignature('body', sign('body', 'short'), 'short'), false);
  assert.equal(isValidSignature('body', sign('body', ''), undefined), false);
});
