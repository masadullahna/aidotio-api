import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { AbstractBaseRepository, IBaseRepository } from '../../common/repositories/base.repository.js';
import { Project } from '../entities/project.entity.js';

/** Persistence contract for projects scoped to their owning user. */
export interface IProjectRepository extends IBaseRepository<Project> {
  findByUserId(userId: string): Promise<Project[]>;
  findProject(id: string, userId: string): Promise<Project | null>;
}

/** TypeORM repository for projects. */
@Injectable()
export class ProjectRepository extends AbstractBaseRepository<Project> implements IProjectRepository {
  constructor(private readonly dataSource: DataSource) {
    super(Project, dataSource.createEntityManager());
  }

  /** Lists a user's projects, most recently updated first. */
  async findByUserId(userId: string): Promise<Project[]> {
    return this.find({
      where: { userId },
      order: { updatedAt: 'DESC' },
    });
  }

  /** Finds a project by id only if it belongs to the given user. */
  async findProject(id: string, userId: string): Promise<Project | null> {
    return this.findOne({
      where: { id, userId },
    });
  }
}
