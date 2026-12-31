# Destinaê

O Destinaê é uma plataforma de economia circular e logística urbana voltada ao Recife. Integra doações, planejamento de transporte compartilhado, otimização de custos e orientação para o descarte responsável de resíduos.

O projeto surgiu durante o hackathon da DevFest Recife 2026 e foi posteriormente ampliado com novos módulos e funcionalidades.

## Funcionalidades

- Cadastro de doações e demandas, com correspondências por categoria, conservação e proximidade.
- Reserva de objetos, retirada própria ou solicitação de transporte.
- Planejamento de viagens compartilhadas, respeitando a capacidade do veículo e a ordem de retirada e entrega.
- Comparação e rateio de custos de transporte.
- Orientação de descarte com regras municipais, consulta a ecoestações e acompanhamento dos planos.

## Capturas da interface

Capturas da demonstração local com dados fictícios.

### Descarte

Descrição dos materiais, volume e condições de transporte.

![Tela de descarte do Destinaê](docs/images/descarte-overview.png)

### Solução

Recomendação de destino, orientação e acompanhamento do plano.

![Recomendação de entrega em Ecoestação](docs/images/solucao-ecoestacao.png)

### Doações e demandas

Catálogo, filtros e correspondências entre ofertas e necessidades.

![Catálogo de doações e demandas](docs/images/doacoes-demandas.png)

### Logística compartilhada

Comparação de fretes, rateio e viagens planejadas. No cenário apresentado, a economia estimada é de 43,02%.

![Simulação de logística compartilhada](docs/images/logistica-compartilhada.png)

## Execução local

Requisitos: Node.js 24 e npm.

```bash
npm ci
npm run dev
```

Acesse [http://127.0.0.1:3000](http://127.0.0.1:3000).

Não é necessário configurar uma conta, banco de dados externo ou chave de API. As doações ficam no armazenamento do navegador; os planos de descarte são armazenados em arquivos JSON locais.

Para executar o build de produção:

```bash
npm run build
npm start
```

## Planejamento de transporte

O cálculo utiliza a fórmula de Haversine para estimar distâncias, agrupamento guloso de até quatro pedidos e busca em profundidade com poda para ordenar as paradas. O rateio proporcional utiliza o método dos maiores restos, mantendo os valores em centavos.

Resultados dos cenários de demonstração:

| Pedidos | Fretes individuais | Total planejado | Economia |
| --- | ---: | ---: | ---: |
| Mesa de jantar e quatro cadeiras | R$ 46,15 | R$ 26,95 | R$ 19,20 |
| Cinco pedidos iniciais | R$ 129,30 | R$ 73,68 | R$ 55,62 |
| Seis pedidos | R$ 153,22 | R$ 85,40 | R$ 67,82 |

No último cenário, a redução estimada é de 44,26%. Os valores resultam de tarifas fictícias e distâncias em linha reta, sem considerar trânsito ou condições viárias. O agrupamento não garante o menor custo global.

O [guia da demonstração](docs/demo.md) descreve como reproduzir os cenários, cadastrar objetos e acompanhar os pedidos.

## Tecnologias

React, TypeScript, Tailwind CSS, Vite, Express e Node.js. A verificação automatizada utiliza o executor de testes do Node.js e GitHub Actions.

## Testes

```bash
npm test
npm run lint
npm run build
```

O [workflow de CI](.github/workflows/ci.yml) executa a instalação limpa e os três comandos em alterações destinadas à `main`.

## Documentação

- [Arquitetura e escopo](docs/mvp.md)
- [Guia da demonstração e limites do servidor](docs/demo.md)
- [Referência da integração experimental com Firestore](security_spec.md)

## Colaboradores

- [Victor Tenório](https://github.com/victor-tenorio) — planejamento de transporte, rateio, integração dos módulos, ambiente local, segurança e interface.
- [Rafael Ramos Cagnin](https://github.com/rafael-ramos-c) — doações, demandas, correspondências e gerenciamento de reservas.

## Limitações

O Destinaê é uma demonstração local, com dados fictícios. Não realiza contratações, pagamentos ou agendamentos municipais. A versão atual utiliza regras determinísticas para o descarte; o agente Gemini e a integração com Firebase permanecem experimentais e desativados na API local.

O servidor não deve ser exposto à internet na configuração atual. As informações de descarte devem ser confirmadas pelos canais oficiais da Prefeitura do Recife. O projeto não possui vínculo institucional com a Prefeitura.
