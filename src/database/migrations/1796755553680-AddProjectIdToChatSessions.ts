import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Ties chat sessions to a project. The column is nullable: sessions saved before projects existed keep
 * a NULL project and simply do not appear in any project. Deleting a project removes its sessions.
 */
export class AddProjectIdToChatSessions1796755553680 implements MigrationInterface {
  name = 'AddProjectIdToChatSessions1796755553680';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "chat_sessions" ADD "project_id" uuid`);
    await queryRunner.query(`CREATE INDEX "IDX_chat_sessions_project_id" ON "chat_sessions" ("project_id")`);
    await queryRunner.query(
      `ALTER TABLE "chat_sessions" ADD CONSTRAINT "FK_22dfbe50775595c7316aa93eb07" FOREIGN KEY ("project_id") REFERENCES "projects"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "chat_sessions" DROP CONSTRAINT "FK_22dfbe50775595c7316aa93eb07"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_chat_sessions_project_id"`);
    await queryRunner.query(`ALTER TABLE "chat_sessions" DROP COLUMN "project_id"`);
  }
}
