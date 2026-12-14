import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Creates the projects table: owned by a user (removed with them), with a name unique per user among live rows. */
export class CreateProjects1796755553679 implements MigrationInterface {
  name = 'CreateProjects1796755553679';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "projects" ("id" uuid NOT NULL DEFAULT uuid_generate_v4(), "created_at" TIMESTAMP NOT NULL DEFAULT now(), "updated_at" TIMESTAMP NOT NULL DEFAULT now(), "deleted_at" TIMESTAMP, "user_id" uuid NOT NULL, "name" character varying(100) NOT NULL, CONSTRAINT "PK_6271df0a7aed1d6c0691ce6ac50" PRIMARY KEY ("id"))`,
    );
    await queryRunner.query(`CREATE INDEX "IDX_projects_user_id" ON "projects" ("user_id")`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_projects_user_id_name" ON "projects" ("user_id", "name") WHERE "deleted_at" IS NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "projects" ADD CONSTRAINT "FK_bd55b203eb9f92b0c8390380010" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "projects" DROP CONSTRAINT "FK_bd55b203eb9f92b0c8390380010"`);
    await queryRunner.query(`DROP INDEX "public"."UQ_projects_user_id_name"`);
    await queryRunner.query(`DROP INDEX "public"."IDX_projects_user_id"`);
    await queryRunner.query(`DROP TABLE "projects"`);
  }
}
