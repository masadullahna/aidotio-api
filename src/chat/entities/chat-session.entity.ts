import { Entity, Column, Index, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity.js';
import type { IChatSession, IChatMessage } from '../../common/interfaces/entities.interface.js';
import { User } from '../../users/entities/user.entity.js';
import { Project } from '../../projects/entities/project.entity.js';

/** A user's saved conversation inside a project; messages are stored as a JSON array on the row. */
// Serves the sidebar query (one user's chats in one project, newest first) straight from the index.
@Index('IDX_chat_sessions_user_project_updated', ['userId', 'projectId', 'updatedAt'])
@Entity('chat_sessions')
export class ChatSession extends BaseEntity implements IChatSession {
  @Column({ name: 'user_id' })
  userId!: string;

  /** Null only for sessions saved before projects existed; those belong to no project. */
  @Index('IDX_chat_sessions_project_id')
  @Column({ name: 'project_id', type: 'uuid', nullable: true })
  projectId?: string | null;

  @Column({ default: 'New Chat' })
  title!: string;

  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  messages!: IChatMessage[];

  @ManyToOne(() => User, (user) => user.chatSessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;

  @ManyToOne(() => Project, { onDelete: 'CASCADE', nullable: true })
  @JoinColumn({ name: 'project_id' })
  project?: Relation<Project> | null;
}
