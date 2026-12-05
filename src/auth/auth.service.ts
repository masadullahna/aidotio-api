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

/** Contract for account registration, sign-in and current-user lookup. */
export interface IAuthService {
  signUp(dto: SignUpDto): Promise<ISignInResponse>;
  signIn(dto: SignInDto): Promise<ISignInResponse>;
  getMe(userId: string): Promise<IUser>;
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
      if (existing.email === normalizedEmail) {
        throw new ConflictException('Email is already registered');
      }
      throw new ConflictException('Username is already taken');
    }

    const hashedPassword = await this.hasher.hash(dto.password);

    const savedUser = await this.userRepository.createUserWithProfile(
      rawUsername,
      normalizedEmail,
      hashedPassword,
    );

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
    return {
      id: user.id,
      username: user.username,
      email: user.email,
      isActive: user.isActive,
      profile: user.profile,
    };
  }
}
