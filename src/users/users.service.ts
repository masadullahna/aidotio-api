import { Injectable } from '@nestjs/common';
import { UserRepository } from './repositories/user.repository.js';
import type { UpdateProfileDto } from './dto/user.dto.js';
import type { IProfile } from '../common/interfaces/entities.interface.js';

/** Contract for user profile operations. */
export interface IUsersService {
  updateProfile(userId: string, dto: UpdateProfileDto): Promise<IProfile>;
}

/** Business logic for user profiles. */
@Injectable()
export class UsersService implements IUsersService {
  constructor(private readonly userRepository: UserRepository) {}

  /** Updates the given user's profile and returns it. */
  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<IProfile> {
    return this.userRepository.updateProfile(userId, dto);
  }
}
