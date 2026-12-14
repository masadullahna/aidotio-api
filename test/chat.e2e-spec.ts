import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { INestApplication } from '@nestjs/common';
import { HttpClient } from '@nestjs/http-client';
import request from 'supertest';
import { RagController } from '../src/rag/rag.controller.js';
import { RagService } from '../src/rag/rag.service.js';
import { ChatSessionRepository } from '../src/chat/repositories/chat-session.repository.js';
import { ProjectRepository } from '../src/projects/repositories/project.repository.js';
import { createTestApp, createUserWithToken, type FakeUserRepository } from './helpers/test-app.js';

const AI_URL = 'http://ai.test';
const INTERNAL_KEY = 'test-internal-key';

interface StoredSession {
  id: string;
  userId: string;
  projectId?: string | null;
  title: string;
  messages: Array<{ sender: string; text: string; citations?: string[] }>;
}

/** In-memory ChatSessionRepository with the same ownership rule as the real one: lookups always include the user id. */
class FakeChatSessions {
  sessions: StoredSession[] = [];

  findByUserId = vi.fn(async (userId: string, projectId: string) =>
    this.sessions.filter((s) => s.userId === userId && s.projectId === projectId),
  );

  findSession = vi.fn(async (id: string, userId: string) =>
    this.sessions.find((s) => s.id === id && s.userId === userId) ?? null,
  );

  appendMessage = vi.fn(async (sessionId: string, userId: string, message: StoredSession['messages'][number]) => {
    let session = this.sessions.find((s) => s.id === sessionId && s.userId === userId);
    if (!session) {
      session = { id: sessionId, userId, title: message.text, messages: [] };
      this.sessions.push(session);
    }
    session.messages.push(message);
  });
}

/** Projects by id with their owner; mirrors the owner-scoped lookup of the real repository. */
class FakeProjects {
  projects: Array<{ id: string; userId: string }> = [];
  findProject = vi.fn(async (id: string, userId: string) =>
    this.projects.find((p) => p.id === id && p.userId === userId) ?? null,
  );
}

const http = { post: vi.fn(), get: vi.fn(), delete: vi.fn() };

describe('Chat and document routes', () => {
  let app: INestApplication;
  let users: FakeUserRepository;
  const sessions = new FakeChatSessions();
  const projects = new FakeProjects();
  let aliceProject: string;
  let bobProject: string;
  let alice: { id: string; token: string };
  let bob: { id: string; token: string };
  const env = { url: process.env.AI_SERVICE_URL, key: process.env.INTERNAL_API_KEY };

  beforeAll(async () => {
    // RagService reads these when it is constructed.
    process.env.AI_SERVICE_URL = AI_URL;
    process.env.INTERNAL_API_KEY = INTERNAL_KEY;

    const created = await createTestApp({
      controllers: [RagController],
      providers: [
        RagService,
        { provide: HttpClient, useValue: http },
        { provide: ChatSessionRepository, useValue: sessions },
        { provide: ProjectRepository, useValue: projects },
      ],
    });
    app = created.app;
    users = created.users;

    const a = await createUserWithToken(app, users, 'alice');
    const b = await createUserWithToken(app, users, 'bob');
    alice = { id: a.user.id, token: a.token };
    bob = { id: b.user.id, token: b.token };
    aliceProject = randomUUID();
    bobProject = randomUUID();
    projects.projects = [
      { id: aliceProject, userId: alice.id },
      { id: bobProject, userId: bob.id },
    ];
  });

  afterAll(async () => {
    await app.close();
    process.env.AI_SERVICE_URL = env.url;
    process.env.INTERNAL_API_KEY = env.key;
  });

  beforeEach(() => {
    sessions.sessions = [];
    vi.clearAllMocks();
    vi.unstubAllGlobals();
  });

  const q = (id: string) => `?projectId=${id}`;
  const as = (user: { token: string }) => ({ Authorization: `Bearer ${user.token}` });

  describe('authentication', () => {
    it.each([
      ['GET', `/chat/sessions?projectId=${randomUUID()}`],
      ['GET', `/chat/sessions/${randomUUID()}`],
      ['POST', '/chat/ask'],
      ['POST', '/chat/index'],
      ['POST', `/chat/documents?projectId=${randomUUID()}`],
      ['GET', `/chat/documents?projectId=${randomUUID()}`],
      ['DELETE', `/chat/documents/a.md?projectId=${randomUUID()}`],
      ['POST', `/chat/documents/a.md/reindex?projectId=${randomUUID()}`],
    ])('%s %s returns 401 without a token', async (method, path) => {
      const server = app.getHttpServer();
      const call = { GET: request(server).get(path), POST: request(server).post(path), DELETE: request(server).delete(path) };
      await call[method as 'GET' | 'POST' | 'DELETE'].expect(401);
      expect(http.post).not.toHaveBeenCalled();
    });
  });

  describe('POST /chat/ask', () => {
    const aiAnswer = { question: 'q', answer: 'Use a controller.', citations: ['nestjs_controllers.md'], is_refusal: false, retrieved_passages: [] };

    it('forwards the question to the AI service with the internal key and a default top_k of 3', async () => {
      http.post.mockResolvedValueOnce({ data: aiAnswer });

      const res = await request(app.getHttpServer())
        .post('/chat/ask')
        .set(as(alice))
        .send({ question: 'What is a controller?', projectId: aliceProject })
        .expect(200);

      expect(res.body.answer).toBe('Use a controller.');
      expect(http.post).toHaveBeenCalledWith(`${AI_URL}/query`, {
        headers: { 'x-internal-key': INTERNAL_KEY },
        json: { question: 'What is a controller?', project_id: aliceProject, top_k: 3 },
      });
    });

    it('saves the question and the answer under the signed-in user when a session id is given', async () => {
      http.post.mockResolvedValueOnce({ data: aiAnswer });
      const sessionId = randomUUID();

      await request(app.getHttpServer())
        .post('/chat/ask')
        .set(as(alice))
        .send({ question: 'What is a controller?', projectId: aliceProject, sessionId })
        .expect(200);

      expect(sessions.appendMessage).toHaveBeenCalledTimes(2);
      expect(sessions.appendMessage.mock.calls[0].slice(0, 2)).toEqual([sessionId, alice.id]);
      expect(sessions.sessions[0].messages.map((m) => m.sender)).toEqual(['user', 'assistant']);
      expect(sessions.sessions[0].messages[1].citations).toEqual(['nestjs_controllers.md']);
    });

    it('does not save anything without a session id', async () => {
      http.post.mockResolvedValueOnce({ data: aiAnswer });
      await request(app.getHttpServer()).post('/chat/ask').set(as(alice)).send({ question: 'hi', projectId: aliceProject }).expect(200);
      expect(sessions.appendMessage).not.toHaveBeenCalled();
    });

    it.each([
      ['an empty question', { question: '', projectId: randomUUID() }],
      ['a question over 2000 characters', { question: 'x'.repeat(2001), projectId: randomUUID() }],
      ['a top_k of 0', { question: 'hi', projectId: randomUUID(), top_k: 0 }],
      ['a top_k above 20', { question: 'hi', projectId: randomUUID(), top_k: 21 }],
      ['a session id that is not a UUID', { question: 'hi', projectId: randomUUID(), sessionId: 'abc' }],
      ['no project id', { question: 'hi' }],
      ['a project id that is not a UUID', { question: 'hi', projectId: 'abc' }],
      ['an undeclared field', { question: 'hi', projectId: randomUUID(), userId: 'someone-else' }],
    ])('rejects %s with 400 and never calls the AI service', async (_label, body) => {
      await request(app.getHttpServer()).post('/chat/ask').set(as(alice)).send(body).expect(400);
      expect(http.post).not.toHaveBeenCalled();
    });

    it('answers 500 with a generic message and does not leak the upstream error', async () => {
      http.post.mockRejectedValueOnce(new Error('connect ECONNREFUSED 10.0.0.5:8000'));
      const res = await request(app.getHttpServer()).post('/chat/ask').set(as(alice)).send({ question: 'hi', projectId: aliceProject }).expect(500);
      expect(JSON.stringify(res.body)).not.toContain('ECONNREFUSED');
      expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
    });
  });

  describe('project ownership', () => {
    it('refuses to ask, list, upload, delete or reindex in another user\'s project and never calls the AI service', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const server = app.getHttpServer();
      await request(server).post('/chat/ask').set(as(alice)).send({ question: 'hi', projectId: bobProject }).expect(404);
      await request(server).post('/chat/ask/stream').set(as(alice)).send({ question: 'hi', projectId: bobProject }).expect(404);
      await request(server).get(`/chat/documents${q(bobProject)}`).set(as(alice)).expect(404);
      await request(server).delete(`/chat/documents/a.md${q(bobProject)}`).set(as(alice)).expect(404);
      await request(server).post(`/chat/documents/a.md/reindex${q(bobProject)}`).set(as(alice)).expect(404);
      await request(server)
        .post(`/chat/documents${q(bobProject)}`)
        .set(as(alice))
        .attach('file', Buffer.from('# x'), { filename: 'a.md', contentType: 'text/markdown' })
        .expect(404);
      expect(http.post).not.toHaveBeenCalled();
      expect(http.get).not.toHaveBeenCalled();
      expect(http.delete).not.toHaveBeenCalled();
      expect(fetchMock).not.toHaveBeenCalled();
      expect(sessions.appendMessage).not.toHaveBeenCalled();
    });

    it('rejects a missing or malformed projectId on document routes with 400', async () => {
      await request(app.getHttpServer()).get('/chat/documents').set(as(alice)).expect(400);
      await request(app.getHttpServer()).get('/chat/documents?projectId=abc').set(as(alice)).expect(400);
    });
  });

  describe('sessions', () => {
    const seed = () => {
      sessions.sessions = [
        { id: randomUUID(), userId: alice.id, projectId: aliceProject, title: 'alice chat 1', messages: [] },
        { id: randomUUID(), userId: alice.id, projectId: aliceProject, title: 'alice chat 2', messages: [] },
        { id: randomUUID(), userId: bob.id, projectId: bobProject, title: 'bob chat', messages: [{ sender: 'user', text: 'bob secret' }] },
      ];
    };

    it('lists only the signed-in user\'s sessions, using the id from the token', async () => {
      seed();
      const res = await request(app.getHttpServer()).get(`/chat/sessions${q(aliceProject)}`).set(as(alice)).expect(200);
      expect(res.body.map((s: StoredSession) => s.title)).toEqual(['alice chat 1', 'alice chat 2']);
      expect(sessions.findByUserId).toHaveBeenCalledWith(alice.id, aliceProject, undefined, undefined);
    });

    it('passes the page size and offset on to the repository, and rejects non-numbers', async () => {
      seed();
      await request(app.getHttpServer()).get(`/chat/sessions${q(aliceProject)}&limit=5&offset=10`).set(as(alice)).expect(200);
      expect(sessions.findByUserId).toHaveBeenCalledWith(alice.id, aliceProject, 5, 10);
      await request(app.getHttpServer()).get(`/chat/sessions${q(aliceProject)}&limit=abc`).set(as(alice)).expect(400);
    });

    it('answers 404 when listing sessions of another user\'s project', async () => {
      seed();
      await request(app.getHttpServer()).get(`/chat/sessions${q(bobProject)}`).set(as(alice)).expect(404);
      expect(sessions.findByUserId).not.toHaveBeenCalled();
    });

    it('returns one of the user\'s own sessions with its messages', async () => {
      seed();
      const own = sessions.sessions[2];
      const res = await request(app.getHttpServer()).get(`/chat/sessions/${own.id}`).set(as(bob)).expect(200);
      expect(res.body.messages[0].text).toBe('bob secret');
    });

    it('answers 404 for another user\'s session, without revealing its content', async () => {
      seed();
      const bobsId = sessions.sessions[2].id;
      const res = await request(app.getHttpServer()).get(`/chat/sessions/${bobsId}`).set(as(alice)).expect(404);
      expect(JSON.stringify(res.body)).not.toContain('bob secret');
    });

    it('answers 404 for a session that does not exist', async () => {
      await request(app.getHttpServer()).get(`/chat/sessions/${randomUUID()}`).set(as(alice)).expect(404);
    });
  });

  describe('POST /chat/ask/stream', () => {
    const sse = (event: object) => `data: ${JSON.stringify(event)}\n\n`;

    it('streams the answer and saves the full reply once, even when events are split across chunks', async () => {
      const whole = Buffer.from(
        sse({ type: 'meta', citations: ['nestjs_providers.md'] }) +
          sse({ type: 'token', token: 'Providers ' }) +
          sse({ type: 'token', token: 'are injectable – ' }) +
          sse({ type: 'token', token: 'نعم.' }) +
          'data: [DONE]\n\n',
      );
      // Cut in the middle of an event and in the middle of a multi-byte character.
      const cut1 = whole.indexOf('injectable') + 4;
      const cut2 = whole.indexOf(Buffer.from('–')) + 1;
      http.post.mockResolvedValueOnce({
        data: Readable.from([whole.subarray(0, cut1), whole.subarray(cut1, cut2), whole.subarray(cut2)]),
      });
      const sessionId = randomUUID();

      const res = await request(app.getHttpServer())
        .post('/chat/ask/stream')
        .set(as(alice))
        .send({ question: 'What is a provider?', projectId: aliceProject, sessionId })
        .expect(200);

      expect(res.headers['content-type']).toContain('text/event-stream');
      expect(http.post).toHaveBeenCalledWith(
        `${AI_URL}/query/stream`,
        expect.objectContaining({ headers: { 'x-internal-key': INTERNAL_KEY }, responseType: 'stream' }),
      );

      await vi.waitFor(() => {
        const saved = sessions.sessions[0]?.messages.filter((m) => m.sender === 'assistant');
        expect(saved).toHaveLength(1);
        expect(saved[0].text).toBe('Providers are injectable – نعم.');
        expect(saved[0].citations).toEqual(['nestjs_providers.md']);
      });
      expect(sessions.sessions[0].messages[0]).toMatchObject({ sender: 'user', text: 'What is a provider?' });
    });

    it('survives a failure while saving the reply', async () => {
      http.post.mockResolvedValueOnce({ data: Readable.from([Buffer.from(sse({ type: 'token', token: 'ok' }))]) });
      sessions.appendMessage.mockImplementationOnce(async (sessionId, userId, message) => {
        sessions.sessions.push({ id: sessionId, userId, title: message.text, messages: [message] });
        return sessions.sessions[0];
      });
      sessions.appendMessage.mockRejectedValueOnce(new Error('db down'));

      await request(app.getHttpServer())
        .post('/chat/ask/stream')
        .set(as(alice))
        .send({ question: 'hi', projectId: aliceProject, sessionId: randomUUID() })
        .expect(200);

      await vi.waitFor(() => expect(sessions.appendMessage).toHaveBeenCalledTimes(2));
      // The app is still serving requests.
      await request(app.getHttpServer()).get(`/chat/sessions${q(aliceProject)}`).set(as(alice)).expect(200);
    });

    it('ends the response instead of crashing when the AI stream errors', async () => {
      const broken = new Readable({ read() {} });
      http.post.mockResolvedValueOnce({ data: broken });

      const pending = request(app.getHttpServer()).post('/chat/ask/stream').set(as(alice)).send({ question: 'hi', projectId: aliceProject });
      setTimeout(() => broken.destroy(new Error('upstream reset')), 20);

      await pending;
      await request(app.getHttpServer()).get(`/chat/sessions${q(aliceProject)}`).set(as(alice)).expect(200);
    });
  });

  describe('documents', () => {
    const internal = { 'x-internal-key': INTERNAL_KEY };

    it('forwards an uploaded file to POST /documents on the AI service', async () => {
      const fetchMock = vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({ status: 'success', filename: 'guide.md', indexed_chunks: 4 }),
      }));
      vi.stubGlobal('fetch', fetchMock);

      const res = await request(app.getHttpServer())
        .post(`/chat/documents${q(aliceProject)}`)
        .set(as(alice))
        .attach('file', Buffer.from('# Guide\n\nHello'), { filename: 'guide.md', contentType: 'text/markdown' })
        .expect(200);

      expect(res.body.indexed_chunks).toBe(4);
      const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
      expect(url).toBe(`${AI_URL}/documents`);
      expect(init.method).toBe('POST');
      expect(init.headers).toEqual(internal);
      expect((init.body as FormData).get('file')).toBeInstanceOf(Blob);
      expect((init.body as FormData).get('project_id')).toBe(aliceProject);
    });

    it('rejects a request without a file with 400', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      await request(app.getHttpServer()).post(`/chat/documents${q(aliceProject)}`).set(as(alice)).expect(400);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('rejects a file over 10 MB before it reaches the AI service', async () => {
      const fetchMock = vi.fn();
      vi.stubGlobal('fetch', fetchMock);
      const res = await request(app.getHttpServer())
        .post(`/chat/documents${q(aliceProject)}`)
        .set(as(alice))
        .attach('file', Buffer.alloc(10_000_001, 'a'), { filename: 'big.md', contentType: 'text/markdown' });
      expect(res.status).toBe(413);
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('turns a 4xx from the AI service into a 400 with its reason', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 400, json: async () => ({ detail: 'Unsupported file type.' }) })));
      const res = await request(app.getHttpServer())
        .post(`/chat/documents${q(aliceProject)}`)
        .set(as(alice))
        .attach('file', Buffer.from('x'), { filename: 'a.exe', contentType: 'application/octet-stream' })
        .expect(400);
      expect(res.body.message).toBe('Unsupported file type.');
    });

    it('turns a 5xx from the AI service into a generic 500', async () => {
      vi.stubGlobal('fetch', vi.fn(async () => ({ ok: false, status: 502, json: async () => ({ detail: 'traceback at /srv/app/db.py' }) })));
      const res = await request(app.getHttpServer())
        .post(`/chat/documents${q(aliceProject)}`)
        .set(as(alice))
        .attach('file', Buffer.from('# hi'), { filename: 'a.md', contentType: 'text/markdown' })
        .expect(500);
      expect(JSON.stringify(res.body)).not.toContain('traceback');
    });

    it('lists documents through GET /documents', async () => {
      http.get.mockResolvedValueOnce({ data: { documents: [{ filename: 'a.md', chunks: 2 }] } });
      const res = await request(app.getHttpServer()).get(`/chat/documents${q(aliceProject)}`).set(as(alice)).expect(200);
      expect(res.body.documents).toEqual([{ filename: 'a.md', chunks: 2 }]);
      expect(http.get).toHaveBeenCalledWith(`${AI_URL}/documents?project_id=${aliceProject}`, { headers: internal });
    });

    it('deletes a document, URL-encoding the filename', async () => {
      http.delete.mockResolvedValueOnce({ data: { status: 'success', deleted_chunks: 2 } });
      await request(app.getHttpServer()).delete(`/chat/documents/my%20notes.md${q(aliceProject)}`).set(as(alice)).expect(200);
      expect(http.delete).toHaveBeenCalledWith(`${AI_URL}/documents/my%20notes.md?project_id=${aliceProject}`, { headers: internal });
    });

    it('reindexes a document through POST /documents/:filename/reindex', async () => {
      http.post.mockResolvedValueOnce({ data: { status: 'success', indexed_chunks: 3 } });
      const res = await request(app.getHttpServer()).post(`/chat/documents/my%20notes.md/reindex${q(aliceProject)}`).set(as(alice)).expect(200);
      expect(res.body.indexed_chunks).toBe(3);
      expect(http.post).toHaveBeenCalledWith(`${AI_URL}/documents/my%20notes.md/reindex?project_id=${aliceProject}`, { headers: internal });
    });

    it('answers a document failure with a generic 500', async () => {
      http.delete.mockRejectedValueOnce(new Error('ECONNREFUSED 10.0.0.5'));
      const res = await request(app.getHttpServer()).delete(`/chat/documents/a.md${q(aliceProject)}`).set(as(alice)).expect(500);
      expect(JSON.stringify(res.body)).not.toContain('10.0.0.5');
    });
  });
});
