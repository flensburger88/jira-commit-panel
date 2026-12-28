import React, { useEffect, useState } from 'react';
import ForgeReconciler, {
  Button,
  Inline,
  Link,
  Lozenge,
  SectionMessage,
  Spinner,
  Stack,
  Text,
  Tooltip,
  useProductContext,
} from '@forge/react';
import { invoke } from '@forge/bridge';
import { formatAge, formatDate, withoutIssueKey } from './format';
import { messagesFor, toLanguageTag } from './messages';

const STATUS_APPEARANCE = { OPEN: 'inprogress', MERGED: 'success', DECLINED: 'removed' };

/** One line title, the tooltip shows it in full. */
const Title = ({ entry, issueKey }) => {
  const title = withoutIssueKey(entry.title, issueKey) || entry.shortId;
  return (
    <Tooltip content={entry.title || entry.shortId}>
      <Text maxLines={1}>
        {entry.url ? (
          <Link href={entry.url} openNewTab>
            {title}
          </Link>
        ) : (
          title
        )}
      </Text>
    </Tooltip>
  );
};

/** Author, age and repository, the tooltip shows the exact date. */
const Details = ({ entry, languageTag }) => {
  const details = [entry.author, formatAge(entry.timestamp, languageTag), entry.repository];
  return (
    <Tooltip content={formatDate(entry.timestamp, languageTag)}>
      <Text size="small" color="color.text.subtlest" maxLines={1}>
        {details.filter(Boolean).join(' · ')}
      </Text>
    </Tooltip>
  );
};

const PullRequests = ({ pullRequests, issueKey, languageTag, messages }) => (
  <Stack space="space.100">
    <Text weight="semibold">{messages.pullRequests(pullRequests.length)}</Text>
    {pullRequests.map((entry) => (
      <Stack key={`${entry.repository}@${entry.id}`} space="space.025">
        <Inline space="space.100" alignBlock="center">
          <Lozenge appearance={STATUS_APPEARANCE[entry.status] ?? 'default'}>
            {messages.status[entry.status]}
          </Lozenge>
          <Text>{entry.shortId}</Text>
        </Inline>
        <Title entry={entry} issueKey={issueKey} />
        <Details entry={entry} languageTag={languageTag} />
      </Stack>
    ))}
  </Stack>
);

const Commits = ({ commits, issueKey, languageTag, messages }) => {
  const [expanded, setExpanded] = useState(false);
  const [latest] = commits;
  const age = formatAge(latest.timestamp, languageTag);
  return (
    <Stack space="space.100">
      <Inline space="space.100" alignBlock="baseline">
        <Text weight="semibold">{messages.commits(commits.length)}</Text>
        {age && (
          <Tooltip content={formatDate(latest.timestamp, languageTag)}>
            <Text size="small" color="color.text.subtlest">
              {messages.lastCommit(age)}
            </Text>
          </Tooltip>
        )}
      </Inline>
      {expanded &&
        commits.map((entry) => (
          <Stack key={`${entry.repository}@${entry.id}`} space="space.025">
            <Title entry={entry} issueKey={issueKey} />
            <Details entry={entry} languageTag={languageTag} />
          </Stack>
        ))}
      <Inline>
        <Button appearance="subtle" spacing="compact" onClick={() => setExpanded(!expanded)}>
          {expanded ? messages.hide : messages.show}
        </Button>
      </Inline>
    </Stack>
  );
};

const App = () => {
  const context = useProductContext();
  const [development, setDevelopment] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    invoke('getDevelopment')
      .then(setDevelopment)
      .catch(() => setFailed(true));
  }, []);

  if (!context || (!development && !failed)) return <Spinner size="small" />;

  const languageTag = toLanguageTag(context.locale);
  const messages = messagesFor(languageTag);
  if (failed) {
    return (
      <SectionMessage appearance="error">
        <Text>{messages.error}</Text>
      </SectionMessage>
    );
  }

  const { commits, pullRequests } = development;
  if (!commits.length && !pullRequests.length) return <Text>{messages.empty}</Text>;

  const common = { issueKey: context.extension.issue.key, languageTag, messages };
  return (
    <Stack space="space.200">
      {pullRequests.length > 0 && <PullRequests pullRequests={pullRequests} {...common} />}
      {commits.length > 0 && <Commits commits={commits} {...common} />}
    </Stack>
  );
};

ForgeReconciler.render(<App />);
