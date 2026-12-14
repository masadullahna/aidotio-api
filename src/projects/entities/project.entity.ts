import { Entity, Column, Index, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity.js';
import type { IProject } from '../../common/interfaces/entities.interface.js';
import { User } from '../../users/entities/user.entity.js';

/** A user's workspace; its documents and chats belong to it. A user cannot have two live projects with the same name. */
@Entity('projects')
@Index('UQ_projects_user_id_name', ['userId', 'name'], { unique: true, where: '"deleted_at" IS NULL' })
export class Project extends BaseEntity implements IProject {
  @Column({ name: 'user_id' })
  userId!: string;

  @Column({ length: 100 })
  name!: string;

  @ManyToOne(() => User, (user) => user.projects, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
