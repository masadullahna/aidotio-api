import { Repository, ObjectLiteral, FindOptionsWhere, EntityManager } from 'typeorm';

/** Common read and soft-delete operations shared by all repositories. */
export interface IBaseRepository<T extends ObjectLiteral> {
  findById(id: string): Promise<T | null>;
  findAll(): Promise<T[]>;
  softDeleteById(id: string): Promise<boolean>;
}

/** Generic TypeORM repository providing the shared operations for entities with a string id. */
export abstract class AbstractBaseRepository<T extends ObjectLiteral>
  extends Repository<T>
  implements IBaseRepository<T>
{
  constructor(target: any, manager: EntityManager) {
    super(target, manager);
  }

  /** Finds one entity by id, or null. */
  async findById(id: string): Promise<T | null> {
    return this.findOne({
      where: { id } as unknown as FindOptionsWhere<T>,
    });
  }

  /** Returns all non-deleted entities. */
  async findAll(): Promise<T[]> {
    return this.find();
  }

  /** Marks the entity as deleted and returns whether a row was affected. */
  async softDeleteById(id: string): Promise<boolean> {
    const result = await this.softDelete(id as any);
    return !!result.affected && result.affected > 0;
  }
}
