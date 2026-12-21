# AIdotIO API (`aidotio-api`)

Backend gateway for the RAG Document Assistant, built with **NestJS 12**, **TypeORM + Postgres** and **JWT auth**. It handles users and chat history, and proxies questions and document uploads to the AI service ([`aidotio-ai`](https://github.com/masadullahna/aidotio-ai)).

```mermaid
flowchart LR
    Web["aidotio-web<br/>React UI"] --> API["aidotio-api (this repo)<br/>auth, sessions, proxy"] --> AI["aidotio-ai<br/>retrieval + LLM"]
```

Demo video of the whole app: [aidotio-web](https://github.com/masadullahna/aidotio-web#demo-video).

## Features
- Sign up / sign in with a username or email, Scrypt password hashing, JWT access tokens.
- Global auth guard; only `/auth/*` and `/health` are public.
- Projects: each user has named projects; documents and chats belong to one project, and answers use only that project's documents.
- Persistent chat sessions, with streaming answers (SSE) and automatic titles. The sessions list does not load messages and is paged (`limit`, `offset`).
- Document upload, list, reindex and delete, proxied to the AI service.
- Profile update (`firstName`, `lastName`, `mobilePhone`).
- Health checks (memory, uptime, database ping, AI service ping).
- Rate limiting, CORS locked to `FRONTEND_URL`, 10 MB upload limit.
- Swagger UI at `/docs` (disabled in production, or with `SWAGGER_ENABLED=false`).

## How It Fits Together
The browser only talks to this API. The API owns users, projects and chat history, and calls the AI service for everything about documents and answers. The AI service accepts calls only with the shared `INTERNAL_API_KEY`, which the browser never sees.

```mermaid
flowchart LR
    Web["Web app (React)"] -->|"JWT"| API["aidotio-api (NestJS)"]
    API -->|"users, projects, chats"| DB1[("Neon Postgres: API tables")]
    API -->|"X-Internal-Key"| AI["aidotio-ai (FastAPI)"]
    AI -->|"documents, chunks, vectors"| DB2[("Neon Postgres: pgvector")]
    AI -->|"prompt with context"| LLM["OpenRouter LLM"]
```

An answer goes through these steps:

```mermaid
sequenceDiagram
    participant W as Web app
    participant A as API
    participant R as AI service
    W->>A: POST /chat/ask/stream (JWT)
    A->>A: check the project belongs to the user
    A->>R: POST /query/stream (key, project id)
    R->>R: hybrid search in that project only
    R-->>A: answer tokens and sources (SSE)
    A-->>W: tokens and sources (SSE)
    A->>A: save the messages in the chat session
```

## Endpoints
All routes live under `/api/v1`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/sign-up`, `/auth/sign-in` | Create an account / get a token |
| GET | `/auth/me` | The signed-in user with profile |
| PATCH | `/users/profile` | Update profile |
| POST, GET | `/projects` | Create a project / list yours |
| GET | `/projects/:id` | Read one project |
| POST | `/chat/ask` | Ask a question (JSON response); body includes `projectId` |
| POST | `/chat/ask/stream` | Ask a question (SSE stream); body includes `projectId` |
| GET | `/chat/sessions?projectId=&limit=&offset=` | List a project's sessions, newest first (no messages; default 100, max 200) |
| GET | `/chat/sessions/:id` | Read one session with its messages |
| POST | `/chat/documents?projectId=` | Upload a document (`.md`, `.txt`, `.pdf`, `.docx`, `.pptx`, `.xlsx`, `.csv`, `.json`, `.yaml`, `.html`) |
| GET | `/chat/documents?projectId=` | List a project's indexed documents |
| POST | `/chat/documents/:filename/reindex?projectId=` | Re-chunk and re-embed a document |
| DELETE | `/chat/documents/:filename?projectId=` | Delete a document |
| POST | `/chat/index` | Seed the sample documents |
| GET | `/health` | Health check |

## API docs (Swagger)
Open `/docs` on a running server (dev only). Every route has a summary, request and response schemas, status codes and an **Authorize** button for the JWT from `/auth/sign-in`. The raw spec is at `/docs/json` and `/docs/yaml`.

![Swagger overview](docs/screenshots/swagger-overview.png)

| Sign in | Ask a question |
| --- | --- |
| ![Sign in](docs/screenshots/swagger-sign-in.png) | ![Ask](docs/screenshots/swagger-ask.png) |

## Configuration
Copy `.env.example` to `.env` and set:

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `3000`) |
| `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:5173`) |
| `TRUST_PROXY` | Set `true` behind a reverse proxy so the rate limit uses the client address from `X-Forwarded-For` (default off; leave off when the API is reachable directly) |
| `AI_SERVICE_URL` | AI service address (default `http://127.0.0.1:8000`) |
| `DATABASE_URL` | Postgres connection string (direct, used for migrations) |
| `DATABASE_URL_POOLED` | Pooled Postgres connection string, preferred at runtime |
| `JWT_SECRET` | At least 32 random characters. The app will not start without it |
| `INTERNAL_API_KEY` | Must match `INTERNAL_API_KEY` in `aidotio-ai` |
| `DATABASE_SSL` | Optional. `false` turns SSL off for a local Postgres (default `true`, needed for Neon) |
| `DATABASE_SYNCHRONIZE` | Optional. `true` lets TypeORM sync the schema on boot (slow on a remote database); off by default, use migrations |
| `SWAGGER_ENABLED` | Optional. `false` skips building Swagger in dev for a faster boot |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | Observability credentials |

## Database
The schema is managed by migrations (`npm run migration:run` builds first, then applies them). Tables, indexes and query notes are in [`DATABASE.md`](DATABASE.md).

## Running Locally
```bash
npm install
npm run start:dev
```
Then open http://localhost:3000/docs. Start `aidotio-ai` first if you want chat and uploads to work.

## Scripts
| Command | What it does |
| --- | --- |
| `npm run build` | Compile to `dist/` (SWC, with a type check) |
| `npm run start:prod` | Run the compiled build |
| `npm run migration:run` | Apply pending migrations (also `migration:show`, `migration:generate`, `migration:revert`) |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests |

## Project Layout
```
aidotio-api/
├── src/
│   ├── main.ts, app.module.ts      bootstrap (Swagger, CORS, versioning) and root module
│   ├── auth/                       sign-up / sign-in, JWT provider, DTOs
│   ├── users/                      profile endpoints, user and profile entities
│   ├── projects/                   projects CRUD
│   ├── chat/                       chat sessions (saved chats), title helper
│   ├── rag/                        proxy to the AI service: ask, SSE stream, documents
│   ├── health/                     health check (database + AI service ping)
│   ├── database/                   data source and migrations
│   └── common/                     base entity and repository, guards, pipes, validators
├── test/                           end-to-end tests (auth, chat, profile)
├── DATABASE.md                     tables and indexes
├── .env.example
└── nest-cli.json, vitest configs
```
