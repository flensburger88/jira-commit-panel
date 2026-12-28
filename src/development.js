const HTTP_URL = /^https?:\/\//i;
const ISSUE_KEY = /^[A-Z][A-Z0-9_]*-[1-9]\d*$/;
const PULL_REQUEST_STATUS = new Set(['OPEN', 'MERGED', 'DECLINED']);
const SHORT_HASH_LENGTH = 10;
const MAX_TEXT_LENGTH = 255;

/** Kinds of entries the panel shows, named as in the payload. */
export const KINDS = ['commits', 'pullRequests'];

/** Upper bound per work item and kind, keeps the stored value well below the Forge size limit. */
export const MAX_ENTRIES = 200;

const text = (value) =>
  String(value ?? '')
    .trim()
    .slice(0, MAX_TEXT_LENGTH);
const link = (url) => (HTTP_URL.test(url ?? '') ? url : null);
const identity = (entry) => `${entry.repository}@${entry.id}`;
const timeOf = (entry) => Date.parse(entry.timestamp) || 0;

const CONVERTERS = {
  commits: (commit, repository) => ({
    id: text(commit.id),
    shortId: text(commit.displayId || String(commit.id).slice(0, SHORT_HASH_LENGTH)),
    title: text(
      String(commit.message ?? '')
        .trim()
        .split('\n', 1)[0],
    ),
    author: text(commit.author?.name),
    timestamp: commit.authorTimestamp ?? null,
    url: link(commit.url),
    repository: text(repository.name),
  }),
  pullRequests: (pullRequest, repository) => ({
    id: text(pullRequest.id),
    shortId: text(pullRequest.displayId || pullRequest.id),
    title: text(pullRequest.title),
    status: PULL_REQUEST_STATUS.has(pullRequest.status) ? pullRequest.status : 'UNKNOWN',
    author: text(pullRequest.author?.name),
    timestamp: pullRequest.lastUpdate ?? null,
    url: link(pullRequest.url),
    repository: text(repository.name),
  }),
};

const validKeys = (keys) =>
  new Set(
    (keys ?? []).map((key) => String(key).toUpperCase()).filter((key) => ISSUE_KEY.test(key)),
  );

/**
 * Groups the entries of a development information payload by work item.
 *
 * @param {object} payload same shape as the body of Jira's "store development information" API
 * @param {'commits' | 'pullRequests'} kind
 * @returns {Map<string, object[]>} issue key to entries
 */
export function entriesByIssue(payload, kind) {
  const result = new Map();
  for (const repository of payload?.repositories ?? []) {
    for (const entry of repository[kind] ?? []) {
      if (!entry?.id) continue;
      for (const key of validKeys(entry.issueKeys)) {
        result.set(key, [...(result.get(key) ?? []), CONVERTERS[kind](entry, repository)]);
      }
    }
  }
  return result;
}

/**
 * Combines stored and incoming entries: newest first, each entry once per repository.
 * An incoming entry replaces the stored one unless it is older.
 */
export function mergeEntries(stored, incoming) {
  const byIdentity = new Map(stored.map((entry) => [identity(entry), entry]));
  for (const entry of incoming) {
    const known = byIdentity.get(identity(entry));
    if (!known || timeOf(entry) >= timeOf(known)) byIdentity.set(identity(entry), entry);
  }
  return [...byIdentity.values()].sort((a, b) => timeOf(b) - timeOf(a)).slice(0, MAX_ENTRIES);
}

const LOZENGE_TYPE = { OPEN: 'inprogress', MERGED: 'success', DECLINED: 'removed' };

/**
 * Sums up a work item in one Forge status object: an open pull request first, otherwise the latest one,
 * without pull requests the number of commits.
 */
export function panelStatus({ commits, pullRequests }) {
  const pullRequest = pullRequests.find(({ status }) => status === 'OPEN') ?? pullRequests[0];
  if (pullRequest) {
    const type = LOZENGE_TYPE[pullRequest.status] ?? 'default';
    return { type: 'lozenge', value: { label: pullRequest.status, type } };
  }
  return commits.length ? { type: 'badge', value: { label: String(commits.length) } } : null;
}
