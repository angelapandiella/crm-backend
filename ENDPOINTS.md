## API Endpoints

Base URL: `/api`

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
| `GET`    | `/users`                | ADMIN         | List all users                               |
| `GET`    | `/users/me`             | Authenticated | Get the current authenticated user's profile |
| `GET`    | `/users/:id`            | ADMIN         | Get a user by ID                             |
| `PATCH`  | `/users/:id`            | ADMIN         | Update a user by ID                          |
| `PATCH`  | `/users/:id/reactivate` | ADMIN         | Reactivate a user by ID                      |
| `DELETE` | `/users/:id`            | ADMIN         | Deactivate a user by ID (soft delete)        |

### Clients

| Method   | Endpoint                     | Access                 | Description                                              |
| -------- | ---------------------------- | ---------------------- | -------------------------------------------------------- |
| `POST`   | `/clients`                   | Authenticated          | Create a new client (creator becomes OWNER)              |
| `GET`    | `/clients`                   | Authenticated          | List clients (ADMIN sees all, EDITOR sees assigned only) |
| `GET`    | `/clients/:id`               | Assigned users + ADMIN | Get a client by ID                                       |
| `PATCH`  | `/clients/:id`               | OWNER + ADMIN          | Update a client by ID                                    |
| `DELETE` | `/clients/:id`               | OWNER + ADMIN          | Deactivate a client by ID (soft delete)                  |
| `PATCH`  | `/clients/:id/reactivate`    | OWNER + ADMIN          | Reactivate a client by ID                                |
| `GET`    | `/clients/:id/users`         | Assigned users + ADMIN | List all users assigned to a client                      |
| `POST`   | `/clients/:id/users`         | OWNER + ADMIN          | Assign a user to a client with a permission level        |
| `DELETE` | `/clients/:id/users/:userId` | OWNER + ADMIN          | Remove a user from a client                              |

### SEO Profiles + Keywords

| Method   | Endpoint                                                 | Access           | Description                                                              |
| -------- | -------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------ |
| `POST`   | `/seo-profiles/:clientId`                                | OWNER + ADMIN    | Create profile for a client (409 if exists)                              |
| `GET`    | `/seo-profiles/:clientId`                                | Assigned + ADMIN | Get client's SEO profile                                                 |
| `PATCH`  | `/seo-profiles/:clientId`                                | OWNER + ADMIN    | Update SEO profile                                                       |
| `GET`    | `/seo-profiles/:clientId/keywords`                       | Assigned + ADMIN | List all keywords                                                        |
| `POST`   | `/seo-profiles/:clientId/keywords`                       | OWNER + ADMIN    | Add a keyword (normalised to lowercase); set priority: HIGH, MEDIUM, LOW |
| `PATCH`  | `/seo-profiles/:clientId/keywords/:keywordId`            | OWNER + ADMIN    | Update keyword text or priority                                          |
| `DELETE` | `/seo-profiles/:clientId/keywords/:keywordId`            | OWNER + ADMIN    | Soft delete a keyword                                                    |
| `PATCH`  | `/seo-profiles/:clientId/keywords/:keywordId/reactivate` | OWNER + ADMIN    | Reactivate a keyword                                                     |

### Post Queue + Articles

| Method  | Endpoint                       | Access           | Description                                                                                                |
| ------- | ------------------------------ | ---------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET`   | `/post-queue/client/:clientId` | Assigned + ADMIN | List all queue slots for a client                                                                          |
| `GET`   | `/post-queue/:id`              | Assigned + ADMIN | Get a specific slot                                                                                        |
| `PATCH` | `/post-queue/:id/retry`        | ADMIN            | Reset a FAILED slot to PENDING                                                                             |
| `POST`  | `/post-queue/:id/process`      | ADMIN            | Manually trigger processing of a slot (fire-and-forget)                                                    |
| `GET`   | `/articles/client/:clientId`   | Assigned + ADMIN | List all articles for a client                                                                             |
| `GET`   | `/articles/:id`                | Assigned + ADMIN | Get a specific article                                                                                     |
| `PATCH` | `/articles/:id/approve`        | OWNER + ADMIN    | Approve article: publishes the existing WP draft if `wpPostId` is set, otherwise creates it as `publish`   |
| `PATCH` | `/articles/:id/reject`         | OWNER + ADMIN    | Reject an article                                                                                          |

### Health

| Method | Endpoint   | Access | Description                                |
| ------ | ---------- | ------ | ------------------------------------------ |
| `GET`  | `/health`  | Public | Liveness probe: `{ status, timestamp }`    |

---

### Generation Flow (internal — no HTTP endpoint)

The cron-based orchestrator (`GenerationOrchestratorService`) runs every minute and handles slot processing automatically:

1. Picks the **primary keyword** from the slot (assigned via round-robin, ordered HIGH → MEDIUM → LOW).
2. Picks up to **2 secondary keywords** from the remaining active keywords in the profile, by priority.
3. Sends the combined keyword set to Gemini for article generation.
4. On success, **auto-posts the generated article to WordPress as a `draft`** and stores the `wpPostId` on the article record.
5. Article status transitions: `GENERATING → REVIEW_PENDING`. Editors review the draft in WordPress before approval.
6. On `PATCH /articles/:id/approve`, the existing WP draft is transitioned to `publish` (or, if `wpPostId` is missing, a new published post is created from the stored content).
