import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { HttpClient } from '@nestjs/http-client';
import { Readable } from 'node:stream';
import { ChatSessionRepository } from '../chat/repositories/chat-session.repository.js';
import { ProjectRepository } from '../projects/repositories/project.repository.js';
import { AskQuestionDto } from './dto/chat.dto.js';
import type {
  IRagResponse,
  IIndexResponse,
  IChatSession,
  IChatSessionSummary,
} from '../common/interfaces/entities.interface.js';

/** Uploaded document name and text content. */
export interface UploadDocumentDto {
  filename: string;
  content: string;
}

/** Contract for querying the AI service and managing chat history and documents, always inside one of the user's projects. */
export interface IRagService {
  askQuestion(dto: AskQuestionDto, userId: string): Promise<IRagResponse>;
  streamQuestion(dto: AskQuestionDto, userId: string): Promise<Readable>;
  saveAssistantReply(
    sessionId: string,
    userId: string,
    answer: string,
    citations?: string[],
  ): Promise<void>;
  getUserSessions(userId: string, projectId: string, limit?: number, offset?: number): Promise<IChatSessionSummary[]>;
  getSessionMessages(sessionId: string, userId: string): Promise<IChatSession | null>;
  triggerIndexing(): Promise<IIndexResponse>;
  uploadDocument(userId: string, projectId: string, filename: string, buffer: Buffer, mimetype: string): Promise<any>;
  listDocuments(userId: string, projectId: string): Promise<{ documents: Array<{ filename: string; chunks: number }> }>;
  deleteDocument(userId: string, projectId: string, filename: string): Promise<any>;
  reindexDocument(userId: string, projectId: string, filename: string): Promise<any>;
}

/** Proxies RAG requests to the AI service and persists chat history. */
@Injectable()
export class RagService implements IRagService {
  private readonly logger = new Logger(RagService.name);
  private readonly baseUrl: string;
  private readonly internalHeaders: Record<string, string>;

  constructor(
    private readonly http: HttpClient,
    private readonly sessionRepository: ChatSessionRepository,
    private readonly projectRepository: ProjectRepository,
  ) {
    this.baseUrl = process.env.AI_SERVICE_URL ?? 'http://127.0.0.1:8000';
    this.internalHeaders = { 'x-internal-key': process.env.INTERNAL_API_KEY ?? '' };
  }

  /** Throws NotFoundException unless the project exists and belongs to the user; another user's project looks the same as a missing one. */
  private async assertProjectOwner(userId: string, projectId: string): Promise<void> {
    const project = await this.projectRepository.findProject(projectId, userId);
    if (!project) {
      throw new NotFoundException('Project not found');
    }
  }

  /** Logs the upstream failure and returns a generic error so internal details never reach the client. */
  private upstreamError(action: string, error: unknown): InternalServerErrorException {
    this.logger.error(`${action}: ${(error as Error).message}`);
    return new InternalServerErrorException(`${action}. Please try again later.`);
  }

  /** Queries the AI service using only the given project's documents and, when a session is given, stores the question and answer. */
  async askQuestion(dto: AskQuestionDto, userId: string): Promise<IRagResponse> {
    await this.assertProjectOwner(userId, dto.projectId);
    try {
      const response = await this.http.post<IRagResponse>(`${this.baseUrl}/query`, {
        headers: this.internalHeaders,
        json: {
          question: dto.question,
          project_id: dto.projectId,
          top_k: dto.top_k ?? 3,
        },
      });

      const result = response.data;

      if (dto.sessionId) {
        const timestamp = new Date().toISOString();
        await this.sessionRepository.appendMessage(
          dto.sessionId,
          userId,
          { sender: 'user', text: dto.question, timestamp },
          undefined,
          dto.projectId,
        );
        await this.sessionRepository.appendMessage(dto.sessionId, userId, {
          sender: 'assistant',
          text: result.answer,
          citations: result.citations,
          timestamp,
        });
      }

      return {
        ...result,
        sessionId: dto.sessionId,
      };
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw this.upstreamError('Failed to query AI service', error);
    }
  }

  /** Opens an SSE stream from the AI service, answering from one project's documents. The user's question is stored up front; the reply is saved by the caller when the stream finishes. */
  async streamQuestion(dto: AskQuestionDto, userId: string): Promise<Readable> {
    await this.assertProjectOwner(userId, dto.projectId);
    try {
      if (dto.sessionId) {
        await this.sessionRepository.appendMessage(
          dto.sessionId,
          userId,
          { sender: 'user', text: dto.question, timestamp: new Date().toISOString() },
          undefined,
          dto.projectId,
        );
      }

      const response = await this.http.post(`${this.baseUrl}/query/stream`, {
        headers: this.internalHeaders,
        json: {
          question: dto.question,
          project_id: dto.projectId,
          top_k: dto.top_k ?? 3,
        },
        responseType: 'stream',
      });

      return response.data;
    } catch (error) {
      if (error instanceof BadRequestException) throw error;
      throw this.upstreamError('Failed to initiate stream from AI service', error);
    }
  }

  /** Stores a completed assistant message in the session. */
  async saveAssistantReply(
    sessionId: string,
    userId: string,
    answer: string,
    citations?: string[],
  ): Promise<void> {
    await this.sessionRepository.appendMessage(sessionId, userId, {
      sender: 'assistant',
      text: answer,
      citations,
      timestamp: new Date().toISOString(),
    });
  }

  /** Lists a user's chat sessions (without messages) inside one of their projects, newest first. */
  async getUserSessions(userId: string, projectId: string, limit?: number, offset?: number): Promise<IChatSessionSummary[]> {
    await this.assertProjectOwner(userId, projectId);
    return this.sessionRepository.findByUserId(userId, projectId, limit, offset);
  }

  /** Returns a user's session with its messages, or null if not found. */
  async getSessionMessages(sessionId: string, userId: string): Promise<IChatSession | null> {
    return this.sessionRepository.findSession(sessionId, userId);
  }

  /** Asks the AI service to re-index the documents directory. */
  async triggerIndexing(): Promise<IIndexResponse> {
    try {
      const response = await this.http.post<IIndexResponse>(`${this.baseUrl}/index`, {
        headers: this.internalHeaders,
      });
      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to trigger document indexing', error);
    }
  }

  /** Forwards a file to the AI service for chunking and indexing under one of the user's projects. */
  async uploadDocument(
    userId: string,
    projectId: string,
    filename: string,
    buffer: Buffer,
    mimetype: string,
  ): Promise<any> {
    await this.assertProjectOwner(userId, projectId);
    let res: Response;
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(buffer)], { type: mimetype || 'text/markdown' });
      formData.append('project_id', projectId);
      formData.append('file', blob, filename);

      res = await fetch(`${this.baseUrl}/documents`, {
        method: 'POST',
        headers: this.internalHeaders,
        body: formData,
      });
    } catch (error) {
      throw this.upstreamError('Failed to upload document', error);
    }

    if (!res.ok) {
      const errData = (await res.json().catch(() => ({}))) as { detail?: string };
      // A 4xx means the file itself was rejected (type, size, encoding), which the user can act on.
      if (res.status >= 400 && res.status < 500) {
        throw new BadRequestException(errData.detail ?? 'Document was rejected.');
      }
      throw this.upstreamError('Failed to upload document', new Error(`AI service returned ${res.status}`));
    }
    return res.json();
  }

  /** Lists the documents indexed for one of the user's projects. */
  async listDocuments(
    userId: string,
    projectId: string,
  ): Promise<{ documents: Array<{ filename: string; chunks: number }> }> {
    await this.assertProjectOwner(userId, projectId);
    try {
      const response = await this.http.get<{
        documents: Array<{ filename: string; chunks: number }>;
      }>(`${this.baseUrl}/documents?project_id=${projectId}`, { headers: this.internalHeaders });
      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to list documents', error);
    }
  }

  /** Deletes a document of one of the user's projects from the AI service index. */
  async deleteDocument(userId: string, projectId: string, filename: string): Promise<any> {
    await this.assertProjectOwner(userId, projectId);
    try {
      const encoded = encodeURIComponent(filename);
      const response = await this.http.delete(`${this.baseUrl}/documents/${encoded}?project_id=${projectId}`, {
        headers: this.internalHeaders,
      });
      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to delete document', error);
    }
  }

  /** Asks the AI service to re-chunk and re-embed a stored document of one of the user's projects. */
  async reindexDocument(userId: string, projectId: string, filename: string): Promise<any> {
    await this.assertProjectOwner(userId, projectId);
    try {
      const encoded = encodeURIComponent(filename);
      const response = await this.http.post(`${this.baseUrl}/documents/${encoded}/reindex?project_id=${projectId}`, {
        headers: this.internalHeaders,
      });
      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to reindex document', error);
    }
  }
}
