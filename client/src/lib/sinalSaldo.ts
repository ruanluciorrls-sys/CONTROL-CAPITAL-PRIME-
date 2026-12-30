export function sinalSaldo(valor?: number | null) {
  if (!valor || !Number.isFinite(valor)) return "neutro";
  return valor > 0 ? "positivo" : "negativo";
}
