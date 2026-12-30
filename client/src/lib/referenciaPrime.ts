// A API atual guarda o montante, mas não tem colunas para DEP em reais ou multiplicador.
export function lerReferencia(descricao?: string | null) {
  const texto = descricao ?? "";
  const marca = /(?:^|\n)\[Prime: (?:DEP R\$ (\d+(?:\.\d{1,2})?)|Montante ([123])×)\]$/.exec(texto);
  return { texto: marca ? texto.slice(0, marca.index) : texto, dep: marca?.[1], vezes: Number(marca?.[2] ?? 1) };
}

export function registrarReferencia(texto: string, tipo: string | null, valor: string, vezes: number) {
  const tag = !valor ? "" : tipo === "dep" ? "[Prime: DEP R$ " + valor + "]"
    : tipo === "montante" ? "[Prime: Montante " + vezes + "×]" : "";
  return [texto.trim(), tag].filter(Boolean).join("\n") || null;
}
