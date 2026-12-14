import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Adds an index on chat_sessions.user_id, which every "my sessions" lookup filters by. */
export class IndexChatSessionsUserId1796755553678 implements MigrationInterface {
  name = 'IndexChatSessionsUserId1796755553678';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`CREATE INDEX "IDX_chat_sessions_user_id" ON "chat_sessions" ("user_id")`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "public"."IDX_chat_sessions_user_id"`);
  }
}
