// Receives Gitea webhooks and forwards their commits and pull requests to the app.
import { createHmac, timingSafeEqual } from 'node:crypto';
import { createServer } from 'node:http';
import { pathToFileURL } from 'node:url';
import { issueKeyFinder, toPayload } from './convert.mjs';

const MAX_BODY_BYTES = 5_000_000;
const TIMEOUT_MS = 30_000;

const sign = (body, secret) => createHmac('sha256', secret).update(body).digest('hex');

function isSignedBy(secret, body, signature = '') {
  const expected = Buffer.from(sign(body, secret));
  const actual = Buffer.from(signature);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

async function readBody(request) {
  const chunks = [];
  let size = 0;
  for await (const chunk of request) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return null;
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

export function createBridge({ webhookSecret, projectKeys, ingestUrl, ingestSecret }) {
  const findKeys = issueKeyFinder(projectKeys);
  let previous = Promise.resolve();

  async function send(payload) {
    const body = JSON.stringify(payload);
    const response = await fetch(ingestUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Signature': sign(body, ingestSecret) },
      body,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}: ${await response.text()}`);
  }

  /** One request at a time, the app does not merge parallel updates of a work item. */
  function sendInOrder(payload) {
    const current = previous.then(() => send(payload));
    previous = current.catch(() => {});
    return current;
  }

  async function handle(request) {
    if (request.method !== 'POST') return [405, 'Use POST'];
    const body = await readBody(request);
    if (!body) return [413, 'Too large'];
    if (!isSignedBy(webhookSecret, body, request.headers['x-gitea-signature'])) {
      return [401, 'Invalid signature'];
    }
    const event = JSON.parse(body);
    if (event.total_commits > event.commits?.length) {
      console.warn(`${event.total_commits - event.commits.length} commits missing in the webhook`);
    }
    const payload = toPayload(event, findKeys);
    if (!payload) return [200, 'No work item mentioned'];
    await sendInOrder(payload);
    return [200, 'Forwarded'];
  }

  return createServer(async (request, response) => {
    const [status, text] = await handle(request).catch((error) => {
      console.error(error);
      return [502, 'Not forwarded, see the log of the bridge'];
    });
    response.writeHead(status, { 'Content-Type': 'text/plain' }).end(text);
  });
}

function requiredVariable(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Environment variable ${name} is missing`);
  return value;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const port = Number(process.env.PORT || 8080);
  createBridge({
    webhookSecret: requiredVariable('WEBHOOK_SECRET'),
    projectKeys: requiredVariable('PROJECT_KEYS').split(','),
    ingestUrl: requiredVariable('INGEST_URL'),
    ingestSecret: requiredVariable('INGEST_SECRET'),
  }).listen(port, () => console.log(`Listening on port ${port}`));
}
