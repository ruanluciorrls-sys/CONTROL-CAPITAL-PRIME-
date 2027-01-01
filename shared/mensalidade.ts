export const mensalidade = {
  nome: "Capital Prime Mensal",
  mensal: 3000,
  desconto: 20,
  primeira: 2400,
  moeda: "BRL",
  periodoMeses: 1,
} as const;
export const planoPlaca = {
  nome: "Placa por faturamento",
  status: "rascunho",
  precoCentavos: null,
  faixas: [],
  regra: null,
} as const;
export const reaisPlano = (n: number) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" })
    .format(n / 100)
    .replace(/\u00a0/g, " ");
export function faseCobranca(fim: Date | null, agora = new Date()) {
  if (!fim || !Number.isFinite(+fim)) return null;
  const horas = (+fim - +agora) / 3600000;
  if (horas <= 0) return horas > -7 * 24 ? "nao_renovou" : null;
  if (horas <= 24) return "amanha";
  if (horas <= 72) return "proximo";
  return null;
}
export function whatsappBR(valor: string) {
  if (!valor.trim()) return null;
  if (!/^[+\d().\s-]+$/.test(valor)) throw Error("WhatsApp inválido");
  const n = valor.replace(/\D/g, "").replace(/^55(?=\d{11}$)/, "");
  if (!/^[1-9]{2}9\d{8}$/.test(n))
    throw Error("Informe DDD e número de celular com 9 dígitos.");
  return "55" + n;
}
