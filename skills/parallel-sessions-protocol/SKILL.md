---
name: parallel-sessions-protocol
description: "Coordinate multiple development sessions on one Git repository. Use for 多会话并行, 并行轨道, 开工登记, 收工登记, 公告板, 会话撞车, shared numbers, file ownership and ledger collisions. Check local overlap first. Use the draft PR board only within the requested scope. For independent computers also use the shared-repository skill. Excludes in-session subagent orchestration, CI parallelism and ordinary merge conflicts."
---

# Parallel Sessions Protocol

Coordinate concurrent development on one repository while preserving each
writer's changes and the requested delivery scope.

## Scope before registration

This skill grants no authority. Apply the requested delivery scope to every mechanism.

- **Read-only** status, audit or planning uses existing evidence. Report findings. Do not
  change files, refs, worktrees, PRs or other remote state.
- **Local work** requires checking overlap. Keep one writer per working directory and record the
  scope, number claims and next steps in the reply. No automatic push, PR or cleanup.
- **Authorized PR collaboration** uses the board below only when that effect is in scope.
  Keep each commit, push, PR edit, merge and cleanup within the current request.
  A PR alone does not authorize merging, deploying, sending notifications or deletion.
  Reuse clear authorization without asking again for the same effect.

A GitHub remote and authenticated `gh` are needed for the board. When unavailable,
report that gap and continue safe local work. Never treat a local claim as visible to peers.

**Core model**: one track = one session + one branch + one exclusive working
directory + one claim declaration. Sharing a working directory across
sessions is the root cause of cross-track pollution — never do it. The number
of tracks is unbounded; the constraint is behavior, not count.

**Cross-machine routing**: this protocol governs the conflict surface on ONE
machine's filesystem. If active tracks come from clones on OTHER machines
(the board shows PRs from peers you cannot `git -C` into), or this track will
release to a deployment target that peer machines also mutate, additionally
invoke a cross-machine shared-repository coordination skill if one is
installed (in this suite: `365-cross-computer-shared-repo`, whose boundary
section classifies the target and decides whether release-lock rules apply).
The two skills are complementary and run at the same time; neither replaces
the other. Without such a skill, at minimum refresh `origin/main` explicitly
before integrating and verify a release candidate contains the currently
deployed version.

## Mechanism 1 — Check ownership and register within scope

For local changes, first inspect relevant worktrees, branches and file ownership.
Use an available read-only board view to resolve possible overlap. Protect changes
made by peers. Preserve an existing task's intended integration branch.

For authorized PR collaboration:

1. Refresh the project's intended base and inspect open PRs (`gh pr list --state open`).
2. Use an exclusive worktree and the project's branch policy.
3. Reuse this track's PR or open one **draft PR** following
   `references/draft-pr-template.md` at the project's registration point.
   - **Claimed scope** — directories/files this track will touch
   - **Claimed numbers** — migration or decision numbers, or "none"
   - **Current status** — one line, updated at authorized milestones
4. Check the resulting board entry. Closing a PR never authorizes deleting a branch
   or worktree.

For delegated work, identify the owner, scope, exclusive write paths, checks and
stopping point. A child returns its work to the coordinator. Do not require a child
to change models, open a PR or push simply because work was delegated.

## Mechanism 2 — Claim before you use

| Resource | Rule |
|---|---|
| Sequential numbers (migrations, decision entries, …) | Before taking a number: check the max on main **and** scan every open PR's "Claimed numbers" section. Use the smallest free one and record it in the authorized claim. If ownership is uncertain, defer that number. |
| Files / directories | Do not touch files inside another track's claimed scope. If you must: wait for its merge, or escalate to the human owner to sequence the work. |
| Collision anyway | **The later merger yields** (renumbers / rebases). The earlier merge never changes — renumbering merged history breaks every reference to it. |

## Mechanism 3 — Ledger writes only at merge time

Shared ledger docs (a current-task / decisions / changelog style file that
every track must eventually write) are where parallel tracks collide by
construction. Structural fix:

1. **Never touch shared ledger files while the track is alive.** Process
   notes go in the track's own files (briefs, reports) — zero conflict by
   construction.
2. For an authorized merge, reconcile with the project base, **then** append
   your ledger entries (append-only files: add at the end; newest-first
   files: insert at the top), then follow the approved merge procedure.
3. Merges are serial, so ledger writes become serial too — conflicts go from
   guaranteed to rare.
4. If one still happens (another merge landed between your rebase and your
   merge): the only correct resolution is **keep both sides in full**.
   Dropping either side erases another track's accounting. Never pick one.

## Mechanism 4 — Merge discipline

- Merges are serial. Who may merge what is the **project's** rule (some
  projects let sessions self-merge docs-only PRs; check the project's
  AGENTS.md/CLAUDE.md) — this skill never overrides it.
- Preview a proposed merge against the intended target without changing the
  current worktree. Confirm the base again before merging.
- Never park a worktree on the main branch — it blocks every other session's
  operations that need to check out main.
- **Never `git add -A`** when tracks run in parallel; always add explicit
  paths. A blanket add sweeps other tracks' uncommitted files into your
  commit, and if their content happens to match main you will not even notice.
- A published history rewrite requires specific permission and a verified
  expected remote HEAD. Never force-push a shared branch.

## Mechanism 5 — Refresh at three checkpoints (+ health glance)

Check the relevant worktrees and available read-only board at the checkpoints below.
Refresh refs only when it is in scope.

1. **Start of work** — prevents claiming work another session already
   started. Also glance at the client's live-session list when one is
   available (e.g. a `list_sessions` tool): a sibling working the same
   topic shows up there **before** its draft PR exists. Field lesson: a
   registered claim still got collided with, inside the gap between its
   registration and the collider's last board read — the board alone is
   not fresh enough at dispatch-heavy hours.
2. **Before asking the owner anything, or reporting a major conclusion** —
   prevents asking questions another session already resolved (this exact
   embarrassment happened: four questions asked from a stale worksheet that
   had been answered and merged hours earlier).
3. **Before merging** — prevents merging on a stale base.

At start of work, also glance at CI: `gh run list --limit 5`. If main is red,
report it before starting anything new — a red cron once ran 45 consecutive
failures over four days because every session assumed someone else was
watching. The glance multiplies detection odds by the number of sessions; it
is still probabilistic, so recommend a dedicated automated watchdog for
guarantees (out of scope here).

## Mechanism 6 — Register at end of work (teardown)

Mechanism 1 point 4 covers a **track** that ends (merged or abandoned). This
mechanism covers the more common case: the **session** stops — done for now,
paused, or interrupted — while the track lives on. Before ending or pausing:

1. Report the completed work, remaining changes, checks, blockers and next step.
2. Push or update the draft PR's **Current status** only when authorized for that
   action. If a push fails, report local state. Do not substitute a remote PR edit.
3. Preserve work on pause. Remove only an explicitly authorized, owned, inactive
   and unlocked worktree after checking its path, branch, recoverability, modified,
   untracked and ignored files. Never force removal. Leave uncertain work intact.
4. Reconcile any triggered ledger items within the assigned scope. Report others
   without editing them or taking over another session's work.

## The human owner's interface

Unlimited tracks does not mean unlimited throughput. Two serial bottlenecks
survive any protocol: the production write path, and the owner's
review/decision bandwidth. The board makes the queue visible — "ready,
awaiting merge" and "waiting for an answer" items are countable — so the
owner throttles intake deliberately instead of being surprised. Per-track
safety gates (requirement confirmation, production-write authorization,
evidence-based acceptance) stay intact regardless of parallelism.

## Failure modes this protocol was built from

| Real incident (one day, one repo) | Killed by |
|---|---|
| Two tracks claimed the same decision number — twice | Mechanism 2 |
| Shared ledger files edited by four tracks → merge conflicts | Mechanism 3 |
| `git add -A` swept another track's four uncommitted files into a commit | Mechanism 4 |
| Owner asked four questions another session had already resolved | Mechanism 5 ② |
| A track started work another session didn't know about | Mechanism 1 |
| CI red for 45 consecutive runs, unnoticed by anyone | Mechanism 5 glance |

## Optional: notification channel

Notify people only when the requested scope covers the recipient, channel and
message. Keep webhook values out of files and reports. Use the board for coordination.

## Safety gates

- Respect project protections and the current request. Registration grants no new
  permissions. A local task ends with local checks and a report.
- Keep merge, release, external messages and cleanup separate. Preserve peer work.
- If a history rewrite is explicitly authorized for your own branch, use
  `--force-with-lease` with the verified expected head. Stop on any mismatch.

## References

- `references/draft-pr-template.md` — the three-section board template, with
  filled examples
- `references/protocol-rationale.md` — design principles (structural beats
  disciplinary; zero new systems) and the full incident background
- `references/setup-guide.md` — `gh` CLI setup from zero, worktree basics,
  and the traps (MERGEABLE lag, checked-out-branch merge failures,
  force-with-lease)
