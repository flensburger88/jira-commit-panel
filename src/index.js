import Resolver from '@forge/resolver';
import { KINDS, entriesByIssue, panelStatus } from './development';
import { isValidSignature } from './signature';
import { readEntries, storeEntries } from './store';

const SIGNATURE_HEADER = 'x-signature';

const resolver = new Resolver();
resolver.define('getDevelopment', ({ context }) => readDevelopment(context.extension.issue.key));
export const panelHandler = resolver.getDefinitions();

async function readDevelopment(issueKey) {
  const [commits, pullRequests] = await Promise.all(
    KINDS.map((kind) => readEntries(kind, issueKey)),
  );
  return { commits, pullRequests };
}

/** Status shown next to the collapsed panel. */
export async function statusHandler({ extension }) {
  const status = panelStatus(await readDevelopment(extension.issue.key));
  return status ? { status } : {};
}

const respond = (statusCode, body) => ({
  statusCode,
  headers: { 'Content-Type': ['application/json'] },
  body: JSON.stringify(body),
});

function headerValue(headers, name) {
  const entry = Object.entries(headers ?? {}).find(([key]) => key.toLowerCase() === name);
  return entry?.[1]?.[0];
}

function parseJson(body) {
  try {
    return JSON.parse(body);
  } catch {
    return null;
  }
}

/** Web trigger: receives signed development information and stores what the panel shows. */
export async function ingestHandler({ method, headers, body = '' }) {
  if (method !== 'POST') return respond(405, { error: 'Use POST' });
  const signature = headerValue(headers, SIGNATURE_HEADER);
  if (!isValidSignature(body, signature, process.env.INGEST_SECRET)) {
    return respond(401, { error: 'Invalid signature' });
  }
  const payload = parseJson(body);
  if (!Array.isArray(payload?.repositories)) {
    return respond(400, { error: 'Expected a JSON object with "repositories"' });
  }
  const updatedIssues = new Set();
  for (const kind of KINDS) {
    const entriesPerIssue = entriesByIssue(payload, kind);
    await storeEntries(kind, entriesPerIssue);
    for (const issueKey of entriesPerIssue.keys()) updatedIssues.add(issueKey);
  }
  return respond(200, { updatedIssues: updatedIssues.size });
}
