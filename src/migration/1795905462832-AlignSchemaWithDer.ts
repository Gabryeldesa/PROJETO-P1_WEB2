import { MigrationInterface, QueryRunner } from "typeorm"

export class AlignSchemaWithDer1795905462832 implements MigrationInterface {
    public async up(queryRunner: QueryRunner): Promise<void> {
        if (await queryRunner.hasColumn("users", "situation_id")) {
            await queryRunner.query("ALTER TABLE users RENAME COLUMN situation_id TO situationId")
        }

        const productColumns: string[] = []

        if (!(await queryRunner.hasColumn("products", "description"))) {
            productColumns.push("ADD COLUMN description LONGTEXT NULL")
        }

        if (!(await queryRunner.hasColumn("products", "price"))) {
            productColumns.push("ADD COLUMN price DECIMAL(65, 2) NULL")
        }

        if (productColumns.length > 0) {
            await queryRunner.query(`ALTER TABLE products ${productColumns.join(", ")}`)
        }
    }

    public async down(): Promise<void> {
        throw new Error("A reversão removeria as colunas description e price e poderia apagar dados de produtos.")
    }
}
