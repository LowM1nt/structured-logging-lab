import { criarLogger, filtrar, paraLinhaJson, resumir } from "../src/logger.js";

const destino = [];
const log = criarLogger({ servico: "loja", nivelMinimo: "debug", destino });

// Uma requisição inteira com o mesmo identificador de correlação.
const requisicao = log.paraRequisicao({ rota: "/pedidos", metodo: "POST" });
requisicao.info("requisição recebida", { itens: 3 });
requisicao.debug("validando estoque", { senha: "nunca aparece no registro" });
requisicao.warn("estoque baixo para um item", { produto: "teclado", restante: 2 });
requisicao.error("pagamento recusado", { erro: new Error("cartão sem limite") });
requisicao.info("requisição concluída", { status: 402, duracaoMs: 184 });

for (const registro of destino) console.log(paraLinhaJson(registro));

console.log("\nSomente avisos e erros:");
for (const registro of filtrar(destino, { nivelMinimo: "warn" })) {
  console.log(`- ${registro.nivel}: ${registro.mensagem}`);
}

console.log("\nResumo:", resumir(destino));
