import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Creates the chat_sessions table, with messages stored as a jsonb array and removed together with its user. */
export class CreateChatSessions1796755553677 implements MigrationInterface {
  name = 'CreateChatSessions1796755553677';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "chat_sessions" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "user_id" uuid NOT NULL, "title" character varying NOT NULL DEFAULT 'New Chat', "messages" jsonb NOT NULL DEFAULT '[]'::jsonb, CONSTRAINT "PK_efc151a4aafa9a28b73dedc485f" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(
      `ALTER TABLE "chat_sessions" ADD CONSTRAINT "FK_1fa209cf48ae975a109366542a5" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "chat_sessions" DROP CONSTRAINT "FK_1fa209cf48ae975a109366542a5"`);
    await queryRunner.query(`DROP TABLE "chat_sessions"`);
  }
}
