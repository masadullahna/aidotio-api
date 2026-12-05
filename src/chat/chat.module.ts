import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ChatSession } from './entities/chat-session.entity.js';
import { ChatSessionRepository } from './repositories/chat-session.repository.js';

@Module({
  imports: [TypeOrmModule.forFeature([ChatSession])],
  providers: [ChatSessionRepository],
  exports: [ChatSessionRepository],
})
/** Chat feature module providing the chat session repository. */
export class ChatModule {}
