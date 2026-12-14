import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Adds one index that matches the sidebar query (user, project, newest first) so Postgres no longer sorts
 * in memory, and drops `IDX_projects_user_id`, which the unique index on (user_id, name) already covers.
 */
export class ChatSessionsListIndex1796755553681 implements MigrationInterface {
  name = 'ChatSessionsListIndex1796755553681';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX "IDX_chat_sessions_user_project_updated" ON "chat_sessions" ("user_id", "project_id", "updated_at")`,
    );
    await queryRunner.query(`DROP INDEX "public"."IDX_projects_user_id"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX "IDX_projects_user_id" ON "projects" ("user_id")`);
    await queryRunner.query(`DROP INDEX "public"."IDX_chat_sessions_user_project_updated"`);
  }
}
