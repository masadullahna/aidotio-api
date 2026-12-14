import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { accessTokenOf, createTestApp, type FakeUserRepository } from './helpers/test-app.js';

// Real password hashing is deliberately slow, so give each test room.
vi.setConfig({ testTimeout: 30_000, hookTimeout: 30_000 });

const credentials = { username: 'asad_01', email: 'asad@aidotio.com', password: 'StrongPass123!' };

describe('Auth (sign-up, sign-in, me)', () => {
  let app: INestApplication;
  let repo: FakeUserRepository;

  beforeAll(async () => {
    const created = await createTestApp({ controllers: [AuthController], providers: [AuthService] });
    app = created.app;
    repo = created.users;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await app.close();
  });

  describe('POST /auth/sign-up', () => {
    it('creates the account, returns 201 with a token and never leaks the password', async () => {
      const res = await request(app.getHttpServer()).post('/auth/sign-up').send(credentials).expect(201);

      expect(res.body.message).toBe('Account created successfully');
      expect(res.body.user).toMatchObject({ username: 'asad_01', email: 'asad@aidotio.com', isActive: true });
      expect(res.body.user.profile).toBeDefined();
      expect(JSON.stringify(res.body)).not.toContain(credentials.password);
      expect(res.body.user.password).toBeUndefined();
      expect(accessTokenOf(res.body.token)).toBeTruthy();
    });

    it('stores the password hashed, not as plain text', async () => {
      const stored = repo.users.find((u) => u.username === 'asad_01');
      expect(stored).toBeDefined();
      expect(stored!.password).not.toBe(credentials.password);
      expect(stored!.password.length).toBeGreaterThan(credentials.password.length);
    });

    it('rejects a duplicate email regardless of letter case with 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/sign-up')
        .send({ ...credentials, username: 'someone_else', email: 'ASAD@Aidotio.com' })
        .expect(409);
      expect(res.body.message).toBe('Email is already registered');
    });

    it('rejects a duplicate username with 409', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/sign-up')
        .send({ ...credentials, email: 'other@aidotio.com' })
        .expect(409);
      expect(res.body.message).toBe('Username is already taken');
    });

    it.each([
      ['a weak password', { password: 'password' }],
      ['a reserved username', { username: 'upload' }],
      ['a single-character username', { username: 'a' }],
      ['an invalid email', { email: 'nope' }],
      ['an oversized password', { password: `Aa1!${'x'.repeat(200)}` }],
      ['an undeclared field', { isAdmin: true }],
    ])('rejects %s with 400', async (_label, override) => {
      await request(app.getHttpServer())
        .post('/auth/sign-up')
        .send({ ...credentials, username: 'fresh_user', email: 'fresh@aidotio.com', ...override })
        .expect(400);
    });

    it('does not create anyone when validation fails', () => {
      expect(repo.users).toHaveLength(1);
    });

    describe('two sign-ups racing past the duplicate check', () => {
      /** Makes the first lookup see nothing, as if the other request had not saved yet. */
      const raceTheCheck = () => vi.spyOn(repo, 'findByUsernameOrEmail').mockResolvedValueOnce(null);

      it('answers 409, not 500, when the database rejects the same username', async () => {
        raceTheCheck();
        const res = await request(app.getHttpServer())
          .post('/auth/sign-up')
          .send({ ...credentials, email: 'racer@aidotio.com' })
          .expect(409);
        expect(res.body.message).toBe('Username is already taken');
      });

      it('answers 409, not 500, when the database rejects the same email', async () => {
        raceTheCheck();
        const res = await request(app.getHttpServer())
          .post('/auth/sign-up')
          .send({ ...credentials, username: 'racer_two' })
          .expect(409);
        expect(res.body.message).toBe('Email is already registered');
      });

      it('still answers 500 for a database failure that is not a duplicate', async () => {
        vi.spyOn(repo, 'createUserWithProfile').mockRejectedValueOnce(new Error('connection lost'));
        const res = await request(app.getHttpServer())
          .post('/auth/sign-up')
          .send({ ...credentials, username: 'racer_three', email: 'three@aidotio.com' })
          .expect(500);
        expect(JSON.stringify(res.body)).not.toContain('connection lost');
      });
    });
  });

  describe('POST /auth/sign-in', () => {
    it('signs in with the username and returns 200 with a token', async () => {
      const res = await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ identifier: 'asad_01', password: credentials.password })
        .expect(200);

      expect(res.body.message).toBe('Signed in successfully');
      expect(res.body.user.username).toBe('asad_01');
      expect(res.body.user.password).toBeUndefined();
      expect(accessTokenOf(res.body.token)).toBeTruthy();
    });

    it('signs in with the email in any letter case', async () => {
      await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ identifier: '  Asad@AIDOTIO.com ', password: credentials.password })
        .expect(200);
    });

    it('answers a wrong password and an unknown user with the same 401', async () => {
      const wrongPassword = await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ identifier: 'asad_01', password: 'WrongPass123!' })
        .expect(401);
      const unknownUser = await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ identifier: 'nobody', password: credentials.password })
        .expect(401);

      expect(wrongPassword.body.message).toBe('Invalid credentials');
      expect(unknownUser.body.message).toBe('Invalid credentials');
    });

    it.each([
      ['an empty body', {}],
      ['an empty password', { identifier: 'asad_01', password: '' }],
      ['an object as identifier', { identifier: { $ne: null }, password: 'x' }],
      ['an oversized password', { identifier: 'asad_01', password: 'x'.repeat(200) }],
    ])('rejects %s with 400', async (_label, body) => {
      await request(app.getHttpServer()).post('/auth/sign-in').send(body).expect(400);
    });
  });

  describe('GET /auth/me', () => {
    it('returns the signed-in user, with the profile and no password', async () => {
      const signIn = await request(app.getHttpServer())
        .post('/auth/sign-in')
        .send({ identifier: 'asad_01', password: credentials.password })
        .expect(200);

      const res = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${accessTokenOf(signIn.body.token)}`)
        .expect(200);

      expect(res.body).toMatchObject({ username: 'asad_01', email: 'asad@aidotio.com', isActive: true });
      expect(res.body.profile).toBeDefined();
      expect(res.body.password).toBeUndefined();
    });

    it('works with the token handed out at sign-up', async () => {
      const other = {
        username: 'second_user',
        email: 'second@aidotio.com',
        password: 'StrongPass123!',
      };
      const signUp = await request(app.getHttpServer()).post('/auth/sign-up').send(other).expect(201);

      const res = await request(app.getHttpServer())
        .get('/auth/me')
        .set('Authorization', `Bearer ${accessTokenOf(signUp.body.token)}`)
        .expect(200);
      expect(res.body.username).toBe('second_user');
    });

    it('returns 401 without a token', async () => {
      await request(app.getHttpServer()).get('/auth/me').expect(401);
    });

    it('returns 401 for a garbage token', async () => {
      await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Bearer not.a.jwt').expect(401);
    });

    it('returns 401 for a malformed Authorization header', async () => {
      await request(app.getHttpServer()).get('/auth/me').set('Authorization', 'Token abc').expect(401);
    });
  });
});
