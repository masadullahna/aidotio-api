# AIdotIO API (`aidotio-api`)

Backend gateway for the RAG Document Assistant, built with **NestJS 12**, **TypeORM + SQLite** and **JWT auth**. It handles users and chat history, and proxies questions and document uploads to the AI service ([`aidotio-ai`](https://github.com/masadullahna/aidotio-ai)).

```
aidotio-web  -->  aidotio-api (this repo)  -->  aidotio-ai
  React UI         auth, sessions, proxy         retrieval + LLM
```

## Features
- Sign up / sign in with a username or email, Scrypt password hashing, JWT access tokens.
- Global auth guard; only `/auth/*` and `/health` are public.
- Persistent chat sessions, with streaming answers (SSE) and automatic titles.
- Document upload, list and delete, proxied to the AI service.
- Profile update (`firstName`, `lastName`, `mobilePhone`).
- Health checks (memory, uptime, AI service ping).
- Rate limiting, CORS locked to `FRONTEND_URL`, 1 MB upload limit.
- Swagger UI at `/docs` (disabled in production).

## Endpoints
All routes live under `/api/v1`.

| Method | Path | Description |
| --- | --- | --- |
| POST | `/auth/sign-up`, `/auth/sign-in` | Create an account / get a token |
| PATCH | `/users/profile` | Update profile |
| POST | `/chat/ask` | Ask a question (JSON response) |
| POST | `/chat/ask/stream` | Ask a question (SSE stream) |
| GET | `/chat/sessions`, `/chat/sessions/:id` | List sessions / read one |
| POST | `/chat/documents/upload` | Upload a `.md` or `.txt` file |
| GET | `/chat/documents` | List indexed documents |
| DELETE | `/chat/documents/:filename` | Delete a document |
| GET | `/health` | Health check |

## Configuration
Copy `.env.example` to `.env` and set:

| Variable | Purpose |
| --- | --- |
| `PORT` | Server port (default `3000`) |
| `FRONTEND_URL` | Allowed CORS origin (default `http://localhost:5173`) |
| `AI_SERVICE_URL` | AI service address (default `http://127.0.0.1:8000`) |
| `DATABASE_NAME` | SQLite file (default `database.sqlite`) |
| `JWT_SECRET` | At least 32 random characters. The app will not start without it |
| `INTERNAL_API_KEY` | Must match `INTERNAL_API_KEY` in `aidotio-ai` |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | Observability credentials |

## Running Locally
```bash
npm install
npm run start:dev
```
Then open http://localhost:3000/docs. Start `aidotio-ai` first if you want chat and uploads to work.

## Scripts
| Command | What it does |
| --- | --- |
| `npm run build` | Compile to `dist/` |
| `npm run start:prod` | Run the compiled build |
| `npm run lint` | Lint with oxlint |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | End-to-end tests |
