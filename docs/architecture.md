# Architecture

The browser only talks to the API. The API owns users, projects and chat history, and calls the AI service for everything about documents and answers. The AI service accepts calls only with the shared `INTERNAL_API_KEY`, which the browser never sees.

## An answer, step by step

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

## Project layout

```
src/
  main.ts, app.module.ts    bootstrap (Swagger, CORS, versioning) and root module
  auth/                     sign-up / sign-in, JWT provider, DTOs
  users/                    profile endpoints, user and profile entities
  projects/                 projects CRUD
  chat/                     chat sessions (saved chats), title helper
  rag/                      proxy to the AI service: ask, SSE stream, documents
  health/                   health check (database + AI service ping)
  database/                 data source and migrations
  common/                   base entity and repository, guards, pipes, validators
test/                       end-to-end tests (auth, chat, profile)
```

## Other commands

| Command | What it does |
| --- | --- |
| `npm run build` | Compile to `dist/` (SWC, with a type check) |
| `npm run start:prod` | Run the compiled build |
| `npm run migration:run` | Apply pending migrations (also `migration:show`, `migration:generate`, `migration:revert`) |
| `npm run lint` | Lint with oxlint |
| `npm test` / `npm run test:e2e` | Unit / end-to-end tests |
