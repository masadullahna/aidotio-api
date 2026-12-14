import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { SignInDto, SignUpDto } from './auth.dto.js';

/** Runs the same transform + validation the global pipe applies and returns the failing property names. */
async function failures<T extends object>(cls: new () => T, body: Record<string, unknown>) {
  const instance = plainToInstance(cls, body);
  const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
  return { instance, failed: errors.map((e) => e.property) };
}

const validSignUp = { username: 'asad_01', email: 'asad@aidotio.com', password: 'StrongPass123!' };

describe('SignUpDto', () => {
  it('accepts a valid body', async () => {
    expect((await failures(SignUpDto, validSignUp)).failed).toEqual([]);
  });

  it('trims the username and trims + lowercases the email', async () => {
    const { instance, failed } = await failures(SignUpDto, {
      ...validSignUp,
      username: '  asad_01  ',
      email: '  Asad@AIdotIO.com ',
    });
    expect(failed).toEqual([]);
    expect(instance.username).toBe('asad_01');
    expect(instance.email).toBe('asad@aidotio.com');
  });

  it.each([
    ['a single character', 'a'],
    ['illegal characters', 'bad name!'],
    ['reserved word', 'upload'],
    ['reserved word in another case', 'UPLOAD'],
    ['only spaces', '   '],
  ])('rejects a username that is %s', async (_label, username) => {
    expect((await failures(SignUpDto, { ...validSignUp, username })).failed).toContain('username');
  });

  it.each([
    ['not an email', 'not-an-email'],
    ['longer than 254 characters', `${'a'.repeat(250)}@x.com`],
    ['a number', 12345],
  ])('rejects an email that is %s', async (_label, email) => {
    expect((await failures(SignUpDto, { ...validSignUp, email })).failed).toContain('email');
  });

  it.each([
    ['no uppercase', 'strongpass123!'],
    ['no number', 'StrongPass!!!'],
    ['no symbol', 'StrongPass1234'],
    ['too short', 'Aa1!'],
    ['longer than 128 characters', `Aa1!${'x'.repeat(130)}`],
  ])('rejects a password with %s', async (_label, password) => {
    expect((await failures(SignUpDto, { ...validSignUp, password })).failed).toContain('password');
  });

  it('rejects fields it does not declare', async () => {
    const { failed } = await failures(SignUpDto, { ...validSignUp, isAdmin: true });
    expect(failed).toContain('isAdmin');
  });
});

describe('SignInDto', () => {
  it('accepts a username or an email as identifier', async () => {
    expect((await failures(SignInDto, { identifier: 'asad_01', password: 'x' })).failed).toEqual([]);
    expect((await failures(SignInDto, { identifier: 'asad@aidotio.com', password: 'x' })).failed).toEqual([]);
  });

  it('trims the identifier', async () => {
    const { instance } = await failures(SignInDto, { identifier: '  asad_01 ', password: 'x' });
    expect(instance.identifier).toBe('asad_01');
  });

  it('rejects empty, oversized and non-string values', async () => {
    expect((await failures(SignInDto, { identifier: '', password: 'x' })).failed).toContain('identifier');
    expect((await failures(SignInDto, { identifier: 'a'.repeat(255), password: 'x' })).failed).toContain('identifier');
    expect((await failures(SignInDto, { identifier: 'asad', password: '' })).failed).toContain('password');
    expect((await failures(SignInDto, { identifier: 'asad', password: 'x'.repeat(129) })).failed).toContain('password');
    expect((await failures(SignInDto, { identifier: { $ne: null }, password: 'x' })).failed).toContain('identifier');
  });
});
