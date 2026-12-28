const UNITS = [
  ['year', 365 * 24 * 60 * 60],
  ['month', 30 * 24 * 60 * 60],
  ['day', 24 * 60 * 60],
  ['hour', 60 * 60],
  ['minute', 60],
];

/** "5 minutes ago" in the given language. */
export function formatAge(timestamp, languageTag, now = Date.now()) {
  const seconds = Math.max(0, (now - Date.parse(timestamp)) / 1000);
  if (Number.isNaN(seconds)) return '';
  const format = new Intl.RelativeTimeFormat(languageTag, { numeric: 'auto' });
  const [unit, size] = UNITS.find(([, length]) => seconds >= length) ?? ['second', Infinity];
  return format.format(-Math.floor(seconds / size) || 0, unit);
}

export function formatDate(timestamp, languageTag) {
  if (Number.isNaN(Date.parse(timestamp))) return '';
  return new Intl.DateTimeFormat(languageTag, { dateStyle: 'medium', timeStyle: 'short' }).format(
    new Date(timestamp),
  );
}

/** Removes a leading "[KEY-1]" or "KEY-1:", which only repeats the open work item. */
export function withoutIssueKey(title, issueKey) {
  const lower = title.toLowerCase();
  const prefix = [`[${issueKey}]`, issueKey].find((p) => lower.startsWith(p.toLowerCase()));
  if (!prefix) return title;
  const rest = title.slice(prefix.length);
  return /^[\s:–-]/.test(rest) ? rest.replace(/^[\s:–-]+/, '') || title : title;
}
