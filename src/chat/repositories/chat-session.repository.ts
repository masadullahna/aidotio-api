import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AbstractBaseRepository, IBaseRepository } from '../../common/repositories/base.repository.js';
import { ChatSession } from '../entities/chat-session.entity.js';
import type { IChatMessage } from '../../common/interfaces/entities.interface.js';

/** Persistence contract for chat sessions scoped to their owning user. */
export interface IChatSessionRepository extends IBaseRepository<ChatSession> {
  findByUserId(userId: string): Promise<ChatSession[]>;
  findSession(id: string, userId: string): Promise<ChatSession | null>;
  appendMessage(
    sessionId: string,
    userId: string,
    message: IChatMessage,
    defaultTitle?: string,
  ): Promise<ChatSession>;
}

/** TypeORM repository for chat sessions. */
@Injectable()
export class ChatSessionRepository
  extends AbstractBaseRepository<ChatSession>
  implements IChatSessionRepository
{
  constructor(private readonly dataSource: DataSource) {
    super(ChatSession, dataSource.createEntityManager());
  }

  /** Lists a user's sessions, most recently updated first. */
  async findByUserId(userId: string): Promise<ChatSession[]> {
    return this.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
  }

  /** Finds a session by id only if it belongs to the given user. */
  async findSession(id: string, userId: string): Promise<ChatSession | null> {
    return this.findOne({
      where: { id, userId },
    });
  }

  /** Appends a message, creating the session on first use. A session still titled 'New Chat' takes its title from the first user message. */
  async appendMessage(
    sessionId: string,
    userId: string,
    message: IChatMessage,
    defaultTitle?: string,
  ): Promise<ChatSession> {
    let session = await this.findSession(sessionId, userId);

    if (!session) {
      session = this.create({
        id: sessionId,
        userId,
        title: defaultTitle ?? (message.text.slice(0, 35) + '...'),
        messages: [],
      });
    }

    const messages = Array.isArray(session.messages) ? [...session.messages] : [];
    messages.push(message);
    session.messages = messages;

    if (session.title === 'New Chat' && message.sender === 'user') {
      session.title = message.text.slice(0, 35) + (message.text.length > 35 ? '...' : '');
    }

    return this.save(session);
  }
}
