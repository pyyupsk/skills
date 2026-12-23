---
name: vertical-commits
description: Build software as a series of small commits. Each commit is a working vertical slice that a user can try. Plan big work as a table of commits, get the user's OK, then build, try and stop before each commit. Use it to start a new project or a big feature. Use it to plan commits, work step by step, ship in small slices, split a large diff, separate a refactor from a feature, or write a commit message. Trigger phrases include "plan the commits", "one commit at a time", "vertical slice", "walking skeleton", "small commits", "วางแผน commit", "ทีละ commit", "แบ่ง commit", "ค่อยๆ ทำทีละขั้น".
license: MIT
---

# Vertical commits

Build like a careful developer, not all at once. Each commit adds one thing a user can do. It runs, something calls it, and it is tried for real before it lands.

Large changes are hard to review, test and roll back, and agent-written code makes them larger. Small commits give feedback in minutes and keep every step safe to revert.

## 1. Plan the commits

For a new project or a feature with more than one commit, write the plan before any code. One row per commit:

| #   | Commit message | What it adds | How to try it |
| --- | -------------- | ------------ | ------------- |

Rules for the plan:

- Commit 1 is a walking skeleton: the thinnest path from input to output, end to end. It stays and grows. It is not a throwaway prototype.
- Each row adds one thing a user can do. Name the row by that thing, not by a layer or a tool.
- Add a tool in the row that first uses it. The type checker and the linter come with the first function. If there is something to bundle, add the bundler then. The database comes with the first feature that stores data.
- CI comes last. Add it once there is something to check on every push.
- Every row has a real try: a command, a request, a page or a test, with the expected result.

Show the table and wait for the user's OK. If the user asks for changes, change the table. A one-commit change needs no table. Give the message and the try in one line instead.

## 2. Slice by feature, not by layer

Layer by layer, nothing runs until the last commit:

1. `chore: add database schema`
2. `feat: add data access layer`
3. `feat: add API routes`
4. `feat: add UI`

A bug in step 1 shows up in step 4. Steps 1 to 3 have no real try.

Slice by slice, each commit cuts thinly through every layer it needs:

1. `feat: add a todo and see it in the list` (one table, one route, one form)
2. `feat: mark a todo as done`

Build systems together. Auth needs a database, so the database and auth land in one commit. A database alone has no try, and auth without a database cannot run.

## 3. Build one commit

1. Write only the code this commit needs. No helper, option, config, export or dependency for a later commit.
2. Make sure something calls every new piece. Code that nothing calls is not done.
3. Run the tests, type check and linter that exist.
4. Do the real try from the plan. Show the user the command and its output, or a screenshot. "Tests pass" without output is not evidence.
5. Check what goes in:

   ```sh
   git status
   git diff --check     # whitespace errors and conflict markers
   git add <files>      # name the files, never a blind `git add -A`
   git diff --staged    # read every line
   ```

   Remove debug prints, commented-out code, secrets, stray files and edits that belong to another change. After a version change in a manifest, stage the updated lockfile too, or CI fails on a frozen install.

6. Stop. Show the proposed message and what a reviewer needs (see "Make it cheap to review"), and wait for the user to say "commit".

To prove the staged state runs on its own, hide the unstaged rest and try again:

```sh
git stash push --keep-index --include-untracked   # must print "Saved working directory"
# run the tests and the try, edit nothing
git reset --hard && git stash pop --index
```

The stash holds the staged slice too, so the reset loses nothing. If the first command did not print "Saved working directory", stop and do not run the reset. A plain `git stash pop` conflicts when staged and unstaged edits touch nearby lines.

### Make it cheap to review

An agent writes a thousand lines in minutes, and a person still reads them at the same speed. So the author does the work that saves the reader time.

- Aim for about 100 changed lines. Google's review guide calls that a reasonable size and 1,000 lines usually too large. Many files make a small diff hard too. Count written code only, and name generated files and lockfiles apart.
- Read the whole diff yourself before you show it. Do not ask a person to find what you did not look for.
- Say in a few lines: what changed for the user, which file to read first, what you tried with its output, and what you did not test or are unsure of.
- Put risky code in its own commit and say so: money, login and permissions, deleting data, a migration, a public API. A person reads every line of that one. Another agent's review is an extra check, not a replacement.
- If the change is too big to explain in those lines, it is too big to review. Split it.

## 4. Commit and push only when asked

- If the user asks for a commit in that message, commit. Otherwise stop before the commit. "commit" means a local commit. If the user says "push", push. Otherwise do not push.
- "Do all tasks" or "full auto" covers the planned commits only, still one slice per commit with a try each.
- Do not amend, rebase or force-push unless the user asks.
- Start the next slice only after the commit lands.
- Editor undo and agent checkpoints do not replace git. A commit is the save point.

## Commit messages

Use Conventional Commits 1.0: `type: description`. One line, 60 characters at most, no body unless the user asks for one.

- Types: `feat`, `fix`, `refactor`, `perf`, `test`, `docs`, `style`, `chore`, `build`, `ci`.
- Say what the user can do now, not how the code does it. The description completes "After this commit, you can ...".
  - Good: `feat: find a province by code`
  - Bad: `feat: add Map index`
- A fix says what works now: `fix: log in with an uppercase email`.
- A refactor says what moved, since behaviour stays the same: `refactor: move price math into one module`.
- Lowercase after the colon, no full stop.
- Mark a breaking change with `!`: `feat!: require an API key for every call`.
- A message that needs "and", or fits two types, is two commits.

## When a commit grows too big

Signs of a slice that is too big:

- The message needs "and".
- The try needs more than one step.
- The diff touches parts the try never reaches.
- The slice takes more than a day.

What to do:

- Cut the user action thinner. "Sign up" becomes "sign up with email", then "verify the email", then "reset the password".
- Hard-code first. Support one currency, one file type or one provider. If a user needs a second one, add it in its own commit.
- A feature that cannot ship half done lands dark. Each slice runs and is tested, but no menu links to it until the last slice.
- Already wrote too much? Stage one slice by file, prove it runs with the stash check above, and commit it before the next. If no part runs alone, stash the work and rebuild it in smaller steps.

## Refactor apart from the feature

Make the change easy, then make the easy change.

- If the feature is hard to add to the current code, first commit a refactor that changes structure only. Tests pass before and after it, with no change to what they assert. Then commit the feature on top.
- Never mix structure and behaviour in one commit. A mixed commit cannot be reverted in halves, and a reviewer cannot tell which line changed the behaviour.
- Refactor only what this feature needs. Other cleanups go in a note to the user, not in the diff.

## A fix found mid-slice

- Bug in this slice's own uncommitted code: fix it in this slice.
- Bug in earlier code that blocks this slice: stop and tell the user. Propose a separate `fix:` commit with a test that fails without it. Stash the slice. If the user says "commit", make that commit. Then pop the stash and continue.
- Bug that does not block this slice: write it down, report it, and leave it out of this diff.

## Never mix

One commit has one reason to change. Keep these out of a feature commit: formatting of untouched files, unrelated dependency upgrades, renames elsewhere, drive-by fixes and generated files from an unrelated command. Each gets its own commit or a note.

## Example: a link shortener

| #   | Commit message                               | What it adds                                                       | How to try it                                                                   |
| --- | -------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------- |
| 1   | `feat: shorten a URL and follow it`          | HTTP server, in-memory map, `POST /links`, redirect, types, linter | `curl -d url=https://example.com localhost:3000/links`, then open the code: 302 |
| 2   | `feat: keep links after a restart`           | SQLite with one table, replaces the map                            | Make a link, restart the server, follow the link                                |
| 3   | `feat: reject links that are not http(s)`    | Input check, 400 response, test                                    | Post `ftp://x`: 400 with a message                                              |
| 4   | `feat: shorten a URL from a web page`        | Form page, bundler                                                 | Open `/`, submit a URL, click the result                                        |
| 5   | `feat: see how many times a link was opened` | Click count column, `GET /links/:code/stats`                       | Follow a link twice: stats shows 2                                              |
| 6   | `ci: run lint and tests on every push`       | CI workflow                                                        | Push the branch: the check run is green                                         |

No row is "set up project", "add database layer" or "add utils". The database arrives in row 2 because row 2 is the first that needs it.

## Red flags

If you notice any of these, stop and re-plan:

- A commit named after a layer or a tool: "add database", "set up eslint", "add helpers".
- A file, function, export or dependency that nothing uses yet.
- "I will wire it up in the next commit."
- Two slices built before the first commit.
- Asking for "commit" without a real try and its output.
- A staged diff you have not read.

## Sources

- Conventional Commits 1.0.0: <https://www.conventionalcommits.org/en/v1.0.0/>
- DORA, working in small batches: <https://dora.dev/capabilities/working-in-small-batches/>
- DORA, trunk-based development: <https://dora.dev/capabilities/trunk-based-development/>
- Alistair Cockburn, walking skeleton: <https://web.archive.org/web/20140329201356/http://alistair.cockburn.us/Walking+skeleton>
- Hunt and Thomas, The Pragmatic Programmer, tip "Use Tracer Bullets to Find the Target": <https://pragprog.com/titles/tpp20/the-pragmatic-programmer-20th-anniversary-edition/>
- Kent Beck, "make the change easy, then make the easy change": <https://x.com/KentBeck/status/250733358307500032>
- Kent Beck, structure and behaviour in separate commits: <https://newsletter.kentbeck.com/p/augmented-coding-beyond-the-vibes>
- Chris Beams, How to Write a Git Commit Message: <https://cbea.ms/git-commit/>
- Git, SubmittingPatches: <https://git-scm.com/docs/SubmittingPatches>
- Google, small changes: <https://google.github.io/eng-practices/review/developer/small-cls.html>
- No AI Slop manifesto, the effort of the writer against the reader: <https://gist.github.com/dexhorthy/4cc96f01be5b1208519e75dad250a948>
- Claude Code, best practices (give a check to run, checkpoints work alongside git): <https://code.claude.com/docs/en/best-practices>
