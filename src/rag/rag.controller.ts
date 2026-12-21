import {
  Controller,
  Post,
  Get,
  Delete,
  Param,
  Query,
  ParseUUIDPipe,
  ParseIntPipe,
  Body,
  HttpCode,
  HttpStatus,
  Res,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-node';
import type { ServerResponse } from 'node:http';
import { StringDecoder } from 'node:string_decoder';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiConsumes, ApiBody, ApiQuery, ApiParam } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { Throttle } from '@nestjs/throttler';
import { RagService } from './rag.service.js';
import { AskQuestionDto } from './dto/chat.dto.js';
import type { User } from '../users/entities/user.entity.js';
import {
  AskResponseDto,
  ChatSessionDto,
  ChatSessionSummaryDto,
  DocumentDeletedResponseDto,
  DocumentIndexedResponseDto,
  DocumentListResponseDto,
  IndexResponseDto,
} from '../common/dto/responses.dto.js';

/** Chat, session history and document management endpoints backed by the AI service. */
@ApiTags('Chat & RAG')
@ApiBearerAuth('JWT-auth')
@Controller('chat')
export class RagController {
  private readonly logger = new Logger(RagController.name);

  constructor(private readonly ragService: RagService) {}

  /** Answers a question with citations; persists both messages when a session id is supplied. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('ask')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Ask a question grounded in indexed documents with sources and citations' })
  @ApiResponse({ status: 200, description: 'Answer with citations and retrieved context passages', type: AskResponseDto })
  @ApiResponse({ status: 429, description: 'Too many questions (20 per minute)' })
  async ask(@Body() dto: AskQuestionDto, @CurrentUser() user: User) {
    return this.ragService.askQuestion(dto, user.id);
  }

  /** Streams the answer as Server-Sent Events and saves the completed reply once the stream ends. */
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @Post('ask/stream')
  @ApiOperation({ summary: 'Real-time Server-Sent Events (SSE) streaming answer' })
  @ApiResponse({ status: 200, description: 'SSE token stream: one meta event (citations, passages), then token events, then [DONE]', content: { 'text/event-stream': { schema: { type: 'string', example: 'data: {"type":"token","token":"Hello"}\n\ndata: [DONE]\n\n' } } } })
  @ApiResponse({ status: 429, description: 'Too many questions (20 per minute)' })
  async streamAsk(
    @Body() dto: AskQuestionDto,
    @Res({ passthrough: false }) res: ServerResponse,
    @CurrentUser() user: User,
  ) {
    const stream = await this.ragService.streamQuestion(dto, user.id);

    res.writeHead(HttpStatus.OK, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    // The reply is only complete once the stream ends, so accumulate tokens here and save in the 'end' handler.
    let fullAnswer = '';
    let citations: string[] = [];
    // A network chunk can end mid-event or mid-character, so decode safely and keep the unfinished tail.
    const decoder = new StringDecoder('utf8');
    let pending = '';

    const handleEvent = (event: string) => {
      const trimmed = event.trim();
      if (!trimmed.startsWith('data:')) return;
      const dataStr = trimmed.replace(/^data:\s*/, '');
      if (dataStr === '[DONE]') return;
      try {
        const parsed = JSON.parse(dataStr);
        if (parsed.type === 'meta') {
          citations = parsed.citations ?? [];
        } else if (parsed.type === 'token') {
          fullAnswer += parsed.token;
        }
      } catch {
        // Not valid JSON (for example a keep-alive comment); nothing to record.
      }
    };

    stream.on('data', (chunk: Buffer) => {
      pending += decoder.write(chunk);
      const events = pending.split('\n\n');
      pending = events.pop() ?? '';
      events.forEach(handleEvent);
    });

    stream.on('end', async () => {
      pending += decoder.end();
      if (pending.trim()) handleEvent(pending);
      pending = '';
      if (dto.sessionId && fullAnswer) {
        try {
          await this.ragService.saveAssistantReply(dto.sessionId, user.id, fullAnswer, citations);
        } catch (error) {
          this.logger.error(`Failed to save streamed reply: ${(error as Error).message}`);
        }
      }
    });

    stream.on('error', (error: Error) => {
      this.logger.error(`AI stream failed: ${error.message}`);
      res.end();
    });

    stream.pipe(res);
  }

  /** Lists the current user's chat sessions. */
  @Get('sessions')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List the current user\'s chat sessions in one project' })
  @ApiQuery({ name: 'projectId', description: 'UUID of one of your projects' })
  @ApiQuery({ name: 'limit', required: false, description: 'Sessions per page (default 100, at most 200)' })
  @ApiQuery({ name: 'offset', required: false, description: 'Sessions to skip (default 0)' })
  @ApiResponse({ status: 200, description: 'Array of chat sessions without their messages, newest first', type: [ChatSessionSummaryDto] })
  @ApiResponse({ status: 404, description: 'Project not found for this user' })
  async getSessions(
    @Query('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: User,
    @Query('limit', new ParseIntPipe({ optional: true })) limit?: number,
    @Query('offset', new ParseIntPipe({ optional: true })) offset?: number,
  ) {
    return this.ragService.getUserSessions(user.id, projectId, limit, offset);
  }

  /** Returns one session with its messages, scoped to the current user. */
  @Get('sessions/:id')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'id', description: 'Chat session UUID' })
  @ApiOperation({ summary: 'Get full message history of a specific chat session' })
  @ApiResponse({ status: 200, description: 'Chat session with messages', type: ChatSessionDto })
  @ApiResponse({ status: 404, description: 'Session not found for this user' })
  async getSessionDetails(
    @Param('id') sessionId: string,
    @CurrentUser() user: User,
  ) {
    const session = await this.ragService.getSessionMessages(sessionId, user.id);
    if (!session) {
      // Same answer whether the session does not exist or belongs to someone else.
      throw new NotFoundException('Chat session not found');
    }
    return session;
  }

  /** Rebuilds the vector index from the documents directory. */
  @Post('index')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Trigger document chunking and vector indexing' })
  @ApiResponse({ status: 200, description: 'Indexing status and chunk count', type: IndexResponseDto })
  async index() {
    return this.ragService.triggerIndexing();
  }

  @Post('documents')
  @HttpCode(HttpStatus.OK)
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10_000_000 } }))
  @ApiConsumes('multipart/form-data')
  @ApiQuery({ name: 'projectId', description: 'UUID of one of your projects' })
  @ApiOperation({ summary: 'Upload and immediately index a document (md, txt, pdf, docx, pptx, xlsx, csv, json, yaml, html) into a project' })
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
  /** Uploads a supported document and indexes it immediately. */
  @ApiResponse({ status: 200, description: 'Document uploaded and indexed successfully', type: DocumentIndexedResponseDto })
  @ApiResponse({ status: 400, description: 'No file, unsupported type, or unreadable file' })
  async uploadDocument(
    @Query('projectId', ParseUUIDPipe) projectId: string,
    @UploadedFile() file: any,
    @CurrentUser() user: User,
  ) {
    if (!file) {
      throw new BadRequestException('File is required');
    }
    const filename = file.originalname || file.filename || 'document.md';
    const buffer = file.buffer;
    const mimetype = file.mimetype || 'text/markdown';
    return this.ragService.uploadDocument(user.id, projectId, filename, buffer, mimetype);
  }

  /** Lists indexed documents with their chunk counts. */
  @Get('documents')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'List a project\'s indexed documents and their chunk counts' })
  @ApiQuery({ name: 'projectId', description: 'UUID of one of your projects' })
  @ApiResponse({ status: 200, description: 'List of indexed documents', type: DocumentListResponseDto })
  @ApiResponse({ status: 404, description: 'Project not found for this user' })
  async listDocuments(@Query('projectId', ParseUUIDPipe) projectId: string, @CurrentUser() user: User) {
    return this.ragService.listDocuments(user.id, projectId);
  }

  /** Re-chunks and re-embeds a stored document. */
  @Post('documents/:filename/reindex')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'filename', description: 'Name of the stored document' })
  @ApiOperation({ summary: 'Re-chunk and re-embed a stored document of a project' })
  @ApiQuery({ name: 'projectId', description: 'UUID of one of your projects' })
  @ApiResponse({ status: 200, description: 'Document reindexed successfully', type: DocumentIndexedResponseDto })
  async reindexDocument(
    @Param('filename') filename: string,
    @Query('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: User,
  ) {
    return this.ragService.reindexDocument(user.id, projectId, filename);
  }

  /** Deletes a document and its chunks. */
  @Delete('documents/:filename')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'filename', description: 'Name of the stored document' })
  @ApiOperation({ summary: 'Delete a project document and its chunks' })
  @ApiQuery({ name: 'projectId', description: 'UUID of one of your projects' })
  @ApiResponse({ status: 200, description: 'Document deleted successfully', type: DocumentDeletedResponseDto })
  async deleteDocument(
    @Param('filename') filename: string,
    @Query('projectId', ParseUUIDPipe) projectId: string,
    @CurrentUser() user: User,
  ) {
    return this.ragService.deleteDocument(user.id, projectId, filename);
  }
}
