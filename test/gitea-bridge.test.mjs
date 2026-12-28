import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { once } from 'node:events';
import { createServer } from 'node:http';
import { afterEach, beforeEach, test } from 'node:test';
import { createBridge } from '../examples/gitea/bridge.mjs';
import { issueKeyFinder, toPayload } from '../examples/gitea/convert.mjs';
import { entriesByIssue } from '../src/development.js';
import { isValidSignature } from '../src/signature.js';

const WEBHOOK_SECRET = 'webhook-secret-for-tests';
const INGEST_SECRET = 'i'.repeat(32);
const findKeys = issueKeyFinder(['DEMO', 'OPS']);
const repository = { full_name: 'demo/app' };

const push = (...messages) => ({
  repository,
  commits: messages.map((message, i) => ({
    id: String(i).repeat(40),
    message,
    url: `https://git.example.com/demo/app/commit/${i}`,
    author: { name: 'Jane Doe', email: 'jane@example.com' },
    timestamp: '2026-01-01T11:00:00+01:00',
  })),
});

const pullRequest = (extra = {}) => ({
  action: 'opened',
  repository,
  pull_request: {
    number: 7,
    title: 'Fix login',
    state: 'open',
    merged: false,
    user: { login: 'jane', full_name: 'Jane Doe' },
    head: { ref: 'feature/demo-1-login' },
    updated_at: '2026-01-01T12:00:00Z',
    html_url: 'https://git.example.com/demo/app/pulls/7',
    ...extra,
  },
});

test('issueKeyFinder finds only keys of the given projects', () => {
  assert.deepEqual(findKeys('demo-1, OPS-2 and DEMO-1', null), ['DEMO-1', 'OPS-2']);
  assert.deepEqual(findKeys('UTF-8 XDEMO-1 DEMO-0'), []);
});

test('toPayload keeps commits that mention a work item, without email addresses', () => {
  const payload = toPayload(push('DEMO-1 Fix login', 'Typo'), findKeys);
  assert.equal(payload.repositories[0].commits.length, 1);
  assert.equal(JSON.stringify(payload).includes('@'), false);
});

test('toPayload recognizes pull requests by title or branch and maps their status', () => {
  const statusOf = (extra) =>
    toPayload(pullRequest(extra), findKeys).repositories[0].pullRequests[0].status;
  assert.equal(statusOf(), 'OPEN');
  assert.equal(statusOf({ state: 'closed', merged: true }), 'MERGED');
  assert.equal(statusOf({ state: 'closed' }), 'DECLINED');
});

test('toPayload returns null if no work item is mentioned', () => {
  assert.equal(toPayload(push('Typo'), findKeys), null);
  assert.equal(toPayload({ repository }, findKeys), null);
});

let app;
let bridge;
let received;
let appStatus;

const listen = async (server) => {
  await once(server.listen(0, '127.0.0.1'), 'listening');
  return `http://127.0.0.1:${server.address().port}`;
};

beforeEach(async () => {
  received = [];
  appStatus = 200;
  app = createServer(async (request, response) => {
    const body = Buffer.concat(await request.toArray()).toString();
    received.push({ body, signature: request.headers['x-signature'] });
    response.writeHead(appStatus).end('{}');
  });
  bridge = createBridge({
    webhookSecret: WEBHOOK_SECRET,
    projectKeys: ['DEMO'],
    ingestUrl: await listen(app),
    ingestSecret: INGEST_SECRET,
  });
});

afterEach(() => {
  app.close();
  bridge.close();
});

async function deliver(event, secret = WEBHOOK_SECRET) {
  const body = JSON.stringify(event);
  const signature = createHmac('sha256', secret).update(body).digest('hex');
  const url = await listen(bridge);
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'X-Gitea-Signature': signature },
    body,
  });
  return response.status;
}

test('the bridge forwards what the app accepts', async () => {
  assert.equal(await deliver(push('DEMO-1 Größe')), 200);
  const [{ body, signature }] = received;
  assert.equal(isValidSignature(body, signature, INGEST_SECRET), true);
  const [entry] = entriesByIssue(JSON.parse(body), 'commits').get('DEMO-1');
  assert.equal(entry.title, 'DEMO-1 Größe');
});

test('the bridge rejects webhooks with a wrong signature', async () => {
  assert.equal(await deliver(push('DEMO-1 x'), 'wrong'), 401);
  assert.equal(received.length, 0);
});

test('the bridge reports a failed delivery to Gitea', async (t) => {
  t.mock.method(console, 'error', () => {});
  appStatus = 500;
  assert.equal(await deliver(pullRequest()), 502);
});
