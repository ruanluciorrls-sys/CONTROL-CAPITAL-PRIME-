import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Faturamento from "../Faturamento";
import { diaEmBrasilia, somarDias, type MetaFaturamento } from "@shared/meta-faturamento";

const graficos = vi.hoisted(() => ({ importar: vi.fn() }));
const dados = vi.hoisted(() => ({
  meta: null as MetaFaturamento | null, extrato: false, salvar: vi.fn(),
}));

vi.mock("recharts", () => {
  graficos.importar();
  return {
    ResponsiveContainer: ({ children }: { children: React.ReactNode }) => children,
    AreaChart: ({ data }: { data: { resultado: number }[] }) => (
      <div>Resultado no gráfico: {data[0]?.resultado}</div>
    ),
    BarChart: () => <div>Gráfico de comparação</div>,
    Area: () => null,
    Bar: () => null,
    CartesianGrid: () => null,
    Tooltip: () => null,
    XAxis: () => null,
    YAxis: () => null,
  };
});
vi.mock("@/contexts/AppContext", () => ({
  useMetaFaturamento: () => ({ consulta: { data: dados.meta }, salvar: { mutateAsync: dados.salvar } }),
  useApp: () => ({
    state: {
      casas: [{ id: "casa", nome: "Exemplo", status: "finalizada" }],
      relatorios: [{
        id: "rel", casaId: "casa", agente: "Ana", status: "finalizado", cooperacao: 0,
        finalizadoEm: new Date().toISOString(),
        rows: [{ numero: 1, deposito: 100, redeposito: 0, saque: 135, bau: 0, resultado: 35 }],
      }, ...(dados.extrato ? [
        { id: "passado", status: "finalizado", casaId: "casa", agente: "Ana", finalizadoEm: somarDias(diaEmBrasilia(), -10),
          rows: [{ resultado: 500 }], cooperacao: 0 },
        { id: "aberto", status: "ativo", casaId: "casa", agente: "Ana", prazo: diaEmBrasilia(),
          rows: [{ resultado: 700 }], cooperacao: 0 },
      ] : [])],
    },
  }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({}),
    gastosProxy: { list: { useQuery: () => ({ data: [] }) } },
    receitas: {
      list: { useQuery: () => ({ data: dados.extrato ? [
        { id: "receita", data: diaEmBrasilia(), valor: "10", descricao: "Receita manual" },
        { id: "futura", data: somarDias(diaEmBrasilia(), 1), valor: "200", descricao: "Futura" },
      ] : [] }) },
      create: { useMutation: () => ({}) },
      update: { useMutation: () => ({}) },
      delete: { useMutation: () => ({}) },
    },
  },
}));

beforeEach(() => {
  dados.meta = null;
  dados.extrato = false;
  dados.salvar.mockReset();
  dados.salvar.mockResolvedValue(null);
});

it("só carrega a biblioteca de gráficos na aba Evolução e passa os mesmos valores", async () => {
  render(<Faturamento />);
  expect(screen.getByRole("button", { name: "Visão Geral" })).toBeInTheDocument();
  expect(graficos.importar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Histórico" }));
  expect(graficos.importar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Evolução" }));
  expect(await screen.findByText("Resultado no gráfico: 35")).toBeInTheDocument();
  expect(screen.getByText("Gráfico de comparação")).toBeInTheDocument();
  expect(graficos.importar).toHaveBeenCalledTimes(1);
});

it("mantém a meta diária no intervalo configurado e mostra alertas reais", () => {
  dados.extrato = true;
  dados.meta = { tipo: "hoje", data: diaEmBrasilia(), valorCentavos: 10000 };
  render(<Faturamento />);
  const meta = within(screen.getByRole("region", { name: "Meta de faturamento" }));
  expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "45");
  expect(meta.getByText(/R\$\s*55,00/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Total", exact: true }));
  expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "45");
  const performance = within(screen.getByRole("region", { name: "Performance da Operação" }));
  expect(performance.getByText("1 operação vence hoje.")).toBeInTheDocument();
  expect(performance.getByText(/meta de faturamento vence hoje/)).toBeInTheDocument();
});

it("permite configurar uma meta de sete dias com início fixo", async () => {
  render(<Faturamento />);
  const meta = within(screen.getByRole("region", { name: "Meta de faturamento" }));
  fireEvent.click(meta.getByRole("button", { name: "Configurar meta" }));
  fireEvent.change(meta.getByLabelText("Período da meta"), { target: { value: "7dias" } });
  fireEvent.change(meta.getByLabelText("Início dos 7 dias"), { target: { value: "2026-12-28" } });
  fireEvent.change(meta.getByLabelText("Montante a atingir (R$)"), { target: { value: "250" } });
  expect(meta.getByText("Validade: 28/12/2026 a 03/01/2027.")).toBeInTheDocument();
  fireEvent.click(meta.getByRole("button", { name: "Salvar meta" }));
  await waitFor(() => expect(dados.salvar).toHaveBeenCalledWith({ tipo: "7dias", data: "2026-12-28", valorCentavos: 25000 }));
});
