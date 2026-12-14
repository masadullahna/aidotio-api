import { Injectable } from '@nestjs/common';
import {
  JwtBearerProvider,
  AuthenticationRegistry,
  type JwtClaims,
} from '@nestjs/authentication';
import { UserRepository } from '../../users/repositories/user.repository.js';
import { User } from '../../users/entities/user.entity.js';

/** Resolves the authenticated user from verified JWT claims and registers itself as a credential provider. */
@Injectable()
export class JwtAuthProvider extends JwtBearerProvider<User> {
  constructor(
    private readonly userRepository: UserRepository,
    registry: AuthenticationRegistry,
  ) {
    super();
    registry.registerProvider(this);
  }

  /** Loads the user (with profile, briefly cached) for the token subject, or null when the token has no subject. */
  async validate(claims: JwtClaims): Promise<User | null> {
    if (!claims.sub) return null;
    return this.userRepository.findAuthUser(claims.sub);
  }
}
