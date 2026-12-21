# AIdotIO API (`aidotio-api`)

Backend gateway for a RAG document assistant, built with **NestJS 12**, **TypeORM + Postgres** and **JWT auth**. It handles users, projects and chat history, and passes questions and uploads to the AI service ([`aidotio-ai`](https://github.com/masadullahna/aidotio-ai)). The web client is [`aidotio-web`](https://github.com/masadullahna/aidotio-web), which also has the [demo video](https://github.com/masadullahna/aidotio-web#demo).

```mermaid
flowchart LR
    Web["Web app (React)"] -->|"JWT"| API["aidotio-api (NestJS)"]
    API -->|"users, projects, chats"| DB1[("Neon Postgres: API tables")]
    API -->|"X-Internal-Key"| AI["aidotio-ai (FastAPI)"]
    AI -->|"documents, chunks, vectors"| DB2[("Neon Postgres: pgvector")]
    AI -->|"prompt with context"| LLM["OpenRouter LLM"]
```

The step-by-step flow of one answer is in [`docs/architecture.md`](docs/architecture.md).

## Features
- Sign up and sign in with a username or email, Scrypt password hashing, JWT tokens. Only `/auth/*` and `/health` are public.
- Projects: documents and chats belong to one project, and answers use only that project's documents.
- Saved chat sessions with streaming answers (SSE) and automatic titles.
- Document upload, list, re-index and delete, passed on to the AI service.
- Rate limiting, CORS locked to `FRONTEND_URL`, 10 MB upload limit, health checks.

## API docs (Swagger)
Run the server and open `/docs` (development only). Every route has request and response schemas, status codes and an **Authorize** button for the JWT from `/auth/sign-in`. The raw spec is at `/docs/json`.

![Swagger overview](docs/screenshots/swagger-overview.png)

## Run it
Start `aidotio-ai` first if you want chat and uploads to work.
```bash
npm install
cp .env.example .env
npm run migration:run
npm run start:dev
```
Then open http://localhost:3000/docs. Tables and indexes are in [`DATABASE.md`](DATABASE.md); other commands are in [`docs/architecture.md`](docs/architecture.md).

| Variable | Purpose |
| --- | --- |
| `JWT_SECRET` | At least 32 random characters. The app will not start without it |
| `DATABASE_URL`, `DATABASE_URL_POOLED` | Postgres connection strings (direct for migrations, pooled at runtime) |
| `AI_SERVICE_URL` | AI service address (default `http://127.0.0.1:8000`) |
| `INTERNAL_API_KEY` | Must match `INTERNAL_API_KEY` in `aidotio-ai` |
| `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:5173`) |
| `PORT` | Server port (default `3000`) |
| `TRUST_PROXY` | Optional. `true` behind a reverse proxy so the rate limit uses `X-Forwarded-For` (leave off when the API is reachable directly) |
| `DATABASE_SSL`, `DATABASE_SYNCHRONIZE`, `SWAGGER_ENABLED` | Optional switches (SSL off for local Postgres; schema sync on boot; skip Swagger in dev) |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | Optional observability credentials |
