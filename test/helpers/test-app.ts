import { randomUUID } from 'node:crypto';
import type { INestApplication, Provider, Type } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AuthenticationModule, TokenService } from '@nestjs/authentication';
import { NodeAdapter } from '@nestjs/platform-node';
import { JwtAuthProvider } from '../../src/auth/providers/jwt-auth.provider.js';
import { UserRepository } from '../../src/users/repositories/user.repository.js';
import { createAppValidationPipe } from '../../src/common/pipes/app-validation.pipe.js';

export interface FakeUser {
  id: string;
  username: string;
  email: string;
  password: string;
  isActive: boolean;
  profile: { id: string; firstName: string | null; lastName: string | null; mobilePhone: string | null };
}

/** In-memory stand-in for UserRepository, so tests never touch a database. It enforces unique username/email like the real indexes. */
export class FakeUserRepository {
  users: FakeUser[] = [];

  updateProfile = vi.fn(async (userId: string, dto: Record<string, unknown>) => ({ userId, ...dto }));

  async findByUsernameOrEmail(username: string, email: string) {
    return this.users.find((u) => u.username === username || u.email === email) ?? null;
  }

  async createUserWithProfile(username: string, email: string, password: string) {
    const lowered = email.toLowerCase().trim();
    if (this.users.some((u) => u.username === username || u.email === lowered)) {
      throw Object.assign(new Error('duplicate key value violates unique constraint'), { code: '23505' });
    }
    const user: FakeUser = {
      id: randomUUID(),
      username,
      email: lowered,
      password,
      isActive: true,
      profile: { id: randomUUID(), firstName: null, lastName: null, mobilePhone: null },
    };
    this.users.push(user);
    return user;
  }

  async findByIdentifier(identifier: string) {
    const trimmed = identifier.trim();
    const lower = trimmed.toLowerCase();
    return this.users.find((u) => u.email === lower || u.username === trimmed) ?? null;
  }

  async findByIdWithProfile(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }

  async findAuthUser(id: string) {
    return this.findByIdWithProfile(id);
  }
}

/** Pulls the bearer string out of the token field, whatever shape the token service returns it in. */
export function accessTokenOf(token: unknown): string {
  if (typeof token === 'string') return token;
  const t = token as Record<string, string>;
  return t.accessToken ?? t.access_token ?? t.token;
}

/**
 * Builds a Nest app with the real JWT guard and the same validation pipe as production, a fake
 * user repository, and whatever controllers and providers the test needs.
 */
export async function createTestApp(options: { controllers: Type<unknown>[]; providers?: Provider[] }) {
  const users = new FakeUserRepository();
  const moduleRef = await Test.createTestingModule({
    imports: [
      AuthenticationModule.forRoot({
        globalGuard: true,
        accessToken: { key: 'test-secret-that-is-at-least-32-characters-long', ttl: '1h' },
        refreshToken: false,
        allowInMemoryStorage: true,
      }),
    ],
    controllers: options.controllers,
    providers: [JwtAuthProvider, { provide: UserRepository, useValue: users }, ...(options.providers ?? [])],
  }).compile();

  const app: INestApplication = moduleRef.createNestApplication(new NodeAdapter());
  app.useGlobalPipes(createAppValidationPipe());
  await app.init();
  return { app, users };
}

/** Creates a user directly in the fake repository and returns a valid bearer token for them. */
export async function createUserWithToken(app: INestApplication, users: FakeUserRepository, username: string) {
  const user = await users.createUserWithProfile(username, `${username}@aidotio.com`, 'not-a-real-hash');
  const token = await app.get(TokenService).issue(user.id, {
    claims: { username: user.username, email: user.email, sub: user.id },
  });
  return { user, token: accessTokenOf(token) };
}
