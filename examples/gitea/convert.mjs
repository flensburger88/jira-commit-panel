/** Creates a function that finds the issue keys of the given Jira projects in texts. */
export function issueKeyFinder(projectKeys) {
  const pattern = new RegExp(
    `(?<![A-Z0-9])(?:${projectKeys.join('|')})-[1-9]\\d*(?![A-Z0-9])`,
    'gi',
  );
  return (...texts) => {
    const keys = texts.flatMap((text) => text?.match(pattern) ?? []);
    return [...new Set(keys.map((key) => key.toUpperCase()))];
  };
}

function toCommit(commit, findKeys) {
  return {
    id: commit.id,
    displayId: commit.id.slice(0, 10),
    issueKeys: findKeys(commit.message),
    message: commit.message,
    author: { name: commit.author.name },
    authorTimestamp: commit.timestamp,
    url: commit.url,
  };
}

function statusOf(pullRequest) {
  if (pullRequest.merged) return 'MERGED';
  return pullRequest.state === 'open' ? 'OPEN' : 'DECLINED';
}

function toPullRequest(pullRequest, findKeys) {
  return {
    id: String(pullRequest.number),
    displayId: `#${pullRequest.number}`,
    issueKeys: findKeys(pullRequest.title, pullRequest.head.ref),
    status: statusOf(pullRequest),
    title: pullRequest.title,
    author: { name: pullRequest.user.full_name || pullRequest.user.login },
    lastUpdate: pullRequest.updated_at,
    url: pullRequest.html_url,
  };
}

const hasIssueKey = (entry) => entry.issueKeys.length > 0;

/**
 * Translates a Gitea webhook into the payload of the app.
 *
 * @returns {object | null} null if the event mentions no work item
 */
export function toPayload(event, findKeys) {
  const commits = (event.commits ?? []).map((c) => toCommit(c, findKeys)).filter(hasIssueKey);
  const pullRequests = [event.pull_request]
    .filter(Boolean)
    .map((p) => toPullRequest(p, findKeys))
    .filter(hasIssueKey);
  if (!commits.length && !pullRequests.length) return null;
  return { repositories: [{ name: event.repository.full_name, commits, pullRequests }] };
}
