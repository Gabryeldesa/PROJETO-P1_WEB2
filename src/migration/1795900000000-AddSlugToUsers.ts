import { MigrationInterface, QueryRunner, TableColumn } from "typeorm";

export class AddSlugToUsers1795900000000 implements MigrationInterface {
  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.addColumn(
      "Users",
      new TableColumn({
        name: "slug",
        type: "varchar",
        isNullable: true,
      })
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.dropColumn("Users", "slug");
  }
}