---
name: free-tier-fit
description: Find which free plan limit a product hits first, at how many users, what happens at that moment, and what the stack then costs a month. Reads each provider's own pricing page on the day, never remembered prices. Use when choosing or reviewing hosting, a database, auth, email or storage for a side project or a small SaaS, when the user asks "will the free tier hold", "what does this cost at 1,000 users", "which limit breaks first", "cheapest stack", "free vs paid plan", "ใช้ฟรีได้กี่คน", "ค่าเซิร์ฟเวอร์เดือนละเท่าไร" or "ลิมิตไหนเต็มก่อน", or before a launch that can bring a spike. Not for LLM token bills or for the price of your own product.
license: MIT
compatibility: fit.ts needs Node.js 24.3 or later (it runs .ts files directly), or Bun. Reading pricing pages needs web access.
---

# Free tier fit

"It is free" hides three questions: free for how many users, what breaks when it stops being free, and whether the free plan allows this product at all. This skill answers them with the provider's current numbers and the product's own usage.

Prices and limits change often. Never fill in a number from memory, from a blog or from an earlier run. If you cannot open the provider's page, say which number is missing.

## 1. Measure what one user does

Work out the use of one monthly active user in a normal month. Measure before you guess:

| Metric               | Where to get it                                                                                                    |
| -------------------- | ------------------------------------------------------------------------------------------------------------------ |
| Requests             | Browser network panel for one real visit, times visits a month. Count only what reaches the metered service        |
| Data sent out        | The same visit, transferred size, without files that another host or a free asset cache serves                     |
| Rows read or written | The query plan or the database dashboard. A query without an index reads the whole table, so rows read grow faster |
| Stored data          | Database size now, divided by users now. Put seed data and logs in `fixed`                                         |
| Emails               | Sign-up, reset, receipts and notices for one user in a month                                                       |

If the product has no users yet, write the assumption next to the number and show the result at half and at double. The order of the limits often stays the same even when the counts move.

Set `peakDay` to the busiest day divided by an average day. Take it from analytics. With no data, use 3 and say so. A launch day can be far higher, so run the launch as its own case.

## 2. Read the pricing pages

For each service, open the provider's pricing page and its limits page. Write down:

- each free limit that the product uses, and whether it counts per day, per month or in total
- what happens at the limit: an error, a read-only database, a pause, a wait or an automatic charge
- whether the free plan allows this product. Some free plans forbid commercial use, and then the paid price applies from the first user
- limits that do not depend on users, such as a pause after idle days, a CPU limit for one request or a number of projects. These go in `traps`
- the first paid plan: base price, included amounts and the price above them

If the page does not say what happens at the limit, write "not stated" and tell the user. Do not guess, because this is the part that takes a product down.

If one paid plan covers several products of a provider, such as compute and a database on one account, put them in one service. Otherwise the base price counts twice.

## 3. Run it

Write `stack.json`. All amounts in `usage` are per month, except stored data, which is the amount kept.

```json
{
  "users": [100, 1000, 10000],
  "peakDay": 3,
  "usage": {
    "requests": { "perUser": 300 },
    "databaseMB": { "perUser": 0.4, "fixed": 20 }
  },
  "services": [
    {
      "name": "Example Host",
      "source": "https://host.example/pricing",
      "checked": "2026-12-23",
      "freeAllowed": true,
      "limits": [
        {
          "metric": "requests",
          "per": "day",
          "free": 100000,
          "atLimit": "error page until midnight UTC"
        },
        {
          "metric": "databaseMB",
          "per": "total",
          "free": 500,
          "atLimit": "database turns read only"
        }
      ],
      "traps": ["pauses after 7 days without traffic"],
      "paid": {
        "base": 5,
        "metrics": { "requests": { "included": 10000000, "price": 0.3, "per": 1000000 } }
      }
    }
  ]
}
```

`per` in a limit is `day`, `month` or `total`. In `paid.metrics`, `price` buys `per` units above `included`. The example uses a made-up host. Its numbers are not real prices.

```sh
node <skill-folder>/fit.ts stack.json
```

It prints the limits in the order they break with the number of users that still fit, the cost a month at each user count, the traps and the sources with their dates. When a value is wrong, it lists every problem and exits 1. It warns when a page was read more than 30 days ago.

## 4. Report

Lead with one sentence: the first limit to break, at how many users, and what users see when it does. Then give the table and the cost at the user counts that matter.

- Say which inputs were measured and which were assumed. Round the user counts. "About 800" is honest, "833" is not.
- A cheap fix can move the first limit further than a paid plan: an index, a cache, smaller responses or a queue for email. Name it before you recommend an upgrade.
- A limit that fails closed (errors, read only, no email) needs an alert at about 80% of the limit. A limit that charges needs a spending cap.
- Do not recommend a move to another provider for price alone. Name the work and the features that the move costs.
- Give the link to every page you read.

## Not covered

The cost is an estimate. It leaves out tax, credits, seats, regional prices and overage sold in blocks. It covers the first paid plan only, so a much larger product needs the provider's own calculator.

Run `node --test` in this folder after you change `fit.ts`.
