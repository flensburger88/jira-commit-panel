const MESSAGES = {
  en: {
    empty: 'No commits or pull requests yet.',
    error: 'The development information could not be loaded.',
    commits: (count) => (count === 1 ? '1 commit' : `${count} commits`),
    pullRequests: (count) => (count === 1 ? '1 pull request' : `${count} pull requests`),
    lastCommit: (age) => `latest ${age}`,
    show: 'Show commits',
    hide: 'Hide commits',
    status: { OPEN: 'Open', MERGED: 'Merged', DECLINED: 'Closed', UNKNOWN: 'Unknown' },
  },
  de: {
    empty: 'Noch keine Commits oder Pull Requests.',
    error: 'Die Entwicklungsdaten konnten nicht geladen werden.',
    commits: (count) => (count === 1 ? '1 Commit' : `${count} Commits`),
    pullRequests: (count) => (count === 1 ? '1 Pull Request' : `${count} Pull Requests`),
    lastCommit: (age) => `letzter ${age}`,
    show: 'Commits anzeigen',
    hide: 'Commits ausblenden',
    status: { OPEN: 'Offen', MERGED: 'Gemergt', DECLINED: 'Geschlossen', UNKNOWN: 'Unbekannt' },
  },
};

/** Jira reports locales as "de_DE", Intl expects "de-DE". */
export const toLanguageTag = (locale) => (locale || 'en').replace('_', '-');

export const messagesFor = (languageTag) => MESSAGES[languageTag.split('-')[0]] ?? MESSAGES.en;
