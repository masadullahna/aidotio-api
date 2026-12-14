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
  findAuthUser(id: string): Promise<User | null>;
  createUserWithProfile(username: string, email: string, hashedPassword: string): Promise<User>;
  updateProfile(userId: string, dto: UpdateProfileDto): Promise<Profile>;
}

/** How long the signed-in user stays cached, and the most users cached at once. */
const AUTH_CACHE_TTL_MS = 30_000;
const AUTH_CACHE_MAX = 500;

/** TypeORM repository for users. */
@Injectable()
export class UserRepository extends AbstractBaseRepository<User> implements IUserRepository {
  /** Users (with profile) recently loaded by the JWT guard, so most requests skip the database lookup. */
  private readonly authCache = new Map<string, { user: User; expires: number }>();

  constructor(private readonly dataSource: DataSource) {
    super(User, dataSource.createEntityManager());
  }

  /**
   * The user (with profile) behind a verified token, cached for 30 seconds. Changes made through this
   * repository clear the entry at once; a change made by another process shows up when the entry expires.
   */
  async findAuthUser(id: string): Promise<User | null> {
    const hit = this.authCache.get(id);
    if (hit && hit.expires > Date.now()) return hit.user;

    const user = await this.findByIdWithProfile(id);
    if (!user) {
      this.authCache.delete(id);
      return null;
    }
    if (this.authCache.size >= AUTH_CACHE_MAX) {
      this.authCache.delete(this.authCache.keys().next().value!);
    }
    this.authCache.set(id, { user, expires: Date.now() + AUTH_CACHE_TTL_MS });
    return user;
  }

  /** Marks the user as deleted and drops them from the auth cache. */
  override async softDeleteById(id: string): Promise<boolean> {
    this.authCache.delete(id);
    return super.softDeleteById(id);
  }

  /** Finds a user by email (case-insensitive) or exact username, including the password hash for credential checks. */
  async findByIdentifier(identifier: string): Promise<User | null> {
    const trimmed = identifier.trim();
    const lower = trimmed.toLowerCase();

    return this.createQueryBuilder('user')
      .addSelect('user.password')
      .leftJoinAndSelect('user.profile', 'profile')
      .where('user.email = :lowerEmail OR user.username = :exactUsername', {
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

  /** Creates a user and an empty profile in one transaction, so a failed profile never leaves a user behind. Email is stored lowercased. */
  async createUserWithProfile(
    username: string,
    email: string,
    hashedPassword: string,
  ): Promise<User> {
    return this.dataSource.transaction(async (manager) => {
      const user = manager.create(User, {
        username: username.trim(),
        email: email.toLowerCase().trim(),
        password: hashedPassword,
      });
      const savedUser = await manager.save(user);

      const profile = manager.create(Profile, { userId: savedUser.id });
      await manager.save(profile);

      savedUser.profile = profile;
      return savedUser;
    });
  }

  /** Updates only the provided profile fields (blank strings clear a field) with a single UPDATE and returns the profile. */
  async updateProfile(userId: string, dto: UpdateProfileDto): Promise<Profile> {
    const profileRepo = this.dataSource.getRepository(Profile);

    const changes: Partial<Pick<Profile, 'firstName' | 'lastName' | 'mobilePhone'>> = {};
    if (dto.firstName !== undefined) changes.firstName = dto.firstName.trim() || null;
    if (dto.lastName !== undefined) changes.lastName = dto.lastName.trim() || null;
    if (dto.mobilePhone !== undefined) changes.mobilePhone = dto.mobilePhone.trim() || null;

    this.authCache.delete(userId);

    if (Object.keys(changes).length > 0) {
      const updated = await profileRepo
        .createQueryBuilder()
        .update(Profile)
        .set(changes)
        .where('user_id = :userId', { userId })
        .returning('*')
        .execute();
      const row = updated.raw?.[0];
      if (row) {
        return profileRepo.create({
          id: row.id,
          userId: row.user_id,
          firstName: row.first_name,
          lastName: row.last_name,
          mobilePhone: row.mobile_phone,
          createdAt: row.created_at,
          updatedAt: row.updated_at,
        });
      }
    } else {
      const current = await profileRepo.findOne({ where: { userId } });
      if (current) return current;
    }

    // No profile row yet (normally one is created at sign-up): create it with the given fields.
    return profileRepo.save(profileRepo.create({ userId, ...changes }));
  }
}
