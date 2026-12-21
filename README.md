# AIdotIO API (`aidotio-api`)

The API for a document Q&A tool. It manages users, projects and chats, and sends questions and files to the AI service. Built with NestJS, Postgres and JWT.

Web app: [`aidotio-web`](https://github.com/masadullahna/aidotio-web) (has the [demo video](https://github.com/masadullahna/aidotio-web#demo)). AI service: [`aidotio-ai`](https://github.com/masadullahna/aidotio-ai).

```mermaid
flowchart LR
    Web["Web app (React)"] -->|"JWT"| API["aidotio-api (NestJS)"]
    API -->|"users, projects, chats"| DB1[("Neon Postgres: API tables")]
    API -->|"X-Internal-Key"| AI["aidotio-ai (FastAPI)"]
    AI -->|"documents, chunks, vectors"| DB2[("Neon Postgres: pgvector")]
    AI -->|"prompt with context"| LLM["OpenRouter LLM"]
```

How one answer is made: [`docs/architecture.md`](docs/architecture.md).

## Features
- Sign up and sign in with a username or email. Passwords are hashed. Tokens are JWT.
- Projects. Each project has its own documents and chats.
- Saved chats with streamed answers.
- Upload, list, re-index and delete documents.
- Rate limit, CORS, 10 MB upload limit.

## API docs
Run the server and open `/docs` (development only). Click **Authorize** and paste the token from `/auth/sign-in` to try any route.

![Swagger overview](docs/screenshots/swagger-overview.png)

## Run it
Start `aidotio-ai` first, so chat and uploads work.
```bash
npm install
cp .env.example .env
npm run migration:run
npm run start:dev
```
Open http://localhost:3000/docs. Tables: [`DATABASE.md`](DATABASE.md).

| Variable | What it is |
| --- | --- |
| `JWT_SECRET` | Secret for tokens. At least 32 characters |
| `DATABASE_URL`, `DATABASE_URL_POOLED` | Postgres addresses (direct, and pooled) |
| `AI_SERVICE_URL` | AI service address (default `http://127.0.0.1:8000`) |
| `INTERNAL_API_KEY` | Same value as in `aidotio-ai` |
| `FRONTEND_URL` | Web app address, for CORS (default `http://localhost:5173`) |
| `PORT` | Port (default `3000`) |
| `TRUST_PROXY` | Optional. Set `true` behind a proxy, so each user has their own rate limit |
| `DATABASE_SSL`, `DATABASE_SYNCHRONIZE`, `SWAGGER_ENABLED` | Optional switches |
| `OBSERVE_APP_KEY`, `OBSERVE_APP_SECRET` | Optional monitoring keys |

## License
MIT. See [LICENSE](LICENSE).
