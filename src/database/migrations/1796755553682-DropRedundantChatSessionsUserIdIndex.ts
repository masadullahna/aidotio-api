import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * `IDX_chat_sessions_user_id` is redundant: the composite index `IDX_chat_sessions_user_project_updated`
 * starts with `user_id`, so it serves user-only lookups and the user foreign key's cascade delete too.
 * Dropping it saves one index write on every insert and update of a chat.
 */
export class DropRedundantChatSessionsUserIdIndex1796755553682 implements MigrationInterface {
  name = 'DropRedundantChatSessionsUserIdIndex1796755553682';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_chat_sessions_user_id"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX "IDX_chat_sessions_user_id" ON "chat_sessions" ("user_id")`);
  }
}
