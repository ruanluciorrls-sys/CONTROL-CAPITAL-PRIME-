import { z } from "zod";

export const TIPOS_META = ["hoje", "7dias", "mes", "acumulada"] as const;
export const metaFaturamentoInput = z.object({
  tipo: z.enum(TIPOS_META),
  valorCentavos: z.number().int().min(1).max(10_000_000_000),
  data: z.string().date().refine(data => data >= "2000-01-01" && data < "2100-01-01").nullable(),
}).refine(meta => meta.tipo === "acumulada" ? meta.data === null : meta.data !== null, "Informe a data da meta.");

export type MetaFaturamento = z.infer<typeof metaFaturamentoInput>;
const diaSP = new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" });
export const diaEmBrasilia = (instante: Date = new Date()) => diaSP.format(instante);
export const metaParaDia = (meta: MetaFaturamento, hoje: string): MetaFaturamento =>
  meta.tipo === "hoje" && meta.data !== hoje ? { ...meta, data: hoje } : meta;

export function dataFinanceira(valor?: string | Date | null) {
  if (!valor) return null;
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) return valor;
  const instante = valor instanceof Date ? valor : new Date(valor);
  return Number.isNaN(instante.getTime()) ? null : diaEmBrasilia(instante);
}

export function somarDias(data: string, dias: number) {
  const instante = new Date(data + "T00:00:00Z");
  instante.setUTCDate(instante.getUTCDate() + dias);
  return instante.toISOString().slice(0, 10);
}

export function intervaloDaMeta(meta: MetaFaturamento) {
  if (!meta.data || meta.tipo === "acumulada") return null;
  if (meta.tipo === "mes") {
    const [ano, mes] = meta.data.split("-").map(Number);
    return { inicio: meta.data.slice(0, 7) + "-01", fim: new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10) };
  }
  return { inicio: meta.data, fim: meta.tipo === "7dias" ? somarDias(meta.data, 6) : meta.data };
}

export function progressoDaMeta(meta: MetaFaturamento, lancamentos: { data: string | null; valor: number }[], hoje: string) {
  const intervalo = intervaloDaMeta(metaParaDia(meta, hoje));
  const resultadoCentavos = lancamentos.reduce((soma, item) => {
    if (!item.data || item.data > hoje || (intervalo && (item.data < intervalo.inicio || item.data > intervalo.fim))) return soma;
    return soma + Math.round(item.valor * 100);
  }, 0);
  const diferenca = meta.valorCentavos - resultadoCentavos;
  return {
    intervalo, resultado: resultadoCentavos / 100, alvo: meta.valorCentavos / 100,
    percentual: Math.max(0, resultadoCentavos / meta.valorCentavos * 100), atingida: diferenca <= 0,
    falta: Math.max(diferenca, 0) / 100, ultrapassou: Math.max(-diferenca, 0) / 100,
    futura: Boolean(intervalo && intervalo.inicio > hoje), vencida: Boolean(intervalo && intervalo.fim < hoje),
  };
}
