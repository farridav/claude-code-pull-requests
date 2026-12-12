# Pull requests from the repos here, and their organisations

- The pane asks only the services the repos here have a remote on, and shows yours only from the same owners. Before, it listed yours from everywhere.
- GitLab is asked for eight repos at a time. One query for every repo went over gitlab.com’s limit of 250 points at about a dozen repos.
- The `azureProjects` setting is gone, since nothing outside the repos here is asked any more.

The same redesign in the other mods: [handoff](https://github.com/farridav/claude-code-handoff/blob/main/docs/changes/2026-12-12-tinted-panes.md), [ports](https://github.com/farridav/claude-code-ports/blob/main/docs/changes/2026-12-12-tinted-panes.md), [multi-repo](https://github.com/farridav/claude-code-recursive-git/blob/main/docs/changes/2026-12-12-tinted-panes.md).

```mermaid
flowchart LR
  start["Folder the session started in"] --> repos["Repos in or below it"]
  repos --> remotes["Their remotes"]
  remotes --> services["Only those services are asked"]
  remotes --> owners["Their owners"]
  services --> local["A block per repo: everyone’s, five each"]
  owners --> also["Also in acme: mine, and my reviews"]
```

| File | Change | Reason |
| --- | --- | --- |
| `hooks/ui.tsx` | New: the header, tinted blocks and actions | An action is an icon with a tooltip on the desktop and a word in a terminal, decided in one place |
| `hooks/prs.ts` | Searches by owner, splits the GitLab query, drops az’s default project | Less noise, fewer logins, and no refused query |
| `hooks/register.tsx` | Blocks that fold, a login block, and the folder fixed at the start | One look across the mods; entering a worktree no longer narrows the list |
| `.claude-plugin/plugin.json` | Removes `azureProjects` | Unused |
| `types/index.d.ts` | Adds the starting folder | Kept for the session |
| `tests/` | Covers the services asked, the owners kept and the size of each GitLab query | Keeps the behaviour above checked |
| `CONTRIBUTING.md` | Rewrites the pane style | So the four panes stay alike |
| `Makefile` | Claude Code 2.1.345, TypeScript 5.9 | Older builds refuse an icon in a button; TypeScript 5.6 gives up on the API types |
| `README.md`, `docs/images/` | Describes the new pane, with fresh screenshots | The old ones showed the old pane |

## Duplication noticed, not acted on

- `hooks/ui.tsx` is copied into each of the four repos, differing in its icons and in whether a block folds. They publish separately, so sharing it would need a package and a build step.
