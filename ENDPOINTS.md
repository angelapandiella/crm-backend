## API Endpoints

Base URL: `/api`

### Pagination convention

All list endpoints below accept `?page=<n>&pageSize=<m>` and respond with the shape `{ items, total, page, pageSize }`. Defaults: `page=1`, `pageSize=50`. `pageSize` is capped server-side at `200`. Values outside `[1, 200]` for `pageSize` or `< 1` for `page` return `400`. Endpoints that follow this convention: `GET /users`, `GET /users/searchable`, `GET /clients`, `GET /articles/client/:clientId`, `GET /post-queue/client/:clientId`, `GET /seo-profiles/:clientId/keywords`.

### Filter & search convention

Beyond pagination, several list endpoints accept **server-side** filter and free-text search params. They combine with each other and with pagination (the filtered set drives both `total` and `items`). Text search (`?q=`) is case-insensitive `contains`, trimmed, and a blank value is ignored. Enum filters reject unknown values with `400`.

| Endpoint | Filters | `?q=` searches |
| --- | --- | --- |
| `GET /users` | `?role=ADMIN\|EDITOR` | `fullName`, `email` |
| `GET /clients` | `?active=true\|false` (ADMIN only; assigned users always see their active clients) | `fullName`, `domain` |
| `GET /post-queue/client/:clientId` | `?status=` (single, comma-separated, or repeated — `QueueStatus`) | the slot's primary `keyword` text |
| `GET /seo-profiles/:clientId/keywords` | `?active=true\|false`, `?priority=LOW\|MEDIUM\|HIGH` | `keyword` text |
| `GET /articles/client/:clientId` | `?status=` (`ArticleStatus`, see §6.6) | — |

### Auth

| Method | Endpoint        | Access                        | Description                                                    |
| ------ | --------------- | ----------------------------- | -------------------------------------------------------------- |
| `POST` | `/auth/login`   | Public                        | Login with email and password, returns access + refresh tokens |
| `POST` | `/auth/refresh` | Authenticated (refresh token) | Issue a new access + refresh token pair                        |
| `POST` | `/auth/logout`  | Authenticated                 | Invalidate the current refresh token                           |

### Users

| Method   | Endpoint                | Access        | Description                                  |
| -------- | ----------------------- | ------------- | -------------------------------------------- |
| `POST`   | `/users`                | ADMIN         | Create a new user                            |
| `GET`    | `/users`                | ADMIN         | List all users. Filters: `?role=`, `?q=` (name/email) |
| `GET`    | `/users/searchable`     | ADMIN + OWNER of any client | List active users, projected to `{ id, fullName, email }`, ordered by `fullName`. EDITORs with zero OWNER memberships → `403`. Same `?page&pageSize` convention |
| `GET`    | `/users/me`             | Authenticated | Get the current authenticated user's profile |
| `PATCH`  | `/users/me`             | Authenticated | Update own profile (`email?`, `fullName?`). Role cannot be changed here |
| `PATCH`  | `/users/me/password`    | Authenticated | Change own password (`currentPassword`, `newPassword`). Invalidates refresh token; returns `204` |
| `GET`    | `/users/:id`            | ADMIN         | Get a user by ID                             |
| `PATCH`  | `/users/:id`            | ADMIN         | Update a user by ID                          |
| `PATCH`  | `/users/:id/reactivate` | ADMIN         | Reactivate a user by ID                      |
| `DELETE` | `/users/:id`            | ADMIN         | Deactivate a user by ID (soft delete)        |

### Clients

| Method   | Endpoint                     | Access                 | Description                                              |
| -------- | ---------------------------- | ---------------------- | -------------------------------------------------------- |
| `POST`   | `/clients`                   | Authenticated          | Create a new client (creator becomes OWNER). Verifies the WordPress credentials against `GET /wp-json/wp/v2/users/me` before persisting; bad URL / wrong user / wrong password → `400` with the WP error |
| `GET`    | `/clients`                   | Authenticated          | List clients (ADMIN sees all, EDITOR sees assigned only). Filters: `?active=` (ADMIN), `?q=` (name/domain) |
| `GET`    | `/clients/:id`               | Assigned users + ADMIN | Get a client by ID                                       |
| `PATCH`  | `/clients/:id`               | OWNER + ADMIN          | Update a client by ID. If `wpUrl` / `wpUser` / `wpAppPassword` change, the new credential set is re-verified against WordPress before persisting (same 400 rule as POST) |
| `DELETE` | `/clients/:id`               | OWNER + ADMIN          | Deactivate a client by ID (soft delete)                  |
| `PATCH`  | `/clients/:id/reactivate`    | OWNER + ADMIN          | Reactivate a client by ID                                |
| `GET`    | `/clients/:id/users`         | Assigned users + ADMIN | List all users assigned to a client. Each row embeds `user: { id, email, fullName, role, isActive }` |
| `POST`   | `/clients/:id/users`         | OWNER + ADMIN          | Assign a user to a client with a permission level        |
| `DELETE` | `/clients/:id/users/:userId` | OWNER + ADMIN          | Remove a user from a client                              |

### SEO Profiles + Keywords

| Method   | Endpoint                                                 | Access           | Description                                                              |
| -------- | -------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------ |
| `POST`   | `/seo-profiles/:clientId`                                | OWNER + ADMIN    | Create profile for a client (409 if exists)                              |
| `GET`    | `/seo-profiles/:clientId`                                | Assigned + ADMIN | Get client's SEO profile                                                 |
| `PATCH`  | `/seo-profiles/:clientId`                                | OWNER + ADMIN    | Update SEO profile                                                       |
| `GET`    | `/seo-profiles/:clientId/keywords`                       | Assigned + ADMIN | List all keywords. Filters: `?active=`, `?priority=`, `?q=`              |
| `POST`   | `/seo-profiles/:clientId/keywords`                       | OWNER + ADMIN    | Add a keyword (normalised to lowercase); set priority: HIGH, MEDIUM, LOW |
| `PATCH`  | `/seo-profiles/:clientId/keywords/:keywordId`            | OWNER + ADMIN    | Update keyword text or priority                                          |
| `DELETE` | `/seo-profiles/:clientId/keywords/:keywordId`            | OWNER + ADMIN    | Soft delete a keyword                                                    |
| `PATCH`  | `/seo-profiles/:clientId/keywords/:keywordId/reactivate` | OWNER + ADMIN    | Reactivate a keyword                                                     |

> **Important:** keyword mutations no longer auto-regenerate the queue. Profile and keyword endpoints only manage the keyword list — to materialise queue slots from the current active keyword set, the client must explicitly call `POST /post-queue/client/:clientId/generate` (see below).

### Post Queue + Articles

| Method   | Endpoint                                | Access           | Description                                                                                                |
| -------- | --------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET`    | `/post-queue/client/:clientId`          | Assigned + ADMIN | List all queue slots for a client. Filters: `?status=` (single/CSV/repeated), `?q=` (keyword text)         |
| `POST`   | `/post-queue/client/:clientId/generate` | OWNER + ADMIN    | Generate slots from active keywords; returns `{ created, skipped }`. Idempotent — same date never duplicated |
| `DELETE` | `/post-queue/client/:clientId`          | OWNER + ADMIN    | Clear queue slots. Body `{ statuses?: ('PENDING' \| 'FAILED' \| 'CANCELLED')[] }`. Default: all three. Returns `{ deleted }`. Never touches `PROCESSING` or `COMPLETED` |
| `GET`    | `/post-queue/:id`                       | Assigned + ADMIN | Get a specific slot                                                                                        |
| `PATCH`  | `/post-queue/:id/retry`                 | OWNER + ADMIN    | Reset a FAILED slot to PENDING                                                                             |
| `POST`   | `/post-queue/:id/process`               | OWNER + ADMIN    | Manually trigger processing of a slot (fire-and-forget)                                                    |
| `GET`    | `/articles/client/:clientId`            | Assigned + ADMIN | List articles for a client. Accepts `?status=` filter (single value, comma-separated list, or repeated param) — e.g. `?status=REVIEW_PENDING` or `?status=APPROVED,POSTED`. Values must match the `ArticleStatus` enum; unknown values → `400` |
| `GET`    | `/articles/:id`                         | Assigned + ADMIN | Get a specific article                                                                                     |
| `PATCH`  | `/articles/:id`                         | OWNER + ADMIN    | Edit `title` / `content` / `metaDescription` while status is `REVIEW_PENDING`. Syncs WP draft if `wpPostId` is set; WP failure → 502, no local changes persisted |
| `PATCH`  | `/articles/:id/approve`                 | OWNER + ADMIN    | Approve article: publishes the existing WP draft if `wpPostId` is set, otherwise creates it as `publish`   |
| `PATCH`  | `/articles/:id/reject`                  | OWNER + ADMIN    | Reject an article                                                                                          |

#### Queue lifecycle notes

- **Slot creation is explicit.** `POST /post-queue/client/:clientId/generate` is the only path that materialises slots. It loads the SEO profile + active keywords, spreads `articlesPerMonth` dates across the current and next calendar month at the configured `publicationDay`/`publicationHour`/`publicationMin` in the profile timezone, and assigns keywords round-robin (priority HIGH → MEDIUM → LOW). Past dates are skipped; dates that already have a slot are skipped (idempotent). Calling it with no active keywords returns `{ created: 0, skipped: 0 }`.
- **Clear semantics.** `DELETE /post-queue/client/:clientId` only ever touches `PENDING`, `FAILED`, or `CANCELLED` slots. `PROCESSING` slots (in flight, the orchestrator will resolve them) and `COMPLETED` slots (linked to real articles — historical record) are preserved even if explicitly requested via the body.
- **Re-generate-from-scratch flow.** Call `DELETE /post-queue/client/:clientId` then `POST /post-queue/client/:clientId/generate`. The generator's idempotency means safe re-runs without the delete leave existing future slots in place.

#### Article edit notes

- `PATCH /articles/:id` is only valid while `status === REVIEW_PENDING`. Any other status → `400 ArticleNotEditableError`.
- Body validation: `title` must be ≥ 5 chars, `content` non-empty if provided, `metaDescription` ≤ 160 chars (mirrors the orchestrator's truncation).
- If the article has a `wpPostId`, the use case calls `PUT /wp-json/wp/v2/posts/:wpPostId` with the merged `{ title, content, excerpt }` (status stays `draft`) before touching the DB. If WordPress rejects, the endpoint returns `502` with the WP error and **no local changes are persisted** — the local article row and the WP draft stay in sync.

### Health

| Method | Endpoint   | Access | Description                                |
| ------ | ---------- | ------ | ------------------------------------------ |
| `GET`  | `/health`  | Public | Liveness probe: `{ status, timestamp }`    |

---

### Generation Flow

Two pieces work together: an HTTP-triggered slot creator and a cron-driven processor.

**Slot creation (HTTP).** Operators call `POST /post-queue/client/:clientId/generate` (OWNER + ADMIN) when they want to materialise slots from the current SEO profile + active keywords. Dates and round-robin keyword assignment are computed in this step. Idempotent: re-running never duplicates an existing future date.

**Slot processing (cron, internal — no HTTP endpoint).** The `GenerationOrchestratorService` runs every minute and picks up due `PENDING` slots:

1. Picks the **primary keyword** from the slot (assigned at creation, ordered HIGH → MEDIUM → LOW).
2. Picks up to **2 secondary keywords** from the remaining active keywords in the profile, by priority.
3. Sends the combined keyword set to Gemini for article generation.
4. On success, **auto-posts the generated article to WordPress as a `draft`** and stores the `wpPostId` on the article record.
5. Article status transitions: `GENERATING → REVIEW_PENDING`. Editors then review the draft (and may edit it inline via `PATCH /articles/:id`, which keeps the WP draft in sync).
6. On `PATCH /articles/:id/approve`, the existing WP draft is transitioned to `publish` (or, if `wpPostId` is missing, a new published post is created from the stored content).
