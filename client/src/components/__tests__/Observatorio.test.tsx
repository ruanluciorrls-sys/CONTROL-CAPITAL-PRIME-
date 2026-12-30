import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import {
  apurarMovimentosPorDia,
  totaisNoPeriodo,
} from "@shared/faturamento-diario";
import { type MetaFaturamento } from "@shared/meta-faturamento";
import Observatorio, { serieMensal } from "../Observatorio";

const dados = vi.hoisted(() => ({ meta: null as MetaFaturamento | null }));
vi.mock("@/contexts/AppContext", () => ({
  useMetaFaturamento: () => ({ consulta: { data: dados.meta } }),
}));

const hoje = "2026-12-04";
const movimento = apurarMovimentosPorDia(
  [
    {
      status: "finalizado",
      finalizadoEm: "2026-12-02T02:00:00Z",
      rows: [{ resultado: "10.10" }],
    },
    { status: "ativo", criadoEm: hoje, rows: [{ resultado: 900 }] },
  ],
  [
    { data: "2026-11-30", valor: 130 },
    { data: hoje, valor: "0.12" },
    { data: "2026-12-03", valor: "-35.01", origem: "blogueiros" },
  ],
  [
    { data: "2026-12-01", valor: 1.23 },
    { data: "2026-12-05", valor: 600 },
  ]
);
it("acumula os dias de Brasília sem trazer saldo anterior, operações abertas ou despesas futuras", () => {
  const dias = serieMensal(movimento, hoje);
  expect(dias.map(d => d.saldo)).toEqual([8.87, 8.87, -26.14, -26.02]);
  expect(dias[3].saldo).toBe(
    totaisNoPeriodo(movimento, "2026-12-01", hoje).liquido / 100
  );
  expect(serieMensal(new Map(), "2028-02-29")).toHaveLength(29);
});
it("não projeta a meta diária no mês nem divide por zero no primeiro dia", () => {
  dados.meta = { tipo: "hoje", data: hoje, valorCentavos: 12300 };
  const { container } = render(
    <Observatorio movimento={new Map()} hoje="2026-12-01" mes="dezembro" />
  );
  expect(screen.queryByRole("progressbar")).toBeNull();
  expect(screen.queryByRole("slider")).toBeNull();
  expect(container.querySelector("i")?.style.left).toBe("50%");
});
it("desconta despesas no progresso e permite consultar dias anteriores sem alterar o saldo", () => {
  dados.meta = { tipo: "mes", data: hoje, valorCentavos: 10000 };
  render(<Observatorio movimento={movimento} hoje={hoje} mes="dezembro" />);
  expect(screen.getByRole("progressbar")).toHaveProperty("value", 0);
  expect(screen.getByText(/Faltam/)).toHaveTextContent(/126,02/);
  fireEvent.change(screen.getByRole("slider"), { target: { value: "2" } });
  expect(screen.getByRole("slider")).toHaveAttribute(
    "aria-valuetext",
    expect.stringMatching(/Dia 2: .*8,87/)
  );
});
