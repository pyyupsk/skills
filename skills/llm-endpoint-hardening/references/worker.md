# Reference Worker

A minimal Cloudflare Worker for a public chat demo. It runs every layer from `SKILL.md` in order. The provider is any OpenAI-compatible chat API behind Cloudflare AI Gateway.

The code needs `@cloudflare/workers-types` (or `wrangler types`). Copy it into a Worker project. It is not a `.ts` file in this skill because this repo has no Workers types.

## Config

`wrangler.jsonc`:

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "demo-chat",
  "main": "src/index.ts",
  "compatibility_date": "2026-12-01",
  "vars": {
    "ALLOWED_ORIGIN": "https://demo.example.com",
    "GATEWAY_URL": "https://gateway.ai.cloudflare.com/v1/<account_id>/<gateway>/openai",
  },
  "ratelimits": [
    { "name": "PER_IP", "namespace_id": "1001", "simple": { "limit": 10, "period": 60 } },
    { "name": "PER_SESSION", "namespace_id": "1002", "simple": { "limit": 6, "period": 60 } },
  ],
}
```

Secrets: run `wrangler secret put` for `TURNSTILE_SECRET`, `PROVIDER_KEY` and `GATEWAY_TOKEN`. `GATEWAY_TOKEN` is a Cloudflare API token for the gateway, because new AI Gateways require authentication. For `PROVIDER_KEY`, use a dedicated key with a hard spend cap at the provider.

Set the global budget with AI Gateway Policies: one daily cap for the whole gateway, and one daily cap keyed by `session:{metadata.session}`. Add both. A request that matches no policy gets 403.

## Worker

```ts
interface Env {
  ALLOWED_ORIGIN: string;
  GATEWAY_URL: string;
  TURNSTILE_SECRET: string;
  PROVIDER_KEY: string;
  GATEWAY_TOKEN: string;
  PER_IP: RateLimit;
  PER_SESSION: RateLimit;
}

type Turn = { role: 'user' | 'assistant'; content: string };

// Server-owned. The client never sees or sends these.
const SYSTEM_PROMPT = "You answer questions about Acme's product only. Keep replies short.";
const MODELS = { fast: 'gpt-6-luna' } as const;
const MAX_TOKENS = 400;
const MAX_USER_CHARS = 1_000;
const MAX_TURNS = 10;
const MAX_HISTORY_CHARS = 8_000;
const STREAM_TIMEOUT_MS = 30_000;

const json = (status: number, error: string) => Response.json({ error }, { status });

async function verifyTurnstile(token: string, ip: string, env: Env): Promise<boolean> {
  const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
    method: 'POST',
    body: new URLSearchParams({ secret: env.TURNSTILE_SECRET, response: token, remoteip: ip }),
  });
  const out = await res.json<{ success: boolean; hostname?: string; action?: string }>();
  return (
    out.success && out.hostname === new URL(env.ALLOWED_ORIGIN).hostname && out.action === 'chat'
  );
}

// Returns clean history or null. Rejects system roles, extra fields and oversize input.
function parseTurns(body: unknown): Turn[] | null {
  if (typeof body !== 'object' || body === null) return null;
  const messages = (body as { messages?: unknown }).messages;
  if (!Array.isArray(messages) || messages.length === 0 || messages.length > MAX_TURNS * 2) {
    return null;
  }
  const turns: Turn[] = [];
  let total = 0;
  for (const m of messages) {
    const { role, content } = (m ?? {}) as { role?: unknown; content?: unknown };
    if (role !== 'user' && role !== 'assistant') return null;
    if (typeof content !== 'string') return null;
    if (role === 'user' && content.length > MAX_USER_CHARS) return null;
    total += content.length;
    turns.push({ role, content });
  }
  if (total > MAX_HISTORY_CHARS || turns.at(-1)?.role !== 'user') return null;
  return turns;
}

// Provider SSE in, own minimal SSE out: data: {"t":"..."} and a final done event.
function reencode(upstream: ReadableStream<Uint8Array>): ReadableStream<Uint8Array> {
  const decoder = new TextDecoder();
  const encoder = new TextEncoder();
  let buffer = '';
  return upstream.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';
        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const data = line.slice(6).trim();
          if (data === '[DONE]') continue;
          try {
            const t = JSON.parse(data)?.choices?.[0]?.delta?.content;
            if (typeof t === 'string' && t) {
              controller.enqueue(encoder.encode(`data: ${JSON.stringify({ t })}\n\n`));
            }
          } catch {
            // Partial or non-JSON line. Skip it.
          }
        }
      },
      flush(controller) {
        controller.enqueue(encoder.encode('event: done\ndata: {}\n\n'));
      },
    }),
  );
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (request.method !== 'POST' || url.pathname !== '/api/chat') return json(404, 'not_found');

    // 1. Origin. Cheap, stops other sites, not scripts.
    if (request.headers.get('Origin') !== env.ALLOWED_ORIGIN) return json(403, 'origin');

    const ip = request.headers.get('CF-Connecting-IP') ?? 'unknown';
    const body = await request.json().catch(() => null);
    const { sessionId, turnstileToken } = (body ?? {}) as {
      sessionId?: unknown;
      turnstileToken?: unknown;
    };
    if (typeof sessionId !== 'string' || !/^[\w-]{16,64}$/.test(sessionId)) {
      return json(400, 'session');
    }
    if (typeof turnstileToken !== 'string') return json(403, 'bot');

    // 2. Rate limits before siteverify, so a flood does not cost subrequests.
    if (!(await env.PER_IP.limit({ key: ip })).success) return json(429, 'rate_ip');
    if (!(await env.PER_SESSION.limit({ key: sessionId })).success) {
      return json(429, 'rate_session');
    }

    // 3. Bot check on every request. Tokens are single use.
    if (!(await verifyTurnstile(turnstileToken, ip, env))) return json(403, 'bot');

    // 4. Input caps. Only user and assistant text passes.
    const turns = parseTurns(body);
    if (!turns) return json(400, 'input');

    // 5. Server builds the whole request. Nothing else from the client is forwarded.
    const upstream = await fetch(`${env.GATEWAY_URL}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.PROVIDER_KEY}`,
        'Content-Type': 'application/json',
        'cf-aig-authorization': `Bearer ${env.GATEWAY_TOKEN}`,
        'cf-aig-metadata': JSON.stringify({ session: sessionId }),
      },
      body: JSON.stringify({
        model: MODELS.fast,
        max_completion_tokens: MAX_TOKENS,
        reasoning_effort: 'none',
        stream: true,
        messages: [{ role: 'system', content: SYSTEM_PROMPT }, ...turns],
      }),
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(STREAM_TIMEOUT_MS)]),
    });

    if (upstream.status === 429) return json(503, 'budget');
    if (!upstream.ok || !upstream.body) {
      console.error(
        JSON.stringify({ session: sessionId, status: upstream.status, err: await upstream.text() }),
      );
      return json(502, 'upstream');
    }

    console.log(JSON.stringify({ ts: Date.now(), session: sessionId, model: MODELS.fast }));

    return new Response(reencode(upstream.body), {
      headers: {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Accel-Buffering': 'no',
      },
    });
  },
} satisfies ExportedHandler<Env>;
```

## Notes

- The `429` from AI Gateway means a policy budget or the gateway rate limit hit. The Worker turns it into `503 budget` so the UI shows "demo is full".
- Rate limits run before siteverify. A flood then costs one cheap counter check, not one outbound call per request.
- If the tab closes or the timeout fires, `AbortSignal.any` stops the provider call. `request.signal` fires on disconnect from compatibility date 2026-11-17. For an older date, add the `enable_request_signal` flag.
- `max_completion_tokens` counts reasoning tokens too. `reasoning_effort: 'none'` leaves all 400 for the reply. If you turn reasoning on, raise the cap. Another provider may want `max_tokens` and no `reasoning_effort`.
- Token counts are not logged here, because streamed replies put `usage` in the last chunk only with `stream_options: { include_usage: true }`. If you need tokens per session, add that option and read the last chunk in `reencode`. AI Gateway analytics also shows cost per metadata value.
- For a strict turn cap, store history in a Durable Object keyed by `sessionId`. Then the client sends only the new message.
- Browser side: render the Turnstile widget with `action: "chat"`, send the token with each message, then call `turnstile.reset()`. Read the stream with `fetch()` and `response.body.getReader()`, not `EventSource`.
