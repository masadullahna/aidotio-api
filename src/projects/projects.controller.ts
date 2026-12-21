import { Body, Controller, Get, HttpCode, HttpStatus, Param, ParseUUIDPipe, Post } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiResponse, ApiBearerAuth, ApiParam } from '@nestjs/swagger';
import { CurrentUser } from '@nestjs/authentication';
import { ProjectsService } from './projects.service.js';
import { CreateProjectDto, ProjectResponseDto } from './dto/project.dto.js';
import type { User } from '../users/entities/user.entity.js';

/** Endpoints for the authenticated user's own projects. */
@ApiTags('Projects')
@ApiBearerAuth('JWT-auth')
@Controller('projects')
export class ProjectsController {
  constructor(private readonly projectsService: ProjectsService) {}

  /** Creates a project owned by the signed-in user. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a project' })
  @ApiResponse({ status: 201, description: 'Project created', type: ProjectResponseDto })
  @ApiResponse({ status: 400, description: 'Validation failed (empty or too long name)' })
  @ApiResponse({ status: 409, description: 'You already have a project with this name' })
  async create(@Body() dto: CreateProjectDto, @CurrentUser() user: User) {
    return this.projectsService.create(this.userId(user), dto);
  }

  /** Lists the signed-in user's projects. */
  @Get()
  @ApiOperation({ summary: 'List my projects' })
  @ApiResponse({ status: 200, description: 'Projects, most recently updated first', type: [ProjectResponseDto] })
  async list(@CurrentUser() user: User) {
    return this.projectsService.list(this.userId(user));
  }

  /** Returns one of the signed-in user's projects. */
  @Get(':id')
  @ApiParam({ name: 'id', description: 'Project UUID' })
  @ApiOperation({ summary: 'Get one of my projects' })
  @ApiResponse({ status: 200, description: 'Project found', type: ProjectResponseDto })
  @ApiResponse({ status: 404, description: 'No such project for this user' })
  async get(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() user: User) {
    return this.projectsService.get(this.userId(user), id);
  }

  /** The provider may resolve a full User or only the raw JWT claims, so accept either shape. */
  private userId(user: User): string {
    return user?.id ?? (user as any)?.sub;
  }
}
