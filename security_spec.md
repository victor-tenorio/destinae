# Destinaê — Especificação de Segurança do Firestore

Documento de referência da integração experimental. A demonstração local não autentica via Firebase nem usa o Firestore. As regras abaixo não foram validadas para publicação. Consulte o [README](README.md) para conhecer o isolamento e os limites do servidor local.

## Regras de acesso e integridade

1. **Isolamento por Proprietário (`userId`)**: Nenhum usuário autenticado pode ler, listar, criar, atualizar ou excluir `disposalPlans` ou `agentActions` pertencentes a outro `userId`.
2. **Usuário Verificado**: Todas as operações autenticadas exigem `request.auth != null && request.auth.token.email_verified == true`.
3. **Dados pessoais**: Documentos não armazenam CPF, fotografias originais ou endereços residenciais completos; apenas o nome do bairro (máx. 120 caracteres).
4. **Integridade de Identidade e Imutabilidade**: `id`, `userId` e `createdAt` são imutáveis após a criação. `version` deve começar em `1` e incrementar estritamente (`existing().version + 1`) em replanejamentos.
5. **Trava de Estado Terminal**: Uma vez que `status == 'COMPLETED_SELF_DECLARED'`, o plano não pode mais sofrer alterações via cliente.
6. **Integridade Temporal**: `createdAt`, `updatedAt`, `completedAt` e `timestamp` devem corresponder estritamente a `request.time`.
7. **Limites de Tamanho e Listas**: Todas as strings possuem validação `.size()` e todas as listas (`materials`, `tasks`, `previousVersions`) são limitadas a `<= 20` itens.
8. **Logs Auditáveis Imutáveis**: Documentos em `agentActions` são somente criação e leitura pelo proprietário (`update` e `delete` são negados).

## Casos de teste previstos

1. **Criação com outro proprietário**: Criar `disposalPlans/plan-1` com `userId: "outro-uid"` diferente de `request.auth.uid` -> `PERMISSION_DENIED`.
2. **Gravação com e-mail não verificado**: Tentar criar `disposalPlans/plan-2` com `email_verified: false` -> `PERMISSION_DENIED`.
3. **Campo não previsto**: Criar `disposalPlans/plan-3` com campo não previsto `isOfficialProtocol: true` -> `PERMISSION_DENIED`.
4. **Identificador inválido**: Criar `disposalPlans/../../evil$id` com caracteres inválidos -> `PERMISSION_DENIED`.
5. **Leitura de outro proprietário (`get`)**: Ler `disposalPlans/plan-victim` pertencente a outro UID -> `PERMISSION_DENIED`.
6. **Listagem sem filtro de proprietário (`list`)**: Listar `disposalPlans` sem filtro `where('userId', '==', uid)` -> `PERMISSION_DENIED`.
7. **Alteração de campos imutáveis**: Atualizar `disposalPlans/plan-1` tentando alterar `userId` ou `createdAt` -> `PERMISSION_DENIED`.
8. **Alteração de plano concluído**: Tentar atualizar `disposalPlans/plan-completed` cujo `status` já é `COMPLETED_SELF_DECLARED` -> `PERMISSION_DENIED`.
9. **Valor inválido na atualização**: Atualizar `strategy` para `"FREE_DUMPING"` (fora do enum) ou `reason` com string > 1200 caracteres -> `PERMISSION_DENIED`.
10. **Lista acima do limite**: Enviar `materials` ou `tasks` com 25 elementos (> 20) -> `PERMISSION_DENIED`.
11. **Data de criação inválida**: Criar plano com `createdAt` retroativo diferente de `request.time` -> `PERMISSION_DENIED`.
12. **Alteração de registro de atividade**: Tentar atualizar ou excluir um registro em `agentActions/{actionId}` -> `PERMISSION_DENIED`.
