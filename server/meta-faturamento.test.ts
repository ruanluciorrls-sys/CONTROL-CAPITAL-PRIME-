// @vitest-environment node
import { expect, it } from "vitest";
import { dataFinanceira, intervaloDaMeta, progressoDaMeta } from "@shared/meta-faturamento";
import { apurarMovimentosPorDia, totaisNoPeriodo } from "@shared/faturamento-diario";

it("usa o dia de Brasilia para instantes e preserva datas sem horario", () => {
  expect(dataFinanceira("2026-11-27T02:59:00Z")).toBe("2026-11-26");
  expect(dataFinanceira("2026-11-27T03:00:00Z")).toBe("2026-11-27");
  expect(dataFinanceira("2026-11-27")).toBe("2026-11-27");
});

it("conta sete dias inclusivos sem adiantar receitas e exibe o excedente", () => {
  const meta = { tipo: "7dias" as const, data: "2026-12-28", valorCentavos: 10000 };
  expect(intervaloDaMeta(meta)).toEqual({ inicio: "2026-12-28", fim: "2027-01-03" });
  const valores = [
    { data: "2026-12-27", valor: 900 }, { data: "2026-12-28", valor: 70 },
    { data: "2027-01-01", valor: 50.25 }, { data: "2027-01-03", valor: 10 }, { data: "2027-01-04", valor: 100 },
  ];
  expect(progressoDaMeta(meta, valores, "2026-12-29")).toMatchObject({ falta: 30, resultado: 70, atingida: false });
  expect(progressoDaMeta(meta, valores, "2027-01-04")).toMatchObject({ ultrapassou: 30.25, resultado: 130.25, atingida: true });
});

it("não deixa a barra negativa com prejuízo e considera meses bissextos", () => {
  expect(intervaloDaMeta({ tipo: "mes", data: "2028-02-12", valorCentavos: 10000 }))
    .toEqual({ inicio: "2028-02-01", fim: "2028-02-29" });
  expect(progressoDaMeta({ tipo: "hoje", data: "2026-11-26", valorCentavos: 10000 },
    [{ data: "2026-11-26", valor: -30 }, { data: "2026-11-25", valor: 500 }], "2026-11-26"))
    .toMatchObject({ resultado: -30, percentual: 0, falta: 130, atingida: false });
});

it("reconcilia prejuizo confirmado, cooperacao e reembolso sem carregar valores para o dia seguinte", () => {
  const movimentos = apurarMovimentosPorDia([
    { status: "finalizado", finalizadoEm: "2026-12-06T02:59:59.999Z", rows: [{ resultado: -100.25 }, { resultado: 10 }],
      cooperacao: "15.00", reembolso: "concluido", valorReembolso: "25.10" },
    { status: "finalizado", finalizadoEm: "2026-12-06T03:00:00.000Z", rows: [{ resultado: -20.31 }], reembolso: "pendente", valorReembolso: 1000 },
    { status: "ativo", atualizadoEm: "2026-12-06T03:00:00.000Z", rows: [{ resultado: -300 }] },
    { status: "lixeira", finalizadoEm: "2026-12-06T03:00:00.000Z", rows: [{ resultado: -100 }] },
  ], [
    { data: "2026-12-05", valor: "0.15", origem: "blogueiros" },
    { data: "2026-12-06", valor: "31.31", origem: "blogueiros" },
    { data: "2026-12-06", valor: "-2.19", origem: "blogueiros" },
    { data: "2026-12-06", valor: "1.20", origem: "manual" },
    { data: "2026-12-07", valor: "999.00", origem: "manual" },
  ], [{ data: "2026-12-06", valor: "4.06" }]);
  expect(totaisNoPeriodo(movimentos, "2026-12-05", "2026-12-05")).toMatchObject({ perdasOperacoes: -5015, lucro: -5000 });
  expect(totaisNoPeriodo(movimentos, "2026-12-06", "2026-12-06")).toMatchObject({
    perdasOperacoes: -2031, bonus: 3131, perdasBlogueiros: -219, outrasReceitas: 120, lucro: 1001, liquido: 595,
  });
  expect(totaisNoPeriodo(movimentos, "2026-12-01", "2026-12-06").lucro).toBe(-3999);
});
