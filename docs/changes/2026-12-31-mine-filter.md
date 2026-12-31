# Mine: only the pull requests to act on

- **Mine** (`m`) narrows the pane to the pull requests you wrote, are assigned to or are asked to review. Press it again for everyone's.
- Assignments are now fetched from GitHub and GitLab, so ones in repos you haven't cloned show under "Also in …" too. Someone else's says "Assigned to you".
- Azure DevOps has no assignees, so there it's yours and your reviews.

```mermaid
flowchart LR
  latest["Each repo's latest five"] --> pulls["All pull requests, one entry each"]
  wrote["Wrote"] --> pulls
  reviewing["Asked to review"] --> pulls
  assigned["Assigned (added)"] --> pulls
  pulls --> toggle{"Mine on?"}
  toggle -- no --> all["Everyone's"]
  toggle -- yes --> mine["Wrote, reviewing or assigned"]
```

| File | Change | Reason |
| --- | --- | --- |
| `hooks/prs.ts` | Asks GitHub and GitLab for assignments; `isForMe` decides what counts as mine | Only authors and reviewers were known before |
| `hooks/register.tsx` | The Mine button, its header and its empty state | The filter runs on what's already fetched, so pressing it asks nothing of the services |
| `hooks/ui.tsx` | Icons for one person and several | The button shows which list a press leads to |
| `types/index.d.ts` | `isAssigned` on a pull request, `isMineOnly` in the pane's state | Holds the above |
| `tests/` | Covers the queries, merging and the button | Keeps the behaviour checked |
| `README.md` | Describes Mine and the new marker | Behaviour changed |

## Duplication noticed, not acted on

- `isMine`, `isReviewing` and `isAssigned` are set from the search's alias in both `parseGithub` and `parseGitlab`. A third service with all three would be the time to share it.
