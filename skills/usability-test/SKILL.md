---
name: usability-test
description: Plan, run and score a small usability test with real people, so a design decision rests on what users did, not on how the screen looks. Use when the user asks if a page or flow is easy to use, wants to test a UI with users, customers, friends or an online community, asks "user งงไหม", "ใช้ง่ายไหม", "ทดสอบกับคนจริง", wants task success rate, time on task, SEQ or SUS, first-click testing, or wants to compare two designs. Not for code review or a visual critique without users.
license: MIT
compatibility: score.ts needs Node.js 24.3 or later (it runs .ts files directly), or Bun.
---

# Usability test

A review by an agent finds rule violations. It cannot tell you if a person finds the thing they came for. This skill gets that answer from about 5 people.

## 1. Pick the kind of test

| Question                                               | Kind                                          | Users                                             |
| ------------------------------------------------------ | --------------------------------------------- | ------------------------------------------------- |
| What goes wrong, and why?                              | Qualitative, moderated, think-aloud           | 5 per similar group (finds about 85% of problems) |
| Same, 2 or 3 user groups                               | Qualitative                                   | 3 to 4 per group                                  |
| How good is it, in numbers? Benchmark, before vs after | Quantitative, no think-aloud                  | 40 for most studies. 30 or 20 accepts more risk   |
| Is A better than B?                                    | Quantitative, each user sees one design       | 40 or more per design. 20 finds only large gaps   |
| Does the navigation start right?                       | First-click test on a screenshot or prototype | 20 or more                                        |

Run 3 rounds of 5 with fixes between them, not one round of 15. The 85% figure holds only when users are similar.

Moderated (you watch live, in person or by screen share) finds the why. Unmoderated tools (Maze, Lyssna, UserTesting, Lookback and similar) give fast numbers, but nobody asks follow-ups, users stop thinking aloud and a confused session is lost. Pilot an unmoderated test with 1 person first.

## 2. Write the plan

Write the plan in the project, for example `usability/<flow>-<YYYY-MM-DD>.md`:

- Goal: one question, for example "Can a new user change the delivery address before the order ships?"
- Users: who, and which groups. Recruit real or likely users, not teammates. Users in one group are similar (same device, same experience level). Recruit 1 extra per 5 for no-shows.
- Tasks: 3 to 5. For quantitative tests, randomize task order per user. Rules:
  - Start from a real user goal and give a short reason ("Your sister moved. Send her order to the new address").
  - Give every detail the user needs (names, dates, amounts). Use made-up test data, so no personal data ends up in the notes or the recording.
  - Do not name the button, menu or page. Do not list steps.
  - Ask the user to do it, not to describe it.
  - One clear end state per task, so success is easy to code.
- Success rule per task: what counts as done. Write it before the test.
- Script: "We test the design, not you. There are no wrong answers. Please think aloud." Do not help. If the user is stuck for 2 minutes or gives up, move on and record a failure. Help counts as a failure.
- Consent: purpose, what you record, who sees it, how long you keep it, that they can stop any time, and pay if any (not tied to praise). Separate yes/no for audio, video and screen. Get a parent or guardian for minors.

Run the whole plan once with a colleague before the real sessions.

## 3. Run and record

During think-aloud, stay quiet. Prompt with "What are you thinking?" when the user goes silent. Never explain the interface or suggest an answer. If you led the user, mark that task as unusable.

For each user and task, record:

- `success`: true or false only. Do not average levels such as "partial".
- `seconds`: only from sessions without think-aloud. Think-aloud and prompts change the time. For times, run separate quiet sessions.
- `seq`: right after the task, ask "Overall, how difficult or easy was the task to complete?" from 1 (very difficult) to 7 (very easy). Below 5, ask why.
- `stuck`: where the user stopped, hesitated or went wrong, in a few words. For first-click tests, write the first click here.

After all tasks, give the 10-item SUS questionnaire (<https://measuringu.com/sus/>), answers 1 to 5, items in the standard order. Use a published translation for other languages.

Use `p1`, `p2` as user ids. Keep names, emails and recordings out of the results file.

```json
{
  "tasks": ["Change the delivery address", "Find the return policy"],
  "sessions": [
    {
      "user": "p1",
      "group": "A",
      "results": [
        { "task": 0, "success": true, "seconds": 41, "seq": 6, "stuck": "looked in profile first" }
      ],
      "sus": [4, 2, 4, 1, 5, 2, 4, 2, 4, 1]
    }
  ]
}
```

## 4. Score

Run `score.ts` from this skill's folder:

```sh
node <skill-folder>/score.ts results.json
```

It prints, per task:

- success rate with a 95% Adjusted Wald interval, against the 78% benchmark
- time of successful attempts as geometric mean with a 95% interval, and the median
- SEQ mean with a 95% t interval, against the benchmark of about 5.5
- users to ask why, users who failed but rated the task easy, every stuck note

Then the SUS mean with a 95% t interval and its Sauro-Lewis grade (68 = C, the 50th percentile).

With exactly 2 groups (for example design `A` and `B`), it also compares them: success rates by N-1 two-proportion test (Fisher exact for tiny samples), SUS by a Welch interval for the difference. This is for different users per design. If the same users saw both designs, randomize the order and treat the numbers as signals only.

It adds a note when a group (or the whole test, with no groups) has fewer than 5 users, and when there are more than 2 groups. Give every session a group, or none. When `results.json` has a wrong value, it lists every problem and exits 1.

## 5. Read the result

- Fix by stuck notes first. A problem that 2 of 5 users hit is real, even if the rate looks fine.
- Rate each problem: 4 catastrophe (fix before release), 3 major, 2 minor, 1 cosmetic. Base it on how many users hit it, how hard it was to get past, and whether it repeats. Better: average ratings from 3 people.
- Report the interval, not only the rate. 4 of 5 is 36% to 98%. Do not claim "80% success" from 5 users.
- With 20 users per design, a true gap of 78% against 58% success is missed about 7 times in 10.
- A p-value of 0.05 or more, or a difference interval that includes 0, means no reliable difference. It does not prove the designs are equal.
- When success and SEQ disagree, trust success. About 14% of users who fail still give the task the easiest rating, and more rate it fairly easy.
- In scenario tests, a first click on the right path ended in success about 87% of the time, a wrong first click about 46%. On live sites the gap was smaller (78% and 70%). Fix wrong first clicks first.
- SUS is not a percent. 68 is average. Below about 51.7 is an F.
- Change one thing, then test again with new users.

## Accessibility

Test with disabled users in addition to automated checks. They find problems other users never hit.

- Recruit through disability organizations or specialist panels. Pay at least the normal rate.
- Let them use their own device and assistive technology (screen reader, magnifier, switch, voice control). Test at their home or remotely.
- Plan more time per task and per session. Do not compare their task times with other users.
- With screen reader users, speak instead of nodding, avoid "see", and give time updates.
- Check that the consent form and the test link work with their assistive technology before the session.

## Notes

- Disclosure deeper than 2 levels usually tests badly. A dense screen can be right for expert users, so test with the real audience.
- Run `node --test` in this folder after you change `score.ts`.

Sources: <https://www.nngroup.com/articles/why-you-only-need-to-test-with-5-users/>, <https://www.nngroup.com/articles/quant-vs-qual/>, <https://www.nngroup.com/articles/summary-quant-sample-sizes/>, <https://www.nngroup.com/articles/task-scenarios-usability-testing/>, <https://www.nngroup.com/articles/how-to-rate-the-severity-of-usability-problems/>, <https://measuringu.com/interpret-sus-score/>, <https://measuringu.com/average-times/>, <https://measuringu.com/seq10/>, <https://measuringu.com/task-completion/>, <https://measuringu.com/ab-testing/>, <https://measuringu.com/first-click/>, <https://measuringu.com/first-choice/>, <https://measuringu.com/failed-sat/>
