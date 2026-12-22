---
name: llm-endpoint-hardening
description: Protect a public AI demo, chatbot or playground. Nobody steals the API key or uses the backend as a free general-purpose LLM. The worst-case bill gets a fixed cap. Covers the threat model and server-side prompt rules. Covers bot checks (Cloudflare Turnstile, Vercel BotID), rate limits and daily budgets. Covers provider spend caps (OpenAI, Anthropic, OpenRouter, Cloudflare AI Gateway). Covers safe SSE streaming, logging and a pre-launch checklist. Use it to build or review a public AI demo, an LLM proxy or an AI endpoint. Also use it when the user says "protect API key", "hide API key", "rate limit LLM", "denial of wallet", "LLMjacking", "abuse", "free LLM proxy", "spend limit", "กัน key รั่ว", "กันคนเอา API ไปใช้ฟรี" or "จำกัดค่าใช้จ่าย AI".
license: MIT
---

# LLM endpoint hardening

A public AI demo is a free LLM for anyone who can call it. People want two things from it: the key, or free tokens through your endpoint. Some resell that access through reverse proxies. This is called LLMjacking. Sysdig calculated a worst case of more than $46,000 a day for one victim.

100% protection is not possible. A real browser can pass every bot check, and a person can type by hand. The goal has two parts:

1. Make abuse cost more than it gives. The endpoint does one narrow job only, so it is useless as a general LLM.
2. Put a hard cap on money. When abuse gets through, the worst case is a number you chose in advance.

## Threat model

| Attacker wants                                   | Control                                                                                   |
| ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| The API key                                      | Key only on the server, never in the bundle, a header to the browser, or a log line       |
| Free general LLM (own system prompt, own model)  | Server builds the prompt and picks the model. The client sends only user text             |
| An expensive model                               | Model allowlist on the server. Cheap model by default. Provider-side model restriction    |
| Long outputs, large context                      | `max_tokens` cap, input length cap, turn cap per session                                  |
| Scripted volume from one place                   | Bot check on every request, rate limit per IP and per session                             |
| Volume from many IPs (residential proxies)       | Global daily budget, provider spend cap, login for higher limits                          |
| Resell your endpoint as an OpenAI-compatible API | Own small request and stream format, not a pass-through of the provider API               |
| Your price list and model catalog                | No public model list endpoint. The client never sees model ids or prices                  |
| Tool or agent abuse (network calls, file access) | Tools defined on the server only, sandboxed, no outbound network unless the demo needs it |
| Extract the system prompt                        | Assume it leaks. No secrets, no auth rules in it (OWASP LLM08:2026)                       |
| Hide from you                                    | Log per request with session, IP and tokens. Alert on spend and on 429 spikes             |

## Server-side rules

The browser is untrusted. Everything it sends is a suggestion at best.

1. The client sends only the user message (and a session id or history of plain user and assistant text). Nothing else.
2. The server adds the system prompt. Reject any `system` or `developer` role from the client.
3. The server picks the model from a fixed allowlist. Never read a model id from the body, a header or a query param. If the demo offers a choice, the client sends a short label (`"fast"`, `"smart"`) and the server maps it.
4. The server defines tools. Never forward a client tool list, `tool_choice`, `response_format`, `logit_bias`, `logprobs`, `n` or `temperature` outside a fixed range.
5. Set `max_tokens` on every call. On OpenAI the field is `max_completion_tokens`, and it also counts reasoning tokens. Pick the smallest value that fits the demo.
6. Cap input. Characters per message, number of turns per session, total characters of history. Reject with 400 or 413 before any provider call.
7. Do not trust client history. A client can fake assistant turns to steer the model. For a strict turn cap or strict history, keep the history on the server (a Durable Object, KV or a database keyed by session).
8. Reply in your own format. Stream only text deltas, not the raw provider event stream. This breaks drop-in OpenAI-compatible clients and stops leaking model ids and usage data.
9. No public model or price endpoint. If the UI needs a list, serve labels only.
10. Check `Origin` against your own site. Scripts can fake it, but it stops other websites from using your endpoint from their visitors' browsers.
11. Treat model output as untrusted (OWASP LLM10:2026). Render as text or sanitized markdown. Never run it.

## Layers, in order

Run the cheap checks first. Each layer rejects before the next one costs money.

### 1. Bot check on every request

Use Cloudflare Turnstile or Vercel BotID. The widget alone does nothing. Cloudflare says "The client-side widget alone does not protect your forms." The server must check the token.

- Turnstile: `POST https://challenges.cloudflare.com/turnstile/v0/siteverify` with `secret`, `response` (the token) and `remoteip`. Check `success`, then check `hostname` and `action` match. A token is valid for 300 seconds and works once. Call `turnstile.reset()` in the browser after each message to get a new token.
- Turnstile single-use detection is eventually consistent. Two requests a few seconds apart can both pass with one token. The rate limits below cover that gap.
- BotID (on Vercel): call `checkBotId()` in the route handler. If `isBot` is true, return 403. List the route in the `protect` array of `initBotId()` on the client too. Without that, `checkBotId()` reports every real user as a bot. Basic mode is free. Deep Analysis (Kasada) costs $1 per 1,000 calls on Pro.
- Do not cache a pass forever. If you trade a pass for a session cookie, sign it, bind it to the session id and expire it in minutes.

### 2. Rate limits per IP, per session, per user

- Cloudflare Workers rate limiting binding: `env.LIMITER.limit({ key })` returns `{ success }`. Period is 10 or 60 seconds only. Counts are per Cloudflare location and approximate. Use it to stop bursts, not to count money.
- Use one binding per key type. IP catches one machine. Session catches one tab with a rotating IP. User id (after login) catches one account.
- Use `delta` to charge expensive calls more, for example by input size.
- Cloudflare AI Gateway also has a gateway-wide request rate limit (fixed or sliding window). It is one limit for all traffic, so it works as a global ceiling, not per user.

### 3. Global daily budget

A cap for the whole system, in requests or in tokens per day. This is the layer that stops a distributed attack.

- Strict count: a Durable Object counter (Cloudflare recommends this for exact global limits) or a database row. Read `usage` from each response and add the tokens.
- Cloudflare AI Gateway Policies: dollar budgets per gateway, per hour, day, week or month in UTC, up to 100 policies. They replace the older spend limits (Settings, Limits, Spend). Split by a metadata key (send `cf-aig-metadata: {"session":"..."}` from the server) for a per-session or per-user budget. When a budget is used up, the gateway returns 429.
- Policies have three gaps. Once one policy is on, a request that matches none gets 403, so add one that covers all demo traffic. If the gateway cannot read the current spend, it lets the request through. Models without known pricing do not count. The provider cap below covers the last two.
- When the budget runs out, show a friendly "demo is full for today" page. Do not fall back to a bigger model.

### 4. Provider-side spend cap

The last line. If your code has a bug or the key leaks, this cap still holds.

- One dedicated key for the demo, in its own project or workspace. Never reuse your main key.
- OpenAI: per project, set "Monthly spend limit" and turn on "Enforce a hard limit". Without that toggle the limit only alerts. Use "Model usage" to allow only the demo model. If your account shows a spend limit per key, set that too.
- Anthropic: put the key in its own workspace and set a workspace monthly spend limit and rate limits. Organization limits always apply on top.
- OpenRouter: create the key with `limit` (USD) and `limit_reset` (`daily`, `weekly` or `monthly`). If you use your own provider keys, set `include_byok_in_limit` to `true`.
- Turn off auto-reload of prepaid credit, or set a low reload ceiling. Prepaid balance is a hard cap too.
- Every provider says enforcement lags. Spend slightly over the cap is normal. Pick a cap you can lose.

### 5. Cheap model by default

Use the smallest model that makes the demo look good. Abuse then gives little value and costs you little. Turn on AI Gateway caching for fixed example prompts (exact-match cache, off by default).

### 6. Login for higher limits

Anonymous users get the lowest limits. GitHub or Discord login gives a higher per-user limit, keyed by user id, not IP. Ban by user id. A logged-in abuser is easy to cut off.

## Streaming over SSE

- Send `Content-Type: text/event-stream`, `Cache-Control: no-store` and `X-Accel-Buffering: no`. No CDN or browser cache for a reply.
- Use `fetch()` with POST and read `response.body`. `EventSource` only does GET with no body and no custom headers, so the Turnstile token ends up in the URL and in logs.
- Re-encode the stream. Parse the provider events on the server and send only `data: {"t":"..."}` lines and one final done event.
- If the client disconnects, stop the upstream call. Pass the request abort signal to the provider fetch.
- Set a wall-clock timeout on the whole stream.
- Do not send provider error bodies to the client. Log them, return a short generic error.

## Logging and alerting

Log one line per request:

```json
{
  "ts": "...",
  "session": "...",
  "ipHash": "...",
  "user": null,
  "model": "...",
  "inTokens": 0,
  "outTokens": 0,
  "status": 200,
  "reject": null,
  "ms": 0
}
```

- `reject` names the layer that stopped it: `origin`, `bot`, `rate_ip`, `rate_session`, `budget`, `input`.
- Hash IPs. Do not log full prompts by default. If you log prompt samples for abuse review, set a short retention and say so in the privacy note.
- Never log the API key, the Turnstile secret or full request headers.
- Alerts:
  - Daily spend passes 50% and 80% of the budget (provider email alerts plus your own counter).
  - 429 or bot rejections jump far above the normal rate.
  - One session or user id takes more than a fixed share of the day's tokens.
  - Requests with `system`, `tools` or `model` fields from the client. Your UI never sends them, so any hit is a probe.
- Keep a kill switch: one env var or KV flag that turns the endpoint off without a deploy.

## Pre-launch checklist

- [ ] `grep` the built client bundle for the key prefix (`sk-`, `sk-ant-`, `sk-or-`). Zero hits.
- [ ] Network tab shows no model id, system prompt, tool list or price in any request or response.
- [ ] A request with a changed `model`, a `system` message or a `tools` array is rejected or ignored.
- [ ] A request with no Turnstile token, an old token or a reused token gets 403.
- [ ] A message over the length cap and a session over the turn cap get rejected before any provider call.
- [ ] Bursts from one IP and one session get 429.
- [ ] Global daily budget is set and its "demo is full" page works.
- [ ] Provider hard spend cap is on, for a dedicated key in its own project or workspace. Auto-reload is off or capped.
- [ ] Provider model allowlist allows only the demo model.
- [ ] `max_tokens` (`max_completion_tokens` on OpenAI) is set on every call.
- [ ] Stream is re-encoded and `no-store`. If the tab closes, the stream stops.
- [ ] Logs and spend alerts reach a channel you read. Kill switch tested.
- [ ] No public endpoint lists models or prices.
- [ ] Ask "what does a person get from this endpoint outside my demo?" The answer is "almost nothing".

## Reference implementation

`references/worker.md` holds a Cloudflare Worker in TypeScript. It checks `Origin` and the Turnstile token. It applies rate limits per IP and per session, and input caps. The server sets the prompt, the model and `max_tokens`. The call goes through AI Gateway with session metadata. The reply is a re-encoded SSE stream. It needs `@cloudflare/workers-types`, so it lives as a code block, not a `.ts` file.

## Sources

- OWASP Top 10 for LLM Applications 2026 (LLM06 Unbounded Consumption, LLM08 Hidden Context Exposure, LLM10 Improper Output Handling): <https://github.com/GenAI-Security-Project/GenAI-LLM-Top10/tree/main/2026/final>
- Turnstile server-side validation: <https://developers.cloudflare.com/turnstile/get-started/server-side-validation/>
- Workers rate limiting binding: <https://developers.cloudflare.com/workers/runtime-apis/bindings/rate-limit/>
- AI Gateway rate limiting: <https://developers.cloudflare.com/ai-gateway/features/rate-limiting/>
- AI Gateway Policies: <https://developers.cloudflare.com/ai-gateway/features/policies/>
- AI Gateway authentication: <https://developers.cloudflare.com/ai-gateway/configuration/authentication/>
- AI Gateway caching: <https://developers.cloudflare.com/ai-gateway/features/caching/>
- AI Gateway custom metadata: <https://developers.cloudflare.com/ai-gateway/observability/custom-metadata/>
- Vercel BotID: <https://vercel.com/docs/botid/get-started>
- OpenAI project limits: <https://help.openai.com/en/articles/9186755-managing-projects-in-the-api-platform>
- Anthropic workspaces and spend limits: <https://platform.claude.com/docs/en/manage-claude/workspaces>
- OpenRouter key limits: <https://openrouter.ai/docs/api-reference/api-keys/create-api-key>
- LLMjacking (Sysdig): <https://sysdig.com/blog/llmjacking-stolen-cloud-credentials-used-in-new-ai-attack/>
- Server-sent events (MDN): <https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events>
