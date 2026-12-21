import { IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';
import { ApiProperty } from '@nestjs/swagger';

/** Longest project name accepted; matches the column length. */
export const PROJECT_NAME_MAX_LENGTH = 100;

/** Trims surrounding whitespace from string input and leaves any other type for validation to reject. */
const trim = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.trim() : value);

/** Request body for creating a project. */
export class CreateProjectDto {
  @ApiProperty({ example: 'NestJS Docs', description: 'Project name, unique among your projects' })
  @Transform(trim)
  @IsNotEmpty({ message: 'Project name is required' })
  @IsString()
  @MaxLength(PROJECT_NAME_MAX_LENGTH)
  name!: string;
}

/** Project data returned by the API. */
export class ProjectResponseDto {
  @ApiProperty({ example: 'c8b21111-2222-4444-8888-abcdef123456' })
  id!: string;

  @ApiProperty({ example: 'NestJS Docs' })
  name!: string;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}
