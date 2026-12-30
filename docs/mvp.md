# Escopo do MVP

O Destinaê é um protótipo de economia circular. O objetivo deste ciclo é demonstrar a destinação de objetos reutilizáveis e a organização de transportes compartilhados, sem depender de serviços pagos.

## Fluxo

1. O usuário cadastra um objeto disponível para doação ou uma necessidade.
2. O sistema apresenta correspondências entre objetos e necessidades.
3. O usuário reserva um objeto e escolhe retirada por conta própria ou transporte.
4. Quando houver solicitação de transporte, o módulo de logística compara frete individual e compartilhado.
5. Objetos sem condições de reaproveitamento continuam seguindo o fluxo de descarte existente.

## Ambiente de demonstração

Os anúncios, interessados, locais e veículos de exemplo são fictícios. O usuário pode criar e alterar registros no próprio navegador. Não haverá comunicação entre dispositivos, contratação real, pagamentos ou compartilhamento de endereços residenciais. A demonstração deve funcionar sem chaves de API.

A interface mantém o fluxo de descarte atual. Os novos módulos usam estado local e funções TypeScript independentes do Gemini e do Firebase. A persistência no navegador deve usar uma chave versionada e permitir restaurar os dados iniciais.

## Contrato entre módulos

Os tipos compartilhados estão em `src/types/circular.ts`. Não altere o contrato em uma branch de implementação sem combinar a alteração com o outro desenvolvedor.

- `CircularState` reúne doações e demandas.
- `DonationsView` recebe `state: CircularState` e `onChange: (state: CircularState) => void`. Exportação nomeada em `src/components/donations/DonationsView.tsx`.
- Uma doação reservada contém o destino da retirada ou entrega. A reserva pode estar vinculada a uma demanda. Uma doação só pode ter uma reserva ativa.
- O módulo de logística recebe `DeliveryRequest[]`. Cada pedido corresponde a uma doação reservada cujo meio de retirada é `transport`. O ID do pedido deve ser o ID da doação.
- As localizações são pontos aproximados de demonstração. Distâncias, tarifas e capacidades são estimativas; não representam cotações nem rotas viárias.
- A interface principal será integrada por Victor. Durante o desenvolvimento, cada módulo pode ser testado com fixtures próprias e sem depender do código do outro.

## Rafael: Doações e Match

Branch: `feature/donations-match`.

Implementar o cadastro de doações, o catálogo com filtros, o cadastro de demandas e a ordenação de correspondências por categoria e proximidade aproximada. Permitir reservar, cancelar a reserva e confirmar a retirada. Atualizar os estados de doação e demanda de forma consistente e impedir duas reservas para o mesmo objeto.

Arquivos de trabalho: `src/components/donations/` e `src/lib/donations/`. Testes próprios no mesmo módulo. O contrato compartilhado é somente leitura.

Entrega: fluxo utilizável com dados fictícios; testes de correspondência, reserva, cancelamento e confirmação; pull request separado.

## Victor: AI e Loop

Branch: `feature/ai-logistics`.

Implementar pedidos de transporte a partir das reservas, comparação entre frete individual e compartilhado e planejamento de rotas de demonstração. Preservar a ordem retirada-entrega e respeitar a capacidade de carga do veículo. Para o MVP, limitar cada grupo a quatro pedidos. Comparar custos com a mesma base tarifária (taxa fixa por viagem e custo por km). Dividir o custo em centavos, garantindo que a soma das parcelas corresponda ao total. Exibir o frete individual quando o compartilhado não for viável ou econômico.

Usar distâncias aproximadas entre coordenadas e informar a limitação na interface. Não apresentar uma heurística como solução ótima sem verificação. O planejamento é uma proposta; não confirma disponibilidade de veículos nem contratação.

Arquivos de trabalho: `src/components/logistics/`, `src/lib/logistics/`, `src/lib/circularDemo.ts` e, na integração, `src/App.tsx`. O módulo de descarte existente pode ser adaptado depois da validação dos novos fluxos.

Entrega: testes de capacidade, precedência, viabilidade e divisão de custos; comparação reproduzível de cenários; interface integrada.

## Integração e publicação

Trabalhar em branches separadas e abrir pull requests para `main`. Antes de integrar, executar `npm test`, `npm run lint` e `npm run build`, além dos testes dos novos módulos. A configuração de testes deve incluir todos os novos arquivos.

Antes de disponibilizar o servidor publicamente, revisar autenticação, isolamento de sessões, comportamento do fallback de persistência, limites de requisições e exposição de credenciais. Não habilitar o modo Firebase/Gemini em uma demonstração pública sem validação. A hospedagem será decidida depois dos testes.

A primeira versão pública deve distinguir funcionalidades executáveis, dados de demonstração e recursos planejados.
