import assert from 'node:assert/strict';
import { test } from 'node:test';
import { MAX_ENTRIES, entriesByIssue, mergeEntries, panelStatus } from '../src/development.js';

const commit = (id, extra = {}) => ({
  id,
  displayId: id.slice(0, 4),
  issueKeys: ['DEMO-1'],
  message: `Message ${id}`,
  author: { name: 'Jane Doe ' },
  authorTimestamp: '2026-01-01T10:00:00Z',
  url: `https://git.example.com/demo/commit/${id}`,
  ...extra,
});

const pullRequest = (extra = {}) => ({
  id: '7',
  displayId: '#7',
  issueKeys: ['DEMO-1'],
  status: 'MERGED',
  title: 'DEMO-1 Fix login',
  author: { name: 'Jane Doe' },
  lastUpdate: '2026-01-02T10:00:00Z',
  url: 'https://git.example.com/demo/pulls/7',
  ...extra,
});

const payload = (kind, ...entries) => ({ repositories: [{ name: 'demo/app', [kind]: entries }] });
const commitsOf = (...commits) => entriesByIssue(payload('commits', ...commits), 'commits');
const onlyCommit = (extra) => commitsOf(commit('aaaaaa', extra)).get('DEMO-1')[0];
const onlyPullRequest = (extra) =>
  entriesByIssue(payload('pullRequests', pullRequest(extra)), 'pullRequests').get('DEMO-1')[0];
const stored = (id, timestamp, extra = {}) => ({ id, timestamp, repository: 'demo/app', ...extra });

test('entriesByIssue assigns an entry to each of its work items once', () => {
  const result = commitsOf(
    commit('aaaaaa', { issueKeys: ['DEMO-1', 'demo-1', 'DEMO-2'] }),
    commit('bbbbbb'),
  );
  assert.deepEqual([...result.keys()], ['DEMO-1', 'DEMO-2']);
  assert.deepEqual(
    result.get('DEMO-1').map((c) => c.shortId),
    ['aaaa', 'bbbb'],
  );
});

test('entriesByIssue keeps only what the panel shows of a commit', () => {
  assert.deepEqual(onlyCommit({ message: 'Title\n\nBody', email: 'jane@example.com' }), {
    id: 'aaaaaa',
    shortId: 'aaaa',
    title: 'Title',
    author: 'Jane Doe',
    timestamp: '2026-01-01T10:00:00Z',
    url: 'https://git.example.com/demo/commit/aaaaaa',
    repository: 'demo/app',
  });
});

test('entriesByIssue keeps only what the panel shows of a pull request', () => {
  assert.deepEqual(onlyPullRequest({ sourceBranch: 'feature' }), {
    id: '7',
    shortId: '#7',
    title: 'DEMO-1 Fix login',
    status: 'MERGED',
    author: 'Jane Doe',
    timestamp: '2026-01-02T10:00:00Z',
    url: 'https://git.example.com/demo/pulls/7',
    repository: 'demo/app',
  });
});

test('entriesByIssue replaces an unexpected status', () => {
  assert.equal(onlyPullRequest({ status: 'whatever' }).status, 'UNKNOWN');
});

test('entriesByIssue removes links that are not http(s)', () => {
  assert.equal(onlyCommit({ url: 'javascript:alert(1)' }).url, null);
  assert.equal(onlyPullRequest({ url: 'javascript:alert(1)' }).url, null);
});

test('entriesByIssue ignores invalid keys and incomplete data', () => {
  assert.equal(commitsOf(commit('aaaaaa', { issueKeys: ['x', '../1'] })).size, 0);
  assert.equal(commitsOf({}, null).size, 0);
  assert.equal(entriesByIssue({ repositories: [{}] }, 'pullRequests').size, 0);
  assert.equal(entriesByIssue(undefined, 'commits').size, 0);
});

test('mergeEntries sorts newest first', () => {
  const merged = mergeEntries(
    [stored('a', '2026-01-01T10:00:00Z')],
    [stored('b', '2026-01-02T10:00:00Z')],
  );
  assert.deepEqual(
    merged.map((entry) => entry.id),
    ['b', 'a'],
  );
});

test('mergeEntries updates a known entry instead of adding it again', () => {
  const [entry, ...others] = mergeEntries(
    [stored('7', '2026-01-01T10:00:00Z', { status: 'OPEN' })],
    [stored('7', '2026-01-02T10:00:00Z', { status: 'MERGED' })],
  );
  assert.equal(entry.status, 'MERGED');
  assert.deepEqual(others, []);
});

test('mergeEntries ignores an outdated state that arrives late', () => {
  const [entry] = mergeEntries(
    [stored('7', '2026-01-02T10:00:00Z', { status: 'MERGED' })],
    [stored('7', '2026-01-01T10:00:00Z', { status: 'OPEN' })],
  );
  assert.equal(entry.status, 'MERGED');
});

test('mergeEntries keeps the same id from different repositories', () => {
  assert.equal(
    mergeEntries([stored('a')], [stored('a', null, { repository: 'demo/fork' })]).length,
    2,
  );
});

test('mergeEntries limits the list to the newest entries', () => {
  const many = Array.from({ length: MAX_ENTRIES + 1 }, (_, i) =>
    stored(`c${i}`, new Date(i * 1000).toISOString()),
  );
  const merged = mergeEntries([], many);
  assert.equal(merged.length, MAX_ENTRIES);
  assert.equal(merged[0].id, `c${MAX_ENTRIES}`);
});

test('panelStatus prefers an open pull request, then the latest one', () => {
  const label = (...states) =>
    panelStatus({ commits: [{}], pullRequests: states.map((status) => ({ status })) }).value.label;
  assert.equal(label('MERGED', 'OPEN'), 'OPEN');
  assert.equal(label('MERGED', 'DECLINED'), 'MERGED');
});

test('panelStatus falls back to the number of commits', () => {
  assert.deepEqual(panelStatus({ commits: [{}, {}], pullRequests: [] }), {
    type: 'badge',
    value: { label: '2' },
  });
  assert.equal(panelStatus({ commits: [], pullRequests: [] }), null);
});
