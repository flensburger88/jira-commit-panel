# Jira Commit Panel

A small [Forge](https://developer.atlassian.com/platform/forge/) app for Jira Cloud. It adds a compact,
read-only overview to the work item view:

- **Pull requests** with status, title, author, age and repository
- **Commits** summed up with the age of the latest one, expandable to a list

The collapsed panel shows the status of the open or latest pull request, or the number of commits.
Long titles are cut to one line, a tooltip shows them in full. Everything links to your Git server.

It is meant for teams that find Jira's built-in _Development_ section too crowded, because its entries
("Create branch", "Connect development tools", …) cannot be switched off individually.

## How it works

```
Gitea ── webhook ──> bridge ── signed POST ──> web trigger ──> Forge storage ──> panel
```

Gitea is the documented example, any other Git server works the same way.

Forge apps cannot read Jira's own development information: the internal `dev-status` endpoints answer
with `401 scope does not match`. The app therefore receives the data itself and keeps it in its own
storage. It needs a single permission, `storage:app`, and has no access to Jira data.

## Setup

Requires Node.js 22 and the [Forge CLI](https://developer.atlassian.com/platform/forge/getting-started/).

```sh
npm ci
forge register            # writes your own app id to manifest.yml
forge variables set --encrypt INGEST_SECRET <secret, at least 32 characters>
forge deploy
forge install             # choose Jira and your site
forge webtrigger create   # choose "ingest", prints the URL that receives the data
```

`openssl rand -hex 32` creates a suitable secret. Changes to the variable take effect after the next
`forge deploy`. Every Forge environment has its own variables, storage and URL.

## Sending data from Gitea

Gitea webhooks have their own format. [`examples/gitea/bridge.mjs`](examples/gitea/bridge.mjs) is a small
service without dependencies that translates them: it checks Gitea's signature, picks the commits and pull
requests that mention a work item, and forwards them as a signed `POST` request.

**1. Start the bridge** on a machine that Gitea can reach and that can reach the internet:

```sh
export WEBHOOK_SECRET=<another random secret, shared with Gitea>
export PROJECT_KEYS=DEMO,OPS
export INGEST_URL=<URL printed by "forge webtrigger create">
export INGEST_SECRET=<the secret stored with "forge variables set">
node examples/gitea/bridge.mjs
```

| Variable         | Meaning                                                        |
| ---------------- | -------------------------------------------------------------- |
| `WEBHOOK_SECRET` | verifies that a webhook comes from your Gitea                  |
| `PROJECT_KEYS`   | Jira projects whose issue keys are recognized, comma separated |
| `INGEST_URL`     | web trigger URL of the app                                     |
| `INGEST_SECRET`  | signs the requests to the app                                  |
| `PORT`           | port of the bridge, default `8080`                             |

The bridge speaks plain HTTP. Keep it in your internal network or put a reverse proxy with TLS in front of it.

**2. Add the webhook in Gitea** under _Settings → Webhooks → Add Webhook → Gitea_, for a repository, an
organization or the whole server:

- Target URL: `http://<bridge host>:8080/`
- HTTP method `POST`, content type `application/json`
- Secret: the value of `WEBHOOK_SECRET`
- Trigger on: _Custom events_ → _Push_ and the _Pull Request_ events

**3. Push a commit** with an issue key in its message, for example `DEMO-1 Fix login`, and open the work item.
Pull requests are matched by their title or branch name. Gitea lists every delivery with the answer of the
bridge at the bottom of the webhook page: `Forwarded`, `No work item mentioned` or an error.

Worth knowing:

- Gitea puts only the first 5 commits of a push into a webhook. Raise `FEED_MAX_COMMIT_NUM` in the `[ui]`
  section of `app.ini` if you push more at once. The bridge logs a warning when commits are missing.
- Gitea refuses webhooks to internal addresses unless its `ALLOWED_HOST_LIST` setting permits them.
- Only new events are sent. Existing commits and pull requests can be sent once with the request below.

## Request format

Use this for other Git servers, for existing commits or for a first test.

Send a `POST` request to the web trigger URL. The body has the same shape as Jira's
[store development information](https://developer.atlassian.com/cloud/jira/software/rest/api-group-development-information/)
request, so a service that already reports to Jira can reuse its payload. Everything except commits and pull
requests is ignored.

```json
{
  "repositories": [
    {
      "name": "demo/app",
      "commits": [
        {
          "id": "0123456789abcdef0123456789abcdef01234567",
          "displayId": "0123456789",
          "issueKeys": ["DEMO-1"],
          "message": "DEMO-1 Fix login",
          "author": { "name": "Jane Doe" },
          "authorTimestamp": "2026-01-01T10:00:00Z",
          "url": "https://git.example.com/demo/app/commit/0123456789"
        }
      ],
      "pullRequests": [
        {
          "id": "7",
          "displayId": "#7",
          "issueKeys": ["DEMO-1"],
          "status": "OPEN",
          "title": "DEMO-1 Fix login",
          "author": { "name": "Jane Doe" },
          "lastUpdate": "2026-01-01T11:00:00Z",
          "url": "https://git.example.com/demo/app/pulls/7"
        }
      ]
    }
  ]
}
```

`status` is `OPEN`, `MERGED` or `DECLINED`.

The header `X-Signature` carries the hex encoded HMAC-SHA256 of the raw body, keyed with `INGEST_SECRET`:

```sh
signature=$(openssl dgst -sha256 -hmac "$INGEST_SECRET" -r payload.json | cut -d' ' -f1)
curl -H "X-Signature: $signature" -H 'Content-Type: application/json' --data-binary @payload.json "$INGEST_URL"
```

| Status | Meaning                                             |
| ------ | --------------------------------------------------- |
| 200    | stored, `updatedIssues` is the number of work items |
| 400    | not a JSON object with `repositories`               |
| 401    | signature missing or wrong, or no secret configured |
| 405    | not a `POST` request                                |

Sending an entry again updates it, unless the incoming state is older than the stored one. Send requests one
after another, because parallel requests for the same work item can overwrite each other.

## Replacing the built-in section

To hide Jira's _Development_ section, remove the _View development tools_ permission from the permission
scheme for everyone who should not see it. Try this in a test project first, as it may also affect boards and
searches that use development data.

## Limits

- The panel appears in the _Apps_ group of the work item view. Apps cannot choose their position.
- The newest 200 commits and 200 pull requests per work item are kept.
- Entries are stored under the issue key. Moving a work item to another project leaves them behind.
- Commits that disappear from Git, for example after a force push, stay in the list. So do pull requests that no
  longer mention the work item.
- Everyone who can open a work item sees the panel, including titles and author names.

## Development

```sh
npm test
npm run lint
npm run format
```

## License

[MIT](LICENSE)
