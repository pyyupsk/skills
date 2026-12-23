---
name: debugging
description: Root-cause debugging discipline. Reproduce first, read the real error, trace the fail path, try to disprove each hypothesis, keep a ledger of every run, then fix once at the root with a failing test. Use whenever a bug, error, crash, failing test, regression, flaky test, race, slow path, memory leak, production incident, or "it does not work" report comes up, when the user pastes a stack trace, log, or screenshot of an error, or says debug, diagnose, investigate, bisect, "worked yesterday", "พัง", "error", "ใช้ไม่ได้".
license: MIT
---

# Debugging

No fix before a reproduced root cause. A fix for a symptom is a failure, even if the symptom goes away. A bug that vanished without a known cause is not fixed. It is hidden.

## 1. Reproduce

Build a runnable repro before any theory: a failing test, a curl or SQL command, a CLI call.

- Reliable repro: write down the exact input, environment, versions, and command. Aim for a pass/fail signal in a few seconds.
- Shrink it. Remove half the input, config, or steps and run again. Keep the half that still fails. Repeat until removing anything makes the failure go away. A small repro often names the cause on its own.
- Flaky repro: raise the failure rate first. See "Flaky, timing, and concurrency bugs" below. Do not debug a 1% flake.
- No repro: stop and say so. Ask for access, logs, a HAR, a core dump, or permission to add instrumentation. Do not guess.

Check the plug before deep work. Confirm you run the code you think you run: rebuild, clear caches, check the branch, the installed version, the env file, the port, the database you point at. Many "impossible" bugs are a stale build or the wrong environment.

If the bug is in production, reproduce against the real system with read-only calls when you can, for example the exact query on a read replica. A local repro that passes proves nothing about prod.

## 2. Find the fail path

1. Read the full error text and the whole stack trace, including the first error in the log, not only the last. The first error is often the cause and the rest are fallout.
2. Check recent changes: `git log`, `git diff`, lockfile changes, configuration, deploys, data migrations. A bug that started on a date usually has a change on that date.
3. Worked before and fails now: bisect instead of reading history.

   ```sh
   git bisect start <bad-commit> <good-commit>
   git bisect run ./repro.sh   # exit 0 = good, 1-127 = bad, 125 = skip (cannot build)
   git bisect reset
   ```

4. Narrow down where it breaks, in this order:
   - Debugger at the failure site, if the environment allows it.
   - Source trace from entry to failure. List every knob that can change the result (flags, env, input shape, data size, timing). Flip one knob at a time.
   - Probes at each component boundary (UI, API, queue, DB). Tag each probe with one unique prefix, for example `[DBG-a4f2]`, so one grep removes them all.
5. Trace backward. The crash site is where bad state became visible, not where it started. Walk back from the failure to the first point where a value goes from correct to wrong. That point holds the defect.
6. Compare with a similar path that works. List every difference, even small ones.

## 3. Test hypotheses

- Write 3 to 5 ranked hypotheses, not one: "X is the cause because Y."
- For each one, state a prediction and find the cheapest run that would disprove it. Run the disproof first.
- Change one variable per run.
- Keep a ledger. A hypothesis must explain every run in it, not only the last one.

  ```md
  | #   | Hypothesis tested            | Change / command           | Expected | Actual      | Verdict |
  | --- | ---------------------------- | -------------------------- | -------- | ----------- | ------- |
  | 1   | H2: cache returns stale user | disable cache, rerun repro | passes   | still fails | H2 out  |
  ```

- Done when you can state the diagnosis in two lines: how the defect causes the failure, and why the code is wrong.
- If you do not understand something, say so. Do not pretend.

## 4. Fix

1. Write a failing test at the lowest layer that shows the bug, or a one-off script if no test harness fits. Confirm it fails for the diagnosed reason, not for a typo in the test.
2. Make one fix at the root, in the shared code. No unrelated refactors in the same change.
3. Run the test, the full suite, and the original repro. All three must pass. Revert the fix once and confirm the test fails again.
4. Measure the blast radius: how many users, rows, or routes hit the same bug. Grep for the same pattern elsewhere and report it. Say if bad data already written needs repair.
5. Remove every tagged probe.

## Special cases

### Flaky, timing, and concurrency bugs

- Run the test many times in a loop and in parallel to get a failure rate:

  ```sh
  go test -run TestX -count=500 -race ./pkg
  f=0; for i in $(seq 200); do npx vitest run -t "name" || f=$((f+1)); done; echo "$f of 200 failed"
  pytest tests/test_x.py --count=200   # needs pytest-repeat
  ```

- Run the test alone and with the full suite. Pass alone and fail in the suite means shared state: order dependence, leaked globals, a shared database, a fixed port, a temp file.
- Check the usual causes: shared mutable state, missing awaits, wall-clock time and time zones, random seeds, unordered map or set iteration, network calls, fixed sleeps, resource limits on CI.
- Use the race detector your stack has: `go test -race`, `-fsanitize=thread` for C and C++, thread or async debug modes in other runtimes.
- To force a suspected interleaving, add a short sleep or a barrier at the suspected spot. If the failure rate jumps, the hypothesis holds. Remove the sleep after.
- The fix is ordering or synchronization: await the event, use a lock, wait on a condition with a timeout. A longer sleep or a retry around the test is not a fix.

### Performance bugs

- Measure before you touch code. Write down one number (p95 latency, runtime, memory) and the input that produces it.
- Profile, do not guess. Read the hottest stack first.

  ```sh
  node --cpu-prof app.js            # open .cpuprofile in Chrome DevTools
  py-spy record -o out.svg -- python app.py
  go test -bench . -cpuprofile cpu.out && go tool pprof cpu.out
  perf record -g ./app && perf report
  ```

- For each resource (CPU, memory, disk, network, connection pool, locks) check utilization, saturation (queued work), and errors. Saturation adds latency even when utilization looks fine.
- Common culprits: N+1 queries, a missing index, work inside a loop that belongs outside it, unbounded growth of a cache or listener list, synchronous I/O on a hot path.
- Try fixes from cheap to expensive: remove the work, do it once (batch, cache), do less of it (index, paginate, smaller payload), move it out of the request (queue). Rewrite a hot function in a faster language only when the profile still points at it after that.
- For a slow request, count the queries. If the count grows with the number of rows, it is an N+1, however fast each query is.
- Prove that the answer stayed the same. Before the change, record real inputs with their outputs, and add the edge cases: empty, null, the largest input, non-ASCII text. Replay them after the change and compare. A fast wrong answer is a new bug.
- Change one thing, then repeat the first measurement at least 5 times and compare medians. Keep cold and warm runs apart. If the gain is no larger than the spread between runs, revert the change.
- Report the number before and after, the input, the machine and the number of runs. Set the target before you start and stop when you reach it.

### Production bugs

- Start from data you have: error tracker, logs, traces, metrics. Filter by request or trace ID to follow one failing request across services.
- Line the start of the error rate up against deploys, config changes, feature flags, traffic spikes, and upstream incidents.
- Missing data: add structured logs with IDs and the inputs that matter, ship them, then wait for the next failure. Never log secrets or personal data.
- Mitigate first if users are hurt (rollback, flag off), then find the root cause. A rollback is not a fix.

## Agent failure modes

These make the signal green without fixing the bug. Never do them:

- Edit, skip, delete, or loosen a test or an assertion so it passes. Change a test only when the test itself is wrong, and say why.
- Special-case the test input (`if (id === 42) return ...`) or hard-code an expected value.
- Swallow the error: empty `catch`, `|| true`, `?.` to hide an undefined, `# type: ignore`, `@ts-ignore`, `eslint-disable`, lower log level.
- Add a retry, a timeout bump, or a sleep that hides a failure you have not explained.
- Mock out the part that fails.
- Say "fixed" without running the repro and the suite after the change.
- Guess a fix from the error message alone, then guess another when it fails.

## When fixes keep failing

- After a failed fix, revert it and go back to step 1 with the new information. Do not stack another fix on top.
- Get a fresh view. Explain the bug from the start, in writing, to the user or as if to someone new. Gaps between what you assume and what the ledger shows come out this way.
- After 3 failed fixes, stop. The design is the likely problem. Explain what you tried and ask the user before fix number 4.

## Red flags

Stop and go back to step 1 when you notice any of these:

- "Quick fix now, investigate later."
- "Try X and see."
- Several changes in one run.
- A fix proposed before the data flow is traced.
- "Skip the test, I will check by hand."
- "It works now" and you cannot say why.

## Sources

Ideas from obra/superpowers `systematic-debugging` (MIT, Copyright (c) 2025 Jesse Vincent), thananon/9arm-skills `debug-mantra`, Andreas Zeller "Why Programs Fail" and The Debugging Book, David Agans "Debugging: The 9 Indispensable Rules", the git-bisect manual, the Google Testing Blog on flaky tests, and Brendan Gregg's USE method. Rewritten, not copied.
