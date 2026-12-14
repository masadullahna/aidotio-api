import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { UsersController } from '../src/users/users.controller.js';
import { UsersService } from '../src/users/users.service.js';
import { createTestApp, createUserWithToken, type FakeUserRepository } from './helpers/test-app.js';

describe('PATCH /users/profile', () => {
  let app: INestApplication;
  let users: FakeUserRepository;
  let token: string;
  let userId: string;

  beforeAll(async () => {
    const created = await createTestApp({ controllers: [UsersController], providers: [UsersService] });
    app = created.app;
    users = created.users;
    const signedIn = await createUserWithToken(app, users, 'profile_user');
    token = signedIn.token;
    userId = signedIn.user.id;
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    users.updateProfile.mockClear();
  });

  const patch = (body: object) =>
    request(app.getHttpServer()).patch('/users/profile').set('Authorization', `Bearer ${token}`).send(body);

  it('returns 401 without a token and updates nothing', async () => {
    await request(app.getHttpServer()).patch('/users/profile').send({ firstName: 'Asad' }).expect(401);
    expect(users.updateProfile).not.toHaveBeenCalled();
  });

  it('updates the signed-in user\'s profile, taking the user id from the token', async () => {
    const res = await patch({ firstName: 'Muhammad', lastName: 'Asad', mobilePhone: '+923001234567' }).expect(200);

    expect(users.updateProfile).toHaveBeenCalledWith(userId, {
      firstName: 'Muhammad',
      lastName: 'Asad',
      mobilePhone: '+923001234567',
    });
    expect(res.body.firstName).toBe('Muhammad');
  });

  it('accepts a partial update and an empty body', async () => {
    await patch({ lastName: 'Only' }).expect(200);
    expect(users.updateProfile).toHaveBeenLastCalledWith(userId, { lastName: 'Only' });
    await patch({}).expect(200);
  });

  it('lets blank strings through so the repository can clear the field', async () => {
    await patch({ firstName: '' }).expect(200);
    expect(users.updateProfile).toHaveBeenLastCalledWith(userId, { firstName: '' });
  });

  it.each([
    ['an invalid phone number', { mobilePhone: 'not-a-phone' }],
    ['a non-string name', { firstName: 12345 }],
    ['an object as a name', { lastName: { $ne: null } }],
    ['an undeclared field', { isActive: false }],
    ['someone else\'s user id', { userId: '00000000-0000-0000-0000-000000000000' }],
  ])('rejects %s with 400 and updates nothing', async (_label, body) => {
    await patch(body).expect(400);
    expect(users.updateProfile).not.toHaveBeenCalled();
  });
});
