# Auditoria técnica do DER

O código foi comparado com o DER fornecido, com o [histórico de migrations](src/migration) e com os metadados do MySQL 8.0.46. O banco configurado tem as seis tabelas, as três FKs e as dez migrations aplicadas. A equipe confirmou a geração do DER atualizado por engenharia reversa no MySQL Workbench e verificou a persistência dos dados e os vínculos com consultas SQL e `INNER JOIN`.

## 1. Conferência dos atributos

Na classificação abaixo, **CORRIGIDO** identifica uma mudança já incorporada ao código. **PENDENTE** indica uma mudança necessária no banco ou uma incompatibilidade aberta. **DIVERGÊNCIA JUSTIFICADA** identifica uma diferença preservada ou uma interpretação fundamentada. **CONFORME** indica correspondência verificada para o item descrito. **NÃO VERIFICADO** identifica comportamento sem evidência de execução.

| Tabela | Atributos comparados | Classificação e evidência |
|---|---|---|
| `situations` | `id INT` PK, `nameSituation VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes no banco e no mapeamento. Nome único e colunas obrigatórias no banco. |
| `users` | `id INT` PK, `name VARCHAR(255)`, `email VARCHAR(255)`, `recoverPassword VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Nome e e-mail obrigatórios no banco, e-mail único e chave de recuperação opcional e única. |
| `users` | `password VARCHAR(255)` | **CONFORME** quanto ao tipo. **PENDENTE** quanto à paridade das restrições. A entidade declara unicidade e nulabilidade desativada; o banco permite nulo e não tem índice único para a senha. As rotas de cadastro exigem senha. |
| `users` | `situationId INT` | **CORRIGIDO.** A entidade e o banco usam `situationId INT NOT NULL`, com FK para `situations.id`. |
| `users` | Nome físico da tabela | **CORRIGIDO** no decorator, de `Users` para `users`. **CONFORME** no MySQL consultado. |
| `users` | `slug VARCHAR(255)` adicional | **DIVERGÊNCIA JUSTIFICADA.** Mantido para preservar o contrato. O código não mostra uma funcionalidade dedicada a esse campo. A entidade declara unicidade e o banco permite valores repetidos; a paridade da restrição segue pendente de decisão. |
| `products` | `id INT` PK, `name VARCHAR(255)`, `productSituationId INT`, `productCategoryId INT`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes, com as duas FKs obrigatórias no banco. |
| `products` | `slug VARCHAR(255)` | **CONFORME** em tipo e unicidade. **PENDENTE** quanto à paridade de nulabilidade. O banco permite nulo, enquanto o modelo e as validações exigem slug. |
| `products` | `description LONGTEXT`, `price DECIMAL(2)` na imagem | **CORRIGIDO** no modelo e no banco. **DIVERGÊNCIA JUSTIFICADA** na precisão e escala do preço e na nulabilidade para dados legados. |
| `product_categories` | `id INT` PK, `name VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes, com nome único e colunas obrigatórias no banco. |
| `product_situations` | `id INT` PK, `name VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes, com nome único e colunas obrigatórias no banco. |
| `migrations` | `id INT` PK, `timestamp BIGINT`, `name VARCHAR(255)` | **CONFORME.** As três colunas são obrigatórias e o identificador é autoincrementável. A tabela é administrada pelo TypeORM e não consta no conjunto de entidades do [DataSource](src/data-source.ts). |

Todas as seis PKs observadas são autoincrementáveis. Nas tabelas de domínio, `updatedAt` tem atualização automática no banco. Os índices do DER aparecem recolhidos, portanto a auditoria registra as diferenças entre entidade e MySQL sem atribuir ao desenho regras de unicidade que ele não explicita. A combinação de obrigatoriedade da API e nulabilidade física deve ser avaliada separadamente.

Em MySQL, `DECIMAL(2)` tem precisão 2 e escala padrão 0. A escala 2 de `DECIMAL(65,2)` acompanha as validações existentes e admite os preços fracionários das seeds. A precisão 65 é uma decisão do projeto, pois o DER não define a faixa monetária requerida. Como a consulta encontrou um produto legado e o esquema anterior não tinha esses campos, a migration adiciona colunas anuláveis sem preenchimento. As validações de cadastro e edição continuam exigindo ambas. [Sintaxe de tipos numéricos no MySQL](https://dev.mysql.com/doc/refman/8.0/en/numeric-type-syntax.html)

## 2. Relacionamentos e integridade

| Relação | Evidência no MySQL local | Classificação |
|---|---|---|
| `situations → users` | `users.situationId → situations.id`, com regra histórica `ON DELETE CASCADE` e `ON UPDATE NO ACTION`. | **CONFORME** na referência e no vínculo 1:N. |
| `product_categories → products` | `products.productCategoryId → product_categories.id`, `NO ACTION` na exclusão e na atualização. | **CONFORME** na referência e no vínculo 1:N. |
| `product_situations → products` | `products.productSituationId → product_situations.id`, `NO ACTION` na exclusão e na atualização. | **CONFORME** na referência e no vínculo 1:N. |

Os decorators das [entidades](src/entity) mapeiam os lados `ManyToOne` e `OneToMany`. As três FKs físicas obrigam o filho a referenciar um pai existente. Caso a marcação na imagem exija pelo menos um filho para cada pai, há **DIVERGÊNCIA JUSTIFICADA**. As FKs e as operações de criação de cadastros de referência permitem pais sem filhos, e esse comportamento foi preservado.

## 3. Histórico observado

O comando `npx typeorm migration:show -d dist/data-source.js` confirmou as dez migrations aplicadas e nenhuma pendente. Os números abaixo são os IDs registrados. A exibição do TypeORM usa a ordem dos timestamps das classes.

| ID | Classe | Resultado da consulta |
|---|---|---|
| 1 | `CreateSituationsTable1788465896823` | Aplicada |
| 2 | `CreateUsersTable1788465912970` | Aplicada |
| 3 | `CreateProductCategoriesTable1791500700000` | Aplicada |
| 4 | `CreateProductSituationsTable1791500710000` | Aplicada |
| 5 | `CreateProductsTable1791500720000` | Aplicada |
| 6 | `AddPasswordToUsers1747716888375` | Aplicada |
| 7 | `AddSlugToProducts1747715079861` | Aplicada |
| 8 | `AddSlugToUsers1795900000000` | Aplicada |
| 9 | `AddRecoverPasswordToUsers1795905462831` | Aplicada |
| 10 | `AlignSchemaWithDer1795905462832` | Aplicada |

`AddPasswordToUsers1747716888375` e `AddSlugToProducts1747715079861` têm sufixos anteriores aos das classes que criam as tabelas. A ordenação da CLI confirmou o problema para uma instalação vazia. A execução sobre banco vazio ficou **NÃO VERIFICADA** e a correção da ordem é **PENDENTE**. A migration histórica de slug de usuário usa `Users` com inicial maiúscula, o que também merece verificação em instalação com distinção de caixa. O histórico aplicado foi preservado.

A adequação anterior modificou [Products.ts](src/entity/Products.ts) e [Users.ts](src/entity/Users.ts) e criou [AlignSchemaWithDer](src/migration/1795905462832-AlignSchemaWithDer.ts). A revisão final atualizou apenas este documento e [RELATORIO_TECNICO.md](RELATORIO_TECNICO.md).

## 4. Evidências manuais fornecidas pela equipe

Os tempos são medições individuais do Postman. O recebimento no Mailtrap e as verificações no Workbench e no MySQL são resultados manuais relatados pela equipe.

### Produtos

| Cenário | Resultado |
|---|---|
| Cadastro válido | HTTP 201, 125 ms |
| Edição válida | HTTP 200, 85 ms |
| Preço negativo | HTTP 400, 37 ms |
| Preço com três casas decimais | HTTP 400, 15 ms |
| Descrição ausente | HTTP 400, 10 ms |
| Slug duplicado | HTTP 400, 17 ms |
| Persistência de descrição, preço e slug | Confirmada no MySQL |
| Preservação dos dados do produto após requisições inválidas | Confirmada por consulta SQL |

### Recuperação de senha e regressão do bcrypt

| Cenário | Resultado |
|---|---|
| Solicitação de recuperação | HTTP 200 |
| Recebimento do e-mail | Confirmado no Mailtrap |
| Validação da chave antes da correção | HTTP 200, 32 ms |
| Redefinição inicial seguida de tentativa de login | HTTP 200 na redefinição e HTTP 401 no login com a nova senha |
| Redefinição após a correção | HTTP 200, 100 ms |
| Login com a nova senha | HTTP 200, 110 ms |
| Login com a senha anterior | HTTP 401, 115 ms |
| Validação da chave já utilizada | HTTP 404, 37 ms |

A falha ocorria porque o controller aplicava bcrypt e o hook `@BeforeUpdate` voltava a aplicar bcrypt ao hash. `@BeforeInsert` também podia reprocessar uma senha já tratada no cadastro. A correção centralizou a geração em `Users.hashPassword`, removeu ambos os hooks e passou a atualizar apenas a chave na solicitação de recuperação. Na redefinição, o hash e a invalidação da chave são gravados juntos, condicionados à chave vigente. A edição de perfil preserva a senha. Hashes bcrypt válidos preexistentes continuam compatíveis. Contas com hash duplo precisam de nova redefinição. Arquivos da manutenção corretiva: [Users.ts](src/entity/Users.ts), [AuthController.ts](src/controllers/AuthController.ts), [UsersController.ts](src/controllers/UsersController.ts) e [CreateUsersSeeds.ts](src/Seeds/CreateUsersSeeds.ts).

### Respostas e logs

| Cenário | Resultado após a correção |
|---|---|
| Listagem autenticada sem os campos sensíveis no registro verificado | HTTP 200, 91 ms |
| Visualização individual sem os campos sensíveis | HTTP 200, 39 ms |
| Acesso sem token | HTTP 401, 23 ms |
| Acesso com token inválido | HTTP 401, 13 ms |
| Solicitação de recuperação sem chave nem link no JSON | HTTP 200, 2,54 s |
| Recebimento do novo e-mail | Confirmado no Mailtrap |
| Login após solicitar recuperação | HTTP 200, 129 ms |

A entidade exclui os campos das consultas padrão com `select: false` e usa `toJSON` com lista de atributos permitidos. O login seleciona o hash explicitamente. A validação e a redefinição filtram pela chave sem devolvê-la. O controller envia o link apenas pelo e-mail e descarta chaves recebidas em cadastros e edições de perfil. O log SQL da aplicação está desabilitado e os handlers de erro evitam registrar detalhes potencialmente sensíveis. [Users.ts](src/entity/Users.ts), [AuthService.ts](src/services/AuthService.ts), [AuthController.ts](src/controllers/AuthController.ts), [UsersController.ts](src/controllers/UsersController.ts), [data-source.ts](src/data-source.ts), [index.ts](src/index.ts), [run-seeds.ts](src/run-seeds.ts)

## 5. Verificações executadas pelo Codex

| Verificação | Resultado |
|---|---|
| Compilação e checagem de alterações | `npm run build` passou nas correções anteriores e no resultado final informado. Nesta revisão, `tsc --noEmit` passou e `git diff --check` não apontou inconsistências. |
| Conexão e esquema | A conexão com MySQL 8.0.46 funcionou. A leitura de metadados confirmou seis tabelas, três FKs e os tipos das colunas novas. `migration:show` confirmou dez migrations aplicadas. |
| Leitura por `INNER JOIN` | Duas linhas de produtos com categoria e situação válidas. Uma tinha descrição e preço preenchidos. Duas linhas de usuários tinham situação válida. A consulta desta revisão leu apenas metadados e contagens. |
| Regressão do bcrypt | Antes da correção, a reprodução confirmou que um hash duplo rejeitava a senha original. Depois, requisições HTTP com MySQL real verificaram cadastros, login com hash válido preexistente, edição cadastral, solicitação, redefinição e alteração direta de senha. SMTP e repositórios da seed foram simulados nesse teste. |
| Regressão da exposição | 21 respostas HTTP com MySQL real e SMTP simulado verificaram cadastro, login, JWT, paginação, relação de situação, edição, recuperação, invalidação e erros. A falha SMTP simulada foi conferida no log. As transações dos testes com usuários temporários foram revertidas. |
| Suíte automatizada | `npm test` retornou código 1 e `Error: no test specified`; não há suíte configurada. |

## 6. Parecer

Os testes manuais planejados foram concluídos com os resultados esperados após as correções relatadas. A adequação de descrição, preço e nome da FK foi verificada no banco atual. Permanecem as diferenças documentadas de nulabilidade e índices, a sequência de migrations para bancos vazios e a necessidade de testes de integração permanentes. A recuperação ainda aceita uma URL definida pelo cliente, distingue e-mails cadastrados, armazena a chave sem prazo de expiração e depende das condições de entrega SMTP. As rotas de usuários autenticam o JWT sem impor autorização por papel ou propriedade. O [relatório técnico](RELATORIO_TECNICO.md) reúne os requisitos operacionais e a revisão do README.
