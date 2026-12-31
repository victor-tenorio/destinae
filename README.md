# Destinaê

O Destinaê é um protótipo de economia circular iniciado durante o hackathon da DevFest Recife 2026. A demonstração reúne doações, demandas, simulação de transporte e orientação sobre descarte de resíduos no Recife.

## Funcionalidades

- Cadastro de doações e demandas, pesquisa no catálogo e filtros por categoria e conservação.
- Correspondências por categoria, aceitação de reparos e distância aproximada entre bairros.
- Reservas avulsas ou vinculadas a demandas, cancelamento e confirmação de retirada.
- Simulação de viagens individuais e compartilhadas, com sequência de paradas, carga, parcelas e economia.
- Consulta das regras e dos pontos de descarte, criação e revisão de planos, tarefas e indicadores de descarte.

Use apenas dados fictícios. O projeto não realiza agendamentos oficiais, contratações de frete ou pagamentos.

## Colaboradores

- [Victor (@victor-tenorio)](https://github.com/victor-tenorio) desenvolveu o planejamento de transporte, o rateio e a integração entre as reservas e a logística. Também preparou o modo local e os controles da demonstração.
- [Rafael (@rafael-ramos-c)](https://github.com/rafael-ramos-c) desenvolveu o catálogo, o cadastro de doações e demandas, a ordenação de correspondências e o ciclo de reserva, cancelamento e retirada.

## Execução local

A versão validada usa Node.js 24 e npm. O arquivo de dependências de referência é `package-lock.json`.

```bash
npm ci
npm run dev
```

Abra http://127.0.0.1:3000. Para testar a versão compilada, use `npm run build` e depois `npm start`. Os dois servidores escutam apenas em 127.0.0.1. Use o mesmo endereço e porta para manter o armazenamento do navegador.

O servidor lê `PORT` e `BORARECIFE_DATA_DIR` do processo. Os padrões são 3000 e `.data/`. A variável de diretório mantém o nome original por compatibilidade. Mantenha os dados fora das pastas públicas. Não são necessárias credenciais.

O descarte usa regras locais e pode consultar o catálogo municipal do Recife. Se a fonte estiver indisponível, usa uma base local. A API da demonstração não chama o Gemini, mesmo se houver configuração externa no ambiente. O login externo está desabilitado.

## Doações e transporte

O sistema combina ofertas disponíveis com demandas abertas da mesma categoria. Objetos com defeito exigem aceitação de reparos. Os pares são ordenados pela distância de Haversine entre os bairros, com desempate por condição e identificadores. Não há comparação semântica dos títulos.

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
| Cinco pedidos iniciais | 1 compartilhada e 1 individual | R$ 129,30 | R$ 73,68 | R$ 55,62 |
| Cinco iniciais e o liquidificador | 2 compartilhadas | R$ 153,22 | R$ 85,40 | R$ 67,82 |

No segundo cenário, a viagem sai da Boa Vista, passa pelo Derby e pelo Espinheiro para as retiradas e segue para as entregas em Parnamirim e Casa Forte. As parcelas são R$ 14,11 pela mesa e R$ 12,84 pelas cadeiras. Desmarcar a mesa deixa apenas o frete das cadeiras por R$ 21,99.

O veículo fictício comporta 3 m³. Cada viagem custa R$ 12,00 mais R$ 2,80 por km, da base até a última entrega, sem retorno. A fórmula de Haversine estima a distância entre pontos aproximados, sem considerar ruas, trânsito ou tempo de viagem. O cálculo usa a distância antes do arredondamento de exibição e arredonda o custo de cada viagem em centavos.

O planejador inicia cada grupo pelo primeiro pedido pendente e acrescenta o pedido que mais reduz o custo, até quatro por viagem. A busca examina sequências viáveis de retirada e entrega e descarta caminhos que já atingiram a menor distância encontrada para o grupo. O agrupamento depende da ordem de entrada e não garante o menor custo global. Pedidos sem ganho ficam individuais. Objetos acima da capacidade ficam fora dos dois totais.

O rateio usa a proporção dos custos individuais. Os centavos restantes vão para as maiores frações, com desempate pela ordem de inclusão no grupo.

## Segurança e limites da demonstração

O servidor emite um identificador aleatório de 256 bits na primeira consulta ao estado. O navegador o envia em um cookie `HttpOnly` com `SameSite=Strict`, restrito a `/api`. O arquivo JSON guarda o resumo SHA-256 do identificador. Uma sessão inválida recebe HTTP 401. A API rejeita `Authorization` e o identificador legado enviado pelo cliente, mesmo que haja uma sessão local válida.

Planos antigos vinculados ao identificador legado não são associados a novas sessões. O arquivo anterior é preservado. Os registros de sessões expiradas são removidos quando outra sessão é criada. Doações e demandas continuam no armazenamento do navegador, compartilhado por quem usa o mesmo perfil e origem.

| Recurso | Limite |
| --- | --- |
| API local | 120 requisições por minuto por processo, das quais até 30 podem ser POST |
| Corpo da requisição | 16 KiB de JSON sem compressão |
| Mensagem de descarte | 2 a 4.000 caracteres, sem imagens nem histórico enviado pelo cliente |
| Sessões de descarte | Até 64 simultâneas, com validade de 24 horas |
| Dados de descarte | 25 planos e 60 ações recentes por sessão, com arquivo total de até 8 MiB |
| Cadastros no navegador | 50 doações e 50 demandas, incluindo os exemplos |
| Fonte municipal | 5 segundos e 2 MiB por resposta, sem seguir redirecionamentos |

O código experimental de Firestore e Gemini permanece separado da API local. O adaptador de armazenamento propaga erros de autenticação e autorização. Somente uma resposta 503 permite a contingência de teste, isolada por contexto. A autenticação externa precisaria de [verificação de tokens no servidor](https://firebase.google.com/docs/auth/admin/verify-id-tokens) e validação de ponta a ponta antes de ser reativada.

## Testes

```bash
npm test
npm run lint
npm run build
```

O comando `npm test` descobre os arquivos `.test.ts` e `.test.tsx` em `server/` e `src/`. A suíte cobre descarte, doações, logística, integração e segurança. O [workflow de verificação](.github/workflows/ci.yml) executa instalação limpa, testes, lint e build em pull requests para `main` e em pushes nessa branch, sem credenciais de serviços externos.

O projeto usa TypeScript 6.0.3 para respeitar a faixa suportada pelas ferramentas de lint das regras do Firestore. O npm pode avisar sobre scripts de instalação do esbuild e do protobufjs. O build e os testes devem ser verificados após atualizações de dependências.

## Publicação como portfólio

A demonstração completa requer o servidor local. Em uma prévia apenas com `dist/`, o catálogo, as correspondências e a simulação logística funcionaram, mas a aba Descarte recebeu HTTP 404 em `/api/state`. Planos, tarefas e indicadores dependem da API. O servidor usa HTTP local, armazenamento em arquivo e limites por processo. Não o exponha à internet.

Para uma apresentação parcial, o [envio direto de arquivos no Cloudflare Pages](https://developers.cloudflare.com/pages/get-started/direct-upload/) permite usar apenas o build sem abrir o repositório. Verifique os [limites do plano gratuito](https://developers.cloudflare.com/pages/platform/limits/) antes de qualquer publicação. A interface precisaria indicar quais telas dependem do servidor e evitar a consulta inicial ausente. Não publique arquivos de sessão, configurações privadas ou o diretório do projeto inteiro.

## Limitações

O modo local não interpreta imagens nem utiliza um modelo de linguagem. As recomendações municipais devem ser confirmadas nos canais oficiais. O projeto é independente e não possui integração oficial com a Prefeitura do Recife.

