// @vitest-environment node
import { expect, it } from "vitest";
import { dataFinanceira, intervaloDaMeta, progressoDaMeta } from "@shared/meta-faturamento";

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
