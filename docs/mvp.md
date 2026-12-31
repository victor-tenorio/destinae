# Arquitetura e escopo

O Destinaê reúne três fluxos de uma demonstração de economia circular: doações, transporte compartilhado e descarte de resíduos no Recife. Não há transações comerciais nem comunicação entre dispositivos.

## Organização do código

| Diretório ou arquivo | Responsabilidade |
| --- | --- |
| `src/App.tsx` | Navegação e integração dos módulos |
| `src/components/` | Interface React |
| `src/types/circular.ts` | Tipos compartilhados de doações e logística |
| `src/lib/donations/` | Correspondências e ciclo de reservas |
| `src/lib/logistics/` | Distâncias, planejamento e rateio |
| `src/lib/circularStorage.ts` | Validação e persistência do estado circular |
| `server.ts` e `server/security.ts` | API Express e controles de acesso |
| `server/` | Regras de descarte, consulta municipal, agente e armazenamento |

## Doações e reservas

O estado compartilhado (`CircularState`) contém ofertas e demandas. O componente `DonationsView` recebe esse estado e comunica alterações por `onChange`.

Uma oferta disponível é compatível com uma demanda aberta quando ambas pertencem à mesma categoria e a condição do objeto atende à demanda. Os pares são ordenados pela distância aproximada entre bairros. A reserva pode ser avulsa ou vinculada a uma demanda; o cancelamento libera os registros e a confirmação de retirada encerra a reserva.

## Logística

Cada doação reservada com `pickupMethod: 'transport'` gera um `DeliveryRequest` identificado pelo ID da doação. Retiradas próprias não geram pedidos. Cancelamentos e confirmações de retirada removem os pedidos correspondentes.

O planejador compara viagens individuais e compartilhadas com a mesma tarifa. Os grupos contêm até quatro pedidos. A busca de sequências respeita a precedência entre retirada e entrega e a capacidade do veículo. O rateio proporcional distribui os centavos restantes pelo método dos maiores restos.

## Descarte

O servidor utiliza regras locais para recomendar a destinação de resíduos. A consulta ao catálogo municipal possui uma base de contingência para indisponibilidade da fonte. Os planos registram estratégia, destino, tarefas e histórico de alterações.

A integração experimental com Gemini e Firestore não é utilizada pela API da demonstração.

## Persistência

Doações e demandas são armazenadas no navegador, sob a chave `destinae:circular:v1`. A seleção de pedidos utiliza `destinae:logistics:v1`. A aplicação valida o estado persistido e oferece restauração dos exemplos.

Os planos de descarte ficam em arquivos JSON no servidor local, separados por sessão. Consulte o [guia da demonstração](demo.md) para conhecer os limites de armazenamento e execução.

## Desenvolvimento

As contribuições são organizadas em branches e pull requests. A integração contínua verifica instalação, testes, lint e build. O [README](../README.md) identifica os colaboradores e apresenta os comandos de execução.
