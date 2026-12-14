import { Entity, Column, OneToOne, OneToMany, type Relation } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity.js';
import type { IUser } from '../../common/interfaces/entities.interface.js';
import { Profile } from './profile.entity.js';
import { ChatSession } from '../../chat/entities/chat-session.entity.js';
import { Project } from '../../projects/entities/project.entity.js';

/** Account entity; the password hash is excluded from queries unless explicitly selected. */
@Entity('users')
export class User extends BaseEntity implements IUser {
  @Column({ unique: true })
  username!: string;

  @Column({ unique: true })
  email!: string;

  @Column({ select: false })
  password!: string;

  @Column({ name: 'is_active', default: true })
  isActive!: boolean;

  @OneToOne(() => Profile, (profile) => profile.user, { cascade: true })
  profile?: Relation<Profile>;

  @OneToMany(() => ChatSession, (session) => session.user)
  chatSessions?: Relation<ChatSession[]>;

  @OneToMany(() => Project, (project) => project.user)
  projects?: Relation<Project[]>;
}
