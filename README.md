# Destinaê

Projeto iniciado durante o hackathon da DevFest Recife 2026, com o nome Bora Recife. A primeira versão orienta o descarte de resíduos urbanos a partir de regras municipais e dados públicos do Recife. A próxima etapa é incluir alternativas de reaproveitamento, doação e transporte compartilhado.

## Estado atual

- Consulta de pontos de descarte e regras municipais.
- Criação, atualização e acompanhamento de planos de descarte.
- Registro de tarefas e indicadores de impacto.
- Modo local baseado em regras, sem chave de API ou autenticação externa.
- Agente Gemini opcional, com suporte a imagens.

Doações, busca de correspondências entre ofertas e demandas e logística compartilhada estão em desenvolvimento. O projeto não realiza agendamentos oficiais, contratações de frete ou pagamentos.

## Execução local

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```bash
npm ci
npm run dev
```

Acesse http://localhost:3000 e selecione a demonstração. Por padrão, o servidor utiliza o agente local e armazena os planos em arquivos JSON na pasta `.data/`, separados por sessão. Não é necessário configurar Firebase ou Gemini. A consulta aos dados municipais pode acessar a rede e utiliza uma base local quando a fonte pública está indisponível.

## Configuração opcional

O servidor lê as variáveis do processo; arquivos `.env` não são carregados automaticamente. Não inclua credenciais no repositório.

| Variável | Padrão | Descrição |
| --- | --- | --- |
| `AGENT_PROVIDER` | `local` | `local` ou `gemini` |
| `GEMINI_API_KEY` | vazio | Chave necessária somente no modo Gemini |
| `BORARECIFE_DATA_DIR` | `.data/` | Diretório de armazenamento local |
| `PORT` | `3000` | Porta do servidor |

Para testar a integração opcional com Firebase, configure `FIREBASE_PROJECT_ID` e `FIREBASE_DATABASE_ID` no servidor e `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_APP_ID` e, se necessário, `VITE_FIREBASE_DATABASE_ID` no processo do Vite. Os projetos e bancos devem corresponder.

A integração com Gemini e Firebase não foi revalidada após a adaptação para o modo local. O backend ainda precisa de revisão de autenticação antes de ser exposto à internet. Use apenas dados fictícios nesta versão.

## Testes

```bash
npm test
npm run lint
npm run build
```

Use `npm ci` para instalar as versões registradas em `package-lock.json`. Há avisos de compatibilidade de dependências a revisar.

## Estrutura

- `src/`: interface React e tipos compartilhados.
- `server/`: agente, regras de descarte, dados municipais e persistência.
- `server.ts`: servidor Express e rotas HTTP.
- `docs/mvp.md`: escopo e divisão do próximo ciclo de desenvolvimento.

## Limitações

O modo local não interpreta imagens nem utiliza um modelo de linguagem. As recomendações municipais devem ser confirmadas nos canais oficiais. O projeto é independente e não possui integração oficial com a Prefeitura do Recife.

