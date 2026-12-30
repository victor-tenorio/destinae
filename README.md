# Destinaê — demo local do RECAP

Aplicação de demonstração para consultar regras públicas de descarte no Recife,
montar planos e acompanhar tarefas. O modo padrão usa um agente local
determinístico, aplica as regras de descarte do projeto e não depende de
`GEMINI_API_KEY`, Firebase, login ou serviços pagos. As imagens não são
analisadas pelo agente local.

## Executar localmente

Requisitos: Node.js 20.19+ ou 22.12+ e npm.

```powershell
npm ci
npm run dev
```

Abra <http://localhost:3000>. Use **Experimentar demonstração** para preencher o
cenário do Pina. Os planos ficam no arquivo JSON local dentro de `.data/`, por
sessão do navegador. A consulta aos dados públicos do Recife usa uma base local
verificada como contingência se a API pública estiver indisponível.

O projeto não carrega arquivos `.env` automaticamente. Configure variáveis no
processo que inicia o servidor, se necessário:

| Variável | Padrão | Finalidade |
| --- | --- | --- |
| `AGENT_PROVIDER` | `local` | `local` para regras determinísticas ou `gemini` para selecionar explicitamente o agente Gemini original |
| `GEMINI_API_KEY` | vazio | Necessária somente com `AGENT_PROVIDER=gemini` |
| `BORARECIFE_DATA_DIR` | `.data/` | Diretório local de persistência |
| `PORT` | `3000` | Porta HTTP |

Para habilitar Firebase opcionalmente, configure `FIREBASE_PROJECT_ID` e
`FIREBASE_DATABASE_ID` no servidor, e `VITE_FIREBASE_API_KEY`,
`VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_AUTH_DOMAIN` e
`VITE_FIREBASE_APP_ID` no processo do Vite. Os IDs de projeto devem coincidir.
Sem configuração Firebase, ou se o Firestore ficar indisponível, o sistema usa
o armazenamento JSON local. Login Google só aparece quando Firebase está
configurado.

## Verificações

```powershell
npm test
npm run lint
npm run build
```

`package-lock.json` é o lockfile npm para instalações reprodutíveis com `npm ci`.
Não use `--legacy-peer-deps`; o `esbuild` declarado atende ao peer opcional do
Vite atual.

## Limites da demonstração

- O modo local é determinístico e não simula nem atribui respostas ao Gemini.
- Para analisar imagens ou usar o agente Gemini original, selecione
  `AGENT_PROVIDER=gemini` e forneça uma chave válida.
- A persistência local não sincroniza entre dispositivos. Use apenas dados de
  demonstração.
- O cadastro de planos não agenda coleta nem cria protocolo municipal.
- Doações, Match e Loop não fazem parte desta entrega.
