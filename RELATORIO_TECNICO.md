# Relatório técnico do ProjetoP1

## 1. Objetivo e escopo

O ProjetoP1 oferece uma API HTTP para manter um catálogo de produtos e cadastros de usuários. O catálogo organiza produtos por categoria e situação. Os usuários têm uma situação própria e podem autenticar-se por e-mail e senha ou solicitar recuperação de senha. A entrada do sistema é [src/index.ts](src/index.ts) e as operações estão em [src/controllers](src/controllers).

Este documento descreve a versão atual do código. A comparação com o DER e a evidência do banco local estão em [AUDITORIA_DER.md](AUDITORIA_DER.md).

## 2. Tecnologias

| Tecnologia | Finalidade no projeto |
|---|---|
| Node.js e npm | Execução do JavaScript compilado e gerenciamento de dependências e scripts. |
| TypeScript | Tipagem estática, compilação CommonJS para ES2016, decorators e emissão dos metadados usados pelo ORM. |
| Express 5 e CORS | Servidor HTTP, roteamento, leitura de JSON e configuração global de acesso entre origens. |
| TypeORM, reflect-metadata e mysql2 | Mapeamento objeto-relacional, interpretação de metadados, acesso ao MySQL e controle de migrations. |
| MySQL 8 | Persistência relacional, índices, restrições e chaves estrangeiras. |
| dotenv | Carregamento das variáveis de ambiente. |
| Yup e slugify | Validação de entradas nos controllers e normalização de slugs de produtos. |
| bcryptjs, jsonwebtoken e crypto do Node.js | Hash e comparação de senhas, emissão e verificação de JWT e geração de chaves aleatórias de recuperação. |
| Nodemailer | Envio de mensagens de recuperação por SMTP. |
| concurrently, ts-node e pacotes de tipos | Apoio de desenvolvimento. O modo de observação executa a compilação e o Node em paralelo. |

As versões declaradas e a configuração do compilador estão em [package.json](package.json), [package-lock.json](package-lock.json) e [tsconfig.json](tsconfig.json).

## 3. Arquitetura e estrutura de arquivos

A aplicação reúne os routers Express sob `/`, sem prefixo de versão. Um controller recebe a requisição, valida a entrada conforme a rota e usa o repositório do TypeORM para consultar ou alterar dados. Login e listagens paginadas delegam parte do trabalho a serviços. O middleware JWT atua antes dos handlers protegidos.

| Arquivo ou diretório | Responsabilidade |
|---|---|
| [src/index.ts](src/index.ts) | Configura Express, JSON, CORS, routers e escuta na variável `PORT`. |
| [src/data-source.ts](src/data-source.ts) | Configura o MySQL, registra cinco entidades, habilita logs e aponta para `dist/migration/*.js` após a compilação. A inicialização começa na importação do módulo. |
| [src/controllers](src/controllers) | Sete routers para autenticação, verificação HTTP e operações de cadastro. |
| [src/entity](src/entity) | Cinco entidades, relacionamentos, colunas e hooks de usuário. |
| [src/middlewares/authMiddleware.ts](src/middlewares/authMiddleware.ts) | Verificação de JWT nas rotas protegidas. |
| [src/services](src/services) | Serviço de autenticação e serviço de paginação. |
| [src/migration](src/migration) | Arquivos TypeScript de evolução do esquema. |
| [src/Seeds](src/Seeds) e [src/run-seeds.ts](src/run-seeds.ts) | População inicial e execução ordenada. |
| `dist/` | Saída JavaScript da compilação, usada pela API, pelas migrations e pelas seeds. |
| [.env.exemple](.env.exemple) e [README.md](README.md) | Modelo de configuração e instruções originais. |

O driver é fixado em `mysql`. A variável `DB_DIALECT` é lida no código, mas não modifica a opção `type` do DataSource. A opção `synchronize: false` mantém a atualização do esquema sob controle das migrations.

## 4. Entidades e banco de dados

Nas cinco tabelas de aplicação, `id` é uma chave primária `INT` autoincrementável. `createdAt` e `updatedAt` são `TIMESTAMP` com valor inicial `CURRENT_TIMESTAMP`. O banco atualiza `updatedAt` em alterações de linha conforme o DDL.

| Entidade e tabela | Campos específicos e responsabilidade |
|---|---|
| [Situations](src/entity/Situations.ts), `situations` | `nameSituation VARCHAR(255)` único. Agrupa usuários por situação. |
| [Users](src/entity/Users.ts), `users` | `name`, `email`, `password`, `recoverPassword` e o campo legado `slug` usam `VARCHAR(255)`. `email` e `recoverPassword` têm unicidade no banco consultado. `recoverPassword` e `slug` aceitam nulo. A associação `situation` usa `situationId INT`. A entidade centraliza a geração do hash bcrypt, a comparação de senha e a serialização dos atributos permitidos. |
| [Products](src/entity/Products.ts), `products` | `name VARCHAR(255)`, `slug VARCHAR(255)` único, `description LONGTEXT`, `price DECIMAL(65,2)`, `productSituationId INT` e `productCategoryId INT`. Os dois campos novos aceitam nulo para registros legados. O código tipa preço como `number \| string \| null`, sem conversão explícita na resposta. |
| [ProductCategories](src/entity/ProductCategories.ts), `product_categories` | `name VARCHAR(255)` único. Classifica os produtos. |
| [ProductSituations](src/entity/ProductSituations.ts), `product_situations` | `name VARCHAR(255)` único. Representa o estado de um produto. |
| TypeORM, `migrations` | `id INT` autoincrementável, `timestamp BIGINT` e `name VARCHAR(255)`. Histórico de execução sem entidade de domínio. |

As associações usam `@OneToMany` no lado pai e `@ManyToOne` com `@JoinColumn` no lado filho. Cada filho aponta para um pai no esquema físico. Um pai pode existir sem filhos. As colunas de junção de produtos também são propriedades da entidade. Para usuários, `situation` permanece como propriedade de relacionamento e o DTO atual recebe o identificador em `situation`.

| Relação | Chave estrangeira no modelo atual | Exclusão do pai no MySQL consultado |
|---|---|---|
| Situação → usuários | `users.situationId → situations.id` | `CASCADE` |
| Categoria → produtos | `products.productCategoryId → product_categories.id` | `NO ACTION` |
| Situação de produto → produtos | `products.productSituationId → product_situations.id` | `NO ACTION` |

O MySQL local tem o esquema atualizado, com seis tabelas e três chaves estrangeiras. As diferenças entre os metadados das entidades e o banco quanto a `users.password`, `users.slug` e `products.slug` estão discriminadas na [auditoria](AUDITORIA_DER.md).

## 5. Controllers e catálogo de endpoints

Cada método listado em uma linha representa uma rota registrada. Os parâmetros `:id` são lidos da URL e convertidos pelos handlers. As cinco listagens de recursos recebem `page` e `limit`.

| Método e caminho | Acesso | Operação |
|---|---|---|
| `GET /` | Público | Mensagem de boas-vindas. |
| `POST /` | Público | Login com `email` e `password`. |
| `GET /validate-token` | JWT | Retorna o identificador extraído do token validado. |
| `POST /new-users` | Público | Cadastra usuário com `name`, `email`, `password` e `situation`. |
| `POST /recover-password` | Público | Solicita recuperação com `email` e `urlRecoverPassword`. O link segue por e-mail e a resposta contém uma mensagem de status. |
| `POST /validate-recover-password` | Público | Confere o par `email` e `recoverPassword`. |
| `PUT /update-password` | Público | Redefine a senha mediante `email` e chave de recuperação. |
| `GET /test-connection` | Público | Retorna confirmação HTTP da API, sem consulta ao MySQL nesse handler. |
| `GET /users`, `GET /users/:id` | JWT | Lista ou consulta usuários com a situação relacionada. |
| `POST /users` | JWT | Cadastra usuário. |
| `PUT /users/:id`, `DELETE /users/:id` | JWT | Edita dados cadastrais ou exclui usuário. |
| `PUT /users-password/:id` | JWT | Atualiza a senha de um usuário. |
| `GET /situations`, `GET /situations/:id` | Público | Lista ou consulta situações de usuário. |
| `POST /situations`, `PUT /situations/:id`, `DELETE /situations/:id` | Público | Cria, edita ou exclui situações de usuário. |
| `GET /products`, `GET /products/:id` | Público | Lista ou consulta produtos com categoria e situação. |
| `POST /products`, `PUT /products/:id`, `DELETE /products/:id` | Público | Cria, edita ou exclui produtos. |
| `GET /product-categories`, `GET /product-categories/:id` | Público | Lista ou consulta categorias. |
| `POST /product-categories`, `PUT /product-categories/:id`, `DELETE /product-categories/:id` | Público | Cria, edita ou exclui categorias. |
| `GET /product-situations`, `GET /product-situations/:id` | Público | Lista ou consulta situações de produto. |
| `POST /product-situations`, `PUT /product-situations/:id`, `DELETE /product-situations/:id` | Público | Cria, edita ou exclui situações de produto. |

- [AuthController](src/controllers/AuthController.ts) reúne login, validação de token, cadastro público e recuperação de senha.
- [UsersController](src/controllers/UsersController.ts) usa repositório de usuários, verifica duplicidade do e-mail no cadastro e na edição e aplica JWT a todas as suas rotas. A edição de senha tem uma rota própria.
- [ProductsController](src/controllers/ProductsController.ts) normaliza o slug em minúsculas no modo estrito, consulta duplicidade e verifica a existência da categoria e da situação. Recarrega as relações após as gravações.
- [SituationsController](src/controllers/SituationsController.ts) verifica duplicidade de `nameSituation` e delega a exclusão ao banco, cuja FK local prevê cascata para usuários.
- [ProductCategoriesController](src/controllers/ProductCategoriesController.ts) e [ProductSituationsController](src/controllers/ProductSituationsController.ts) tratam duplicidade e impedimento de exclusão por referência com HTTP 409.
- [TestConnectionController](src/controllers/TestConnectionController.ts) fornece uma resposta fixa de disponibilidade HTTP.

Os cadastros normalmente retornam HTTP 201. Consultas, edições e exclusões bem-sucedidas retornam HTTP 200. Consultas e alterações por identificador inexistente normalmente retornam HTTP 404. O código trata erros inesperados com HTTP 500 e as respostas de erro variam entre os controllers.

## 6. Validação, autenticação e recuperação

- Usuários usam Yup para exigir nome com ao menos três caracteres, e-mail válido e situação numérica no cadastro e na edição cadastral. Senhas informadas nas rotas específicas têm mínimo de seis caracteres. Login verifica a presença de e-mail e senha antes de chamar o serviço.
- Produtos exigem nome e slug de três a 255 caracteres, descrição de ao menos dez caracteres, preço positivo com até duas casas decimais e identificadores numéricos para categoria e situação. Os handlers validam o objeto recebido; o valor convertido pelo Yup não é usado como novo corpo.
- Situações de usuário exigem nome de ao menos três caracteres. Categorias e situações de produto verificam a presença de `name` no cadastro. Suas edições usam `merge` com o corpo recebido.
- [AuthService](src/services/AuthService.ts) busca por e-mail, seleciona explicitamente o hash, usa `comparePassword` e assina JWT com o identificador do usuário, validade de sete dias e segredo definido no ambiente.
- [verifyToken](src/middlewares/authMiddleware.ts) verifica o cabeçalho `Authorization: Bearer <token>`. Em caso de sucesso preenche `req.user.id`. Em caso de ausência ou erro, retorna HTTP 401. As rotas protegidas verificam autenticidade do JWT. O código não implementa papéis nem checagem de propriedade sobre o usuário identificado na URL.

O fluxo procura o usuário por e-mail, gera uma chave aleatória de 32 bytes codificada em hexadecimal e atualiza somente `recoverPassword`. O Nodemailer envia o link em texto e HTML, usando a URL de destino recebida. O callback devolve HTTP 200 com mensagens distintas para sucesso e falha SMTP. A resposta HTTP contém apenas uma mensagem, e o e-mail carrega a chave e o link. A validação verifica a existência do par e-mail e chave. A redefinição grava o novo hash e limpa a chave na mesma operação, condicionada à chave vigente. [AuthController.ts](src/controllers/AuthController.ts)

### Manutenção do hash bcrypt

A redefinição originalmente retornava HTTP 200, mas o login com a nova senha retornava HTTP 401. O controller gerava um hash e o hook `@BeforeUpdate` aplicava bcrypt novamente. Os hooks `@BeforeInsert` e `@BeforeUpdate` foram removidos. Cadastros, alteração direta, redefinição e seed agora chamam `Users.hashPassword` uma vez por senha nova. Editar o perfil ou solicitar a recuperação preserva o hash atual. A comparação continua aceitando hashes bcrypt válidos existentes. As contas afetadas pelo hash duplo precisam passar por nova redefinição. [Users.ts](src/entity/Users.ts), [UsersController.ts](src/controllers/UsersController.ts), [AuthController.ts](src/controllers/AuthController.ts), [CreateUsersSeeds.ts](src/Seeds/CreateUsersSeeds.ts)

### Proteção das respostas e dos logs

A listagem de usuários inicialmente devolvia `password` e `recoverPassword`. A entidade hoje marca ambos com `select: false` e oferece `toJSON` com lista de atributos permitidos, inclusive para respostas de gravação em que a entidade tem um hash em memória. A paginação e o carregamento da situação foram preservados. Os cadastros e a edição cadastral descartam chaves de recuperação recebidas no corpo. O log SQL está desabilitado. Os erros de SMTP, conexão, seeds e leitura de JSON recebem tratamento que evita imprimir os objetos originais ou reproduzir o corpo da requisição. [Users.ts](src/entity/Users.ts), [UsersController.ts](src/controllers/UsersController.ts), [AuthController.ts](src/controllers/AuthController.ts), [data-source.ts](src/data-source.ts), [run-seeds.ts](src/run-seeds.ts), [index.ts](src/index.ts)

## 7. Serviço de paginação

[PaginationService.ts](src/services/PaginationService.ts) conta os registros, calcula `lastPage = ceil(totalRecords / limit)` e consulta com `skip = (page - 1) × limit` e `take = limit`. As listagens passam ordenação por `id DESC` e escolhem as relações conforme o recurso. A resposta contém `error`, `data`, `correctedPage` com a página solicitada, `lastPage` e `totalRecords`. Os controllers usam os padrões 1 e 10. O serviço rejeita páginas superiores à última quando existem registros. A validação de limites negativos e fracionários é uma melhoria em aberto.

## 8. Migrations e seeds

As migrations históricas criam `situations`, `users`, `product_categories`, `product_situations` e `products`; também adicionam senha e recuperação a usuários e o slug aos dois tipos de cadastro. O TypeORM registra as migrations aplicadas em `migrations`. Ele usa o sufixo da classe para ordenar a execução. Dois sufixos históricos colocam adições de colunas antes da criação das tabelas das quais dependem; a sequência automática para um banco vazio requer correção antes de ser usada. O histórico completo consta em [AUDITORIA_DER.md](AUDITORIA_DER.md).

[AlignSchemaWithDer1795905462832](src/migration/1795905462832-AlignSchemaWithDer.ts) renomeou a coluna da FK de usuários e adicionou os campos de produto. A migration consulta a existência das colunas antes de emitir o SQL e bloqueia a reversão que removeria os campos. As dez migrations estão aplicadas no banco local.

[run-seeds.ts](src/run-seeds.ts) executa [situações de usuário](src/Seeds/CreateSituationsSeeds.ts), [usuários](src/Seeds/CreateUsersSeeds.ts), [situações de produto](src/Seeds/CreateProductSituationsSeeds.ts), [categorias](src/Seeds/CreateProductCategoriesSeeds.ts) e [produtos](src/Seeds/CreateProductsSeeds.ts), nessa ordem. Cada seed pula a carga se a tabela correspondente já tiver registros. Usuários e produtos dependem de relações de identificador 1; os produtos também informam slug, descrição e preço. O runner fecha o DataSource ao final do bloco protegido por `finally`. A importação de `data-source.ts` inicia uma conexão e o runner também chama `initialize()`; esse fluxo de inicialização merece teste específico.

## 9. Antes e depois da adequação ao DER

| Item | Antes | Código atual |
|---|---|---|
| Descrição e preço | Recebidos pelo CRUD e informados pelas seeds, sem mapeamento nem colunas. | Mapeados na entidade e presentes no banco como `LONGTEXT NULL` e `DECIMAL(65,2) NULL`. |
| FK de situação | `situation_id` na entidade e no banco. | `situationId` no mapeamento e no banco, com a referência preservada. |
| Nome físico de usuários | Entidade declarava `Users`, enquanto o banco consultado usa `users`. | A entidade declara `users`. A classe TypeScript continua `Users`. |
| Slug de usuário | Campo legado fora do DER. | Mantido para evitar uma remoção de esquema e preservar o contrato existente. Nenhuma rota específica de slug de usuário foi encontrada. |

O valor `DECIMAL(2)` da imagem não expressa duas casas decimais em MySQL. A escolha de escala 2 acompanha a validação da aplicação. A precisão 65 comporta os preços fracionários usados pelo projeto e deixa amplo o número de dígitos inteiros. As colunas novas aceitam `NULL` para preservar o produto legado sem preencher dados fictícios. A API continua exigindo os dois campos nas gravações.

## 10. Verificações e limitações

Os testes manuais fornecidos confirmaram o cadastro e a edição de produto, as quatro rejeições por validação ou duplicidade e a preservação dos dados no MySQL. A equipe também confirmou a persistência de descrição, preço e slug, as relações por `INNER JOIN` e a geração do DER atualizado no Workbench. No fluxo de senha, houve entrega no Mailtrap, redefinição bem-sucedida, login com a nova senha e rejeição da senha anterior e da chave usada. Na regressão de segurança, a listagem e a visualização ocultaram os campos sensíveis, JWT ausente ou inválido retornou HTTP 401 e a nova solicitação entregou o e-mail sem expor o link no JSON. Os resultados, tempos e fases estão na [auditoria](AUDITORIA_DER.md).

As regressões do Codex usaram HTTP e MySQL real com SMTP simulado. O teste do hash também simulou os repositórios da seed. A regressão de segurança verificou 21 respostas, incluindo falha SMTP sem exposição da chave no log. Os registros temporários foram revertidos. `npm run build` passou na validação anterior e no resultado final fornecido. A revisão confirmou `tsc --noEmit`, `git diff --check`, conexão de leitura e dez migrations aplicadas. `npm test` encerrou com código 1 e `Error: no test specified`.

Limitações e melhorias ainda abertas

- Autorizar operações de usuários por papel ou propriedade. O middleware atual confere o JWT, e as rotas de catálogo estão públicas.
- Restringir a origem do link de recuperação, evitar a distinção de e-mails cadastrados e estabelecer expiração e armazenamento protegido da chave.
- Uniformizar validações, status HTTP e limites de paginação. Criar uma suíte de integração que cubra inicialização, seeds em conjunto e migrations em um banco vazio.
- Definir como alinhar as restrições de nulabilidade e unicidade que diferem entre entidade, DER e banco. Preservar a possibilidade de ler dados legados até que haja uma política de preenchimento.

## 11. Instalação, configuração e execução

1. Disponibilize Node.js 22 ou superior e MySQL 8 ou superior, conforme o [README.md](README.md). A verificação local usou Node.js 24.14.1, npm 11.11.0 e MySQL 8.0.46.
2. Na raiz do projeto, copie o arquivo `.env.exemple` para `.env` em uma instalação nova. Configure o arquivo local com valores do seu ambiente.

| Variáveis | Uso |
|---|---|
| `PORT` | Porta HTTP da API. |
| `APP` | Nome exibido nas mensagens de recuperação. |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | Conexão com um banco MySQL disponível. O fallback para a porta é 3306. |
| `JWT_SECRET` | Assinatura e verificação dos tokens. |
| `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USER`, `EMAIL_PASS`, `EMAIL_FROM`, `EMAIL_ADM` | SMTP, remetente e contato exibido em falhas de envio. |

3. Instale as dependências e compile.

```sh
npm ci
npm run build
```

4. Para um banco existente com o histórico original registrado, consulte o estado. Execute `migration:run` apenas se houver migrations pendentes. No ambiente auditado, todas já estão aplicadas. Um banco vazio exige resolver previamente a ordem histórica descrita na seção 8.

```sh
npx typeorm migration:show -d dist/data-source.js
npx typeorm migration:run -d dist/data-source.js
npx typeorm migration:show -d dist/data-source.js
```

5. Em ambiente de desenvolvimento com as tabelas preparadas, a carga inicial é opcional.

```sh
node dist/run-seeds.js
```

6. Inicie a API e verifique `GET /test-connection` na porta configurada.

```sh
npm start
```

Para desenvolvimento interativo, `npm run start:watch` executa o compilador em observação e o Node em modo de reinício automático.

### Compatibilidade do README

Os requisitos, o comando de desenvolvimento e o caminho do DataSource compilado no [README.md](README.md) continuam compatíveis. O README menciona `.env.example`, mas o arquivo no repositório é [.env.exemple](.env.exemple). Também apresenta apenas a configuração do banco no guia de início, embora JWT e SMTP dependam das variáveis listadas acima. A sequência de uso deve garantir a compilação antes da CLI e a conclusão das migrations antes do uso da API e das seeds. A orientação histórica de executar todas as migrations em um banco vazio precisa da ressalva da seção 8.
