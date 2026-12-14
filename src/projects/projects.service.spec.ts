import { ConflictException, NotFoundException } from '@nestjs/common';
import { vi } from 'vitest';
import { ProjectsService } from './projects.service.js';
import type { ProjectRepository } from './repositories/project.repository.js';

const now = new Date('2026-12-10T00:00:00Z');

function makeService(overrides: Partial<Record<keyof ProjectRepository, unknown>> = {}) {
  const repo = {
    create: vi.fn((data) => ({ id: 'p1', createdAt: now, updatedAt: now, deletedAt: null, ...data })),
    save: vi.fn(async (entity) => entity),
    findByUserId: vi.fn(async () => []),
    findProject: vi.fn(async () => null),
    ...overrides,
  };
  return { service: new ProjectsService(repo as unknown as ProjectRepository), repo };
}

describe('ProjectsService', () => {
  it('creates a project for the user with a trimmed name and hides owner fields', async () => {
    const { service, repo } = makeService();

    const result = await service.create('u1', { name: '  NestJS Docs  ' });

    expect(repo.create).toHaveBeenCalledWith({ userId: 'u1', name: 'NestJS Docs' });
    expect(result).toEqual({ id: 'p1', name: 'NestJS Docs', createdAt: now, updatedAt: now });
  });

  it('answers 409 when the user already has a project with that name', async () => {
    const { service } = makeService({
      save: vi.fn().mockRejectedValue({ code: '23505' }),
    });

    await expect(service.create('u1', { name: 'Dup' })).rejects.toBeInstanceOf(ConflictException);
  });

  it('rethrows other database errors unchanged', async () => {
    const boom = new Error('db down');
    const { service } = makeService({ save: vi.fn().mockRejectedValue(boom) });

    await expect(service.create('u1', { name: 'X' })).rejects.toBe(boom);
  });

  it('lists only the signed-in user\'s projects', async () => {
    const { service, repo } = makeService({
      findByUserId: vi.fn(async () => [{ id: 'p1', name: 'A', userId: 'u1', createdAt: now, updatedAt: now }]),
    });

    const result = await service.list('u1');

    expect(repo.findByUserId).toHaveBeenCalledWith('u1');
    expect(result).toEqual([{ id: 'p1', name: 'A', createdAt: now, updatedAt: now }]);
  });

  it('reports a project owned by someone else as not found', async () => {
    const { service, repo } = makeService();

    await expect(service.get('u2', 'p1')).rejects.toBeInstanceOf(NotFoundException);
    expect(repo.findProject).toHaveBeenCalledWith('p1', 'u2');
  });
});
