import { TRPCError } from "@trpc/server";
import type { CompraCakto } from "./cakto";

type Conta = {
  role: string;
  isActive: number;
  subscriptionStatus: string;
  subscriptionExpiresAt: Date | null;
};
export function elegivel(u: Conta, agora = new Date()) {
  return (
    u.role === "user" &&
    u.isActive === 1 &&
    u.subscriptionStatus === "active" &&
    (u.subscriptionExpiresAt == null || +u.subscriptionExpiresAt > +agora)
  );
}
const invalido = (message: string): never => {
  throw new TRPCError({ code: "BAD_REQUEST", message });
};
export function conviteOficial(url: string | null, produto: string) {
  if (!url) return null;
  const base = "https://app.cakto.com.br/affiliate/invite/" + produto;
  if (url.replace(/\/$/, "") !== base)
    return invalido(
      "Use o convite oficial de afiliação deste produto na Cakto."
    );
  return base;
}
export function linkOficial(raw: string, checkout: string | null) {
  if (!checkout)
    return invalido("Configure o checkout do produto na Cakto primeiro.");
  let u: URL, base: URL;
  try {
    u = new URL(raw);
    base = new URL(checkout);
  } catch {
    return invalido("Cole o link de venda da Cakto.");
  }
  const codigo = u.searchParams.get("affiliate");
  if (
    u.origin !== "https://pay.cakto.com.br" ||
    base.origin !== u.origin ||
    u.username ||
    u.password ||
    u.pathname.replace(/\/$/, "") !== base.pathname.replace(/\/$/, "") ||
    !codigo ||
    !/^[\w-]{1,128}$/.test(codigo) ||
    u.searchParams.getAll("affiliate").length !== 1
  )
    return invalido(
      "Use o checkout deste produto com o código pessoal ?affiliate= da Cakto, não o convite."
    );
  // Não propagar redirecionamentos, dados do cliente ou outros parâmetros de um link colado.
  base.search = "";
  base.hash = "";
  base.searchParams.set("affiliate", codigo);
  return base.href;
}

export function resumoIndicacoes(pedidos: CompraCakto[], email: string) {
  const validos = pedidos.filter(
    p => p.email !== email && p.afiliadoEmail === email
  );
  const pagos = validos.filter(p => p.status === "aprovado");
  return {
    vendas: pagos.length,
    compradores: new Set(pagos.map(p => p.email)).size,
    comissaoCentavos: pagos.reduce((s, p) => s + (p.comissaoCentavos ?? 0), 0),
    pedidos: validos
      .slice(0, 100)
      .map(p => ({
        id: p.pedidoId,
        data: p.ocorridoEm,
        status: p.status,
        valorCentavos: p.valorCentavos,
        comissaoCentavos: p.comissaoCentavos,
      })),
  };
}
export function inicioPlano(
  conta: Conta,
  compras: CompraCakto[],
  dataManual: Date | null,
  agora = new Date()
) {
  const fim = conta.subscriptionExpiresAt;
  if (dataManual && (!fim || +dataManual < +fim)) return dataManual;
  if (!fim) return null;
  let inicio = +fim;
  const pagas = compras
    .filter(
      p =>
        p.vencimento &&
        !["reembolsado", "chargeback", "pendente"].includes(p.status)
    )
    .sort((a, b) => +b.vencimento! - +a.vencimento!);
  for (const p of pagas) {
    const data = p.inicio ? new Date(p.inicio) : p.ocorridoEm;
    if (+p.vencimento! >= inicio && +data <= +agora && +data < inicio)
      inicio = +data;
  }
  return inicio < +fim ? new Date(inicio) : null;
}
