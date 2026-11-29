import { AppDataSource } from "../data-source";
import { Users } from "../entity/Users";
import jwt from "jsonwebtoken";
import dotenv from 'dotenv';
dotenv.config();


// Classe responsável pela autenticação do usuário
export class AuthService {

    private userRepository = AppDataSource.getRepository(Users);

    /**
     * Autentica um usuário com e-mail e senha
     * @returns Dados do usuário autenticado e token de acesso
     * @throws Erro caso as credenciais sejam inválidas
     */
    async login(email: string, password: string): Promise<{ id: number; name: string; email: string; token: string }> {

        const user = await this.userRepository.findOne({
            where: { email },
            select: { id: true, name: true, email: true, password: true },
        });

        if (!user?.password) {
            throw new Error("Usuário ou senha inválidos!");
        }

        // Verificar se a senha informada corresponde à senha armazenada no banco
        const isPasswordValid = await user.comparePassword(password);
        if (!isPasswordValid) {
            throw new Error("Usuário ou senha inválidos!");
        }

        // Gerar token JWT com o ID do usuário, válido por 7 dias
        const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET as string, { expiresIn: "7d" });

        return { id: user.id, name: user.name, email: user.email, token };
    }
}
