# Laboratório de Logs Estruturados

Projeto pessoal de estudo sobre observabilidade: transformar o registro de
uma aplicação em objeto com campos, em vez de texto solto, para a busca
virar filtro por campo.

**Demonstração:** https://lowm1nt.github.io/structured-logging-lab/

## O que ele faz

- Cada registro tem campos fixos (momento, nível, serviço e mensagem) e
  campos livres de contexto, pronto para virar uma linha em JSON.
- Níveis `debug`, `info`, `warn` e `error`, com nível mínimo configurável:
  registro abaixo do mínimo nem é montado.
- Identificador de correlação por requisição: entra uma vez, no logger da
  requisição, e aparece em todos os registros dela.
- Redação de dado sensível pelo nome do campo (senha, token, autorização e
  outros), em qualquer profundidade do objeto, com campos extras
  configuráveis.
- Erro registrado como campo com nome, mensagem e pilha, nunca como
  `[object Object]`.
- Referência circular no contexto não quebra o registro.
- Cronômetro que mede a duração e registra o campo `duracaoMs` no fim.
- Filtro por nível mínimo, correlação, trecho da mensagem e janela de
  tempo, e resumo com contagem por nível, requisições, taxa de erro e
  duração média.

## Como rodar

Requer Node.js 18 ou mais recente. Sem dependências.

```bash
npm test          # 15 testes com o runner nativo do Node.js
npm run exemplo   # uma requisição inteira registrada em linhas JSON
```

A página de demonstração fica em `web/` e segue a mesma regra da lógica em
`src/logger.js`, com simulação de requisição, filtro por nível e busca na
mensagem.

## O que foi aprendido

- O valor do log estruturado não é o formato bonito, é a pergunta que ele
  permite fazer depois: todos os erros da requisição `req-42`, em ordem,
  sem depender de uma frase exata no texto.
- Redação precisa acontecer na escrita, pelo nome do campo e em qualquer
  profundidade. Depois que o segredo entrou no arquivo de registros, já é
  tarde para filtrar na leitura.
- Contexto herdado por logger filho resolve a repetição: correlação, rota
  e método entram uma vez e acompanham a requisição inteira, sem cada
  chamada precisar lembrar de todos os campos.
- Nível mínimo é decisão de custo e de ruído. Registrar tudo em produção
  enterra o erro importante no meio do detalhe que só serve em
  desenvolvimento.

## Estrutura

- `src/logger.js`: lógica pura, sem dependências.
- `tests/logger.test.js`: 15 testes.
- `examples/uso.js`: exemplo executável.
- `web/`: página interativa publicada no GitHub Pages.
