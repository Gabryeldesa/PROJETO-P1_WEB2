import { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import dotenv from "dotenv";
dotenv.config();

// Request com o id do usuário autenticado
interface AuthRequest extends Request {
    user?: { id: number };
}

/**
 * Middleware para validar o token de autenticação JWT
 */
export function verifyToken(req: AuthRequest, res: Response, next: NextFunction): void {

    const authHeader = req.headers.authorization;

    if (!authHeader) {
        res.status(401).json({
            message: "Token inválido ou expirado!",
        });
        return;
    }

    // Separar o token do prefixo "Bearer"
    const [bearer, token] = authHeader.split(" ");

    if (!token || bearer.toLowerCase() !== "bearer") {
        res.status(401).json({
            message: "Token inválido!",
        });
        return;
    }
    

    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET as string) as { id: number };

        // Guardar o ID do usuário autenticado para uso nas rotas
        req.user = { id: decoded.id };

        next();

    } catch (error) {
        res.status(401).json({
            message: "Token inválido ou expirado!",
        });
        return;
    }
}