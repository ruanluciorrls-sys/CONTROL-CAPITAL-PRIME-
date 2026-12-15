import { dataFinanceira } from "./meta-faturamento";
import { valorRecebidoDoReembolso } from "./reembolso";

type Data = string | Date | null | undefined;
type Movimento = { data: Data; valor: number | string };
type RelatorioFinanceiro = {
  status: string;
  finalizadoEm?: Data;
  atualizadoEm?: Data;
  criadoEm?: Data;
  rows?: readonly { resultado?: number | string }[];
  cooperacao?: number | string | null;
  reembolso?: string | null;
  valorReembolso?: number | string | null;
};

const centavos = (valor: number | string | null | undefined) => {
  const numero = Number(valor);
  return Number.isFinite(numero) ? Math.round(numero * 100) : 0;
};
export { centavos as centavosFinanceiros };

export const diaDoRelatorioFinanceiro = (rel: RelatorioFinanceiro) =>
  dataFinanceira(rel.finalizadoEm) ?? dataFinanceira(rel.atualizadoEm) ?? dataFinanceira(rel.criadoEm);

export const resultadoDoRelatorioCentavos = (rel: RelatorioFinanceiro) =>
  (rel.rows ?? []).reduce((soma, ciclo) => soma + centavos(ciclo.resultado), 0)
  + centavos(rel.cooperacao) + centavos(valorRecebidoDoReembolso(rel));

const comecar = () => ({ ganhosOperacoes: 0, perdasOperacoes: 0, outrasReceitas: 0, bonus: 0, perdasBlogueiros: 0, despesas: 0 });
type MovimentosEmCentavos = ReturnType<typeof comecar>;
export type TotaisFinanceiros = MovimentosEmCentavos & { lucro: number; liquido: number };
export const lucroEmCentavos = (movimentos: MovimentosEmCentavos) =>
  movimentos.ganhosOperacoes + movimentos.perdasOperacoes + movimentos.outrasReceitas + movimentos.bonus + movimentos.perdasBlogueiros;
export const saldoAposDespesasEmCentavos = (movimentos: MovimentosEmCentavos) =>
  lucroEmCentavos(movimentos) - movimentos.despesas;

export function apurarMovimentosPorDia(
  relatorios: readonly RelatorioFinanceiro[],
  receitas: readonly (Movimento & { origem?: string | null })[],
  despesas: readonly Movimento[],
) {
  const dias = new Map<string, MovimentosEmCentavos>();
  const acumular = (dia: string | null, tipo: keyof MovimentosEmCentavos, valor: number) => {
    if (!dia) return;
    const totais = dias.get(dia) ?? comecar();
    totais[tipo] += valor;
    dias.set(dia, totais);
  };
  for (const rel of relatorios) {
    if (rel.status !== "finalizado") continue;
    const total = resultadoDoRelatorioCentavos(rel);
    acumular(diaDoRelatorioFinanceiro(rel), total < 0 ? "perdasOperacoes" : "ganhosOperacoes", total);
  }
  for (const receita of receitas) {
    const valor = centavos(receita.valor);
    const tipo = receita.origem !== "blogueiros" ? "outrasReceitas" : valor < 0 ? "perdasBlogueiros" : "bonus";
    acumular(dataFinanceira(receita.data), tipo, valor);
  }
  for (const despesa of despesas) acumular(dataFinanceira(despesa.data), "despesas", centavos(despesa.valor));
  return dias;
}

export function totaisNoPeriodo(
  dias: ReadonlyMap<string, MovimentosEmCentavos>,
  inicio: string,
  fim: string,
): TotaisFinanceiros {
  const totais = comecar();
  for (const [dia, movimentos] of dias) {
    if (dia < inicio || dia > fim) continue;
    totais.ganhosOperacoes += movimentos.ganhosOperacoes;
    totais.perdasOperacoes += movimentos.perdasOperacoes;
    totais.outrasReceitas += movimentos.outrasReceitas;
    totais.bonus += movimentos.bonus;
    totais.perdasBlogueiros += movimentos.perdasBlogueiros;
    totais.despesas += movimentos.despesas;
  }
  const lucro = lucroEmCentavos(totais);
  return { ...totais, lucro, liquido: saldoAposDespesasEmCentavos(totais) };
}
