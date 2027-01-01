export const ENDERECO_PRIME = "https://capitalprime.site";
const ENDERECO_ANTIGO = "control-capital-prime.vercel.app";

// Só existem no aparelho. Cada endereço tem o próprio armazenamento, então vão junto na mudança.
const CHAVES = ["faturamento-historico-v1", "slots-favoritos-v1"];
const MARCA = "#mudanca=";

const lista = (texto: unknown) => {
  if (typeof texto !== "string") return false;
  try { return Array.isArray(JSON.parse(texto)); } catch { return false; }
};

/** Endereço novo equivalente, ou null se a pessoa já estiver nele. A API antiga segue no ar para a Cakto. */
export function destinoNovo(local: Pick<Location, "hostname" | "pathname" | "search" | "hash">, guardado: Pick<Storage, "getItem">) {
  if (local.hostname !== ENDERECO_ANTIGO) return null;
  const destino = ENDERECO_PRIME + local.pathname + local.search;
  // Links de ativação e de nova senha usam o hash e não podem ser alterados.
  if (local.hash) return destino + local.hash;
  try {
    const dados = Object.fromEntries(CHAVES.map(c => [c, guardado.getItem(c)]).filter(([, v]) => lista(v) && v !== "[]"));
    const marca = MARCA + encodeURIComponent(JSON.stringify(dados));
    if (Object.keys(dados).length && marca.length < 30_000) return destino + marca;
  } catch { /* armazenamento bloqueado: muda de endereço sem os dados */ }
  return destino;
}

/** Guarda o que veio do endereço antigo, sem substituir o que já existe aqui. */
export function receberMudanca(hash: string, guardado: Pick<Storage, "getItem" | "setItem">) {
  if (!hash.startsWith(MARCA)) return false;
  try {
    const dados = JSON.parse(decodeURIComponent(hash.slice(MARCA.length)));
    for (const chave of CHAVES) {
      if (lista(dados?.[chave]) && guardado.getItem(chave) === null) guardado.setItem(chave, dados[chave]);
    }
  } catch { /* link incompleto */ }
  return true;
}
