# Block Site Extension: Build Plan (v1)

## What v1 does

- A logged-in user adds a website from the **extension popup** or the **web dashboard**.
- Chrome blocks that site and sends the user to a "blocked" page.
- Removing a site needs a **lock password**. The user sets it, it's separate from the account password, and the **server** checks it.
- **Free** users can block up to 3 sites. **Pro** (a Razorpay subscription) raises the limit to 1,000.
- Not in v1: focus mode, timers, schedules, stats. Those come in v2.

## Main decisions

| Decision | Choice | Why |
|---|---|---|
| Where the list lives | Postgres on the server. The extension keeps a copy in `chrome.storage.local` | Lets the dashboard and the extension edit the same list |
| How sites are blocked | DNR dynamic rules with a `redirect` to the extension's own `blocked.html` | Modern MV3 approach; works offline and when logged out |
| Extension auth | The extension gets **its own session** (a separate refresh token row), handed over by the dashboard | Sharing the web cookie would collide with refresh-token rotation and trigger the theft check |
| Who calls the API in the extension | **Only the background service worker**. The popup and blocked page send it messages | One refresh at a time; avoids the rotation race inside the extension too |
| Lock password check | On the server, bcrypt, rate-limited per user | Checking only in the UI is easy to get around |
| Domain cleanup | The server is the authority; clients only do quick checks | Never trust input from the client |
| Extension tooling | WXT (React + TS, Vite underneath) | Multiple entry points, generated manifest, hot reload |

## Repo layout

```
04-Block-site-extension/
├── backend/        ← from Auth-PERN-TS-Starter (Express + Drizzle + Postgres)
├── frontend/       ← from Auth-PERN-TS-Starter, becomes the dashboard
├── extension/      ← new, WXT + React + TS
└── PLAN.md
```

**Getting the starter into this folder** (`git clone url .` fails because PLAN.md is already here):

```
git init
git remote add starter https://github.com/Deepanshuyadav05/Auth-PERN-TS-Starter.git
git pull starter main
git remote remove starter        # optional: unlink from the starter repo
```

---

## Phase 0: Setup (≈1 day)

- [ ] Pull the starter in (commands above). Get the backend and frontend running locally against Docker Postgres.
- [ ] Create the extension: `npx wxt@latest init extension` and choose the React template.
- [ ] Fix the extension ID: generate a key and put `key` in the manifest through `wxt.config.ts`. The dashboard needs a fixed `EXTENSION_ID` to send it messages.
- [ ] Load the extension in Chrome with `npm run dev` inside `extension/`.

**Done when:** all three apps run, and the extension popup shows "Hello" with a fixed ID.

---

## Phase 1: Extension only, local blocking (≈4–6 days)

Goal: build the hard Chrome part with **no backend at all**. The list lives in `chrome.storage.local`.

### 1.1 Domain cleanup (`extension/lib/domain.ts`)
- [ ] `normalizeDomain(input: string): string | null`
  - Add `https://` if there's no scheme, run it through `new URL()`, keep only `hostname`
  - Lowercase it, remove a leading `www.` and a trailing `.`
  - Reject: an empty result, no dot (except `localhost`, which you reject anyway), `chrome://`, `chrome-extension://`, `file://`, and your own dashboard and API domains
- [ ] Unit-test it with vitest. For example `https://www.YouTube.com/watch?v=x` → `youtube.com`, `m.facebook.com` → `m.facebook.com`, `chrome://settings` → `null`.

### 1.2 DNR layer (`extension/lib/blocker.ts`), the part that stays the same in later phases
- [ ] `applyBlocklist(domains: string[])`: replace every rule in one `updateDynamicRules` call:
  ```ts
  const old = await chrome.declarativeNetRequest.getDynamicRules()
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: old.map(r => r.id),
    addRules: domains.map((d, i) => ({
      id: i + 1,
      priority: 1,
      action: { type: "redirect", redirect: { extensionPath: "/blocked.html" } },
      condition: { requestDomains: [d], resourceTypes: ["main_frame"] },
    })),
  })
  ```
  Rebuilding everything each time means you never have to map database UUIDs to rule IDs.
- [ ] After adding a site, reload open tabs that are on it (`chrome.tabs.query` and match the hostname).

### 1.3 Manifest (in `wxt.config.ts`)
- [ ] `permissions`: `declarativeNetRequest`, `storage`, `alarms`, `tabs`
- [ ] `host_permissions`: `<all_urls>` (a **redirect** rule needs host access to the site being redirected) plus your API origin
- [ ] `web_accessible_resources`: `blocked.html` for `<all_urls>`

### 1.4 Background + messaging (`entrypoints/background.ts`)
- [x] Typed messages in `extension/lib/messages.ts`: `GET_BLOCKLIST`, `ADD_SITE {input}`, `DELETE_SITE {target}`
- [x] The background owns the list, runs `normalizeSite`, saves, then calls `applyBlocklist`
- [x] On `runtime.onInstalled` and `runtime.onStartup`, rebuild the rules from storage (keeps them in step)
- ~~Temporary local lock password (PBKDF2)~~ **Dropped:** the popup never deletes, so deleting happens only on the dashboard, and the lock password is checked by the server (phase 2). `DELETE_SITE` stays for development (console) and for sync later.

### 1.5 UI (Tailwind v4)
- [ ] **Popup:** a manual input with a live preview ("Will block: …") and a Block button; a "Block this site: <domain>" button for the active tab (whole domain only, disabled on pages that can't be blocked or are already blocked); **no list in the popup** (the list is shown only on the dashboard; the popup still loads it in the background to show "Already blocked"); a "Manage on website" button that opens the dashboard. **No delete button in the popup.** Buttons are disabled while a request is running.
- [ ] **Blocked page** (`entrypoints/blocked/`): a calm message and a link to the dashboard

**Done when:** you add `youtube.com` from the popup and it redirects (including `m.youtube.com`), "Block this site" blocks the current tab's domain, and the block survives a browser restart.

---

## Phase 2: Backend, sites and lock password (≈4–5 days)

Everything goes in your existing Express structure (`modules/<name>/routes|controllers|services|validations`).

### 2.1 Schema (`backend/src/db/schema.ts`)
- [ ] `userTable` + `lockPasswordHash: varchar("lock_password_hash", {length: 64})`, nullable
- [ ] New table:
  ```ts
  export const blockedSiteTable = pgTable("blocked_sites", {
    id: uuid().primaryKey().defaultRandom(),
    userId: uuid("user_id").notNull().references(() => userTable.id, { onDelete: "cascade" }),
    domain: varchar("domain", { length: 253 }).notNull(),
    path: varchar("path", { length: 512 }).notNull().default(""),  // "" = whole site, "/shorts" = one section
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  }, (t) => [unique().on(t.userId, t.domain, t.path)])
  ```
- [ ] `npm run db:generate` then `npm run db:migrate`

### 2.2 Lock module (`modules/lock/`), behind `requireAuth` (built first, because deleting sites needs its password check)
| Method | Route | Body | Notes |
|---|---|---|---|
| GET | `/api/lock` | — | `{ isSet: boolean }` |
| POST | `/api/lock` | `{ password }` | only if not already set; bcrypt with your `hashPassword` |
| PATCH | `/api/lock` | `{ currentPassword, newPassword }` | change it |

- [ ] `lockLimiter`: 5 failed checks per 15 minutes, **keyed by `req.userId`** (not IP), with `skipSuccessfulRequests: true`
- [ ] Stretch goal, "forgot lock password": add `lock_reset` to the `user_token_type` enum and send a reset link by email using the forgot-password code you already have

### 2.3 Sites module (`modules/sites/`), every route behind `requireAuth`
| Method | Route | Body | Notes |
|---|---|---|---|
| GET | `/api/sites` | — | the user's list, newest first |
| POST | `/api/sites` | `{ input }` | normalize on the server (same `normalizeSite` as the extension, with its tests); return 409 for a duplicate, 400 for an invalid site |
| DELETE | `/api/sites` | `{ ids: string[], lockPassword }` | bulk delete, 1–100 ids; the password is checked **once**, then one query deletes `WHERE user_id = me AND id IN (ids)`. All or nothing: a wrong password deletes nothing. 403 with a code (`LOCK_NOT_SET` / `WRONG_LOCK_PASSWORD`), **never 401**: 401 means "access token expired" and makes the client refresh and retry. Returns the deleted ids (other users' ids are silently not matched) |

### 2.4 Fix the refresh race in the starter: **DEFERRED to Phase 5**
Skipped for v1. The frontend's shared `refreshPromise` already stops the race within one tab, so it can only happen with two tabs refreshing at the same moment, and the attack window is milliseconds. Moved to Phase 5 (see "Refresh race" there).

### 2.5 Lock on/off
`lock_password_hash IS NULL` = protection off, a hash = on. No schema change.
| Method | Route | Body | Notes |
|---|---|---|---|
| DELETE | `/api/lock` | `{ password }` | turn protection off; needs the current lock password + `lockLimiter`. Conditional update (`WHERE lock_password_hash = <verified hash>`), 409 if the lock changed in between |
| DELETE | `/api/sites` | `{ ids, lockPassword? }` | `lockPassword` is now optional: lock off → delete without a password; lock on → missing = 403 `LOCK_REQUIRED`, wrong = 403 `WRONG_LOCK_PASSWORD`. The **server** decides from the DB, never the client |

- [ ] Lock schemas switched to `z.strictObject`
- [ ] Test: off → delete without password ✅; on → no password 403 `LOCK_REQUIRED`; turn off with wrong password 403; 6 wrong tries across endpoints → 429

**Done when:** you can run every endpoint from Postman or curl, and a wrong lock password gets rate-limited.

---

## Phase 3: Dashboard (≈3–4 days)

In `frontend/`, reusing your axios `api` client, Zustand store and protected routes.

- [ ] `api/sites-api.ts` and `api/lock-api.ts`
- [ ] **Dashboard page:** an add form (no password needed) and the blocked list. Deleting: a checkbox on every site (+ "Select all") → **Unblock N selected sites** (shown only when something is checked) → one modal that lists what will be unblocked and asks for the lock password once (only if protection is on) → one `DELETE /api/sites` request
- [ ] **Lock password page** (sidebar): a "Turn on lock password protection" checkbox. Turning on → password + confirm password (no email field). When it's on → "Change lock password". Unchecking → modal asking for the lock password → `DELETE /api/lock`
- [ ] Copy `domain.ts` into the frontend for the live preview (3rd copy: keep extension, backend and frontend identical)
- [ ] Handle errors: duplicate, invalid domain, wrong password, rate-limited
- [ ] TanStack Query for fetching data and updating it after changes

**Done when:** you can manage the full list from the browser.

---

## Phase 3.5: Pro subscription with Razorpay (≈5–7 days, test mode)

Built right after the dashboard, backend + frontend together, so a payment can be tested end to end. Everything runs in Razorpay **test mode** (no KYC needed). Going live happens in Phase 5, because KYC needs the deployed site with terms, privacy and refund pages.

**What Pro gets in v1:** free users can block **3 sites**, Pro users up to **1,000** (the existing `MAX_SITES_PER_USER`). Blocking and the lock password stay free.

### 3.5.1 Decisions to settle before coding
- [x] Billing periods: **monthly and yearly** → two Razorpay **Plans**, created in the Razorpay dashboard. The plan ids go in `.env`, so the price can change without code changes
- [x] Test prices: **$1 / month** and **$10 / year**. The real price is decided before the live Plans are created in Phase 5. Check in 3.5 whether the Razorpay account can create USD Plans (needs international payments enabled); if not, use INR equivalents for testing
- [x] **Downgrade rule:** when Pro ends, every site already blocked **stays blocked** (e.g. 10 sites stay 10). The user can't add new ones while they're at or over the free limit of 3. A blocker never unblocks sites by itself.
- [x] Cancel = "cancel at the end of the period" (the user keeps Pro until the date they paid for)

### 3.5.2 Backend (`modules/billing/`)
- [ ] Schema: a `subscriptions` table (`user_id`, `razorpay_subscription_id` unique, `plan_id`, `status`, `current_period_end`, timestamps) + a processed-webhook-events table (event id unique) for idempotency
- [ ] `getSiteLimit(userId)` → 3 or 1,000. Pro = status `active`, or cancelled but `current_period_end` is still in the future. `addSiteService` uses it instead of the constant (the `SITE_LIMIT_REACHED` code already exists)
- [ ] `POST /api/billing/subscription`: creates a Razorpay subscription, returns `subscription_id` + the public key id for Checkout
- [ ] `POST /api/billing/verify`: checks the Checkout signature (HMAC-SHA256 with the key secret) for instant feedback only
- [ ] `POST /api/billing/webhook`: **the source of truth**. Raw body (mounted before `express.json()`), verify `X-Razorpay-Signature` with the webhook secret, skip already-processed event ids, update `status` / `current_period_end` (`subscription.activated`, `.charged`, `.pending`, `.halted`, `.cancelled`, `.completed`)
- [ ] `GET /api/billing`: plan, status, renewal date, sites used / limit
- [ ] `POST /api/billing/cancel`: cancel at the end of the cycle
- [ ] Locally, webhooks need a tunnel (ngrok or cloudflared) to reach `localhost:3000`
- [ ] Secrets (`RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`) only in `.env`, never in the frontend except the public key id

### 3.5.3 Dashboard
- [ ] "3 / 3 sites used · Upgrade to Pro" when `SITE_LIMIT_REACHED` comes back
- [ ] A **Billing** sidebar item: current plan, renewal date, Upgrade (opens Razorpay Checkout), Cancel
- [ ] After Checkout: call `/verify`, then refetch billing status (the webhook may arrive a few seconds later)

**Done when:** in test mode, a free user hits the 3-site limit, subscribes with a test card/UPI, can add a 4th site, cancels, and keeps Pro until the period end. Replaying the same webhook twice changes nothing.

---

## Phase 4: Connect the extension and sync (≈4–6 days, the hardest phase)

### 4.1 Backend: extension session endpoints (`modules/auth/`)
| Method | Route | Auth | Does |
|---|---|---|---|
| POST | `/api/auth/extension/session` | `requireAuth` | inserts a new refresh token row and returns `{ refreshToken }` **in the body** |
| POST | `/api/auth/extension/refresh` | body `{ refreshToken }` | calls the existing `refreshTokenService` and returns both tokens in the body |
| POST | `/api/auth/extension/logout` | body `{ refreshToken }` | calls the existing `logoutService` |

### 4.2 Dashboard: "Connect extension" page (`/connect-extension`)
- [ ] `VITE_EXTENSION_ID` in `.env`
- [ ] Ping the extension: `chrome.runtime.sendMessage(ID, {type:"PING"})`. If there's no response, show "Install the extension".
- [ ] When the user clicks "Connect", call `/auth/extension/session`, then `sendMessage(ID, {type:"AUTH_CONNECT", refreshToken})`
- [ ] After every add or delete on the dashboard, send `sendMessage(ID, {type:"SITES_CHANGED"})` so the extension syncs right away

### 4.3 Extension: auth + API client (`extension/lib/api.ts`), runs only in the background
- [ ] Manifest: `externally_connectable: { matches: ["http://localhost:5173/*", "https://<your-dashboard>/*"] }`
- [ ] `runtime.onMessageExternal`: **check `sender.origin`** against the dashboard origin before trusting anything
- [ ] Storage: refresh token in `chrome.storage.local`, access token in `chrome.storage.session`
- [ ] `apiFetch()`: adds the Bearer token; on a 401 it refreshes once and retries. A single shared `refreshPromise` makes sure only one refresh runs at a time. If the refresh fails, clear the tokens and switch to "not connected".

### 4.4 Sync (`extension/lib/sync.ts`)
- [ ] `sync()`: `GET /api/sites` → save to `chrome.storage.local` → `applyBlocklist(domains)`
- [ ] When it runs: on connect, `onStartup`, `onInstalled`, `chrome.alarms` every 10 minutes, when the popup opens, on `SITES_CHANGED`, and after every change made in the extension
- [ ] Adding from the popup now goes through the API. Deleting happens only on the dashboard, where the server checks the `lockPassword`.
- [ ] If the API can't be reached, keep the last saved list. **Blocking never depends on the network.**

### 4.5 Popup states
- [ ] `loading` → `not connected` ("Connect" opens the dashboard's `/connect-extension`) → `connected` (list, add, delete, "last synced at", logout)

**Done when:** a site added on the dashboard is blocked within seconds, a site added in the popup appears on the dashboard, the session survives a browser restart, logging out in the extension doesn't log out the website, and a wrong lock password is refused by the server.

---

## Phase 5: Polish, deploy, publish (≈3–5 days, plus store review)

- [ ] Edge cases: blocking a site the user currently has open, a list with zero sites, very long domain names, internationalized domains (`new URL` converts them to punycode), double-clicking Add
- [ ] **Refresh race (deferred from 2.4):** in `refreshTokenService`, make the revoke conditional: `UPDATE refresh_tokens SET revoked_at = now() WHERE id = ? AND revoked_at IS NULL RETURNING id`. No rows means you lost the race: return a plain 401 and don't issue a new token. Add a grace period: a token revoked under ~30 s ago gets a plain 401, an older one triggers reuse detection (revoke all sessions). Check the Phase 4 extension refresh flow first, since it may make the race more likely.
- [ ] Incognito: explain on the blocked page and in the popup that the user has to allow the extension in incognito
- [ ] Deploy: Postgres on Neon or Supabase, backend on Render or Railway, dashboard on Vercel. Set `CLIENT_URL`, the production cookie settings (already `sameSite: none` + `secure`), and the extension ID in production `.env`
- [ ] Replace localhost in `host_permissions` and `externally_connectable` with production URLs (use WXT's mode-based config)
- [ ] Razorpay live mode: complete KYC (needs the deployed site with terms, privacy and refund/cancellation pages), recreate the Plans in live mode, set the live keys and the production webhook URL
- [ ] Chrome Web Store: $5 developer account, **privacy policy page** (you store email addresses and browsing domains), a justification for each permission (`<all_urls>` will get a closer look, so explain the redirect), screenshots and icons. Review takes from a few days to a couple of weeks.

---

## Timeline

| Phase | Part-time (3–4 h/day) |
|---|---|
| 0 Setup | 1 day |
| 1 Extension, local | 4–6 days |
| 2 Backend | 4–5 days |
| 3 Dashboard | 3–4 days |
| 3.5 Pro subscription (test mode) | 5–7 days |
| 4 Connect + sync | 4–6 days |
| 5 Polish + publish (+ Razorpay KYC and live mode) | 4–6 days |
| **Total** | **≈ 4–5 weeks** (+ store review and KYC) |

## Testing checklist (do it by hand before each phase is marked done)

- [ ] `youtube.com` blocked → `www.`, `m.`, `music.` subdomains also redirect
- [ ] Blocking still works after a browser restart and with Wi-Fi off
- [ ] Wrong lock password ×6 → rate-limited
- [ ] Two dashboard tabs plus the extension open for 20+ minutes → nobody gets logged out unexpectedly
- [ ] User A can't delete user B's site (send B's site ID in A's `ids`: nothing is deleted)
- [ ] Dashboard and API domains can't be blocked

## v2 ideas (not now)

Focus mode, schedules and timers (`chrome.alarms` plus rules that turn on at certain times), a cooldown before a delete takes effect, visit attempt stats, category blocklists, Firefox build (WXT supports it).
