# Hosting Peering War on Cloudflare for free

> Checked against Cloudflare's docs on **2026-12-03**. Free-tier limits change; the links at the bottom are the source of truth.

## The short version

- **Today this is a static Vite app.** It has no server. Saves, the global feed, and overnight ghost raids all run in the browser. You can host it for **$0** on Cloudflare Pages or Workers Static Assets.
- **Durable Objects are only needed when you add shared state**: a real global feed, cloud saves, real players' async raids, leaderboards. They are not needed just to put the current build online.
- **Recommended if you plan to add multiplayer:** one Worker that serves the static build **and** hosts the Durable Objects. One deploy, one origin, no CORS.
- **Recommended if you just want it online today:** Cloudflare Pages. Fewest clicks, unlimited static requests.
- **The only likely real cost is a domain name** (roughly $10–15/year). `*.pages.dev` and `*.workers.dev` are free. A custom domain is optional.
- **Keep the simulation on the client.** Workers Free gives **10 ms of CPU per invocation**. This repo's own stress bench is **24.7 ms for a 602-tick raid** (37 ms normalized to a full raid), so server-side re-simulation is not a safe default on the free plan. Store and exchange replay inputs; verify later or on the $5/month plan.

---

## 1. What changes when you host it

| Today | After hosting |
|---|---|
| `npm run dev` on localhost | Static assets served by Cloudflare's edge |
| Save in `localStorage` | Still `localStorage` unless you add a Player/Base Durable Object |
| `globalFeed.ts` generates fake raids | Still fake unless you add a `World` Durable Object |
| `overnight.ts` generates ghost raids locally | Still local unless you exchange replays through DOs |
| No accounts | Anonymous player IDs, or add an auth provider |

Hosting alone does **not** add multiplayer. It changes where the files come from. The DO work is a separate step, covered in section 4.

The useful integration points are already isolated:

- `apps/client/src/globalFeed.ts` — replace/augment the simulated feed.
- `apps/client/src/ui/Home.tsx` — `<GlobalFeed>` renders it.
- `apps/client/src/progress.ts` — the saved `Profile` and `localStorage`.
- `apps/client/src/overnight.ts` — ghost raid generation.
- `apps/client/src/storage.ts` — replay/layout import/export.

Keep the simulated feed as an **offline/free-tier fallback**. If the API is down or the daily limit is hit, the game should still work.

---

## 2. Free-plan limits that matter (December 2026)

| Product | Free allowance | Notes |
|---|---|---|
| **Static assets** (Workers or Pages) | Unlimited requests, unlimited bandwidth | 20,000 files per Worker/Pages site, 25 MiB per file. This build is ~1 MB / 13 files. |
| **Workers requests** | 100,000/day, reset 00:00 UTC | Static asset requests do not count. Only requests that invoke Worker code count. |
| **Workers CPU** | 10 ms per invocation | 128 MB memory. Exceeding it returns error 1102. |
| **Durable Object requests** | 100,000/day | HTTP requests, RPC calls, WebSocket messages (20:1 billing ratio), alarms. DOs are Workers, so treat ~100k/day as the practical ceiling for all dynamic API calls, not two independent budgets. |
| **Durable Object duration** | 13,000 GB-s/day | Billed at 128 MB per object. One object active 24/7 is ~11,000 GB-s/day, so **one** always-on object fits; several do not. Hibernation makes this near zero. |
| **Durable Object storage** | 5 GB total, 1 GB per object | SQLite backend only on Free. 8 MB max row/value. |
| **Durable Object rows** | 5M reads/day, 100k writes/day | Writes are the scarce resource. `setAlarm` and deletes count as writes. |
| **KV** | 100k reads/day, **1k writes/day**, 1 GB | Do not use KV for hot game state. 1k writes/day is tiny. |
| **D1** | 5 GB, 5M reads/day, 100k writes/day | Alternative to DO SQLite, but you do not need both for M1. |
| **R2** | 10 GB, 1M Class A, 10M Class B/month | Optional, only if replays outgrow DO storage. |
| **Pages builds** | 500/month, 1 concurrent | Static requests are free and unlimited. |
| **Cron Triggers** | 5 per account | Each invocation counts as a Worker request. Prefer per-object DO alarms. |
| **Custom domain** | Free to attach; **domain registration is not free** | DNS and TLS are included. `*.workers.dev` / `*.pages.dev` are free. |

**Failure behavior:** on the Free plan, exceeding a limit fails requests (Workers returns error 1027; DO operations fail until UTC reset). It does **not** silently bill you. If you add a payment method or upgrade later, set a Workers/DO spending limit.

### Rough budget example

- 100 players × 30 API calls/day = **3,000 Worker requests** and **3,000 DO requests** — about 3% of each daily allowance.
- 100 players × 5 raids/day × ~3 writes (feed insert + unique index + prune, or feed + inbox) = **1,500 row writes/day** — about 1.5% of the write allowance.
- 100 players × 20 replays × 20 KB = **40 MB** — about 0.8% of DO storage.

The thing that breaks a free hobby deployment is usually **polling**, not gameplay. A feed polled every 5 seconds by 100 concurrent players is ~1.7M requests/day. Poll every 30–60 seconds, cache the feed, or use WebSocket hibernation for live updates.

---

## 3. Path A: ship the static site now

### A1. Workers Static Assets (recommended if you will add DOs)

This keeps the frontend and the future API on one origin, so there is no CORS and no second deployment.

**1. Install Wrangler at the repo root:**

```bash
npm i -D wrangler@latest
npx wrangler login
```

**2. Create `wrangler.jsonc` at the repo root** (static-only first):

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "peeringwar",
  "compatibility_date": "2026-12-03",
  "assets": {
    "directory": "./apps/client/dist",
    "not_found_handling": "single-page-application"
  }
}
```

`apps/client/dist` is generated by `npm run build` and is gitignored, so Cloudflare must build it. Wrangler uploads the built directory, not the source.

**3. Build and deploy:**

```bash
npm run build
npx wrangler deploy
```

The first deploy asks you to create a Worker and enable a `workers.dev` subdomain. You get a URL like:

```text
https://peeringwar.<your-subdomain>.workers.dev
```

**4. Add convenience scripts to the root `package.json`:**

```json
{
  "scripts": {
    "deploy": "npm run build && wrangler deploy",
    "dev:api": "wrangler dev"
  }
}
```

Then `npm run deploy` is the whole release.

**Why `not_found_handling: "single-page-application"`?** The app does not use path-based routing today, but this makes direct visits to unknown paths serve `index.html` instead of a 404. It costs nothing.

### A2. Cloudflare Pages (fewest clicks for static-only)

1. Push the repo to GitHub/GitLab.
2. Cloudflare dashboard → **Workers & Pages** → **Create** → **Pages** → **Connect to Git**.
3. Pick the repo and use:

| Setting | Value |
|---|---|
| Framework preset | Vite |
| Build command | `npm run build` |
| Build output directory | `apps/client/dist` |
| Root directory | `/` (leave default) |
| Environment variable | `NODE_VERSION=22` |

`npm run build` runs the workspace client build from the repo root. The monorepo workspaces install correctly from the root; do not set the root directory to `apps/client`.

4. Deploy. Pages gives you `https://<project>.pages.dev`.

Or deploy a local build directly:

```bash
npm run build
npx wrangler pages deploy apps/client/dist --project-name peeringwar
```

Pages automatically behaves like an SPA if there is no top-level `404.html`. If you add a `404.html` later, add a `_redirects` rule if you still want the app shell for unknown paths.

### A3. Choose your final origin early

`localStorage` is scoped to the origin. A save on `localhost:5173` will not appear on `peeringwar.pages.dev`, and a save on `peeringwar.pages.dev` will not appear on `game.example.com`.

If you plan to move to a custom domain, either:

- start on the final domain, or
- add a profile export/import before moving, or
- add cloud saves (section 4) before moving.

The repo already has JSON export/import for layouts and replays, but not for the whole `Profile`. A small “Export save” button is a worthwhile addition before launch.

### A4. Custom domain (optional)

1. Register/transfer a domain to Cloudflare Registrar (wholesale pricing, no markup) or point an existing domain's nameservers at Cloudflare.
2. For a Worker: dashboard → your Worker → **Settings** → **Domains & Routes** → **Add custom domain**, or add this to `wrangler.jsonc`:

```jsonc
"routes": [
  { "pattern": "game.example.com", "custom_domain": true }
]
```

3. DNS and TLS are automatic. The domain registration fee is the only recurring cost.

For Pages: **Custom domains** → **Set up a domain** in the Pages project. Same idea.

---

## 4. Path B: add Durable Objects for multiplayer

### 4.1 Architecture that stays inside the free tier

Use DOs for **coordination**, not for running the whole game.

```text
Browser (static app)
  │
  ├─ GET  /api/feed          → World DO (one instance, "global")
  ├─ POST /api/raids         → World DO (feed entry) + defender Base DO (inbox)
  ├─ GET  /api/save          → player's Base DO
  └─ PUT  /api/save          → player's Base DO
```

**`World` Durable Object** — one instance via `idFromName("global")`:

- Recent global feed (last few hundred raids).
- Leaderboard / season counters.
- Idempotency keys for submitted raids.
- Optional global write-rate limiting.

**`Base` Durable Object** — one per player via `idFromName(playerId)`:

- The player's saved layout, core level, version number.
- A capped inbox of async raids against them.
- The last N replay files.
- Last-seen timestamp.

Why this shape:

- One `World` DO serializes feed/leaderboard updates. At hobby scale it is nowhere near the 1,000 req/s soft limit.
- Per-player `Base` DOs scale horizontally; each one hibernates when idle.
- A raid writes once to the feed and once to the defender's inbox. The defender replays it locally with the deterministic sim. **No server-side simulation is needed for the basic loop.**
- Avoid one DO per raid or per request. That multiplies duration charges and storage objects for no benefit.

### 4.2 Full `wrangler.jsonc`

```jsonc
{
  "$schema": "./node_modules/wrangler/config-schema.json",
  "name": "peeringwar",
  "main": "workers/game/src/index.ts",
  "compatibility_date": "2026-12-03",
  "assets": {
    "directory": "./apps/client/dist",
    "binding": "ASSETS",
    "not_found_handling": "single-page-application",
    "run_worker_first": ["/api/*"]
  },
  "durable_objects": {
    "bindings": [
      { "name": "WORLD", "class_name": "World" },
      { "name": "BASE", "class_name": "Base" }
    ]
  },
  "exports": {
    "World": { "type": "durable-object", "storage": "sqlite" },
    "Base": { "type": "durable-object", "storage": "sqlite" }
  }
}
```

Key points:

- `run_worker_first: ["/api/*"]` makes only API paths invoke the Worker. Everything else is served as a static asset, free and unlimited.
- `exports` is the current Durable Object lifecycle config. **Do not also add `migrations`** — they are mutually exclusive.
- If your Wrangler is too old for `exports`, upgrade it. If you must use the legacy form, replace `exports` with:

```jsonc
"migrations": [
  { "tag": "v1", "new_sqlite_classes": ["World", "Base"] }
]
```

- `storage: "sqlite"` is mandatory on the Free plan. Old tutorials with `new_classes` (key-value) will fail with `free_tier_requires_sqlite`.
- Class names are effectively permanent. Renaming later uses a tombstone/rename flow; choose `World` and `Base` deliberately.

### 4.3 Minimal Worker

Create `workers/game/src/index.ts`:

```ts
// Exporting the classes is what makes the `exports` entries in wrangler.jsonc resolve.
export { Base, World } from "./world";

interface Env {
  WORLD: DurableObjectNamespace;
  BASE: DurableObjectNamespace;
  ASSETS: Fetcher;
}

const MAX_BODY = 64 * 1024;

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/api/health") {
      return Response.json({ ok: true });
    }

    if (url.pathname === "/api/feed" && request.method === "GET") {
      // Optional edge cache: saves a DO request on every poll.
      const cache = caches.default;
      const key = new Request(new URL("/api/feed", url), { method: "GET" });
      const hit = await cache.match(key);
      if (hit) return hit;

      const world = env.WORLD.get(env.WORLD.idFromName("global"));
      const upstream = await world.fetch("https://world/feed");
      const out = new Response(upstream.body, {
        status: upstream.status,
        headers: {
          "content-type": "application/json",
          "cache-control": "public, max-age=10, stale-while-revalidate=30",
        },
      });
      if (upstream.ok) ctx.waitUntil(cache.put(key, out.clone()));
      return out;
    }

    if (url.pathname === "/api/raids" && request.method === "POST") {
      const length = Number(request.headers.get("content-length") ?? 0);
      if (length > MAX_BODY) return Response.json({ error: "too large" }, { status: 413 });

      const text = await request.text();
      if (text.length > MAX_BODY) return Response.json({ error: "too large" }, { status: 413 });

      let raw: unknown;
      try {
        raw = JSON.parse(text);
      } catch {
        return Response.json({ error: "bad json" }, { status: 400 });
      }

      const raid = parseRaid(raw);
      if (!raid) return Response.json({ error: "bad raid" }, { status: 400 });

      // This minimal version writes the feed only. Add the defender's Base DO
      // inbox write once you implement Base in section 4.6.
      const world = env.WORLD.get(env.WORLD.idFromName("global"));
      const upstream = await world.fetch("https://world/raids", {
        method: "POST",
        headers: { "content-type": "application/json" },
        // Do not trust a client timestamp for ordering.
        body: JSON.stringify({ ...raid, at: Date.now() }),
      });
      return new Response(upstream.body, {
        status: upstream.status,
        headers: { "content-type": "application/json" },
      });
    }

    // Unknown API paths must return JSON, not the SPA shell.
    if (url.pathname.startsWith("/api/")) {
      return Response.json({ error: "not found" }, { status: 404 });
    }

    // With run_worker_first=["/api/*"], non-API paths never reach this line.
    return env.ASSETS.fetch(request);
  },
} satisfies ExportedHandler<Env>;

interface RaidInput {
  id: string;
  at: number;
  attacker: string;
  defender: string;
  tactic: string;
  stars: number;
  outagePct: number;
}

function parseRaid(value: unknown): RaidInput | null {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return null;
  const v = value as Record<string, unknown>;

  const str = (x: unknown, max: number) =>
    typeof x === "string" && x.length > 0 && x.length <= max ? x : null;
  const int = (x: unknown, min: number, max: number) =>
    typeof x === "number" && Number.isInteger(x) && x >= min && x <= max ? x : null;

  const id = str(v.id, 64);
  const at = int(v.at, 0, Number.MAX_SAFE_INTEGER);
  const attacker = str(v.attacker, 64);
  const defender = str(v.defender, 64);
  const tactic = str(v.tactic, 64);
  const stars = int(v.stars, 0, 3);
  const outagePct = int(v.outagePct, 0, 100);

  if (!id || at === null || !attacker || !defender || !tactic || stars === null || outagePct === null) {
    return null;
  }
  return { id, at, attacker, defender, tactic, stars, outagePct };
}
```

`wrangler deploy` bundles TypeScript without needing a separate typecheck. If you want editor/CI typechecking for the Worker, install the runtime types and add `workers/game/tsconfig.json`:

```bash
npm i -D @cloudflare/workers-types
```

```json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "types": ["@cloudflare/workers-types"],
    "lib": ["ES2022"]
  },
  "include": ["src"]
}
```

Then run `npx tsc -p workers/game`. Optionally add `"typecheck:worker": "tsc -p workers/game"` to the root scripts.

Add Wrangler's local state and secrets to `.gitignore`:

```gitignore
.wrangler/
.dev.vars
```

Use `npx wrangler secret put TURNSTILE_SECRET` for production secrets, and a local `.dev.vars` file for `wrangler dev`. Never commit either.

### 4.4 Minimal `World` Durable Object

Create `workers/game/src/world.ts`:

```ts
import { DurableObject } from "cloudflare:workers";

type RaidRow = {
  id: number;
  at: number;
  attacker: string;
  defender: string;
  tactic: string;
  stars: number;
  outagePct: number;
};

interface RaidInput {
  id: string;
  at: number;
  attacker: string;
  defender: string;
  tactic: string;
  stars: number;
  outagePct: number;
}

export class World extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS feed (
          id INTEGER PRIMARY KEY AUTOINCREMENT,
          raid_id TEXT NOT NULL UNIQUE,
          at INTEGER NOT NULL,
          attacker TEXT NOT NULL,
          defender TEXT NOT NULL,
          tactic TEXT NOT NULL,
          stars INTEGER NOT NULL,
          outage_pct INTEGER NOT NULL
        );
      `);
    });
  }

  async fetch(request: Request): Promise<Response> {
    const url = new URL(request.url);

    if (request.method === "GET" && url.pathname === "/feed") {
      const rows = this.ctx.storage.sql
        .exec<RaidRow>(
          `SELECT id, at, attacker, defender, tactic, stars, outage_pct AS outagePct
             FROM feed
            ORDER BY id DESC
            LIMIT 20`,
        )
        .toArray();
      return Response.json({ feed: rows });
    }

    if (request.method === "POST" && url.pathname === "/raids") {
      const raid = (await request.json()) as RaidInput;

      // Idempotent: a retried mobile request does not create a duplicate row.
      this.ctx.storage.sql.exec(
        `INSERT OR IGNORE INTO feed
           (raid_id, at, attacker, defender, tactic, stars, outage_pct)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        raid.id,
        raid.at,
        raid.attacker,
        raid.defender,
        raid.tactic,
        raid.stars,
        raid.outagePct,
      );

      this.prune();
      return Response.json({ ok: true }, { status: 201 });
    }

    return new Response("not found", { status: 404 });
  }

  private prune() {
    // Keep the feed bounded without a COUNT(*) scan on every insert.
    // Once the feed is full this deletes roughly one old row per new raid.
    // The unique raid_id index also adds a write, so budget ~3 row writes per raid.
    this.ctx.storage.sql.exec(
      `DELETE FROM feed
        WHERE id <= (SELECT COALESCE(MAX(id), 0) - 500 FROM feed)`,
    );
  }
}

// Base is intentionally only an outline here. See 4.6 for its shape.
export class Base extends DurableObject {
  constructor(ctx: DurableObjectState, env: unknown) {
    super(ctx, env);
    ctx.blockConcurrencyWhile(async () => {
      this.ctx.storage.sql.exec(`
        CREATE TABLE IF NOT EXISTS save (
          id INTEGER PRIMARY KEY CHECK (id = 1),
          version INTEGER NOT NULL,
          layout_json TEXT NOT NULL,
          core INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
      `);
    });
  }
}
```

The `Base` class above only creates its table so the binding deploys. Fill it in when you add cloud saves.

### 4.5 Client API helper

Create `apps/client/src/net.ts`:

```ts
export interface ApiFeedEntry {
  id: number;
  at: number;
  attacker: string;
  defender: string;
  tactic: string;
  stars: number;
  outagePct: number;
}

export interface RaidSubmission {
  id: string; // idempotency key: crypto.randomUUID()
  at: number;
  attacker: string;
  defender: string;
  tactic: string;
  stars: number;
  outagePct: number;
}

const API_BASE = import.meta.env.VITE_API_BASE ?? "";

export async function fetchFeed(): Promise<ApiFeedEntry[]> {
  const res = await fetch(`${API_BASE}/api/feed`, {
    headers: { accept: "application/json" },
  });
  if (!res.ok) throw new Error(`feed ${res.status}`);
  const data = (await res.json()) as { feed?: ApiFeedEntry[] };
  return Array.isArray(data.feed) ? data.feed : [];
}

export async function submitRaid(raid: RaidSubmission): Promise<void> {
  const res = await fetch(`${API_BASE}/api/raids`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(raid),
  });
  if (!res.ok) throw new Error(`raid ${res.status}`);
}
```

In `apps/client/src/ui/Home.tsx`, replace the direct `globalFeed(now, 7)` call with a fetched feed and keep the simulated one as fallback:

```tsx
const [remoteFeed, setRemoteFeed] = useState<ApiFeedEntry[] | null>(null);

useEffect(() => {
  let alive = true;

  const load = async () => {
    try {
      const next = await fetchFeed();
      if (alive) setRemoteFeed(next);
    } catch {
      // Keep the simulated feed. The game stays playable at the free-tier limit.
    }
  };

  load();
  const timer = setInterval(load, 30_000);
  return () => {
    alive = false;
    clearInterval(timer);
  };
}, []);

const feed = remoteFeed ?? globalFeed(now, 7);
```

Do not poll every second. The clock can tick every second, but the network poll should be 30–60 seconds or driven by a WebSocket.

`raidsLastHour()` and the “Simulated” badge in `GlobalFeed` still describe the generated feed. When remote entries are present, hide the badge and either keep the headline as flavor or add a server-side stat.

### 4.6 `Base` DO: cloud saves and async raids

Key each object by a stable anonymous ID:

```ts
const playerId = localStorage.getItem("pw.playerId") ?? crypto.randomUUID();
localStorage.setItem("pw.playerId", playerId);

const base = env.BASE.get(env.BASE.idFromName(playerId));
```

Store:

```sql
CREATE TABLE IF NOT EXISTS save (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  version INTEGER NOT NULL,
  layout_json TEXT NOT NULL,
  core INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS inbox (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  raid_id TEXT NOT NULL UNIQUE,
  attacker TEXT NOT NULL,
  replay_json TEXT NOT NULL,
  created_at INTEGER NOT NULL,
  seen INTEGER NOT NULL DEFAULT 0
);
```

Rules that keep it cheap and correct:

- **Version the save.** `PUT /api/save` with a version; reject `version <= current` with `409`. Last-write-wins is a recipe for losing a session on a second device.
- **Use an idempotency key** (`raid_id`) on every write. `INSERT OR IGNORE` makes retries free.
- **Cap the inbox** at 20 rows per player and delete the oldest in a `setAlarm` or when a new one arrives. Deletes count as writes.
- **Cap replay size** at, say, 64 KB. DO rows max out at 8 MB, but small replays keep reads and storage cheap.
- **Do not store the whole replay in the global feed.** Feed rows hold the summary; the replay lives in the defender's `Base` DO.
- **Do not write on every poll.** GETs should read; only real player actions write.
- **Prune the feed** to a few hundred rows. The `World.prune()` above does this in batches of 100.

### 4.7 Identity and anti-cheat without a paid plan

Anonymous IDs are enough for M1:

- Generate `playerId` and a random `playerToken` in the browser.
- Send `Authorization: Bearer <token>` on writes.
- On first write, the `Base` DO stores `sha256(token)` and rejects mismatches.
- This prevents trivial impersonation; it is not account recovery. If the user clears storage, the base is gone.

For public writes:

- Add **Cloudflare Turnstile** (free) to onboarding or to the first raid submission, and verify the token server-side with `TURNSTILE_SECRET`.
- Validate every payload shape and cap lengths. The `parseRaid` above is deliberately boring.
- Rate-limit writes. A token bucket in the `World`/`Base` DO is free. Cloudflare WAF rate-limiting rules may require a paid plan, so check before relying on them.
- Treat display names as untrusted text. Cap them, escape them (React does this by default), and add report/block if the game becomes public.
- Use **server time** for feed ordering. Treat a client-supplied `at` as display data or overwrite it with `Date.now()`.
- Namespace idempotency keys by player (`${playerId}:${uuid}`) so one player cannot suppress another player's raid by guessing an ID.
- If you add a leaderboard, remember that the client is authoritative unless you re-simulate. Verify top entries manually, or move verification to the $5/month plan and run the sim server-side.

Do **not** run `runToEnd()` on every submission on the Free plan without measuring. The sim is fast, but 10 ms includes JSON parsing, validation, and runtime overhead. The repo's stress bench is already above 10 ms.

### 4.8 Local development

Run the API Worker and the Vite dev server in two terminals:

```bash
npx wrangler dev        # http://127.0.0.1:8787, serves apps/client/dist + /api
npm run dev             # http://localhost:5173, Vite HMR
```

Add a proxy to `apps/client/vite.config.ts` so the browser's `/api` calls reach Wrangler:

```ts
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": "http://127.0.0.1:8787",
    },
  },
});
```

`wrangler dev` serves the built `dist`, so run `npm run build` once after changing client code, or just let Vite serve the UI while Wrangler handles `/api`.

### 4.9 If you use Pages + a separate API Worker

This works, but you need CORS and two deployments.

- Pages project: frontend only, as in A2.
- Worker project: remove the `assets` block from `wrangler.jsonc`, keep `main`, `durable_objects`, and `exports`.
- Set `VITE_API_BASE=https://peeringwar-api.<subdomain>.workers.dev` in the Pages environment and redeploy.
- Add an allowlist in the Worker:

```ts
const ALLOWED = new Set([
  "https://peeringwar.pages.dev",
  "https://game.example.com",
  "http://localhost:5173",
]);

function cors(request: Request): HeadersInit {
  const origin = request.headers.get("Origin");
  return origin && ALLOWED.has(origin)
    ? {
        "access-control-allow-origin": origin,
        "access-control-allow-methods": "GET,POST,PUT,OPTIONS",
        "access-control-allow-headers": "content-type,authorization",
        vary: "Origin",
      }
    : {};
}
```

Handle `OPTIONS` with `204`, and merge the CORS headers into every response. Do not use `*` if you later add cookies.

**Pages Functions can bind Durable Objects**, but the Pages config/routing is easier to get wrong than Workers Static Assets. Use Pages Functions only if you specifically need Pages' preview deployments and Functions model. For a new M1 backend, the single Worker is less maintenance.

---

## 5. Free-tier guardrails

This setup is low-maintenance because there is no VM, container, or database server to patch. Cloudflare runs the edge and upgrades the Workers runtime; you deploy code and watch quotas. The recurring work is mostly pruning data and keeping an eye on dynamic requests.

1. **Cache the public feed.** A 10-second cache in the Worker saves one DO request per poll. A Cloudflare Cache Rule can skip the Worker too, but check plan availability.
2. **Poll slowly.** 30–60 seconds, or WebSocket hibernation for live updates. Do not use `setInterval` inside a DO; use `setAlarm` for scheduled work.
3. **Hibernate.** Use the WebSocket Hibernation API if you add live sockets. Do not keep a DO awake with a loop.
4. **Batch.** Return feed + leaderboard + season info in one response instead of three calls.
5. **Write rarely.** GETs should not write. Use `INSERT OR IGNORE` and idempotency keys.
6. **Prune.** Cap the feed, inbox, and replay count. Deletes are writes, but a periodic batch delete is cheaper than unbounded storage.
7. **Fall back.** If `/api/feed` fails, use `globalFeed()`; if cloud save fails, keep the local save. The game should never be unplayable because a free limit reset.
8. **Cap payloads.** Reject bodies over 64 KB at the Worker. The platform allows up to 100 MB, but you do not want that.
9. **No card on the free plan.** Cloudflare will not bill a free account into overage; requests fail at the limit. If you add a card, set a Workers/DO spending limit.
10. **Watch the dashboard.** Workers & Pages → Metrics, and Durable Objects metrics. `npx wrangler tail` for live logs. Free logs have their own allowance; avoid logging personal data.

### What to do when you outgrow free

The $5/month Workers Paid plan is still very cheap and removes the 10 ms CPU ceiling (up to 5 minutes) and the daily request cap (10M requests/month included). Move to it when:

- you want server-authoritative simulation,
- you exceed 100k Worker/DO requests/day,
- you need more than 5 GB of DO storage,
- or you run several always-on Durable Objects.

You do not need to move for static traffic; static asset requests are free and unlimited on both plans.

---

## 6. CI/CD

### Option 1: GitHub Actions (works for public repos on the free tier)

Add `.github/workflows/deploy.yml`:

```yaml
name: deploy

on:
  push:
    branches: [main]

permissions:
  contents: read

jobs:
  deploy:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - run: npm ci
      - run: npm test
      - run: npm run build

      - uses: cloudflare/wrangler-action@v3
        with:
          apiToken: ${{ secrets.CLOUDFLARE_API_TOKEN }}
          accountId: ${{ secrets.CLOUDFLARE_ACCOUNT_ID }}
```

Create the API token in the Cloudflare dashboard with the **Edit Cloudflare Workers** template (add Durable Objects permissions if the template does not include them). Add `CLOUDFLARE_API_TOKEN` and `CLOUDFLARE_ACCOUNT_ID` as repository secrets.

### Option 2: Workers Builds / Pages Git integration

- **Pages:** connect the repo once; every push builds with the settings from A2. 500 builds/month free.
- **Workers Builds:** Worker → **Settings** → **Builds** → connect Git. Build command `npm ci && npm run build`, deploy command `npx wrangler deploy`, root `/`. Keep `wrangler` in `devDependencies`.

Either is fine. GitHub Actions gives you tests before deploy; Cloudflare's integration is fewer moving parts.

---

## 7. Launch checklist

- [ ] `npm test` and `npm run build` pass locally.
- [ ] `npx wrangler deploy` succeeds and `https://…/api/health` returns `{"ok":true}`.
- [ ] The game loads from the deployed URL, not just localhost.
- [ ] `wrangler.jsonc` uses `storage: "sqlite"` (Free plan requirement) and does not mix `exports` with `migrations`.
- [ ] `/api/*` is in `run_worker_first`; asset requests do not invoke the Worker.
- [ ] Feed is cached and polled at 30–60 seconds, with a simulated fallback.
- [ ] Writes are idempotent and capped; replay size is capped.
- [ ] `World` feed is pruned; `Base` inbox and replays are capped.
- [ ] Final origin chosen; localStorage migration/export considered.
- [ ] Custom domain attached (optional); TLS active.
- [ ] Turnstile on public writes (if the game is public).
- [ ] Dashboard metrics checked after a day; no unexpected DO duration or writes.
- [ ] A backup/export path exists for saves (JSON at minimum).

---

## 8. Sources

- Workers pricing and free limits: <https://developers.cloudflare.com/workers/platform/pricing/>
- Workers limits (10 ms CPU, 100k requests/day): <https://developers.cloudflare.com/workers/platform/limits/>
- Workers Static Assets billing: <https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/>
- Workers Static Assets configuration (`run_worker_first`, SPA): <https://developers.cloudflare.com/workers/static-assets/binding/>
- Durable Objects pricing: <https://developers.cloudflare.com/durable-objects/platform/pricing/>
- Durable Objects limits: <https://developers.cloudflare.com/durable-objects/platform/limits/>
- Durable Object class `exports`: <https://developers.cloudflare.com/durable-objects/reference/durable-objects-migrations/>
- Pages limits: <https://developers.cloudflare.com/pages/platform/limits/>
- Pages SPA routing: <https://developers.cloudflare.com/pages/configuration/serving-pages/#single-page-application-spa-rendering>
