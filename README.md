# Destinaê

O Destinaê é um protótipo de economia circular iniciado durante o hackathon da DevFest Recife 2026. A demonstração reúne doações, demandas, simulação de transporte e orientação sobre descarte de resíduos no Recife.

## Funcionalidades

- Cadastro de doações e demandas, pesquisa no catálogo e filtros por categoria e conservação.
- Correspondências por categoria, aceitação de reparos e distância aproximada entre bairros.
- Reservas avulsas ou vinculadas a demandas, cancelamento e confirmação de retirada.
- Simulação de viagens individuais e compartilhadas, com sequência de paradas, carga, parcelas e economia.
- Consulta das regras e dos pontos de descarte, criação e revisão de planos, tarefas e indicadores de descarte.

Use apenas dados fictícios. O projeto não realiza agendamentos oficiais, contratações de frete ou pagamentos.

## Execução local

Use Node.js 20.19+ ou 22.12+ e npm.

```bash
npm ci
npm run dev
```

Acesse http://localhost:3000. A demonstração funciona sem credenciais, Firebase ou Gemini. Por padrão, o servidor usa regras locais e armazena os planos de descarte em arquivos JSON na pasta `.data/`, separados por sessão. A consulta aos dados municipais pode acessar a rede e utiliza uma base local quando a fonte pública está indisponível.

## Doações e transporte

Os exemplos iniciais incluem três doações disponíveis, duas demandas abertas e seis reservas. Cinco reservas solicitam transporte e uma prevê retirada própria.

1. Em Doações, abra Nova doação. Cadastre um liquidificador em Eletrodomésticos, pronto para uso, com volume de 0,04 m³ e retirada nas Graças. Informe uma descrição fictícia.
2. Em Nova demanda, peça um liquidificador da mesma categoria com destino em Casa Forte.
3. Em Correspondências, confira o par, selecione Revisar e reservar, marque Transporte e confirme. A compatibilidade considera a categoria e a condição do objeto. Confira o título e a descrição antes de reservar.
4. Em Logística, os seis pedidos formam duas viagens. Com todos selecionados, o total estimado é de R$ 85,40, contra R$ 153,22 em viagens individuais.
5. Em Doações, abra Reservas e cancele a reserva do liquidificador. A oferta e a demanda voltam a ficar disponíveis. A logística volta a cinco pedidos.
6. Repita a reserva com retirada por conta própria. Nenhum pedido de transporte será criado. Confirmar retirada encerra a reserva, registra a conclusão e atende a demanda vinculada. Se a reserva tiver transporte, a confirmação também remove o pedido do planejamento.

Doações e demandas compartilham um `CircularState` salvo em `destinae:circular:v1` no armazenamento local do navegador. A seleção dos pedidos fica em `destinae:logistics:v1`. Os pedidos, as rotas e os custos são derivados das reservas ativas. Os dados não são sincronizados entre dispositivos.

Se o estado salvo for inválido, a interface exibe um aviso e carrega os exemplos. Se a gravação estiver bloqueada, as mudanças podem ser perdidas ao recarregar. Em Doações ou Logística, Restaurar exemplos solicita confirmação e substitui os cadastros, as reservas e a seleção de transporte. Os planos de descarte são preservados.

## Simulação de logística

Com os exemplos iniciais, abra Logística e use Limpar seleção antes de marcar os pedidos de cada cenário. Desmarcar um pedido recalcula o plano sem cancelar a reserva. Selecionar todos volta a incluir os pedidos compatíveis com o veículo.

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

O servidor lê as variáveis do processo. Arquivos `.env` não são carregados automaticamente. Não inclua credenciais no repositório.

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

O comando `npm test` inclui arquivos `.test.ts` e `.test.tsx` em `server/` e `src/`. A suíte cobre descarte, correspondências, reservas, logística, persistência e integração entre os módulos. Use `npm ci` para instalar as versões registradas em `package-lock.json`. Há avisos de compatibilidade de dependências a revisar.

## Estrutura

- `src/`: interface React e tipos compartilhados.
- `server/`: agente, regras de descarte, dados municipais e persistência.
- `server.ts`: servidor Express e rotas HTTP.
- `docs/mvp.md` registra o escopo e a divisão original de responsabilidades.

## Limitações

O modo local não interpreta imagens nem utiliza um modelo de linguagem. As recomendações municipais devem ser confirmadas nos canais oficiais. O projeto é independente e não possui integração oficial com a Prefeitura do Recife.

