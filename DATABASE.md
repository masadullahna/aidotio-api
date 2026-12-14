# Database (`aidotio-api`)

Neon Postgres, accessed with TypeORM. Schema changes go through migrations in `src/database/migrations/`. `synchronize` is used only outside production.

Notation: `n` = rows in the table, `k` = rows returned, `M` = messages in one chat session. "Index" means the query is served by an index, so lookup cost is O(log n).

## Tables

All tables inherit from `BaseEntity`: `id` (uuid, PK), `created_at`, `updated_at`, `deleted_at` (soft delete).

| Table | Column | Type | Notes |
| --- | --- | --- | --- |
| `users` | `username` | varchar | unique |
| | `email` | varchar | unique, stored lowercase |
| | `password` | varchar | Scrypt hash, `select: false` |
| | `is_active` | boolean | default `true` |
| `profiles` | `user_id` | uuid | unique, FK to `users` (ON DELETE CASCADE) |
| | `first_name`, `last_name`, `mobile_phone` | varchar | nullable |
| `projects` | `user_id` | uuid | FK to `users` (CASCADE), indexed |
| | `name` | varchar(100) | unique per user among non-deleted rows |
| `chat_sessions` | `user_id` | uuid | FK to `users` (CASCADE), indexed |
| | `project_id` | uuid | nullable, FK to `projects` (CASCADE), indexed |
| | `title` | varchar | default `'New Chat'` |
| | `messages` | jsonb | default `'[]'`, whole conversation in one cell |

## Indexes

| Index | Table | Columns | Note |
| --- | --- | --- | --- |
| unique | `users` | `username` | |
| unique | `users` | `email` | |
| unique | `profiles` | `user_id` | one profile per user |
| `UQ_projects_user_id_name` | `projects` | `user_id, name` | partial, `WHERE deleted_at IS NULL` |
| `IDX_chat_sessions_user_project_updated` | `chat_sessions` | `user_id, project_id, updated_at` | serves the sidebar query without a sort (migration `ChatSessionsListIndex`) |
| `IDX_chat_sessions_project_id` | `chat_sessions` | `project_id` | |

## Queries and complexity

| Query | Used by | SQL shape | Time | Space | Verdict |
| --- | --- | --- | --- | --- | --- |
| `findByIdentifier` | sign-in | `users LEFT JOIN profiles WHERE email = ? OR username = ?` | O(log n) | O(1) | OK |
| `findByUsernameOrEmail` | sign-up | `users WHERE username = ? OR email = ?` | O(log n) | O(1) | OK. Runs before the insert even though the unique violation is also caught |
| `createUserWithProfile` | sign-up | 2 INSERTs in one transaction | O(log n) | O(1) | OK |
| `findAuthUser` (wraps `findByIdWithProfile`) | JWT guard on every authenticated request | `users LEFT JOIN profiles WHERE id = ?`, answered from a 30 s in-memory cache when possible | O(1) on a cache hit, O(log n) on a miss | O(1), cache holds at most 500 users | Fixed. `GET /auth/me` now answers from the guard's user, so it adds no query of its own |
| `updateProfile` | `PATCH /users/profile` | one `UPDATE profiles SET ... WHERE user_id = ? RETURNING *` | O(log n) | O(1) | Fixed. Clears the user's auth cache entry |
| `findByUserId` (projects) | project list | `WHERE user_id = ? ORDER BY updated_at DESC` | O(k log k) | O(k) | OK, small k |
| `findProject` | project get | `WHERE id = ? AND user_id = ?` | O(log n) | O(1) | OK |
| `findByUserId` (sessions) | sidebar list | `SELECT id, user_id, project_id, title, created_at, updated_at WHERE user_id = ? AND project_id = ? ORDER BY updated_at DESC LIMIT ? OFFSET ?` | O(log n + page) with the composite index | O(page) | Fixed. No `messages`, default page 100, at most 200 |
| `findSession` | open chat, `appendMessage` | `WHERE id = ? AND user_id = ?` | O(log n) | O(M) | OK, messages are needed here |
| `appendMessage` | each chat turn, called twice (user message, assistant reply) | light SELECT (`id, project_id`), then `UPDATE ... SET messages = messages \|\| CAST(? AS jsonb)`; a new chat is one `INSERT ... ON CONFLICT DO NOTHING` | O(1) in the app (Postgres still rewrites the stored value) | O(1) | Fixed. History is no longer read back, and concurrent appends cannot overwrite each other |
| `findAll` (base repo) | not used | `SELECT *` | O(n) | O(n) | Unbounded; add a limit before using it |

## Before and after

The analysis below is from reading the code and the SQL it generates. Request timings were **not** measured: a benchmark attempt against Neon was stopped before it produced numbers, so no latency figures are claimed here.

| Path | Before | After |
| --- | --- | --- |
| `GET /chat/sessions` | every column, including each chat's whole `messages` array; all sessions; sorted in memory | six small columns; 100 per page (max 200); served by `IDX_chat_sessions_user_project_updated` |
| `appendMessage` | SELECT the session with all its messages, push in app, `save()` (TypeORM adds its own SELECT); whole array read and written each time; two messages at once could overwrite each other | one small SELECT and one atomic UPDATE (or one INSERT for a new chat); history stays in the database |
| Any authenticated request | one `users LEFT JOIN profiles` query per request | the same query at most once per user per 30 s |
| `GET /auth/me` | guard lookup, then the same lookup again in `getMe` | guard lookup only (usually cached) |
| `PATCH /users/profile` | SELECT, SELECT inside `save()`, UPDATE | one UPDATE ... RETURNING |
| `projects` indexes | `IDX_projects_user_id` plus `UQ_projects_user_id_name` (same leading column) | only `UQ_projects_user_id_name` |

Verified on the real Neon database with a throw-away user (deleted afterwards): 10 simultaneous pairs of appends kept all 21 messages, two simultaneous first messages in a new chat were both saved, appending to another user's session id is refused with 404 and leaves it untouched, the list has no `messages`, `limit`/`offset` page correctly, and `/auth/me` shows a profile change at once.

Behaviour notes: the auth cache can show another process's change to a user for up to 30 s (changes made through this API clear it immediately). The sidebar shows the newest 100 chats of a project until the web app adds paging.

## Cleanup done

- `findAll` in the base repository now takes a limit (default 100, at most 500). Nothing calls it yet.
- `IDX_chat_sessions_user_id` dropped (migration `DropRedundantChatSessionsUserIdIndex1796755553682`, applied to Neon): the composite index starts with `user_id`, so it covers user-only lookups and the user foreign key cascade.
- The unused `database.sqlite` was deleted.
