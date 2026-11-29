import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn } from "typeorm"
import { Situations } from "./Situations"
import bcrypt from "bcryptjs"

@Entity("users")
export class Users {
    @PrimaryGeneratedColumn()
    id!: number;

    @Column()
    name!: string;

    @Column({ type: "varchar", nullable: true, unique: true })
    slug?: string | null;

    @Column({ unique: true })
    email!: string;

    @Column({ unique: true, select: false })
    password!: string;

    @Column({ type: "varchar", nullable: true, unique: true, select: false })
    recoverPassword?: string | null;

    @ManyToOne(() => Situations, (situation) => situation.users, { nullable: false, onDelete: "CASCADE" })
    @JoinColumn({ name: "situationId" })
    situation!: Situations;

    @Column({ type: "timestamp", default: () => "CURRENT_TIMESTAMP" })
    createdAt!: Date;

    @Column({ type: "timestamp", default: () => "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" })
    updatedAt!: Date;

    toJSON() {
        const { id, name, slug, email, situation, createdAt, updatedAt } = this;

        return { id, name, slug, email, situation, createdAt, updatedAt };
    }

    static async hashPassword(password: string): Promise<string> {
        return bcrypt.hash(password, 10);
    }

    async comparePassword(password: string): Promise<boolean> {
        return bcrypt.compare(password, this.password);
    }
}
