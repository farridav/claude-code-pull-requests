import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'

import type { Login } from '../types'
import type { Io } from './prs'
import type { Group } from './prs'
import { checksMark, fetchPulls, groupPulls, isForMe, isHostName, logIn, plural, readLocalRepos, reference, stateMarks, tokenPage } from './prs'
import { pieces } from './ui'

const PANE = 'pull-requests'
const TITLE = 'Pull requests'

// Bump a shape tag when its type changes: it declines what an older version stored.
const pullsAtom = atom({ plugin: 'pull-requests', key: 'pulls' } as const, [], { shape: 'pulls-2' })
const reposAtom = atom({ plugin: 'pull-requests', key: 'repos' } as const, [], { shape: 'repos-1' })
const errorsAtom = atom({ plugin: 'pull-requests', key: 'errors' } as const, [])
const foldedAtom = atom({ plugin: 'pull-requests', key: 'folded' } as const, [])
const mineOnlyAtom = atom({ plugin: 'pull-requests', key: 'isMineOnly' } as const, false)
const rootAtom = atom({ plugin: 'pull-requests', key: 'root' } as const, null)
const loginsAtom = atom({ plugin: 'pull-requests', key: 'logins' } as const, [])
const loggingInAtom = atom({ plugin: 'pull-requests', key: 'loggingIn' } as const, null)
const loadingAtom = atom({ plugin: 'pull-requests', key: 'isLoading' } as const, false)
const checkedAtom = atom({ plugin: 'pull-requests', key: 'checkedAt' } as const, null)

export const register: Register = (on, options) => {
  const gitlabHosts = new Set(
    String(options.gitlabHosts ?? 'gitlab.com')
      .split(',')
      .map(host => host.trim().toLowerCase())
      .filter(isHostName),
  )
  // Never more often than once a minute: every refresh calls the services' APIs.
  const refreshMs = Math.max(1, Number(options.refreshMinutes ?? 5)) * 60_000

  // Module variables start over on a reload; session.start runs again then.
  let refreshing: Promise<number> | null = null
  let refreshNow: (() => Promise<number>) | null = null
  let io: Io | null = null

  on('session.start', async ($, e, next) => {
    // The user settings' env (GH_TOKEN, a proxy) for gh and glab: a session the desktop app starts does not
    // pass it on to a plugin's commands. User settings alone: a repo's own could aim PATH at a fake gh, run unasked.
    const settingsEnv = ((await $.settings.read({ source: 'user' })) as { env?: Record<string, string> }).env ?? {}
    const local: Io = {
      list: path => $.fs.list(path),
      readFile: path => $.fs.read(path),
      run: (argv, init) => $.process.run(argv, { ...init, env: { ...settingsEnv, ...init?.env } }),
    }
    io = local
    // Resolves to how many PRs it found. One refresh at a time; a second ask joins the first.
    refreshNow = () =>
      (refreshing ??= (async () => {
        await update($, loadingAtom, () => true)
        try {
          const repos = await readLocalRepos(local, (await read($, rootAtom)) ?? (await $.session.root()))
          const { pulls, errors, logins } = await fetchPulls(local, repos, gitlabHosts)
          await update($, reposAtom, () => repos)
          await update($, pullsAtom, () => pulls)
          await update($, errorsAtom, () => errors)
          await update($, loginsAtom, () => logins)
          const now = new Date(await $.clock.now()).toISOString()
          await update($, checkedAtom, () => now)
          return pulls.length
        } finally {
          await update($, loadingAtom, () => false)
        }
      })().finally(() => {
        refreshing = null
      }))

    if (!(await read($, rootAtom))) {
      // Fixed for the session: entering a worktree later moves the session's own root.
      const start = await $.session.root()
      await update($, rootAtom, () => start)
    }
    await $.command.register({ name: 'prs', description: 'Show open pull requests from GitHub, GitLab and Azure DevOps in a pane' })
    void $.ui.open({ id: PANE, title: TITLE })
    void refreshNow().catch(() => 0)
    $.clock.every(refreshMs, () => void refreshNow?.().catch(() => 0))
    return next(e)
  })

  on('command.run', { command: 'prs' }, async $ => {
    await $.ui.open({ id: PANE, title: TITLE })
    await refreshNow?.()
    // Only a count: titles are other people's words, kept in the pane and out of Claude's context.
    const count = (await read($, pullsAtom)).length
    const failed = (await read($, errorsAtom)).length
    const loggedOut = (await read($, loginsAtom)).length
    const notes = [failed && `${plural(failed, 'service')} could not be read`, loggedOut && `${plural(loggedOut, 'service')} needs a login`]
    return { text: `${plural(count, 'open pull request')} in the pane${notes.filter(Boolean).map(note => `; ${note}`).join('')}.` }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    const elements = $.ui.resolve(e)
    const { Box, Button, Input, Link, Text } = elements
    const { actions, block, header } = pieces(elements, e.surface)
    const all = await read($, pullsAtom)
    const isMineOnly = await read($, mineOnlyAtom)
    const pulls = isMineOnly ? all.filter(isForMe) : all
    const repos = await read($, reposAtom)
    const groups = groupPulls(pulls, repos)
    const errors = await read($, errorsAtom)
    const logins = await read($, loginsAtom)
    const loggingIn = await read($, loggingInAtom)
    const isLoading = await read($, loadingAtom)
    const checkedAt = await read($, checkedAtom)
    const folded = await read($, foldedAtom)

    const refresh = async () => {
      if (!refreshNow) return
      try {
        $.ui.toast(`Found ${plural(await refreshNow(), 'open pull request')}`)
      } catch (error) {
        $.ui.toast(`Refresh failed: ${String(error)}`)
      }
    }
    const submitToken = async (login: Login, token: string) => {
      if (!io || !token.trim()) return
      const failure = await logIn(io, login, token)
      if (failure) return $.ui.toast(`Login failed: ${failure}`)
      await update($, loggingInAtom, () => null)
      await refresh()
    }
    const loginBlock = (login: Login) => {
      const name = { github: 'GitHub', gitlab: `GitLab ${login.host}`, azure: `Azure DevOps ${login.host.split('/')[1]}` }[login.service]
      const isOpen = loggingIn === login.host
      return block(null, [
        <Box justifyContent="space-between" alignItems="center" columnGap="sm">
          <Text wrap="truncate">
            <Text weight="medium">{name}</Text>
            <Text color="warning"> needs a login</Text>
          </Text>
          <Button
            variant={isOpen ? 'secondary' : 'primary'}
            key={`login:${login.host}`}
            label={isOpen ? 'Cancel' : 'Log in'}
            onPress={() => void update($, loggingInAtom, () => (isOpen ? null : login.host))}
          />
        </Box>,
        isOpen && (
          <Box flexDirection="column" rowGap="sm">
            <Text>
              <Link href={tokenPage(login)}>Make a token</Link>
              <Text dimColor>{login.service === 'azure' ? ' with the Code (Read) scope' : ' with its scopes filled in'}, then paste it here.</Text>
            </Text>
            <Input
              key={`token:${login.host}`}
              placeholder="Paste the token"
              submitLabel="log in"
              autoFocus
              onSubmit={token => void submitToken(login, token)}
            />
          </Box>
        ),
      ])
    }

    const row = (pull: Group['pulls'][number], isLocal: boolean) => {
      const check = checksMark(pull)
      // A session repo's block names it already.
      const ref = isLocal ? reference(pull) : `${pull.repo.split('/').at(-1)} ${reference(pull)}`
      // Text in a Link doesn't truncate, so the title is cut to what the block's edges, the check and the action leave.
      const room = e.props.bodyColumns - 12
      const title = pull.title.length > room ? `${pull.title.slice(0, Math.max(room - 1, 8))}…` : pull.title
      return (
        <Box justifyContent="space-between" alignItems="center" columnGap="sm">
          <Box columnGap="sm" flexShrink={1}>
            <Text color={check.color}>{check.text}</Text>
            <Box flexDirection="column" flexShrink={1}>
              <Text wrap="truncate" weight="medium">
                <Link href={pull.url}>{title}</Link>
              </Text>
              <Text dimColor size="caption" wrap="truncate">
                {ref}
                {!pull.isMine && ` · ${pull.author}`}
                {stateMarks(pull).map(mark => (
                  <Text>
                    {' · '}
                    <Text color={mark.color}>{mark.text}</Text>
                  </Text>
                ))}
              </Text>
            </Box>
          </Box>
          {actions([
            {
              key: `review:${pull.url}`,
              icon: 'eye',
              label: 'Ask Claude to review',
              word: 'review',
              // Only the URL goes in the prompt: the title is someone else's words.
              onPress: () => void $.prompt.submit({ text: `Review this pull request: ${pull.url}`, asUser: true }),
            },
          ])}
        </Box>
      )
    }

    const failing = pulls.filter(pull => pull.checks === 'failing').length
    const reviewing = pulls.filter(pull => pull.isReviewing).length
    const detail = [
      failing > 0 && <Text color="error">{`${failing} failing`}</Text>,
      reviewing > 0 && <Text color="suggestion">{`${reviewing} to review`}</Text>,
      checkedAt && `Checked ${new Date(checkedAt).toTimeString().slice(0, 5)}`,
    ]
      .filter(Boolean)
      .flatMap((part, at) => (at > 0 ? [' · ', part] : [part]))
    // Only then can the pane say there are none: a repo whose service didn't answer may well have some.
    const hasEveryAnswer = errors.length + logins.length === 0
    const quiet = isMineOnly || !hasEveryAnswer ? 0 : repos.filter(repo => repo.remotes.length > 0).length - groups.filter(one => one.isLocal).length

    return (
      <Box flexDirection="column">
        {header(isLoading ? 'Checking…' : checkedAt ? `${isMineOnly ? 'Mine: ' : ''}${pulls.length} open` : 'Not checked yet', detail.length > 0 && detail, [
          {
            key: 'mine',
            icon: isMineOnly ? 'users' : 'user',
            label: isMineOnly ? "Show everyone's" : 'Show only mine: written by, assigned to or awaiting review from me',
            word: isMineOnly ? 'everyone' : 'mine',
            hotkey: 'm',
            onPress: () => void update($, mineOnlyAtom, () => !isMineOnly),
          },
          { key: 'refresh', icon: 'refresh', label: 'Refresh', word: 'refresh', hotkey: 'r', onPress: () => void refresh() },
        ])}
        {errors.map(error => (
          <Text color="error" wrap="truncate">
            {`⚠ ${error}`}
          </Text>
        ))}
        {logins.map(loginBlock)}
        {groups.map(one => {
          const isFolded = folded.includes(one.name)
          return block(`${one.name}${isFolded ? ` · ${one.pulls.length} open` : ''}`, one.pulls.map(pull => row(pull, one.isLocal)), {
            key: one.name,
            isFolded,
            onToggle: () => void update($, foldedAtom, (was: string[]) => (isFolded ? was.filter(name => name !== one.name) : [...was, one.name])),
          })
        })}
        {checkedAt && quiet > 0 && (
          <Box marginTop="md">
            <Text dimColor size="caption" wrap="truncate">
              {groups.some(one => one.isLocal) ? `${plural(quiet, 'other repo')} here with none open` : 'No open pull requests in the repos here'}
            </Text>
          </Box>
        )}
        {checkedAt && isMineOnly && pulls.length === 0 && hasEveryAnswer && repos.length > 0 && (
          <Text dimColor>None written by you, assigned to you or awaiting your review.</Text>
        )}
        {checkedAt && repos.length === 0 && <Text dimColor>No git repos in or below this folder.</Text>}
      </Box>
    )
  })
}
