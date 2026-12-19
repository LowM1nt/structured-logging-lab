import { test } from "node:test";
import assert from "node:assert/strict";
import { criarLogger, filtrar, paraLinhaJson, redigir, resumir } from "../src/logger.js";

const instanteFixo = () => new Date("2026-12-19T12:00:00.000Z");

test("registro tem campos fixos e contexto", () => {
  const destino = [];
  const log = criarLogger({ servico: "api", destino, agora: instanteFixo });
  const r = log.info("requisição concluída", { rota: "/pedidos", status: 200 });
  assert.equal(r.momento, "2026-12-19T12:00:00.000Z");
  assert.equal(r.nivel, "info");
  assert.equal(r.servico, "api");
  assert.equal(r.rota, "/pedidos");
  assert.equal(destino.length, 1);
});

test("nível abaixo do mínimo não é registrado", () => {
  const destino = [];
  const log = criarLogger({ nivelMinimo: "warn", destino, agora: instanteFixo });
  assert.equal(log.debug("detalhe"), null);
  assert.equal(log.info("normal"), null);
  assert.ok(log.warn("atenção"));
  assert.equal(destino.length, 1);
});

test("nível mínimo desconhecido falha cedo", () => {
  assert.throws(() => criarLogger({ nivelMinimo: "verbose" }), /desconhecido/);
});

test("campo sensível é redigido em qualquer profundidade", () => {
  const saida = redigir({ usuario: "luis", senha: "123", cabecalhos: { Authorization: "Bearer x" } });
  assert.equal(saida.usuario, "luis");
  assert.equal(saida.senha, "[redigido]");
  assert.equal(saida.cabecalhos.Authorization, "[redigido]");
});

test("campo sensível extra configurado também é redigido", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo, camposExtrasRedigidos: ["telefone"] });
  const r = log.info("cadastro", { telefone: "17999990000", nome: "Ana" });
  assert.equal(r.telefone, "[redigido]");
  assert.equal(r.nome, "Ana");
});

test("referência circular não quebra o registro", () => {
  const objeto = { nome: "ciclo" };
  objeto.eu = objeto;
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo });
  const r = log.info("objeto com ciclo", { objeto });
  assert.equal(r.objeto.eu, "[referência circular]");
  assert.doesNotThrow(() => paraLinhaJson(r));
});

test("erro vira campo com nome, mensagem e pilha", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo });
  const r = log.error("falha ao salvar", { erro: new TypeError("valor inválido") });
  assert.equal(r.erro.nome, "TypeError");
  assert.equal(r.erro.mensagem, "valor inválido");
  assert.match(r.erro.pilha, /TypeError/);
});

test("logger filho herda e soma contexto", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo, contexto: { ambiente: "teste" } });
  const filho = log.filho({ modulo: "pagamentos" });
  const r = filho.info("cobrança criada");
  assert.equal(r.ambiente, "teste");
  assert.equal(r.modulo, "pagamentos");
});

test("requisição ganha correlação e ela acompanha os registros", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo, gerarCorrelacao: () => "req-42" });
  const requisicao = log.paraRequisicao({ rota: "/pedidos" });
  requisicao.info("início");
  requisicao.error("falha");
  assert.deepEqual(destino.map((r) => r.correlacao), ["req-42", "req-42"]);
});

test("correlação informada é respeitada", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo });
  log.paraRequisicao({ correlacao: "abc-123" }).info("início");
  assert.equal(destino[0].correlacao, "abc-123");
});

test("cronômetro registra a duração medida", () => {
  const destino = [];
  let tempo = new Date("2026-12-19T12:00:00.000Z").getTime();
  const log = criarLogger({ destino, agora: () => new Date(tempo) });
  const terminar = log.cronometro("consulta concluída");
  tempo += 250;
  const r = terminar({ linhas: 12 });
  assert.equal(r.duracaoMs, 250);
  assert.equal(r.linhas, 12);
});

test("linha em JSON é válida e mantém os campos", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo });
  const linha = paraLinhaJson(log.info("pronto", { status: 200 }));
  const lido = JSON.parse(linha);
  assert.equal(lido.mensagem, "pronto");
  assert.equal(lido.status, 200);
});

test("filtro por nível, correlação e trecho", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo, nivelMinimo: "debug" });
  const a = log.paraRequisicao({ correlacao: "a" });
  const b = log.paraRequisicao({ correlacao: "b" });
  a.info("pedido criado");
  a.error("pagamento recusado");
  b.warn("estoque baixo");
  assert.equal(filtrar(destino, { nivelMinimo: "warn" }).length, 2);
  assert.equal(filtrar(destino, { correlacao: "a" }).length, 2);
  assert.equal(filtrar(destino, { trecho: "PAGAMENTO" }).length, 1);
});

test("resumo conta níveis, requisições, taxa de erro e duração média", () => {
  const destino = [];
  const log = criarLogger({ destino, agora: instanteFixo });
  const a = log.paraRequisicao({ correlacao: "a" });
  a.info("ok", { duracaoMs: 100 });
  a.error("falha", { duracaoMs: 300 });
  log.warn("aviso solto");
  const resumo = resumir(destino);
  assert.equal(resumo.total, 3);
  assert.deepEqual(resumo.porNivel, { debug: 0, info: 1, warn: 1, error: 1 });
  assert.equal(resumo.requisicoes, 1);
  assert.equal(resumo.taxaErro, 1 / 3);
  assert.equal(resumo.duracaoMediaMs, 200);
});

test("resumo de lista vazia não divide por zero", () => {
  const resumo = resumir([]);
  assert.equal(resumo.taxaErro, 0);
  assert.equal(resumo.duracaoMediaMs, null);
});
