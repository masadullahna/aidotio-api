import { IsNotEmpty, IsOptional, IsString, IsInt, Min, Max, MaxLength, IsUUID } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Request body for asking a question, optionally tied to a chat session. */
export class AskQuestionDto {
  @ApiProperty({
    example: 'What is a NestJS controller and how does routing work?',
    description: 'Technical question grounded in indexed documents',
  })
  @IsNotEmpty()
  @IsString()
  @MaxLength(2000)
  question!: string;

  @ApiProperty({
    example: 'c8b21111-2222-4444-8888-abcdef123456',
    description: 'UUID of the project whose documents the answer may use; must belong to you',
  })
  @IsUUID()
  projectId!: string;

  @ApiPropertyOptional({
    example: 3,
    description: 'Number of relevant context passages to retrieve',
    default: 3,
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(20)
  top_k?: number;

  @ApiPropertyOptional({
    example: 'c8b21111-2222-4444-8888-abcdef123456',
    description: 'UUID of the chat session to persist conversation history',
  })
  @IsOptional()
  @IsUUID()
  sessionId?: string;
}

