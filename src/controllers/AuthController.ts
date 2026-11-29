import express, { Request, Response } from 'express';
import * as yup from 'yup';
import crypto from 'crypto';
import nodemailer from 'nodemailer';
import { AppDataSource } from '../data-source';
import { Users } from '../entity/Users';
import { AuthService } from '../services/AuthService';
import { verifyToken } from '../middlewares/authMiddleware';

const router = express.Router();

// Criar a rota para realizar o login
// Endereço para acessar a api através da aplicação externa com o verbo POST: http://localhost:8080/
// A aplicação externa deve indicar que está enviado os dados em formato de objeto: Content-Type: application/json
// Dados em formato de objeto
/*
{
  "email": "baiao@baiao.com.br",
  "password": "123456"
}
*/

router.get('/', (req: Request, res: Response) => {
  res.send('Bem vindo pessoal Tela de login da rota!');
});

//Criar a rota post principal
router.post("/", async (req: Request, res: Response) => {
  try {
    // Extrair `email` e `password` do corpo da requisição
    const { email, password } = req.body ?? {};

    if (typeof email !== "string" || !email || typeof password !== "string" || !password) {
      res.status(400).json({
        message: "Email e senha são obrigatórios!",
      });
      return;
    }

    const authService = new AuthService();
    const result = await authService.login(email, password);

    res.status(200).json({
      message: "Login Realizado com Sucesso",
      user: result,
    });
    return;

  } catch {
    // Retornar erro em caso de falha
    res.status(401).json({
      message: "Usuário ou senha inválidos!",
    });
    return;
  }
});

// Criar a rota para validar o token
// Endereço para acessar a api através da aplicação externa com o verbo GET: http://localhost:8080/validate-token
// Enviar o Bearer Token do usuário logado, exemplo: Bearer <colocar-o-token-gerado-com-jwt>
router.get("/validate-token", verifyToken, async (req: Request, res: Response) => {
  res.status(200).json({
    message: "Token válido!",
    userId: (req as any).user.id,
  });
});

// Criar a rota pública para cadastrar usuário
// Endereço para acessar a api através da aplicação externa com o verbo POST: http://localhost:8080/new-users
// A aplicação externa deve indicar que está enviado os dados em formato de objeto: Content-Type: application/json
// Dados em formato de objeto
/*
{
  "name": "Adriano",
  "email": "adriano@baiao.com.br",
  "password": "123456",
  "situation": 1
}
*/

router.post("/new-users", async (req: Request, res: Response) => {
  try {
    // Receber os dados enviados no corpo da requisição
    const { recoverPassword, ...data } = req.body ?? {};

    // Validar os dados utilizando o yup
    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      name: yup.string().required("O campo nome é obrigatório!").min(3, "O campo nome deve ter no mínimo 3 caracteres!"),
      email: yup.string().email("E-mail inválido!").required("O campo e-mail é obrigatório!"),
      password: yup.string().typeError("O campo senha deve ser um texto!").required("O campo senha é obrigatório!").min(6, "O campo senha deve ter no mínimo 6 caracteres!"),
      situation: yup.number().required("O campo situação é obrigatório!"),
    });

    await schema.validate(data, { abortEarly: false });

    const userRepository = AppDataSource.getRepository(Users);

    // Verificar se já existe um usuário com o mesmo e-mail
    const existingUser = await userRepository.findOne({
      where: { email: data.email }
    });

    if (existingUser) {
      res.status(400).json({
        message: "Já existe um usuário cadastrado com esse e-mail!",
      });
      return;
    }

    // Criptografar a senha antes de salvar
    data.password = await Users.hashPassword(data.password);

    const newUser = userRepository.create(data);

    await userRepository.save(newUser);

    res.status(201).json({
      message: "Usuário cadastrado com sucesso!",
      user: newUser,
    });
    return;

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

// Criar a rota para recuperar a senha
// Endereço para acessar a api através da aplicação externa com o verbo POST: http://localhost:8080/recover-password
// A aplicação externa deve indicar que está enviado os dados em formato de objeto: Content-Type: application/json
// Dados em formato de objeto
/*
{
  "urlRecoverPassword": "http://localhost",
  "email": "baiao@baiao.com.br"
}
*/

router.post("/recover-password", async (req: Request, res: Response) => {
  try {
    // Receber os dados enviados no corpo da requisição
    var data = req.body;

    // Validar os dados utilizando o yup
    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      urlRecoverPassword: yup.string().required("A URL é obrigatória!"),
      email: yup.string().email("E-mail inválido!").required("O campo e-mail é obrigatório!"),
    });

    // Verificar se os dados passaram pela validação
    await schema.validate(data, { abortEarly: false });

    // Criar uma instância do repositório de Users
    const userRepository = AppDataSource.getRepository(Users);

    // Recuperar o registro do banco de dados com o valor da coluna email
    const user = await userRepository.findOneBy({ email: data.email });

    // Verificar se o usuário existe
    if (!user) {
      res.status(404).json({
        message: "Usuário não encontrado",
      });
      return;
    }

    // Gerar a chave de recuperação de senha e salvar no usuário
    user.recoverPassword = crypto.randomBytes(32).toString("hex");

    await userRepository.update(user.id, { recoverPassword: user.recoverPassword });

    // Criar o transporte com as credenciais do servidor de e-mail
    const transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST,
      port: Number(process.env.EMAIL_PORT),
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASS,
      },
    });

    // Link que o usuário vai usar para recuperar a senha
    const urlRecoverPassword = `${data.urlRecoverPassword}?email=${data.email}&key=${user.recoverPassword}`;

    // Criar a variável com o conteúdo do e-mail
    var message_content = {
      from: process.env.EMAIL_FROM,
      to: data.email,
      subject: "Recuperar Senha",
      text: `Prezado(a) ${user.name} \n\n
Informamos que a sua solicitação de alteração de senha foi recebida com sucesso.\n\n
Clique ou copie o link para criar uma nova senha em nosso sistema:
${urlRecoverPassword}\n\n
Esta mensagem foi enviada a você pela empresa ${process.env.APP}.\n\n
Você está recebendo porque está cadastrado no banco de dados da empresa ${process.env.APP}.
Nenhum e-mail enviado pela empresa ${process.env.APP} tem arquivos anexados ou solicita
o preenchimento de senhas e informações cadastrais.\n\n`, // Conteúdo do e-mail somente texto
      html: `Prezado(a) ${user.name} <br><br>
Informamos que a sua solicitação de alteração de senha foi recebida com sucesso.<br><br>
Clique no link para criar uma nova senha em nosso sistema:<br><br>
<a href='${urlRecoverPassword}'>${urlRecoverPassword}</a><br><br>
Esta mensagem foi enviada a você pela empresa ${process.env.APP}.<br><br>Você está recebendo porque está cadastrado no banco de dados da empresa ${process.env.APP}.<br>
Nenhum e-mail enviado pela empresa ${process.env.APP} tem arquivos anexados ou solicita o preenchimento de senhas e informações cadastrais.<br><br>`, // Conteúdo do e-mail com HTML
    };

    // Enviar o e-mail
    transporter.sendMail(message_content, function (err) {
      if (err) {
        console.error("Erro ao enviar e-mail de recuperação.");

        res.status(200).json({
          message: `E-mail não enviado, tente novamente ou contate ${process.env.EMAIL_ADM}`,
        });
        return;
      } else {
        // Retornar resposta de sucesso
        res.status(200).json({
          message: "Link de recuperação enviado por e-mail!",
        });
        return;
      }
    });

  } catch (error: any) {
    // Retornar erro em caso de falha
    if (error instanceof yup.ValidationError) {
      // Retornar erros de validação
      res.status(400).json({
        message: error.errors,
      });
      return;
    }

    // Retornar erro em caso de falha
    res.status(500).json({
      message: "Erro ao editar a senha do usuário!",
    });
  }
});

// Criar a rota para validar a chave recuperar a senha
// Endereço para acessar a api através da aplicação externa com o verbo POST: http://localhost:8080/validate-recover-password
// A aplicação externa deve indicar que está enviado os dados em formato de objeto: Content-Type: application/json
// Dados em formato de objeto
/*
{
  "recoverPassword": "chave-recuperar-senha",
  "email": "baiao@baiao.com.br"
}
*/

router.post("/validate-recover-password", async (req: Request, res: Response) => {
  try {
    // Receber os dados enviados no corpo da requisição
    var data = req.body;

    // Validar os dados utilizando o yup
    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      recoverPassword: yup.string().typeError("A chave deve ser um texto!").required("A chave é obrigatória!"),
      email: yup.string().email("E-mail inválido!").required("O campo e-mail é obrigatório!"),
    });

    // Verificar se os dados passaram pela validação
    await schema.validate(data, { abortEarly: false });

    // Criar uma instância do repositório de Users
    const userRepository = AppDataSource.getRepository(Users);

    // Recuperar o registro do banco de dados com o valor da coluna email e da chave
    const userExists = await userRepository.existsBy({ email: data.email, recoverPassword: data.recoverPassword });

    // Verificar se o usuário existe com essa chave
    if (!userExists) {
      res.status(404).json({
        message: "A chave recuperar senha é inválida",
      });
      return;
    }

    // Retornar resposta de sucesso
    res.status(200).json({
      message: "A chave recuperar senha é válida",
    });
    return;

  } catch (error: any) {
    // Retornar erro em caso de falha
    if (error instanceof yup.ValidationError) {
      // Retornar erros de validação
      res.status(400).json({
        message: error.errors,
      });
      return;
    }

    // Retornar erro em caso de falha
    res.status(500).json({
      message: "Erro ao validar a chave recuperar senha!",
    });
  }
});

// Criar a rota para atualizar a senha
// Endereço para acessar a api através da aplicação externa com o verbo PUT: http://localhost:8080/update-password
// A aplicação externa deve indicar que está enviado os dados em formato de objeto: Content-Type: application/json
// Dados em formato de objeto
/*
{
  "recoverPassword": "chave-recuperar-senha",
  "email": "baiao@baiao.com.br",
  "password": "123456"
}
*/

router.put("/update-password", async (req: Request, res: Response) => {
  try {
    // Receber os dados enviados no corpo da requisição
    var data = req.body;

    // Validar os dados utilizando o yup
    const schema = yup.object().typeError("O corpo da requisição deve ser um objeto!").shape({
      recoverPassword: yup.string().typeError("A chave deve ser um texto!").required("A chave é obrigatória!"),
      email: yup.string().email("E-mail inválido!").required("O campo e-mail é obrigatório!"),
      password: yup.string().typeError("O campo senha deve ser um texto!").required("O campo senha é obrigatório!").min(6, "A senha deve ter no mínimo 6 caracteres!"),
    });

    // Verificar se os dados passaram pela validação
    await schema.validate(data, { abortEarly: false });

    // Criar uma instância do repositório de Users
    const userRepository = AppDataSource.getRepository(Users);

    // Recuperar o registro do banco de dados com o valor da coluna email e da chave
    const user = await userRepository.findOne({
      where: { email: data.email, recoverPassword: data.recoverPassword },
      select: { id: true },
    });

    // Verificar se o usuário existe com essa chave
    if (!user) {
      res.status(404).json({
        message: "A chave recuperar senha é inválida",
      });
      return;
    }

    const password = await Users.hashPassword(data.password);
    const result = await userRepository.update(
      { id: user.id, recoverPassword: data.recoverPassword },
      { password, recoverPassword: null },
    );

    if (result.affected === 0) {
      res.status(404).json({
        message: "A chave recuperar senha é inválida",
      });
      return;
    }

    // Retornar resposta de sucesso
    res.status(200).json({
      message: "Senha atualizada com sucesso!",
    });
    return;

  } catch (error: any) {
    // Retornar erro em caso de falha
    if (error instanceof yup.ValidationError) {
      // Retornar erros de validação
      res.status(400).json({
        message: error.errors,
      });
      return;
    }

    res.status(500).json({
      message: "Erro ao atualizar a senha do usuário!",
    });
  }
});

//Exportar a instrução da rota
export default router;
