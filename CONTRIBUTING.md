# Contributing

Thanks for helping make Claude Code better at keeping an eye on pull requests. Bug reports, ideas and pull requests are all welcome.

## Reporting a bug or asking for a feature

Open an issue from one of the templates. For a bug, say which service (GitHub, GitLab.com or a self-hosted GitLab) and what the pane showed. Made-up names are fine.

Report security problems privately, as [SECURITY.md](SECURITY.md) describes, not in an issue.

## Making a change

You need [Claude Code](https://code.claude.com) with mods (function hooks) enabled, `git`, and `gh` and/or `glab` logged in.

1. Fork the repo and create a branch from `main`.
2. Run the mod from your checkout in a folder that holds a repo or a few:

   ```sh
   cd ~/my-workspace
   claude --plugin-dir /path/to/claude-code-pull-requests
   ```

   Claude Code reloads the mod when you save a file, and writes its API types into `.claude-plugin/types/`.
3. Make your change. Keep it readable: plain functions in `hooks/prs.ts` for anything that queries, parses or builds text, and the hooks themselves in `hooks/register.tsx`.
4. Add or update tests in `tests/`, and run the checks:

   ```sh
   make check      # validate the manifest, marketplace and hooks module
   make test       # the tests in tests/, against the engine
   make typecheck  # tsc, once the types are written
   ```

5. Update the README if behaviour, settings or commands change.
6. Open a pull request. CI runs the same checks.

## Pane style

The pane shares its look with the other mods (handoff, ports, multi-repo), so they read as one family. `hooks/ui.tsx` draws the shared pieces, and each repo keeps its own copy with the icons it uses. Change how a piece looks in one, and change it in the others.

1. A header: a heading with the count or the task, a dim line of detail beneath it (beside it in a terminal), and actions on the right, Refresh (`r`) last.
2. Errors straight under the header, in the error colour, `⚠ ` first.
3. A tinted block for each group, labelled in dim, small text.
   Its chevron folds it away, leaving the name and a count.
4. Rows: a name, with dim detail beneath where there is some. State is in words, in the theme's colours, and reads without them.
5. Row actions on the right: an icon whose words show as a tooltip in the desktop app, and one short word in a terminal. Always give the button a `label`, which screen readers use.
6. A button that acts on several things at once, or is the pane's one next step, keeps its words.
7. Spacing in tokens (`xs`, `sm`, `md`, `lg`), never numbers, except where a terminal needs one.
8. An empty pane says so in one dim sentence.

Check both: the desktop app and a terminal, each in light and dark.

## Labels

Release notes are drafted from merged pull requests, grouped by label. Each pull request gets one of these:

| Label | Release notes heading |
| --- | --- |
| `feature`, `enhancement` | 🚀 Features |
| `fix`, `bugfix`, `bug` | 🐛 Bug Fixes |
| `chore`, `dependencies`, `documentation` | 🧰 Maintenance |

The maintainer adds them if you can't.

## Releasing (maintainers)

1. Label the merged pull requests (`major` for breaking changes, `minor`, `patch`; patch by default). Release Drafter keeps a draft release with the next version and its notes.
2. Review the draft's notes and publish it. The release workflow sets `plugin.json` to that version on main, moves the tag onto that commit and attaches `pull-requests-vx.y.z.plugin`.

## Code of conduct

This project follows the [Code of Conduct](CODE_OF_CONDUCT.md). By taking part you agree to it.
