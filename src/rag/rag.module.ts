import { Module } from '@nestjs/common';
import { HttpClientModule } from '@nestjs/http-client';
import { ChatModule } from '../chat/chat.module.js';
import { ProjectsModule } from '../projects/projects.module.js';
import { RagService } from './rag.service.js';
import { RagController } from './rag.controller.js';

@Module({
  imports: [HttpClientModule, ChatModule, ProjectsModule],
  controllers: [RagController],
  providers: [RagService],
  exports: [RagService],
})
/** Chat and RAG feature module that proxies to the AI service. */
export class RagModule {}
