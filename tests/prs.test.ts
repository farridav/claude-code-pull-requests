import { describe, expect, test } from 'claude-code/testing'

import type { LocalRepo } from '../types'
import { AZURE_DATA, GITHUB_DATA } from './fixtures'
import { clean, dedupe, fetchPulls, isLinkOn, githubQuery, gitlabQuery, groupPulls, isForMe, parseAzure, parseGithub, parseGitlab, parseRemote, reference, serviceOf, isHostName, stateMarks, tokenPage } from '../hooks/prs'
import type { Io } from '../hooks/prs'

describe('remotes', () => {
  test('reads every URL form git writes', () => {
    expect(parseRemote('git@github.com:sam/pipelines.git')).toEqual({ host: 'github.com', path: 'sam/pipelines' })
    expect(parseRemote('ssh://git@gitlab.example.com:2222/group/sub/app.git')).toEqual({
      host: 'gitlab.example.com',
      path: 'group/sub/app',
    })
    expect(parseRemote('https://user@GitHub.com/a/b/')).toEqual({ host: 'github.com', path: 'a/b' })
    expect(parseRemote('/srv/git/local.git')).toBeNull()
    expect(parseRemote('https://github.com/a/b\u001b]8;;x')).toBeNull()
    expect(parseRemote('git@github.com:a/b"){x}')).toBeNull()
    expect(parseRemote('')).toBeNull()
  })

  test('reads every Azure DevOps form as one key, its names decoded', () => {
    const key = { host: 'dev.azure.com', path: 'acme/Ground Control/Blade-Android' }
    expect(parseRemote('git@ssh.dev.azure.com:v3/acme/Ground%20Control/Blade-Android')).toEqual(key)
    expect(parseRemote('https://acme@dev.azure.com/acme/Ground%20Control/_git/Blade-Android')).toEqual(key)
    expect(parseRemote('https://acme.visualstudio.com/DefaultCollection/Ground%20Control/_git/Blade-Android')).toEqual(key)
    expect(parseRemote('acme@vs-ssh.visualstudio.com:v3/acme/Ground%20Control/Blade-Android')).toEqual(key)
    expect(parseRemote('https://dev.azure.com/acme/p/_git/r%0a')).toBeNull()
    expect(parseRemote('https://dev.azure.com/acme/_git/r')).toBeNull()
  })
})

describe('hosts', () => {
  test('only listed hosts are GitLab, whatever a remote calls itself', () => {
    const listed = new Set(['gitlab.example.com'])
    expect(serviceOf('github.com', listed)).toBe('github')
    expect(serviceOf('gitlab.example.com', listed)).toBe('gitlab')
    expect(serviceOf('gitlab.attacker.test', listed)).toBeNull()
  })

  test('a setting must be a plain host name', () => {
    expect(isHostName('gitlab.com')).toBe(true)
    expect(isHostName('git.example.co.uk:8443')).toBe(true)
    expect(isHostName('-x')).toBe(false)
    expect(isHostName('a b')).toBe(false)
  })

  test('titles lose control characters, escapes and bidi marks', () => {
    expect(clean('Fix \u001b[31mred\u001b[0m\nnow')).toBe('Fix [31mred[0mnow')
    expect(clean('ok\u202Edevorppa')).toBe('okdevorppa')
  })

  test('a link is drawn only when it is https on the host asked', () => {
    expect(isLinkOn('https://github.com/a/b/pull/1', 'github.com')).toBe(true)
    expect(isLinkOn('javascript:alert(1)', 'github.com')).toBe(false)
    expect(isLinkOn('https://github.com.evil.test/x', 'github.com')).toBe(false)
    expect(isLinkOn('https://github.com/a\u0007b', 'github.com')).toBe(false)
  })
})

describe('GitHub', () => {
  test('asks for yours under each owner and each repo in one query', () => {
    const query = githubQuery(['upstream/pipelines', 'Upstream/docs', 'sam/pipelines'])
    // One pair of searches per owner, whatever the case of its name.
    expect(query).toContain('author:@me user:upstream ')
    expect(query).toContain('review-requested:@me user:sam ')
    expect(query.match(/author:@me/g)).toHaveLength(2)
    expect(query.match(/assignee:@me/g)).toHaveLength(2)
    expect(query).toContain('r0: search(type: ISSUE, first: 5, query: "is:pr is:open archived:false repo:upstream/pipelines')
  })

  test('reads checks, review, drafts, conflicts and forks, and skips issues', () => {
    const pulls = parseGithub(GITHUB_DATA)
    expect(pulls.map(pull => pull.number)).toEqual([53, 12, 14648])
    const [failing, draft, stranger] = pulls
    expect(failing).toMatchObject({ checks: 'failing', isMine: true, headRepo: null })
    expect(draft).toMatchObject({ checks: null, review: 'approved', hasConflicts: true, isDraft: true, headRepo: 'sam/pipelines' })
    expect(stranger).toMatchObject({ checks: 'pending', review: 'changes', isMine: false })
  })
})

describe('GitLab', () => {
  test('reads merge requests from yours and from projects', () => {
    expect(gitlabQuery(['group/app'])).toContain('p0: project(fullPath: "group/app")')
    const node = {
      iid: '7',
      title: 'Add the thing',
      webUrl: 'https://gitlab.example.com/group/app/-/merge_requests/7',
      draft: false,
      updatedAt: '2026-11-01T00:00:00Z',
      approved: true,
      conflicts: false,
      author: { username: 'dee' },
      project: { fullPath: 'group/app' },
      sourceProject: { fullPath: 'group/app' },
      headPipeline: { status: 'RUNNING' },
    }
    const pulls = parseGitlab('gitlab.example.com', {
      currentUser: { authored: { nodes: [] }, reviewing: { nodes: [node] }, assigned: { nodes: [node] } },
      p0: { mergeRequests: { nodes: [node] } },
      p1: null,
    })
    expect(dedupe(pulls)).toEqual([
      expect.objectContaining({ number: 7, checks: 'pending', review: 'approved', isReviewing: true, isAssigned: true, headRepo: null }),
    ])
  })
})

describe('Azure DevOps', () => {
  test('reads votes, drafts and conflicts, and links to the PR page', () => {
    const [mine] = parseAzure('acme', 'authored', AZURE_DATA)
    expect(mine).toMatchObject({
      service: 'azure',
      repo: 'acme/Ground Control/Blade-Android',
      url: 'https://dev.azure.com/acme/Ground%20Control/_git/Blade-Android/pullrequest/42',
      author: 'sam',
      isDraft: true,
      review: 'changes',
      hasConflicts: true,
      isMine: true,
      checks: null,
    })
    expect(reference(mine!)).toBe('!42')
    expect(parseAzure('acme', 'repo', AZURE_DATA)[1]).toMatchObject({ review: 'approved', isMine: false, author: 'robin' })
  })

  test('a PR lands in its session repo whatever the case of its names', () => {
    const remote = parseRemote('git@ssh.dev.azure.com:v3/acme/ground%20control/blade-android')!
    const repos: LocalRepo[] = [{ name: 'Blade-Android', remotes: [`${remote.host}/${remote.path}`] }]
    expect(groupPulls(parseAzure('acme', 'repo', AZURE_DATA), repos).map(group => [group.name, group.pulls.length])).toEqual([['Blade-Android', 2]])
  })

  /** An Io whose commands answer through `answer`, each call recorded. */
  const fakeIo = (calls: string[][], answer: (argv: readonly string[]) => { exitCode: number; stdout: string; stderr: string }): Io => ({
    list: async () => [],
    readFile: async () => '',
    run: async argv => (calls.push([...argv]), { ...answer(argv), isStdoutTruncated: false, isStderrTruncated: false }),
  })

  test('asks az for yours and the repo, and a missing login becomes a Log in block', async () => {
    const calls: string[][] = []
    const io = fakeIo(calls, argv =>
      argv[0] === 'az'
        ? { exitCode: 1, stdout: '', stderr: 'ERROR: Before you can run Azure DevOps commands, you need to run the login command(az login ...)' }
        : { exitCode: 0, stdout: '{"data":{}}', stderr: '' },
    )
    const fetched = await fetchPulls(io, [{ name: 'app', remotes: ['dev.azure.com/acme/Ground Control/app'] }], new Set())
    const az = calls.filter(argv => argv[1] === 'repos').map(argv => argv.find(arg => /^--(creator|reviewer|repository)=/.test(arg)))
    expect(az).toEqual(['--creator=me', '--reviewer=me', '--repository=app'])
    expect(calls.find(argv => argv[1] === 'repos')).toContain('--project=Ground Control')
    expect(fetched.logins).toEqual([{ service: 'azure', host: 'dev.azure.com/acme' }])
    expect(fetched.errors).toEqual([])
  })

  test('asks only the services a repo here has a remote on', async () => {
    const calls: string[][] = []
    const io = fakeIo(calls, () => ({ exitCode: 0, stdout: '{"data":{}}', stderr: '' }))
    const hosts = new Set(['gitlab.com'])
    await fetchPulls(io, [{ name: 'app', remotes: ['github.com/a/b'] }], hosts)
    expect(calls.map(argv => argv[0])).toEqual(['gh'])
    calls.length = 0
    await fetchPulls(io, [{ name: 'app', remotes: ['gitlab.com/group/app'] }], hosts)
    expect(calls.map(argv => argv[0])).toEqual(['glab', 'glab'])
    // gitlab.com refuses a query over 250 points, and each project costs 20.
    calls.length = 0
    await fetchPulls(io, Array.from({ length: 46 }, (_, at) => ({ name: `app${at}`, remotes: [`gitlab.com/group/app${at}`] })), hosts)
    const asked = calls.map(argv => argv.join(' ').match(/project\(fullPath/g)?.length ?? 0)
    expect(asked).toEqual([0, 8, 8, 8, 8, 8, 6])
  })
})

describe('logins', () => {
  test('the token page asks for the scopes each CLI needs, on the host asked', () => {
    expect(tokenPage({ service: 'github', host: 'github.com' })).toBe(
      'https://github.com/settings/tokens/new?scopes=repo,read:org,gist&description=Claude%20Code%20pull%20requests',
    )
    expect(tokenPage({ service: 'gitlab', host: 'gitlab.example.com' })).toBe(
      'https://gitlab.example.com/-/user_settings/personal_access_tokens?name=Claude%20Code%20pull%20requests&scopes=api,write_repository',
    )
    expect(tokenPage({ service: 'azure', host: 'dev.azure.com/acme' })).toBe('https://dev.azure.com/acme/_usersSettings/tokens')
  })
})

describe('mine', () => {
  const [stranger] = parseGithub({ r0: GITHUB_DATA.r0 })

  test('is what you wrote, review or are assigned, however many searches it came back from', () => {
    expect(isForMe(stranger!)).toBe(false)
    for (const alias of ['authored0', 'reviewing0', 'assigned0']) {
      const [pull, ...rest] = dedupe(parseGithub({ r0: GITHUB_DATA.r0, [alias]: GITHUB_DATA.r0 }))
      expect(rest).toEqual([])
      expect(isForMe(pull!)).toBe(true)
    }
  })

  test("says when someone else's is assigned to you, not when your own is", () => {
    const words = (isMine: boolean) => stateMarks({ ...stranger!, isAssigned: true, isMine }).map(mark => mark.text)
    expect(words(false)).toContain('Assigned to you')
    expect(words(true)).not.toContain('Assigned to you')
  })
})

describe('grouping', () => {
  test("leaves out yours in repos whose owner has none here", async () => {
    const list = (fullPath: string, iid: string) => ({
      iid, title: fullPath, webUrl: `https://gitlab.com/${fullPath}/-/merge_requests/${iid}`, draft: false, updatedAt: '2026-11-01T00:00:00Z',
      approved: false, conflicts: false, author: { username: 'sam' }, project: { fullPath }, sourceProject: null, headPipeline: null,
    })
    const data = { currentUser: { authored: { nodes: [list('acme/tools/cli', '1'), list('other/app', '2')] }, reviewing: { nodes: [] } } }
    const io: Io = {
      list: async () => [],
      readFile: async () => '',
      run: async () => ({ exitCode: 0, stdout: JSON.stringify({ data }), stderr: '', isStdoutTruncated: false, isStderrTruncated: false }),
    }
    const { pulls } = await fetchPulls(io, [{ name: 'app', remotes: ['gitlab.com/Acme/backend/api'] }], new Set(['gitlab.com']))
    expect(pulls.map(pull => pull.repo)).toEqual(['acme/tools/cli'])
  })

  test("groups by session repo, matching forks, then yours in the owner's other repos", () => {
    const repos: LocalRepo[] = [{ name: 'pipelines', remotes: ['github.com/sam/pipelines', 'github.com/upstream/pipelines'] }]
    const groups = groupPulls(parseGithub(GITHUB_DATA), repos)
    expect(groups.map(group => [group.name, group.pulls.map(pull => pull.number)])).toEqual([
      ['pipelines', [14648, 12]],
      ['Also in sam', [53]],
    ])
  })

  test('marks read without colour', () => {
    const [, draft] = parseGithub(GITHUB_DATA)
    expect(stateMarks(draft!).map(mark => mark.text)).toEqual(['Draft', 'Approved', 'Conflicts'])
  })
})
