import {
  BadRequestException,
  Injectable,
  InternalServerErrorException,
  Logger,
} from '@nestjs/common';
import { HttpClient } from '@nestjs/http-client';
import { Readable } from 'node:stream';
import { ChatSessionRepository } from '../chat/repositories/chat-session.repository.js';
import { AskQuestionDto } from './dto/chat.dto.js';
import type {
  IRagResponse,
  IIndexResponse,
  IChatSession,
} from '../common/interfaces/entities.interface.js';

/** Uploaded document name and text content. */
export interface UploadDocumentDto {
  filename: string;
  content: string;
}

/** Contract for querying the AI service and managing chat history and documents. */
export interface IRagService {
  askQuestion(dto: AskQuestionDto, userId?: string): Promise<IRagResponse>;
  streamQuestion(dto: AskQuestionDto, userId?: string): Promise<Readable>;
  saveAssistantReply(
    sessionId: string,
    userId: string,
    answer: string,
    citations?: string[],
  ): Promise<IChatSession>;
  getUserSessions(userId: string): Promise<IChatSession[]>;
  getSessionMessages(sessionId: string, userId: string): Promise<IChatSession | null>;
  triggerIndexing(): Promise<IIndexResponse>;
  uploadDocument(filename: string, buffer: Buffer, mimetype: string): Promise<any>;
  listDocuments(): Promise<{ documents: Array<{ filename: string; chunks: number }> }>;
  deleteDocument(filename: string): Promise<any>;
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
  ) {
    this.baseUrl = process.env.AI_SERVICE_URL ?? 'http://127.0.0.1:8000';
    this.internalHeaders = { 'x-internal-key': process.env.INTERNAL_API_KEY ?? '' };
  }

  /** Logs the upstream failure and returns a generic error so internal details never reach the client. */
  private upstreamError(action: string, error: unknown): InternalServerErrorException {
    this.logger.error(`${action}: ${(error as Error).message}`);
    return new InternalServerErrorException(`${action}. Please try again later.`);
  }

  /** Queries the AI service and, when a user and session are given, stores the question and answer. */
  async askQuestion(dto: AskQuestionDto, userId?: string): Promise<IRagResponse> {
    try {
      const response = await this.http.post<IRagResponse>(`${this.baseUrl}/query`, {
        headers: this.internalHeaders,
        json: {
          question: dto.question,
          top_k: dto.top_k ?? 3,
        },
      });

      const result = response.data;

      if (userId && dto.sessionId) {
        const timestamp = new Date().toISOString();
        await this.sessionRepository.appendMessage(dto.sessionId, userId, {
          sender: 'user',
          text: dto.question,
          timestamp,
        });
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
      throw this.upstreamError('Failed to query AI service', error);
    }
  }

  /** Opens an SSE stream from the AI service. The user's question is stored up front; the reply is saved by the caller when the stream finishes. */
  async streamQuestion(dto: AskQuestionDto, userId?: string): Promise<Readable> {
    try {
      if (userId && dto.sessionId) {
        await this.sessionRepository.appendMessage(dto.sessionId, userId, {
          sender: 'user',
          text: dto.question,
          timestamp: new Date().toISOString(),
        });
      }

      const response = await this.http.post(`${this.baseUrl}/query/stream`, {
        headers: this.internalHeaders,
        json: {
          question: dto.question,
          top_k: dto.top_k ?? 3,
        },
        responseType: 'stream',
      });

      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to initiate stream from AI service', error);
    }
  }

  /** Stores a completed assistant message in the session. */
  async saveAssistantReply(
    sessionId: string,
    userId: string,
    answer: string,
    citations?: string[],
  ): Promise<IChatSession> {
    return this.sessionRepository.appendMessage(sessionId, userId, {
      sender: 'assistant',
      text: answer,
      citations,
      timestamp: new Date().toISOString(),
    });
  }

  /** Lists a user's chat sessions. */
  async getUserSessions(userId: string): Promise<IChatSession[]> {
    return this.sessionRepository.findByUserId(userId);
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

  /** Forwards a file to the AI service for chunking and indexing. */
  async uploadDocument(filename: string, buffer: Buffer, mimetype: string): Promise<any> {
    let res: Response;
    try {
      const formData = new FormData();
      const blob = new Blob([new Uint8Array(buffer)], { type: mimetype || 'text/markdown' });
      formData.append('file', blob, filename);

      res = await fetch(`${this.baseUrl}/documents/upload`, {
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

  /** Lists documents indexed by the AI service. */
  async listDocuments(): Promise<{ documents: Array<{ filename: string; chunks: number }> }> {
    try {
      const response = await this.http.get<{
        documents: Array<{ filename: string; chunks: number }>;
      }>(`${this.baseUrl}/documents`, { headers: this.internalHeaders });
      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to list documents', error);
    }
  }

  /** Deletes a document from the AI service index. */
  async deleteDocument(filename: string): Promise<any> {
    try {
      const encoded = encodeURIComponent(filename);
      const response = await this.http.delete(`${this.baseUrl}/documents/${encoded}`, {
        headers: this.internalHeaders,
      });
      return response.data;
    } catch (error) {
      throw this.upstreamError('Failed to delete document', error);
    }
  }
}
