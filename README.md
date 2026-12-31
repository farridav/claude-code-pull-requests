# pull-requests

Open pull requests from GitHub, GitLab and Azure DevOps in a pane beside the chat, each with its checks, review and draft state at a glance, and a button to have Claude review it.

## Overview

The pane opens when the session starts. It lists the open pull requests (and GitLab merge requests) for the repos you're working in, grouped by repo, then yours from the rest of the same organisations.

The header counts what's open, what's failing and what's waiting for your review:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/desktop-dark.png">
  <img alt="The Pull requests pane: a block for each repo with its pull requests, then Also in acme, in Claude Code Desktop" src="docs/images/desktop-light.png" width="466">
</picture>

In a terminal the icons are short words:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/images/terminal-dark.png">
  <img alt="The Pull requests pane: a block for each repo with its pull requests, then Also in acme, in a terminal" src="docs/images/terminal-light.png" width="520">
</picture>

**Mine** (`m`, the person icon in the desktop app) narrows the pane to the pull requests you wrote, are assigned to or are asked to review. Press it again for everyone's. Azure DevOps has no assignees, so there it's yours and your reviews.

Each title links to the pull request. The eye (**review** in a terminal) asks Claude to review it. The chevron folds a block away, leaving its name and count.

- **Your repos** are the git repo the session starts in, or every repo below it in a folder of repos, four levels deep at most. A pull request belongs to a repo when its target or its source matches any of the repo's remotes, so your PRs from a fork land under the repo you cloned. Each repo shows everyone's, the five most recently updated.
- **Also in …** holds the open pull requests you wrote, are assigned to or are asked to review in repos you haven't cloned, one block per owner. The owners are those of your repos' remotes: a GitHub user or organisation, a GitLab top-level group, or an Azure DevOps organisation. On Azure DevOps that's only the projects your repos are in, as `az` asks one project at a time.
- **Only the services your repos use are asked.** With no repo here on GitLab, GitLab isn't contacted and never asks for a login.

Entering a worktree doesn't change the list: it stays with the folder the session started in.

| Marker | Meaning |
| --- | --- |
| `✓` `✗` `●` `○` | Checks or pipeline passing, failing, running, or something else (cancelled, skipped, manual). Blank when there are none, and always blank on Azure DevOps |
| `Draft` | A draft |
| `Approved` `Changes requested` | Where its review stands (GitLab reports approval alone). On Azure DevOps, a vote to wait for the author or a rejection counts as changes requested |
| `Conflicts` | Conflicts with its target branch |
| `Your review` | Your review is requested |
| `Assigned to you` | Someone else's, assigned to you |
| A name | Its author, when it isn't you |

## Commands

`/prs` opens the pane, refreshes it and says how many it found. The titles stay in the pane, out of Claude's context, since most are other people's words. In the pane, Refresh (`r`) asks again. A review is asked for by the pull request's link alone.

## Settings

| Setting | Default | What it does |
| --- | --- | --- |
| `gitlabHosts` | `gitlab.com` | GitLab hosts that may be asked, comma-separated, each only when a repo here has a remote on it. A host a remote names on its own is never asked |
| `refreshMinutes` | `5` | How often the pane asks again, once a minute at most |

GitHub Enterprise isn't covered yet: only `github.com`. Nor is Azure DevOps Server: only `dev.azure.com` (and the older `visualstudio.com` remotes).

## Installation

At the prompt of a Claude Code session:

```
/plugin install pull-requests --marketplace farridav/claude-code-pull-requests
```

Answer `y` to add the marketplace, then pick a scope. From a shell:

```
claude plugin install pull-requests --marketplace farridav/claude-code-pull-requests
```

In the desktop app, where `/plugin` does not run: click + next to the prompt box, then Plugins, Add marketplace with `farridav/claude-code-pull-requests`, then Add plugin.

## Requirements

- A Claude Code build where function hooks (mods) are enabled. This API is early access and may change between releases.
- In the desktop app, Claude Code 2.1.345 or newer: on older builds the pane's icons stop it being drawn. A terminal is fine on older ones.
- `git` on the `PATH`, to read each repo's remotes.
- The command-line tool for each service you use, on the `PATH`; either is optional. The pane reads everything through them, with the logins you already have, and needs no token of its own.
  - **GitHub:** [GitHub CLI](https://cli.github.com) (`gh`)
  - **GitLab:** [GitLab CLI](https://gitlab.com/gitlab-org/cli#installation) (`glab`), for gitlab.com or your own hosts
  - **Azure DevOps:** [Azure CLI](https://learn.microsoft.com/cli/azure/install-azure-cli) (`az`) with its `azure-devops` extension (`az extension add --name azure-devops`)
- macOS or Linux. Windows paths are untested.

## Logging in

In a terminal, for the browser flow:

```bash
gh auth login
```

```bash
glab auth login --hostname gitlab.com
```

```bash
az login
```

Or, with a personal access token that has the Code (Read) scope, `az devops login --organization https://dev.azure.com/<org>`.

Or skip that: a service you're not logged in to shows in the pane with a **Log in** button. It links to the token page with the scopes `gh` or `glab` asks for filled in (on Azure DevOps, give it Code (Read) yourself), and logs the CLI in with the token you paste. The token goes to the CLI on stdin, never to Claude.

`gh`, `glab` and `az` run with the `env` from your user settings (`~/.claude/settings.json`), so a `GH_TOKEN`, `GITLAB_TOKEN` or proxy set there is used too. A repo's own settings are left out, so a repo can't point them at a different `gh`.

## Troubleshooting

**A service shows Log in though you're logged in.** Its token has expired or lacks a scope: `gh auth status`, `glab auth status --hostname <host>` or `az devops project list --organization https://dev.azure.com/<org>` says which. Log in again, from a terminal or the pane.

**A GitLab host is missing.** Only the hosts in `gitlabHosts` are asked. Add yours there.

**A pull request of yours is missing.** It shows only when a repo here has the same owner. Clone one of that owner's repos below this folder, or start Claude Code where you have one.

**A repo of yours is missing.** A repo shows only when it has open pull requests, and only when one of its remotes is on github.com, dev.azure.com or a host in `gitlabHosts`. Start Claude Code in the repo, or in the folder that holds it, at most four levels up.

**The list looks stale.** It refreshes every `refreshMinutes`. Press Refresh (`r`) or run `/prs` to ask now.

## What it hooks

| Event | What the hook does |
| --- | --- |
| `session.start` | Registers `/prs`, opens the pane, refreshes, and starts the refresh timer |
| `command.run` of `prs` | Opens the pane, refreshes, and answers with a count, never the titles |
| `ui.render` of the `pull-requests` `Pane` | Draws the repos and their pull requests, with Mine, Refresh, Review, Log in and the token box |

## What it calls on `$`

`clock.every`, `clock.now`, `command.register`, `fs.list`, `fs.read`, `process.run` (git, gh, glab, az), `prompt.submit` (Review), `session.root`, `settings.read` (the user settings' `env`), `state.get`, `state.set`, `ui.open`, `ui.resolve`, `ui.toast`.

## Commands it runs

| Command | When |
| --- | --- |
| `git -C <repo> remote -v` | Each refresh, in each repo found |
| `gh api graphql` | Each refresh, when a repo is on GitHub: one request covering each repo's latest, and your PRs, review requests and assignments under each owner |
| `glab api graphql --hostname <host>` | Each refresh, for each GitLab host a repo is on: one request for yours, and one for every eight repos, since GitLab limits how much a query may ask |
| `az repos pr list` | Each refresh, for each project a repo is on: two per project (`--creator=me`, `--reviewer=me`) and one per repo |
| `gh auth login --with-token`, `glab auth login --hostname <host> --stdin`, `az devops login --organization=<org>` | When you paste a token after Log in |

A refresh happens at session start, on Refresh or `/prs`, and on the timer. Those and a login are the only network calls, and the queries only read.

## Developing

Run it from a checkout:

```bash
claude --plugin-dir /path/to/claude-code-pull-requests
```

| Command | What it does |
| --- | --- |
| `make deps` | Installs the Claude Code CLI version the checks run on (pinned in the Makefile) |
| `make check` | `claude plugin validate .`: the manifest, the marketplace and the hooks module |
| `make test` | `claude plugin test .`: the tests in `tests/`, run against the engine |
| `make typecheck` | `tsc -p .`, once Claude Code has written its API types into `.claude-plugin/types/`, which it does when it loads the mod |
| `make package` | Zips the mod as `dist/pull-requests-v<version>.plugin` |

CI (`.github/workflows/build.yml`) runs `deps`, `check`, `test` and `package` on every push and pull request to `main`. `typecheck` stays local: the API types come from a Claude Code session, and CI has none.

- `hooks/register.tsx` is the hooks module: the pane, `/prs` and the refresh timer.
- `hooks/ui.tsx` holds the pieces the pane is drawn with: the header, the tinted blocks and the icon buttons.
- `hooks/prs.ts` finds the repos and their remotes, builds and parses the GraphQL queries, and groups the results.
- `types/index.d.ts` is the contract for the values kept in `$.state`.
- Tests are in `tests/`, one file for what each module covers.

## Releasing

1. Merge pull requests as usual, labelled so they land under the right heading (`feature`/`enhancement`, `fix`/`bugfix`/`bug`, `chore`/`dependencies`/`documentation`) and version bump (`major`/`minor`/`patch`). [Release Drafter](https://github.com/release-drafter/release-drafter) keeps a draft of the next release up to date.
2. Publish the draft.

Publishing runs `.github/workflows/release.yml`. It sets `plugin.json` to the release's version on `main`, moves the tag onto that commit and attaches `pull-requests-vx.y.z.plugin`. Installs update when the version in `plugin.json` changes, so publishing is when people get it. It pushes with a write deploy key stored as the `RELEASE_DEPLOY_KEY` secret in the `release` environment, which only `v*` tags can use, because deploy keys are on the `main` ruleset's bypass list. Immutable releases must stay off so the tag can move.

## Contributing

Issues and pull requests are welcome: see [CONTRIBUTING.md](CONTRIBUTING.md). Report security problems privately, as [SECURITY.md](SECURITY.md) describes.

## Author

farridav. Released under the [MIT License](LICENSE).
