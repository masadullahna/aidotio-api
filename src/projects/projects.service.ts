import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { ProjectRepository } from './repositories/project.repository.js';
import { isUniqueViolation } from '../auth/auth.service.js';
import type { CreateProjectDto, ProjectResponseDto } from './dto/project.dto.js';
import type { Project } from './entities/project.entity.js';

/** Contract for project operations, always scoped to the signed-in user. */
export interface IProjectsService {
  create(userId: string, dto: CreateProjectDto): Promise<ProjectResponseDto>;
  list(userId: string): Promise<ProjectResponseDto[]>;
  get(userId: string, id: string): Promise<ProjectResponseDto>;
}

/** Maps an entity to the public response shape, leaving out the owner and soft-delete columns. */
function toResponse(project: Project): ProjectResponseDto {
  return {
    id: project.id,
    name: project.name,
    createdAt: project.createdAt,
    updatedAt: project.updatedAt,
  };
}

/** Business logic for projects. */
@Injectable()
export class ProjectsService implements IProjectsService {
  constructor(private readonly projectRepository: ProjectRepository) {}

  /** Creates a project for the user. Throws ConflictException if they already have one with this name. */
  async create(userId: string, dto: CreateProjectDto): Promise<ProjectResponseDto> {
    try {
      const project = await this.projectRepository.save(
        this.projectRepository.create({ userId, name: dto.name.trim() }),
      );
      return toResponse(project);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ConflictException('You already have a project with this name');
      }
      throw error;
    }
  }

  /** Lists the user's projects, most recently updated first. */
  async list(userId: string): Promise<ProjectResponseDto[]> {
    const projects = await this.projectRepository.findByUserId(userId);
    return projects.map(toResponse);
  }

  /** Returns one of the user's projects. Another user's project is reported as not found. */
  async get(userId: string, id: string): Promise<ProjectResponseDto> {
    const project = await this.projectRepository.findProject(id, userId);
    if (!project) {
      throw new NotFoundException('Project not found');
    }
    return toResponse(project);
  }
}
