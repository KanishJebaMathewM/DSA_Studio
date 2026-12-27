# Community automation

`.github/workflows/community-bot.yml` runs three handlers:

| Job | Trigger | Does | Permissions |
| --- | --- | --- | --- |
| `issue-handler` | `issues: opened` | Asks for a screenshot, video or link when the issue has none | `issues: write` |
| `issue-completed` | `issues: closed` | Thanks the author when an issue is closed as completed | `issues: write` |
| `pr-handler` | `pull_request_target: opened, closed` | Welcomes a new PR; thanks the author when the PR is merged | `pull-requests: write` |

### Completed issue acknowledgement

The `issue-completed` job runs when an issue is closed. It posts an acknowledgement only when:

- The issue's `state_reason` is `completed`.
- The issue author is a GitHub user (`type == 'User'`).

The acknowledgement thanks the issue author and includes links to claim the contributor badge and view the leaderboard.

The job checks for an existing acknowledgement marker to prevent duplicate comments. Issues closed for reasons other than `completed` do not receive this acknowledgement.

## Why PR runs showed `startup_failure`

The run annotation on
[run 49064850090](https://github.com/KanishJebaMathewM/DSA_Studio/actions/runs/49064850090)
reads:

> GitHub restricts `pull_request_target` on public repositories by default.
> To allow the event trigger, configure an Actions policy.

GitHub now applies a default Actions event policy that blocks `pull_request_target` in public
repositories. A blocked run is created with that error and **no job starts**, which is why the
workflow file is valid, CI passes, and issue events still work. The YAML was never the problem, so
no edit to it can lift the block. It has to be allowed in repository settings.

## One-time fix (repository admin)

`pull_request_target` is the right trigger for this bot: on a plain `pull_request` run, PRs from
forks get a read-only token and the comment would fail with `403`.

1. Repository **Settings → Actions → Policies**.
2. Create a policy (for example `Allow community bot PR events`) with enforcement **Active**.
3. Target this repository and **limit the workflow to `.github/workflows/community-bot.yml`** so no
   other workflow can use `pull_request_target`.
4. Add an **event rule** that allows `pull_request_target` (keep `pull_request`, `push`, `issues`,
   `issue_comment` and the other events you use allowed).
5. Save, then re-run a failed PR run, or open a new test PR.

GitHub's reference: <https://docs.github.com/en/actions/reference/security/securely-using-pull_request_target>
and <https://docs.github.com/en/actions/how-tos/administer/control-workflow-execution>.

## Why `pull_request_target` is safe here

`pr-handler` only reads event metadata and posts a comment. It must stay that way:

- no `actions/checkout`, and never the PR head or merge commit
- no `run:` steps and no `${{ }}` expressions inside the script
- only `pull-requests: write` (top-level `permissions: {}` denies everything else)
- only `github.event.pull_request` fields from the event payload: author login,
  `author_association`, `number`, `merged`

`tests/community-bot.test.mjs` (part of `npm run test:security`, run by CI) enforces all of this.

## Verify after the policy change

Automated (no GitHub needed):

```bash
npm run test:security
```

It runs the exact scripts embedded in the workflow against mocked GitHub clients and checks that
PR open posts the welcome (first-timer and regular variants), a merged PR gets the acknowledgement,
a PR closed without merging posts nothing, and the issue proof prompt still behaves as before.

On GitHub:

1. Open a PR. The **Community Automation** run should be green and the welcome comment should appear.
2. Merge it. A second run on `closed` should post the merge acknowledgement.
3. Open an issue with no screenshot. The proof request should still appear.

### Completed issue acknowledgement

The `issue-completed` job runs when an issue is closed. It posts an acknowledgement only when:
The job checks for an existing acknowledgement marker to prevent duplicate comments. Issues closed for reasons other than `completed` do not receive this acknowledgement.

- The issue's `state_reason` is `completed`.
- The issue author is a GitHub user (`type == 'User'`).

The acknowledgement thanks the issue author and includes links to claim the contributor badge and view the leaderboard.
