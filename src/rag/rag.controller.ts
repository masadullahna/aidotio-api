import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Body,
  HttpCode,
  HttpStatus,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-node';
import type { ServerResponse } from 'node:http';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { RagService } from './rag.service.js';
import { AskQuestionDto } from './dto/chat.dto.js';
import type { User } from '../users/entities/user.entity.js';

/** Chat, session history and document management endpoints backed by the AI service. */
@ApiTags('Chat & RAG')
@ApiBearerAuth('JWT-auth')
@Controller('chat')
export class RagController {
  constructor(private readonly ragService: RagService) {}

  /** Answers a question with citations; persists both messages when a session id is supplied. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('ask')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask a question grounded in indexed documents with sources and citations' })
  @ApiResponse({ status: 200, description: 'Answer with citations and retrieved context passages' })
  async ask(@Body() dto: AskQuestionDto, @CurrentUser() user?: User) {
    return this.ragService.askQuestion(dto, user?.id);
  }

  /** Streams the answer as Server-Sent Events and saves the completed reply once the stream ends. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('ask/stream')
  @ApiOperation({ summary: 'Real-time Server-Sent Events (SSE) streaming answer' })
  @ApiResponse({ status: 200, description: 'SSE token stream with citations metadata' })
  async streamAsk(
    @Body() dto: AskQuestionDto,
    @Res({ passthrough: false }) res: ServerResponse,
    @CurrentUser() user?: User,
  ) {
    const stream = await this.ragService.streamQuestion(dto, user?.id);

    res.writeHead(HttpStatus.OK, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    // The reply is only complete once the stream ends, so accumulate tokens here and save in the 'end' handler.
    let fullAnswer = '';
    let citations: string[] = [];

    stream.on('data', (chunk: Buffer) => {
      const text = chunk.toString();
      const lines = text.split('\n\n');
      for (const line of lines) {
        const trimmed = line.trim();
        if (!trimmed.startsWith('data:')) continue;
        const dataStr = trimmed.replace(/^data:\s*/, '');
        if (dataStr === '[DONE]') continue;
        try {
          const parsed = JSON.parse(dataStr);
          if (parsed.type === 'meta') {
            citations = parsed.citations ?? [];
          } else if (parsed.type === 'token') {
            fullAnswer += parsed.token;
          }
        } catch {
          // A chunk can end mid-event; the incomplete JSON is skipped.
        }
      }
    });

    stream.on('end', async () => {
      if (user?.id && dto.sessionId && fullAnswer) {
        await this.ragService.saveAssistantReply(
          dto.sessionId,
          user.id,
          fullAnswer,
          citations,
        );
      }
    });

    stream.pipe(res);
  }

  /** Lists the current user's chat sessions. */
  @Get('sessions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List all past chat sessions for current user' })
  @ApiResponse({ status: 200, description: 'Array of chat sessions' })
  async getSessions(@CurrentUser() user: User) {
    return this.ragService.getUserSessions(user.id);
  }

  /** Returns one session with its messages, scoped to the current user. */
  @Get('sessions/:id')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get full message history of a specific chat session' })
  @ApiResponse({ status: 200, description: 'Chat session with messages' })
  async getSessionDetails(
    @Param('id') sessionId: string,
    @CurrentUser() user: User,
  ) {
    return this.ragService.getSessionMessages(sessionId, user.id);
  }

  /** Rebuilds the vector index from the documents directory. */
  @Post('index')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger document chunking and vector indexing in ChromaDB' })
  @ApiResponse({ status: 200, description: 'Indexing status and chunk count' })
  async index() {
    return this.ragService.triggerIndexing();
  }

  @Post('documents/upload')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 1_000_000 } }))
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Upload and immediately index a .md or .txt document into ChromaDB' })
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: {
          type: 'string',
          format: 'binary',
        },
      },
    },
  })
  /** Uploads a .md or .txt file and indexes it immediately. */
  @ApiResponse({ status: 200, description: 'Document uploaded and indexed successfully' })
  async uploadDocument(@UploadedFile() file: any) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    const filename = file.originalname || file.filename || 'document.md';
    const buffer = file.buffer;
    const mimetype = file.mimetype || 'text/markdown';
    return this.ragService.uploadDocument(filename, buffer, mimetype);
  }

  /** Lists indexed documents with their chunk counts. */
  @Get('documents')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List all currently indexed documents and their chunk counts' })
  @ApiResponse({ status: 200, description: 'List of indexed documents' })
  async listDocuments() {
    return this.ragService.listDocuments();
  }

  /** Deletes a document and its chunks. */
  @Delete('documents/:filename')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Delete a document and its vector chunks from ChromaDB' })
  @ApiResponse({ status: 200, description: 'Document deleted successfully' })
  async deleteDocument(@Param('filename') filename: string) {
    return this.ragService.deleteDocument(filename);
  }
}
