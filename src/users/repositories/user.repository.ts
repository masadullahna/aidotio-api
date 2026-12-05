import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AbstractBaseRepository, IBaseRepository } from '../../common/repositories/base.repository.js';
import { User } from '../entities/user.entity.js';
import { Profile } from '../entities/profile.entity.js';
import type { UpdateProfileDto } from '../dto/user.dto.js';

/** Persistence contract for users and their profiles. */
export interface IUserRepository extends IBaseRepository<User> {
  findByIdentifier(identifier: string): Promise<User | null>;
  findByUsernameOrEmail(username: string, email: string): Promise<User | null>;
  findByIdWithProfile(id: string): Promise<User | null>;
  createUserWithProfile(username: string, email: string, hashedPassword: string): Promise<User>;
  updateProfile(userId: string, dto: UpdateProfileDto): Promise<Profile>;
}

/** TypeORM repository for users. */
@Injectable()
export class UserRepository extends AbstractBaseRepository<User> implements IUserRepository {
  constructor(private readonly dataSource: DataSource) {
    super(User, dataSource.createEntityManager());
  }

  /** Finds a user by email (case-insensitive) or exact username, including the password hash for credential checks. */
  async findByIdentifier(identifier: string): Promise<User | null> {
    const trimmed = identifier.trim();
    const lower = trimmed.toLowerCase();

    return this.createQueryBuilder('user')
      .addSelect('user.password')
      .leftJoinAndSelect('user.profile', 'profile')
      .where('LOWER(user.email) = :lowerEmail OR user.username = :exactUsername', {
        lowerEmail: lower,
        exactUsername: trimmed,
      })
      .getOne();
  }

  /** Finds a user already using the given username or email. */
  async findByUsernameOrEmail(username: string, email: string): Promise<User | null> {
    return this.findOne({
      where: [{ username: username.trim() }, { email: email.toLowerCase().trim() }],
    });
  }

  /** Finds a user by id with their profile loaded. */
  async findByIdWithProfile(id: string): Promise<User | null> {
    return this.findOne({
      where: { id },
      relations: { profile: true },
    });
  }

  /** Creates a user and an empty profile. Email is stored lowercased. */
  async createUserWithProfile(
    username: string,
    email: string,
    hashedPassword: string,
  ): Promise<User> {
    const user = this.create({
      username: username.trim(),
      email: email.toLowerCase().trim(),
      password: hashedPassword,
    });

    const savedUser = await this.save(user);

    const profileRepo = this.dataSource.getRepository(Profile);
    const profile = profileRepo.create({
      userId: savedUser.id,
    });
    await profileRepo.save(profile);

    savedUser.profile = profile;
    return savedUser;
  }

  /** Updates only the provided profile fields; blank strings clear a field. */
  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<Profile> {
    const profileRepo = this.dataSource.getRepository(Profile);
    let profile = await profileRepo.findOne({ where: { userId } });

    if (!profile) {
      profile = profileRepo.create({ userId });
    }

    if (dto.firstName !== undefined) profile.firstName = dto.firstName.trim() || null;
    if (dto.lastName !== undefined) profile.lastName = dto.lastName.trim() || null;
    if (dto.mobilePhone !== undefined) profile.mobilePhone = dto.mobilePhone.trim() || null;

    return profileRepo.save(profile);
  }
}
