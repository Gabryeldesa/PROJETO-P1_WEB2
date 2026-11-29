import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, BeforeInsert, BeforeUpdate } from "typeorm"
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

    @Column({ unique: true })
    password!: string;

    @Column({ type: "varchar", nullable: true, unique: true })
    recoverPassword?: string | null;

    @ManyToOne(() => Situations, (situation) => situation.users, { nullable: false, onDelete: "CASCADE" })
    @JoinColumn({ name: "situationId" })
    situation!: Situations;

    @Column({ type: "timestamp", default: () => "CURRENT_TIMESTAMP" })
    createdAt!: Date;

    @Column({ type: "timestamp", default: () => "CURRENT_TIMESTAMP", onUpdate: "CURRENT_TIMESTAMP" })
    updatedAt!: Date;

    @BeforeInsert()
    @BeforeUpdate()
    async hashPassword(): Promise<void> {
        if (this.password) {
            const salt = await bcrypt.genSalt(10);
            this.password = await bcrypt.hash(this.password, salt);
        }
    }

    async comparePassword(password: string): Promise<boolean> {
        return bcrypt.compare(password, this.password);
    }
}
