# Agent instructions

This repository contains vaporpress, a framework for documentation sites. Read [README.md](README.md), [packages/vaporpress/README.md](packages/vaporpress/README.md) and [CONTRIBUTING.md](CONTRIBUTING.md) first.

We use Quadratique for issues: every task is an issue there. Use the `quadratique` skill (`.agents/skills/quadratique/SKILL.md`) for anything about tasks.

Use the `npm-release` skill (`.agents/skills/npm-release/SKILL.md`) to release, to fix a failed release, or to add an npm package.

## Writing style

- The repository is standalone. Write each document so that a new reader understands it without other context.
- Describe what is true now. Do not write history, changes, or plans for a person ("now", "no longer", "the user decided"). Put plans in a "Roadmap" section.
- Use Simplified Technical English (ASD-STE100): short sentences, one topic in each sentence, active voice, simple words, and the same word for the same thing.
- Use RFC 2119 words only for requirements.
- Do not write "we", "our" or "us". Address the reader, or tell what is true: "Use Vite", not "We recommend Vite".

When a design decision is made for something that does not exist yet, build it. Do not only record it. At the end of each piece of work, tell what was asked and is not done, and why.

## Rules

- Each package is a Moon project with a `test` task. List it in `.moon/workspace.yml`. Add each package to `pnpm-workspace.yaml`. Do not add `package.json` scripts.
- Each Node dependency comes from the `catalog:` in `pnpm-workspace.yaml`. Never put a version in a `package.json`. The catalog holds only what a package of the repository uses.
- proto installs the tools (`.prototools`). Moon runs the operations.
- TypeScript passes `moon run lint`: no type assertions (only `as const`), no non-null assertions, no `any`, no `@ts-ignore`, and `@ts-expect-error` only for a negative type test. Never turn a check off: do not add `oxlint-disable` comments, and do not change `.oxlintrc.json` or `tsconfig.base.json` to make code pass. Check data that is not trusted at run time, and make the types flow from it. A type guard checks at run time everything that its type claims.
- Write a comment only for what the code cannot say, such as the behavior of a runtime or a protocol. Before review, run [`no-comments`](.agents/skills/no-comments/SKILL.md) on the change.
- Test the new behavior once. Do not add a test for a path that an existing test already covers.
- Fix the cause of a problem, not its symptom.
- Commits have no AI attribution.
- Each published package has the license file of the repository, and a task in `moon run verify` that builds or packages it the way that its registry receives it.
- Each document has one reader. The root [README.md](README.md) and the README of each package are for the users of vaporpress: what it does, how to install it, use it and deploy it. [CONTRIBUTING.md](CONTRIBUTING.md) is for contributors: the setup, the checks, the layout, the tests and the design decisions. This file is for agents. Do not write the same text in two documents: link to it.
- When a change adds or changes a feature that a user of vaporpress sees, update each document that describes that feature, in the same pull request: the root [README.md](README.md) and the README of each package that the change touches. When a change adds or changes something that a contributor sees, such as a check, a test file, the layout or a design decision, update [CONTRIBUTING.md](CONTRIBUTING.md) in the same pull request.

## Verification

Verify each change against what it must do. Do not hunt for edge cases until a reviewer finds nothing: a new reviewer always finds a new edge case, and each fix adds code that the next reviewer attacks.

1. **Acceptance checks first.** Before you write code, write down what done means as checks that run: tests, or commands with the output that they must give. Each check comes from what the user asked for, or from a documented behavior of vaporpress. Two checks apply to each change: the change adds no duplication, and a change that deletes a test names the check that still covers each removed assertion, and shows that this check fails when that behavior is broken.
2. **Design before code.** For a change that crosses a function boundary, sketch at least two designs that differ in their shape, not in details. Choose the design that serves the need with the least code. A design that makes the code fight its own library is the wrong design.
3. **Verify against the checks.** An agent that did not write the code runs the change as a user would, on the parent commit and on the head, and gives `PASS`, `PASS+NOTES` or `FAIL` for each check. Green CI is not a verdict.
4. **An adversarial pass, only when the change needs it.** This step is optional. Not every change needs this level of review: the verifier of step 3 is enough for most changes. Each loop of review finds less than the loop before it, so do not add review loops on top of review loops. When you run it, give the diff and what the user asked for to a panel of two or three different models, in parallel and one time. Each reviewer tries to break the change. A finding has the command that it ran, the output, and how that output breaks what the user asked for. Leave out style, and risks that need a future change. When two models find the same failure, it is likely real.
5. **Triage each finding.** Fix it, or dismiss it with a reason. Dismiss a finding that needs an unusual setup that no user is likely to have. Then check only the diff of the fixes, one time.
6. **Attack the premise.** When two fixes rest on the same premise, stop. Write the premise down, and test it before you write another fix. Often the design is wrong, not the code.
7. **Encode what repeats.** When the same manual step or the same fix comes back, make a script, a test, a lint rule or a Moon task do it. When you find a fix that stops a problem from coming back, make it in its own pull request, as a layer of the stack of the work, and list it in the hand-off. Do not end with it as a suggestion.
8. **Hand off.** Before the hand-off, an agent that did not write the code checks the whole change for duplication. Triage its findings as step 5 tells. Then hand off the pull request with the result of each check, each finding, and what you fixed or dismissed, and why. List each document that the change updates, and the search you ran over the README files to find them, or say why none needed it.

Give each round of work to a new subagent, with the full scope in its brief: what the user asked for, the acceptance checks, the earlier findings, and the branch. Do not add work to a subagent that already returned.

## Checks

[CONTRIBUTING.md](CONTRIBUTING.md#checks) lists the checks. Run `moon run verify` in the worktree before you hand off a pull request. The `moon run verify` and `semantic` checks are required to merge.

## Branches and pull requests

- Never work directly on `main`. GitHub blocks pushes to `main`. Changes go in through a pull request that is merged with a squash merge.
- Each issue or task gets its own branch and its own worktree in `.worktrees/<branch>`. Create it from `main` with `git worktree add .worktrees/<branch> -b <branch> main`, and do all the work in that worktree. Keep the main worktree as you found it.
- When you start a subagent, tell it which branch and worktree it uses: the parent's, or a new one that you name. The subagent does not choose.
- Commit titles and pull request titles are semantic: `type(scope): subject`, for example `fix(router): keep the scroll position on a query change`. The types are `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore` and `revert`. The scope is required. Add `!` after the scope for a breaking change. The `semantic` check (`scripts/check-semantic.sh`) enforces this. The pull request title and body become the commit on `main`.
- Push the branch and open a pull request against `main` with `gh pr create --base main --head <branch>`. The body of a pull request for an issue ends with the line `Refs: VAPOR-<n>`, as the skill [`quadratique`](.agents/skills/quadratique/SKILL.md) tells.
- When a change is too large for one pull request, use `gh stack` (see `.agents/skills/gh-stack`): one branch and one pull request for each layer, in one worktree. Use it when the work splits into layers that a reviewer can read one at a time.
- A branch that starts from another unmerged branch is a layer of a stack: use `gh stack`. Never open a pull request to `main` that holds the commits of another open pull request.
- Before you hand off a pull request, verify it as [Verification](#verification) tells.
- A human reviews each pull request. Hand off the pull request URL. Merge only after the human accepts the work, or when the human explicitly says to merge without review.
- Each session owns its own branch. Do not push to, rebase or merge a branch that another session owns.
- The session that merges a branch makes CI pass on it. Rebase on `main`, fix what fails, and merge only when every required check is green. Never skip or weaken a check to make it pass.
- To bring a branch up to date with `main`, rebase it and push it with `--force-with-lease`. Do not use `gh pr update-branch`: it adds a merge commit, and the `semantic` check rejects the title of that commit. Push only when `git status` shows no rebase in progress.
- Merge a stack with `gh stack merge <top pull request> --yes --squash`. GitHub does not merge one pull request of a stack by itself, and does not change its base.
- "Merge" means the work is on `main` both locally and on `origin`: merge the pull request and pull `main`. It is one step: never stop halfway, and never ask whether to do the second half. `main` and `origin/main` are always the same commit: check before reporting a merge as done, and if you find them apart, pull.
- After the merge, remove the worktree with `git worktree remove .worktrees/<branch>`.
