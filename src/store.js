import { kvs } from '@forge/kvs';
import { mergeEntries } from './development';

const PARALLEL_WRITES = 10;
const storageKey = (kind, issueKey) => `${kind}:${issueKey}`;

/** @param {'commits' | 'pullRequests'} kind */
export async function readEntries(kind, issueKey) {
  return (await kvs.get(storageKey(kind, issueKey))) ?? [];
}

async function addEntries(kind, issueKey, entries) {
  const merged = mergeEntries(await readEntries(kind, issueKey), entries);
  await kvs.set(storageKey(kind, issueKey), merged);
}

/** @param {Map<string, object[]>} entriesPerIssue */
export async function storeEntries(kind, entriesPerIssue) {
  const all = [...entriesPerIssue];
  for (let start = 0; start < all.length; start += PARALLEL_WRITES) {
    const batch = all.slice(start, start + PARALLEL_WRITES);
    await Promise.all(batch.map(([issueKey, entries]) => addEntries(kind, issueKey, entries)));
  }
}
