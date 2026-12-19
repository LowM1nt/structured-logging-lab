// Laboratório de logs estruturados.
//
// A ideia central: cada registro é um objeto com campos fixos (momento,
// nível, serviço, mensagem) e campos livres de contexto, pronto para virar
// uma linha em JSON. Assim a busca deixa de ser texto solto e passa a ser
// filtro por campo, por exemplo todos os erros de uma mesma requisição.
//
// Três cuidados que o texto solto costuma esquecer:
// 1. dado sensível nunca entra no registro (redação por nome de campo,
//    em qualquer profundidade);
// 2. um identificador de correlação acompanha a requisição inteira;
// 3. erro vira campo com nome, mensagem e pilha, não "[object Object]".

export const NIVEIS = { debug: 10, info: 20, warn: 30, error: 40 };

const CAMPOS_SENSIVEIS = new Set([
  "password", "senha", "token", "authorization", "api_key", "apikey",
  "secret", "cookie", "cpf", "credit_card", "cartao",
]);

export function redigir(valor, extras = new Set(), vistos = new WeakSet()) {
  if (valor === null || typeof valor !== "object") {
    return typeof valor === "bigint" ? valor.toString() : valor;
  }
  if (valor instanceof Error) {
    return { nome: valor.name, mensagem: valor.message, pilha: valor.stack ?? null };
  }
  if (vistos.has(valor)) return "[referência circular]";
  vistos.add(valor);
  if (Array.isArray(valor)) return valor.map((item) => redigir(item, extras, vistos));
  const saida = {};
  for (const [chave, item] of Object.entries(valor)) {
    const normalizada = chave.toLowerCase();
    saida[chave] = CAMPOS_SENSIVEIS.has(normalizada) || extras.has(normalizada)
      ? "[redigido]"
      : redigir(item, extras, vistos);
  }
  return saida;
}

let contadorCorrelacao = 0;

export function criarLogger({
  servico = "aplicacao",
  nivelMinimo = "info",
  contexto = {},
  destino = [],
  agora = () => new Date(),
  gerarCorrelacao = () => `req-${++contadorCorrelacao}`,
  camposExtrasRedigidos = [],
} = {}) {
  if (!(nivelMinimo in NIVEIS)) throw new Error(`nível mínimo desconhecido: ${nivelMinimo}`);
  const extras = new Set(camposExtrasRedigidos.map((c) => c.toLowerCase()));

  function registrar(nivel, mensagem, campos = {}) {
    if (NIVEIS[nivel] < NIVEIS[nivelMinimo]) return null;
    const { erro, ...resto } = campos;
    const registro = {
      momento: agora().toISOString(),
      nivel,
      servico,
      mensagem,
      ...redigir({ ...contexto, ...resto }, extras),
    };
    if (erro !== undefined) registro.erro = redigir(erro, extras);
    if (Array.isArray(destino)) destino.push(registro);
    else destino(registro);
    return registro;
  }

  return {
    debug: (mensagem, campos) => registrar("debug", mensagem, campos),
    info: (mensagem, campos) => registrar("info", mensagem, campos),
    warn: (mensagem, campos) => registrar("warn", mensagem, campos),
    error: (mensagem, campos) => registrar("error", mensagem, campos),

    // Logger filho: herda o contexto e soma o dele. É assim que o
    // identificador de correlação entra uma vez e aparece em tudo.
    filho(contextoFilho = {}) {
      return criarLogger({
        servico, nivelMinimo, destino, agora, gerarCorrelacao,
        camposExtrasRedigidos,
        contexto: { ...contexto, ...contextoFilho },
      });
    },

    paraRequisicao(contextoRequisicao = {}) {
      const correlacao = contextoRequisicao.correlacao ?? gerarCorrelacao();
      return this.filho({ ...contextoRequisicao, correlacao });
    },

    // Mede a duração e registra no fim, com o campo duracaoMs.
    cronometro(mensagem, nivel = "info") {
      const inicio = agora().getTime();
      return (campos = {}) => registrar(nivel, mensagem, {
        ...campos,
        duracaoMs: Math.max(0, agora().getTime() - inicio),
      });
    },
  };
}

export function paraLinhaJson(registro) {
  return JSON.stringify(registro);
}

// Busca por campo, do jeito que uma ferramenta de logs faria:
// nível mínimo, correlação exata, trecho da mensagem e janela de tempo.
export function filtrar(registros, { nivelMinimo, correlacao, trecho, desde, ate } = {}) {
  return registros.filter((r) => {
    if (nivelMinimo && NIVEIS[r.nivel] < NIVEIS[nivelMinimo]) return false;
    if (correlacao && r.correlacao !== correlacao) return false;
    if (trecho && !r.mensagem.toLowerCase().includes(trecho.toLowerCase())) return false;
    if (desde && r.momento < desde) return false;
    if (ate && r.momento > ate) return false;
    return true;
  });
}

export function resumir(registros) {
  const porNivel = { debug: 0, info: 0, warn: 0, error: 0 };
  const correlacoes = new Set();
  let duracaoTotal = 0;
  let comDuracao = 0;
  for (const r of registros) {
    porNivel[r.nivel] += 1;
    if (r.correlacao) correlacoes.add(r.correlacao);
    if (typeof r.duracaoMs === "number") { duracaoTotal += r.duracaoMs; comDuracao += 1; }
  }
  const total = registros.length;
  return {
    total,
    porNivel,
    requisicoes: correlacoes.size,
    taxaErro: total === 0 ? 0 : porNivel.error / total,
    duracaoMediaMs: comDuracao === 0 ? null : duracaoTotal / comDuracao,
  };
}
