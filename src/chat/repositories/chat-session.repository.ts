import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AbstractBaseRepository, IBaseRepository } from '../../common/repositories/base.repository.js';
import { ChatSession } from '../entities/chat-session.entity.js';
import { chatTitleFrom } from '../chat-title.util.js';
import type { IChatMessage, IChatSessionSummary } from '../../common/interfaces/entities.interface.js';

/** Sessions listed per page by default, and the most one request may ask for. */
export const DEFAULT_SESSION_PAGE = 100;
export const MAX_SESSION_PAGE = 200;

/** Persistence contract for chat sessions scoped to their owning user and project. */
export interface IChatSessionRepository extends IBaseRepository<ChatSession> {
  findByUserId(userId: string, projectId: string, limit?: number, offset?: number): Promise<IChatSessionSummary[]>;
  findSession(id: string, userId: string): Promise<ChatSession | null>;
  appendMessage(
    sessionId: string,
    userId: string,
    message: IChatMessage,
    defaultTitle?: string,
    projectId?: string,
  ): Promise<void>;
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

  /**
   * Lists a user's sessions inside one project, most recently updated first. The `messages` column
   * (the whole conversation) is not read, because the sidebar only needs the title and dates.
   */
  async findByUserId(
    userId: string,
    projectId: string,
    limit: number = DEFAULT_SESSION_PAGE,
    offset = 0,
  ): Promise<IChatSessionSummary[]> {
    return this.find({
      select: { id: true, userId: true, projectId: true, title: true, createdAt: true, updatedAt: true },
      where: { userId, projectId },
      order: { updatedAt: 'DESC' },
      take: Math.min(Math.max(limit, 1), MAX_SESSION_PAGE),
      skip: Math.max(offset, 0),
    });
  }

  /** Finds a session by id only if it belongs to the given user. */
  async findSession(id: string, userId: string): Promise<ChatSession | null> {
    return this.findOne({
      where: { id, userId },
    });
  }

  /**
   * Appends a message, creating the session (inside `projectId`) on first use. A session still titled
   * 'New Chat' takes its title from the first user message. A session that already belongs to a
   * different project is refused, so one conversation never mixes two projects' documents.
   *
   * The message is added inside the database (`messages || new`), so the stored history is never read
   * back into the app and two messages saved at the same moment cannot overwrite each other.
   */
  async appendMessage(
    sessionId: string,
    userId: string,
    message: IChatMessage,
    defaultTitle?: string,
    projectId?: string,
  ): Promise<void> {
    const existing = await this.findOne({
      select: { id: true, projectId: true },
      where: { id: sessionId, userId },
    });

    if (existing && projectId && existing.projectId && existing.projectId !== projectId) {
      throw new BadRequestException('This chat belongs to a different project');
    }

    if (!existing) {
      const created = await this.createQueryBuilder()
        .insert()
        .into(ChatSession)
        .values({
          id: sessionId,
          userId,
          projectId: projectId ?? null,
          title: defaultTitle ?? chatTitleFrom(message.text),
          messages: [message],
        })
        .orIgnore()
        .returning('id')
        .execute();
      if (created.raw.length > 0) return;
      // Nothing inserted: the id already exists, either from a request that just created it for this
      // user or as someone else's session. The update below only matches this user's own session.
    }

    const updated = await this.createQueryBuilder()
      .update(ChatSession)
      .set({
        messages: () => 'messages || CAST(:message AS jsonb)',
        title: () => "CASE WHEN title = 'New Chat' AND :isUser THEN :newTitle ELSE title END",
      })
      .where('id = :sessionId AND user_id = :userId', { sessionId, userId })
      .setParameters({
        message: JSON.stringify([message]),
        isUser: message.sender === 'user',
        newTitle: chatTitleFrom(message.text),
      })
      .execute();

    if (!updated.affected) {
      throw new NotFoundException('Chat session not found');
    }
  }
}
