# Auditoria técnica do DER

Data da verificação local de leitura e compilação: 28/11/2026.

O código foi comparado com o DER fornecido, com o [histórico de migrations](src/migration) e com os metadados do MySQL 8.0.46. O banco configurado tem as seis tabelas esperadas e as três FKs do domínio. **A conformidade integral permanece pendente.** As correções de mapeamento estão no código, mas a migration correspondente ainda não está aplicada no banco consultado.

## 1. Conferência dos atributos

Na classificação abaixo, **CORRIGIDO** identifica uma mudança já incorporada ao código. **PENDENTE** indica uma mudança necessária no banco ou uma incompatibilidade aberta. **DIVERGÊNCIA JUSTIFICADA** identifica uma diferença preservada ou uma interpretação fundamentada. **CONFORME** indica correspondência verificada para o item descrito. **NÃO VERIFICADO** identifica comportamento sem evidência de execução.

| Tabela | Atributos comparados | Classificação e evidência |
|---|---|---|
| `situations` | `id INT` PK, `nameSituation VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes no banco e no mapeamento. Nome único e colunas obrigatórias no banco. |
| `users` | `id INT` PK, `name VARCHAR(255)`, `email VARCHAR(255)`, `recoverPassword VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Nome e e-mail obrigatórios no banco, e-mail único e chave de recuperação opcional e única. |
| `users` | `password VARCHAR(255)` | **CONFORME** quanto ao tipo. **PENDENTE** quanto à paridade das restrições. A entidade declara unicidade e nulabilidade desativada; o banco permite nulo e não tem índice único para a senha. As rotas de cadastro exigem senha. |
| `users` | `situationId INT` | **CORRIGIDO** na entidade. **PENDENTE** no banco, onde a coluna física permanece `situation_id INT NOT NULL` com FK válida. |
| `users` | Nome físico da tabela | **CORRIGIDO** no decorator, de `Users` para `users`. **CONFORME** no MySQL consultado. |
| `users` | `slug VARCHAR(255)` adicional | **DIVERGÊNCIA JUSTIFICADA.** Mantido para preservar o contrato e evitar remoção de coluna. O código não mostra uma funcionalidade dedicada a esse campo. O banco tem dois usuários e nenhum slug preenchido. A entidade marca o slug como único, mas o banco não; essa paridade de restrição também fica pendente de decisão. |
| `products` | `id INT` PK, `name VARCHAR(255)`, `productSituationId INT`, `productCategoryId INT`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes, com as duas FKs obrigatórias no banco. |
| `products` | `slug VARCHAR(255)` | **CONFORME** em tipo e unicidade. **PENDENTE** quanto à paridade de nulabilidade. O banco permite nulo, enquanto o modelo e as validações exigem slug. |
| `products` | `description LONGTEXT`, `price DECIMAL(2)` na imagem | **CORRIGIDO** no modelo e na migration. **PENDENTE** no banco. **DIVERGÊNCIA JUSTIFICADA** na definição do preço e na nulabilidade temporária para dados legados. |
| `product_categories` | `id INT` PK, `name VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes, com nome único e colunas obrigatórias no banco. |
| `product_situations` | `id INT` PK, `name VARCHAR(255)`, `createdAt TIMESTAMP`, `updatedAt TIMESTAMP` | **CONFORME.** Todos presentes, com nome único e colunas obrigatórias no banco. |
| `migrations` | `id INT` PK, `timestamp BIGINT`, `name VARCHAR(255)` | **CONFORME.** As três colunas são obrigatórias e o identificador é autoincrementável. A tabela é administrada pelo TypeORM e não consta no conjunto de entidades do [DataSource](src/data-source.ts). |

Todas as seis PKs observadas são autoincrementáveis. Nas tabelas de domínio, `updatedAt` tem atualização automática no banco. Os índices do DER aparecem recolhidos, portanto a auditoria registra as diferenças entre entidade e MySQL sem atribuir ao desenho regras de unicidade que ele não explicita. A combinação de obrigatoriedade da API e nulabilidade física deve ser avaliada separadamente.

Em MySQL, `DECIMAL(2)` tem precisão 2 e escala padrão 0. A escala 2 de `DECIMAL(65,2)` acompanha as validações existentes e admite os preços fracionários das seeds. A precisão 65 é uma decisão do projeto, pois o DER não define a faixa monetária requerida. Como a consulta encontrou um produto legado e o esquema anterior não tinha esses campos, a migration adiciona colunas anuláveis sem preenchimento. As validações de cadastro e edição continuam exigindo ambas. [Sintaxe de tipos numéricos no MySQL](https://dev.mysql.com/doc/refman/8.0/en/numeric-type-syntax.html)

## 2. Relacionamentos e integridade

| Relação | Evidência no MySQL local | Classificação |
|---|---|---|
| `situations → users` | `users.situation_id → situations.id`, `ON DELETE CASCADE`, `ON UPDATE NO ACTION`. | **CONFORME** na referência e no vínculo 1:N. **PENDENTE** a renomeação física para `situationId`. |
| `product_categories → products` | `products.productCategoryId → product_categories.id`, `NO ACTION` na exclusão e na atualização. | **CONFORME** na referência e no vínculo 1:N. |
| `product_situations → products` | `products.productSituationId → product_situations.id`, `NO ACTION` na exclusão e na atualização. | **CONFORME** na referência e no vínculo 1:N. |

Os decorators das [entidades](src/entity) mapeiam os lados `ManyToOne` e `OneToMany`. As três FKs físicas obrigam o filho a referenciar um pai existente. Caso a marcação na imagem exija pelo menos um filho para cada pai, há **DIVERGÊNCIA JUSTIFICADA**. As FKs e as operações de criação de cadastros de referência permitem pais sem filhos, e esse comportamento foi preservado.

## 3. Histórico observado

O comando `npx typeorm migration:show -d dist/data-source.js` listou nove migrations aplicadas e uma pendente. Os números abaixo são os IDs registrados. A exibição do TypeORM usa a ordem dos timestamps das classes.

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
| — | `AlignSchemaWithDer1795905462832` | **PENDENTE** |

`AddPasswordToUsers1747716888375` e `AddSlugToProducts1747715079861` têm sufixos anteriores aos das classes que criam as tabelas. A ordenação da CLI confirmou o problema para uma instalação vazia. A execução sobre banco vazio ficou **NÃO VERIFICADA** e a correção da ordem é **PENDENTE**. A migration histórica de slug de usuário usa `Users` com inicial maiúscula, o que também merece verificação em instalação com distinção de caixa. O histórico aplicado foi preservado.

A adequação anterior modificou [Products.ts](src/entity/Products.ts) e [Users.ts](src/entity/Users.ts) e criou [AlignSchemaWithDer](src/migration/1795905462832-AlignSchemaWithDer.ts). Nesta etapa foram criados apenas este documento e [RELATORIO_TECNICO.md](RELATORIO_TECNICO.md).

## 4. Evidências e verificação funcional

| Verificação | Resultado |
|---|---|
| `npm run build` e `git diff --check` | **CONFORME.** Saída 0. |
| `npm test` | **NÃO VERIFICADO** por suíte automatizada. O script retornou código 1 e `Error: no test specified`. |
| Consultas ao MySQL | **CONFORME** para conexão de leitura. Consultas a `information_schema.COLUMNS`, `KEY_COLUMN_USAGE` e `REFERENTIAL_CONSTRAINTS` registraram atributos, PKs, FKs e regras. A contagem confirmou um produto legado. |
| Metadados TypeORM e SQL gerado | **CORRIGIDO** no código. A verificação confirmou `description` como `longtext`, preço com precisão 65 e escala 2, join em `situationId` e valor fracionário no parâmetro do SQL gerado. Nenhum INSERT foi enviado ao banco. |
| Respostas HTTP locais | **CONFORME** nos quatro casos checados com os controllers compilados. `GET /test-connection` retornou 200, `GET /users` sem token retornou 401, `POST /` com corpo vazio retornou 400 e `POST /products` com corpo vazio retornou 400. |
| Aplicação da migration, persistência e leitura de `description` e `price` | Aplicação **PENDENTE** e persistência **NÃO VERIFICADA**. O esquema consultado ainda não tem as duas colunas. |
| CRUD completo, login válido, hash durante atualizações, recuperação e entrega SMTP, execução das seeds | Implementações identificadas no código. Seus fluxos de ponta a ponta ficaram **NÃO VERIFICADOS**. |

## 5. Parecer

A estrutura relacional principal está confirmada. A adequação do código para descrição, preço e nome da FK está pronta para aplicação sobre o banco com o histórico atual. A conformidade física depende da execução da migration e da conferência posterior do esquema e da persistência em ambiente apropriado. A revisão da ordem de migrations para instalações vazias e as diferenças de restrições preservadas continuam abertas. O [relatório técnico](RELATORIO_TECNICO.md) registra os comandos de atualização e os requisitos operacionais.
