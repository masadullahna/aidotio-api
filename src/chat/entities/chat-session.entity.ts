import { Entity, Column, ManyToOne, JoinColumn, type Relation } from 'typeorm';
import { BaseEntity } from '../../common/entities/base.entity.js';
import type { IChatSession, IChatMessage } from '../../common/interfaces/entities.interface.js';
import { User } from '../../users/entities/user.entity.js';

/** A user's saved conversation; messages are stored as a JSON array on the row. */
@Entity('chat_sessions')
export class ChatSession extends BaseEntity implements IChatSession {
  @Column({ name: 'user_id' })
  userId!: string;

  @Column({ default: 'New Chat' })
  title!: string;

  @Column({ type: 'simple-json', default: () => "('[]')" })
  messages!: IChatMessage[];

  @ManyToOne(() => User, (user) => user.chatSessions, { onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user?: Relation<User>;
}
