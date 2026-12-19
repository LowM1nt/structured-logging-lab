// Simulador da página. Mesma regra de src/logger.js, em versão curta:
// campos fixos, correlação por requisição, redação de dado sensível
// e filtro por nível e trecho da mensagem.

const $ = (id) => document.getElementById(id);
const NIVEIS = { debug: 10, info: 20, warn: 30, error: 40 };
const SENSIVEIS = new Set(["password", "senha", "token", "authorization", "api_key", "secret", "cookie", "cpf"]);

const registros = [];
let contador = 0;

function redigir(valor) {
  if (valor === null || typeof valor !== "object") return valor;
  if (Array.isArray(valor)) return valor.map(redigir);
  const saida = {};
  for (const [chave, item] of Object.entries(valor)) {
    saida[chave] = SENSIVEIS.has(chave.toLowerCase()) ? "[redigido]" : redigir(item);
  }
  return saida;
}

function registrar(nivel, mensagem, campos) {
  registros.push({
    momento: new Date().toISOString(),
    nivel,
    servico: "loja",
    mensagem,
    ...redigir(campos),
  });
  desenhar();
}

function simular(comErro) {
  contador += 1;
  const correlacao = `req-${contador}`;
  const base = { rota: "/pedidos", metodo: "POST", correlacao };
  registrar("info", "requisição recebida", { ...base, itens: 3 });
  registrar("debug", "validando estoque", { ...base, senha: "nunca aparece" });
  if (comErro) {
    registrar("warn", "estoque baixo para um item", { ...base, produto: "teclado", restante: 2 });
    registrar("error", "pagamento recusado", { ...base, motivo: "cartão sem limite" });
    registrar("info", "requisição concluída", { ...base, status: 402, duracaoMs: 184 });
  } else {
    registrar("info", "pagamento aprovado", { ...base, forma: "pix" });
    registrar("info", "requisição concluída", { ...base, status: 201, duracaoMs: 96 });
  }
}

function desenhar() {
  const nivelMinimo = $("nivel").value;
  const trecho = $("busca").value.trim().toLowerCase();
  const visiveis = registros.filter((r) =>
    NIVEIS[r.nivel] >= NIVEIS[nivelMinimo] &&
    (!trecho || r.mensagem.toLowerCase().includes(trecho)));

  $("registros").innerHTML = visiveis.length === 0
    ? '<p class="vazio">Nenhum registro neste filtro. Simule uma requisição ou relaxe o nível mínimo.</p>'
    : visiveis.map((r) => {
        const linha = JSON.stringify(r)
          .replace(/&/g, "&amp;").replace(/</g, "&lt;")
          .replace(/"nivel":"(\w+)"/, '"nivel":"<span class="nivel">$1</span>"')
          .replace(/\[redigido\]/g, '<span class="redigido">[redigido]</span>');
        return `<div class="registro ${r.nivel}">${linha}</div>`;
      }).join("");

  const erros = registros.filter((r) => r.nivel === "error").length;
  const requisicoes = new Set(registros.map((r) => r.correlacao)).size;
  $("resumo").innerHTML = registros.length === 0
    ? "Nenhum registro ainda."
    : `<strong>${registros.length}</strong> registros em <strong>${requisicoes}</strong> requisições, ` +
      `<strong>${erros}</strong> de erro, mostrando <strong>${visiveis.length}</strong> no filtro atual.`;
}

$("simular").addEventListener("click", () => simular(false));
$("simular-erro").addEventListener("click", () => simular(true));
$("limpar").addEventListener("click", () => { registros.length = 0; desenhar(); });
$("nivel").addEventListener("change", desenhar);
$("busca").addEventListener("input", desenhar);
simular(true);
