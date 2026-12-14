import {
  Injectable,
  ConflictException,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { PasswordHasher, TokenService } from '@nestjs/authentication';
import { UserRepository } from '../users/repositories/user.repository.js';
import { SignUpDto, SignInDto } from './dto/auth.dto.js';
import type { ISignInResponse, IUser } from '../common/interfaces/entities.interface.js';
import type { User } from '../users/entities/user.entity.js';

/** True for a Postgres unique-constraint violation (SQLSTATE 23505), as raised by TypeORM or the driver. */
export function isUniqueViolation(error: unknown): boolean {
  const e = error as { code?: string; driverError?: { code?: string } } | null;
  return e?.code === '23505' || e?.driverError?.code === '23505';
}

/** Contract for account registration, sign-in and current-user lookup. */
export interface IAuthService {
  signUp(dto: SignUpDto): Promise<ISignInResponse>;
  signIn(dto: SignInDto): Promise<ISignInResponse>;
  getMe(userId: string): Promise<IUser>;
  toMe(user: User): IUser;
}

/** Handles account creation and credential verification, issuing JWT access tokens. */
@Injectable()
export class AuthService implements IAuthService {
  private readonly hasher = new PasswordHasher();

  constructor(
    private readonly userRepository: UserRepository,
    private readonly tokenService: TokenService,
  ) {}

  /** Creates a user with an empty profile and signs them in. Throws ConflictException if the email or username is taken. */
  async signUp(dto: SignUpDto): Promise<ISignInResponse> {
    const normalizedEmail = dto.email.toLowerCase().trim();
    const rawUsername = dto.username.trim();

    const existing = await this.userRepository.findByUsernameOrEmail(
      rawUsername,
      normalizedEmail,
    );
    if (existing) {
      throw this.conflictFor(existing.email, normalizedEmail);
    }

    const hashedPassword = await this.hasher.hash(dto.password);

    let savedUser: User;
    try {
      savedUser = await this.userRepository.createUserWithProfile(
        rawUsername,
        normalizedEmail,
        hashedPassword,
      );
    } catch (error) {
      // Two sign-ups can pass the check above together; the database's unique index stops the second one.
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.userRepository.findByUsernameOrEmail(rawUsername, normalizedEmail);
      throw this.conflictFor(winner?.email, normalizedEmail);
    }

    const token = await this.tokenService.issue(savedUser.id, {
      claims: {
        username: savedUser.username,
        email: savedUser.email,
        sub: savedUser.id,
      },
    });

    return {
      message: 'Account created successfully',
      user: {
        id: savedUser.id,
        username: savedUser.username,
        email: savedUser.email,
        isActive: savedUser.isActive,
        profile: savedUser.profile,
      },
      token: token as any,
    };
  }

  /** Names which of the two unique fields collided; falls back to a generic message when the winner cannot be found. */
  private conflictFor(existingEmail: string | undefined, email: string): ConflictException {
    if (existingEmail === undefined) {
      return new ConflictException('Username or email is already registered');
    }
    return new ConflictException(
      existingEmail === email ? 'Email is already registered' : 'Username is already taken',
    );
  }

  /** Verifies the password for a username or email identifier. Throws UnauthorizedException on any mismatch, without revealing which part was wrong. */
  async signIn(dto: SignInDto): Promise<ISignInResponse> {
    const user = await this.userRepository.findByIdentifier(dto.identifier);

    if (!user) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const isPasswordValid = await this.hasher.verify(dto.password, user.password);

    if (!isPasswordValid) {
      throw new UnauthorizedException('Invalid credentials');
    }

    const token = await this.tokenService.issue(user.id, {
      claims: {
        username: user.username,
        email: user.email,
        sub: user.id,
      },
    });

    return {
      message: 'Signed in successfully',
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        isActive: user.isActive,
        profile: user.profile,
      },
      token: token as any,
    };
  }

  /** Loads a user with their profile. Throws NotFoundException if the user no longer exists. */
  async getMe(userId: string): Promise<IUser> {
    const user = await this.userRepository.findByIdWithProfile(userId);
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return this.toMe(user);
  }

  /** The public view of a user that is already loaded, e.g. by the JWT guard. */
  toMe(user: User): IUser {
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      isActive: user.isActive,
      profile: user.profile,
    };
  }
}
