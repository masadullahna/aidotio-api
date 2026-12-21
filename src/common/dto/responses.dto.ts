import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Optional personal details attached to a user. */
export class ProfileResponseDto {
  @ApiProperty({ example: 'c8b21111-2222-4444-8888-abcdef123456' }) id!: string;
  @ApiProperty({ example: 'c8b21111-2222-4444-8888-abcdef123457' }) userId!: string;
  @ApiPropertyOptional({ example: 'Ada', nullable: true }) firstName?: string | null;
  @ApiPropertyOptional({ example: 'Lovelace', nullable: true }) lastName?: string | null;
  @ApiPropertyOptional({ example: '+923001234567', nullable: true }) mobilePhone?: string | null;
}

/** A registered account; the password is never returned. */
export class UserResponseDto {
  @ApiProperty({ example: 'c8b21111-2222-4444-8888-abcdef123457' }) id!: string;
  @ApiProperty({ example: 'ada_l' }) username!: string;
  @ApiProperty({ example: 'ada@example.com' }) email!: string;
  @ApiProperty({ example: true }) isActive!: boolean;
  @ApiPropertyOptional({ type: () => ProfileResponseDto, nullable: true }) profile?: ProfileResponseDto | null;
}

/** The access token issued on sign-up and sign-in. */
export class TokenResponseDto {
  @ApiProperty({ description: 'JWT to send as "Authorization: Bearer <token>"' }) accessToken!: string;
  @ApiProperty({ example: 3600, description: 'Seconds until the token expires' }) expiresIn!: number;
}

/** Response for sign-up and sign-in: the user plus an access token. */
export class AuthResponseDto {
  @ApiProperty({ example: 'Signed in successfully' }) message!: string;
  @ApiProperty({ type: () => UserResponseDto }) user!: UserResponseDto;
  @ApiProperty({ type: () => TokenResponseDto }) token!: TokenResponseDto;
}

/** A saved conversation without its messages, as listed in the sidebar. */
export class ChatSessionSummaryDto {
  @ApiProperty({ example: 'c8b21111-2222-4444-8888-abcdef123456' }) id!: string;
  @ApiProperty() userId!: string;
  @ApiPropertyOptional({ nullable: true }) projectId?: string | null;
  @ApiProperty({ example: 'What is a closure in JavaScript?' }) title!: string;
  @ApiProperty() createdAt!: Date;
  @ApiProperty() updatedAt!: Date;
}

/** One user or assistant message inside a session. */
export class ChatMessageDto {
  @ApiProperty({ enum: ['user', 'assistant'] }) sender!: 'user' | 'assistant';
  @ApiProperty() text!: string;
  @ApiPropertyOptional({ type: [String], example: ['Source: handbook.md, Section: Leave'] }) citations?: string[];
  @ApiProperty({ example: '2026-12-14T21:46:00.000Z' }) timestamp!: string;
}

/** A saved conversation and its messages. */
export class ChatSessionDto {
  @ApiProperty() id!: string;
  @ApiProperty() userId!: string;
  @ApiPropertyOptional({ nullable: true }) projectId?: string | null;
  @ApiProperty() title!: string;
  @ApiProperty({ type: () => [ChatMessageDto] }) messages!: ChatMessageDto[];
}

/** A document passage used as evidence for an answer. */
export class RetrievedPassageDto {
  @ApiProperty({ description: 'The passage text' }) content!: string;
  @ApiProperty({ example: { source: 'handbook.md', section: 'Leave' }, description: 'Source file and section' })
  metadata!: Record<string, unknown>;
  @ApiPropertyOptional({ example: 0.347, nullable: true, description: 'Relevance score' }) score?: number | null;
}

/** Answer returned for a question, with citations and supporting passages. */
export class AskResponseDto {
  @ApiProperty() question!: string;
  @ApiProperty() answer!: string;
  @ApiProperty({ type: [String], example: ['Source: handbook.md, Section: Leave'] }) citations!: string[];
  @ApiProperty({ type: () => [RetrievedPassageDto] }) retrieved_passages!: RetrievedPassageDto[];
  @ApiPropertyOptional() sessionId?: string;
}

/** One indexed document and how many chunks it has. */
export class DocumentInfoDto {
  @ApiProperty({ example: 'handbook.md' }) filename!: string;
  @ApiProperty({ example: 12 }) chunks!: number;
}

/** The documents indexed for a project. */
export class DocumentListResponseDto {
  @ApiProperty({ type: () => [DocumentInfoDto] }) documents!: DocumentInfoDto[];
}

/** Result of uploading or re-indexing a document. */
export class DocumentIndexedResponseDto {
  @ApiProperty({ example: 'success' }) status!: string;
  @ApiProperty({ example: 'handbook.md' }) filename!: string;
  @ApiProperty({ example: 12 }) indexed_chunks!: number;
  @ApiProperty() message!: string;
}

/** Result of deleting a document. */
export class DocumentDeletedResponseDto {
  @ApiProperty({ example: 'success' }) status!: string;
  @ApiProperty({ example: 'handbook.md' }) filename!: string;
  @ApiProperty({ example: 12 }) deleted_chunks!: number;
  @ApiProperty() message!: string;
}

/** Result of indexing the sample documents. */
export class IndexResponseDto {
  @ApiProperty({ example: 'success' }) status!: string;
  @ApiProperty({ example: 40 }) indexed_chunks!: number;
  @ApiProperty() message!: string;
}
