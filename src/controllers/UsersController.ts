import express, { Request, Response } from 'express';
import * as yup from 'yup';
import { Not } from 'typeorm';
import { AppDataSource } from '../data-source';
import { Users } from '../entity/Users';
import { PaginationService } from '../services/PaginationService';
import { verifyToken } from '../middlewares/authMiddleware';

const router = express.Router();

const relations = { situation: true };

// Listar usuários
router.get('/users', verifyToken, async (req: Request, res: Response) => {
  try {
    const userRepository = AppDataSource.getRepository(Users);

    const page = Number(req.query.page) || 1;
    const limit = Number(req.query.limit) || 10;

    const result = await PaginationService.paginate(userRepository, page, limit, { id: "DESC" }, { situation: true });

    res.status(200).json(result);
    return;

  } catch (error: any) {

    if (error instanceof Error && error.message.startsWith('Página inválida')) {
      res.status(400).json({
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      message: 'Erro ao listar usuários.',
    });
    return;
  }
});

// Visualizar um usuário
router.get('/users/:id', verifyToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const userRepository = AppDataSource.getRepository(Users);

    const user = await userRepository.findOne({
      where: { id: parseInt(id) },
      relations: {"situation": true},
    });

    if (!user) {
      res.status(404).json({
        message: 'Usuário não encontrado!',
      });
      return;
    }

    res.status(200).json(user);
    return;

  } catch (error) {
    res.status(500).json({
      message: 'Erro ao visualizar usuário.',
    });
    return;
  }
});

// Cadastrar usuário
router.post("/users", verifyToken, async (req: Request, res: Response) => {
  try {
    const { recoverPassword, ...data } = req.body ?? {};

    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      name: yup.string().required("O campo nome é obrigatório!").min(3, "O campo nome deve ter no mínimo 3 caracteres!"),
      email: yup.string().email("E-mail inválido!").required("O campo e-mail é obrigatório!"),
      password: yup.string().typeError("O campo senha deve ser um texto!").required("O campo senha é obrigatório!").min(6, "O campo senha deve ter no mínimo 6 caracteres!"),
      situation: yup.number().required("O campo situação é obrigatório!"),
    });

    await schema.validate(data, { abortEarly: false });

    const userRepository = AppDataSource.getRepository(Users);

    const existingUser = await userRepository.findOne({
      where: { email: data.email }
    });

    if (existingUser) {
      res.status(400).json({
        message: "Já existe um usuário cadastrado com esse e-mail!",
      });
      return;
    }

    data.password = await Users.hashPassword(data.password);

    const newUser = userRepository.create(data);

    await userRepository.save(newUser);

    res.status(201).json({
      message: "Usuário cadastrado com sucesso!",
      situation: newUser,
    });

  } catch (error) {
    if (error instanceof yup.ValidationError) {
      res.status(400).json({
        message: error.errors
      });
      return;
    }

    res.status(500).json({
      message: "Erro ao cadastrar usuário!",
    });
  }
});

// Editar usuário
router.put("/users/:id", verifyToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const data = req.body;

    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      name: yup.string().required("O campo nome é obrigatório!").min(3, "O campo nome deve ter no mínimo 3 caracteres!"),
      email: yup.string().email("E-mail inválido!").required("O campo e-mail é obrigatório!"),
      situation: yup.number().required("O campo situação é obrigatório!"),
    });

    await schema.validate(data, { abortEarly: false });

    const userRepository = AppDataSource.getRepository(Users);

    const user = await userRepository.findOneBy({ id: parseInt(id) });

    if (!user) {
      res.status(404).json({
        message: "Usuário não encontrado!",
      });
      return;
    }

    const existingUser = await userRepository.findOne({
      where: {
        email: data.email,
        id: Not(parseInt(id)),
      },
    });

    if (existingUser) {
      res.status(400).json({
        message: "Já existe um usuário cadastrado com esse e-mail!",
      });
      return;
    }

    const { password, recoverPassword, ...profile } = data;
    userRepository.merge(user, profile);

    const updateUser = await userRepository.save(user);

    res.status(200).json({
      message: "Usuário atualizado com sucesso!",
      user: updateUser
    });

  } catch (error) {
    if (error instanceof yup.ValidationError) {
      res.status(400).json({
        message: error.errors
      });
      return;
    }

    res.status(500).json({
      message: "Erro ao editar usuário!",
    });
  }
});

// Editar senha do usuário
router.put("/users-password/:id", verifyToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const data = req.body;

    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      password: yup.string().typeError("O campo senha deve ser um texto!").required("O campo senha é obrigatório!").min(6, "A senha deve ter no mínimo 6 caracteres!"),
    });

    await schema.validate(data, { abortEarly: false });

    const userRepository = AppDataSource.getRepository(Users);

    const user = await userRepository.findOneBy({ id: parseInt(id) });

    if (!user) {
      res.status(404).json({
        message: "Usuário não encontrado!",
      });
      return;
    }

    user.password = await Users.hashPassword(data.password);
    const updateUser = await userRepository.save(user);

    res.status(200).json({
      message: "Senha do usuário atualizada com sucesso!",
      user: updateUser,
    });

  } catch (error) {
    if (error instanceof yup.ValidationError) {
      res.status(400).json({
        message: error.errors
      });
      return;
    }

    res.status(500).json({
      message: "Erro ao editar senha do usuário!",
    });
  }
});

// Apagar usuário
router.delete("/users/:id", verifyToken, async (req: Request, res: Response) => {
  try {
    const { id } = req.params as { id: string };

    const userRepository = AppDataSource.getRepository(Users);

    const user = await userRepository.findOneBy({ id: parseInt(id) });

    if (!user) {
      res.status(404).json({
        message: "Usuário não encontrado!",
      });
      return;
    }

    await userRepository.remove(user);

    res.status(200).json({
      message: "Usuário apagado com sucesso!"
    });

  } catch (error) {
    res.status(500).json({
      message: "Erro ao apagar o usuário!",
    });
  }
});

export default router;
