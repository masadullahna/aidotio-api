import { Entity, Column, OneToOne, JoinColumn, type Relation } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity.js';
import type { IProfile } from '../../common/interfaces/entities.interface.js';
import { User } from './user.entity.js';

/** Personal details for a user, stored one-to-one with the user. */
@Entity('profiles')
export class Profile extends BaseEntity implements IProfile {
  @Column({ name: 'user_id', unique: true })
  userId!: string;

  @Column({ name: 'first_name', nullable: true, type: 'varchar' })
  firstName?: string | null;

  @Column({ name: 'last_name', nullable: true, type: 'varchar' })
  lastName?: string | null;

  @Column({ name: 'mobile_phone', nullable: true, type: 'varchar' })
  mobilePhone?: string | null;

  @OneToOne(() => User, (user) => user.profile, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
