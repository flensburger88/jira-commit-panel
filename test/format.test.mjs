import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatAge, formatDate, withoutIssueKey } from '../src/frontend/format.js';

const NOW = Date.parse('2026-06-15T12:00:00Z');
const age = (timestamp, language = 'en') => formatAge(timestamp, language, NOW);

test('formatAge picks the largest fitting unit', () => {
  assert.equal(age('2026-06-15T11:56:00Z'), '4 minutes ago');
  assert.equal(age('2026-06-15T10:01:00Z'), '1 hour ago');
  assert.equal(age('2026-06-14T11:00:00Z'), 'yesterday');
  assert.equal(age('2026-04-10T12:00:00Z'), '2 months ago');
  assert.equal(age('2024-06-01T12:00:00Z'), '2 years ago');
});

test('formatAge treats seconds and slightly wrong clocks as now', () => {
  assert.equal(age('2026-06-15T11:59:30Z'), 'now');
  assert.equal(age('2026-06-15T12:00:30Z'), 'now');
});

test('formatAge follows the language', () => {
  assert.equal(age('2026-06-15T11:56:00Z', 'de-DE'), 'vor 4 Minuten');
});

test('dates that are missing or invalid give an empty text', () => {
  assert.equal(age(null), '');
  assert.equal(formatDate(undefined, 'en'), '');
});

test('withoutIssueKey removes only a leading key of the same work item', () => {
  assert.equal(withoutIssueKey('[DEMO-1] Fix login', 'DEMO-1'), 'Fix login');
  assert.equal(withoutIssueKey('demo-1: Fix login', 'DEMO-1'), 'Fix login');
  assert.equal(withoutIssueKey('DEMO-12 Fix login', 'DEMO-1'), 'DEMO-12 Fix login');
  assert.equal(withoutIssueKey('Revert DEMO-1', 'DEMO-1'), 'Revert DEMO-1');
  assert.equal(withoutIssueKey('DEMO-1', 'DEMO-1'), 'DEMO-1');
});
