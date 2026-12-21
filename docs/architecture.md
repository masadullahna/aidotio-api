# Architecture

The browser only talks to the API. The API keeps users, projects and chats. It asks the AI service for anything about documents and answers.

The AI service only accepts calls that have the shared `INTERNAL_API_KEY`. The browser never sees this key.

## How an answer is made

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
    A->>A: save the messages in the chat
```

## Folders

```
src/
  main.ts, app.module.ts    start-up (Swagger, CORS, versions) and root module
  auth/                     sign up, sign in, JWT
  users/                    profile
  projects/                 projects
  chat/                     saved chats
  rag/                      calls the AI service: ask, stream, documents
  health/                   health check
  database/                 data source and migrations
  common/                   shared base classes, guards, pipes
test/                       end-to-end tests
```

## Commands

| Command | What it does |
| --- | --- |
| `npm run build` | Build to `dist/` |
| `npm run start:prod` | Run the build |
| `npm run migration:run` | Apply database migrations |
| `npm run lint` | Check the code style |
| `npm test` | Unit tests |
| `npm run test:e2e` | End-to-end tests |
