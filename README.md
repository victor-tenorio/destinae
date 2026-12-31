# Destinaê

Projeto iniciado durante o hackathon da DevFest Recife 2026, com o nome Bora Recife. A primeira versão orienta o descarte de resíduos urbanos a partir de regras municipais e dados públicos do Recife. A próxima etapa é incluir alternativas de reaproveitamento, doação e transporte compartilhado.

## Estado atual

- Consulta de pontos de descarte e regras municipais.
- Criação, atualização e acompanhamento de planos de descarte.
- Registro de tarefas e indicadores de impacto.
- Modo local baseado em regras, sem chave de API ou autenticação externa.
- Agente Gemini opcional, com suporte a imagens.
- Simulação local de transporte individual e compartilhado a partir de reservas fictícias.

O cadastro de doações e a busca de correspondências entre ofertas e demandas estão em desenvolvimento. O projeto não realiza agendamentos oficiais, contratações de frete ou pagamentos.

## Execução local

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```bash
npm ci
npm run dev
```

Acesse http://localhost:3000 e selecione a demonstração. Por padrão, o servidor utiliza o agente local e armazena os planos em arquivos JSON na pasta `.data/`, separados por sessão. Não é necessário configurar Firebase ou Gemini. A consulta aos dados municipais pode acessar a rede e utiliza uma base local quando a fonte pública está indisponível.

## Simulação de logística

Abra a aba Logística e use Limpar seleção antes de marcar os pedidos de cada cenário. Restaurar exemplos seleciona novamente as cinco reservas. A seleção fica no navegador sob a chave `destinae:logistics:v1`. Desmarcar um pedido recalcula o plano sem cancelar a reserva.

| Pedidos | Viagens planejadas | Fretes individuais | Total planejado | Economia |
| --- | --- | ---: | ---: | ---: |
| Mesa de jantar | 1 individual | R$ 24,16 | R$ 24,16 | R$ 0,00 |
| Mesa de jantar e Quatro cadeiras | 1 compartilhada | R$ 46,15 | R$ 26,95 | R$ 19,20 |
| Todos | 1 compartilhada e 1 individual | R$ 129,30 | R$ 73,68 | R$ 55,62 |

No segundo cenário, a viagem sai da Boa Vista, passa pelo Derby e pelo Espinheiro para as retiradas e segue para as entregas em Parnamirim e Casa Forte. As parcelas são R$ 14,11 pela mesa e R$ 12,84 pelas cadeiras. Desmarcar a mesa deixa apenas o frete das cadeiras por R$ 21,99.

O veículo fictício comporta 3 m³. Cada viagem custa R$ 12,00 mais R$ 2,80 por km, da base até a última entrega, sem retorno. A fórmula de Haversine estima a distância entre pontos aproximados, sem considerar ruas, trânsito ou tempo de viagem. O cálculo usa a distância antes do arredondamento de exibição e arredonda o custo de cada viagem em centavos.

O planejador inicia cada grupo pelo primeiro pedido pendente e acrescenta o pedido que mais reduz o custo, até quatro por viagem. A busca examina sequências viáveis de retirada e entrega e descarta caminhos que já atingiram a menor distância encontrada para o grupo. O agrupamento depende da ordem de entrada e não garante o menor custo global. Pedidos sem ganho ficam individuais. Objetos acima da capacidade ficam fora dos dois totais.

O rateio usa a proporção dos custos individuais. Os centavos restantes vão para as maiores frações, com desempate pela ordem de inclusão no grupo.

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

O comando `npm test` inclui arquivos `.test.ts` e `.test.tsx` em `server/` e `src/`, inclusive os testes de logística e os de doações quando disponíveis. Use `npm ci` para instalar as versões registradas em `package-lock.json`. Há avisos de compatibilidade de dependências a revisar.

## Estrutura

- `src/`: interface React e tipos compartilhados.
- `server/`: agente, regras de descarte, dados municipais e persistência.
- `server.ts`: servidor Express e rotas HTTP.
- `docs/mvp.md`: escopo e divisão do próximo ciclo de desenvolvimento.

## Limitações

O modo local não interpreta imagens nem utiliza um modelo de linguagem. As recomendações municipais devem ser confirmadas nos canais oficiais. O projeto é independente e não possui integração oficial com a Prefeitura do Recife.

