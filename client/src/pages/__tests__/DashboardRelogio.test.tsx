import { act, cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import Dashboard from "../Dashboard";

const painel = vi.hoisted(() => ({
  app: vi.fn(() => ({
    state: { relatorios: [] },
    isLoading: false,
    relatoriosSincronizadosEm: 1,
  })),
  receitas: vi.fn(() => ({
    isSuccess: true,
    data: [
      { data: "2026-12-31", valor: 50 },
      { data: "2027-01-01", valor: 25 },
    ],
  })),
  plataformas: [
    { id: "a", nome: "Quinta", dia: "QUINTA-FEIRA", diasPrazo: 0 },
    { id: "b", nome: "Sexta imediata", dia: "SEXTA-FEIRA", diasPrazo: 0 },
    { id: "c", nome: "Sexta longa", dia: "SEXTA-FEIRA", diasPrazo: 3 },
  ],
}));
vi.mock("@/contexts/AppContext", () => ({ useApp: painel.app }));
vi.mock("../../previa/modo", () => ({ visualPrime: true }));
vi.mock("@/components/PrimeEntrada", () => ({ default: () => null }));
vi.mock("@/components/PrimeAtmosphere", () => ({ PrimeEmblem: () => null }));
vi.mock("@/components/Observatorio", () => ({ default: () => null }));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    gastosProxy: { list: { useQuery: () => ({ isSuccess: true, data: [] }) } },
    receitas: { list: { useQuery: painel.receitas } },
    notasRede: { list: { useQuery: () => ({ data: [] }) } },
    plataformas: { list: { useQuery: () => ({ data: painel.plataformas }) } },
  },
}));

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2027-01-01T02:59:56Z"));
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

it("atualiza os segundos sem repetir os hooks e troca agenda e saldos à meia-noite de Brasília", () => {
  const { unmount } = render(<Dashboard />);
  const agenda = within(
    screen.getByRole("region", { name: "Lançamentos de hoje" })
  );
  expect(agenda.getByText("Quinta")).toBeInTheDocument();
  expect(screen.getByText("Saldo líquido em dezembro")).toBeInTheDocument();
  const chamadas = painel.app.mock.calls.length;
  act(() => {
    vi.advanceTimersByTime(3000);
  });
  expect(screen.getByLabelText(/horário de Brasília/)).toHaveTextContent(
    "23:59:59"
  );
  expect(painel.app).toHaveBeenCalledTimes(chamadas);
  expect(painel.receitas).toHaveBeenCalledTimes(chamadas);

  act(() => {
    vi.advanceTimersByTime(1000);
  });
  expect(screen.getByLabelText(/horário de Brasília/)).toHaveTextContent(
    "00:00:00"
  );
  expect(screen.getByText("Saldo líquido em janeiro")).toBeInTheDocument();
  expect(screen.getByText("R$ 25,00", { selector: "p" })).toBeInTheDocument();
  expect(
    screen.getByText("31/12").parentElement?.nextElementSibling
  ).toHaveTextContent(/50,00/);
  expect(
    agenda
      .getAllByRole("listitem")
      .map(li => li.querySelector("strong")?.textContent)
  ).toEqual(["Sexta longa", "Sexta imediata"]);
  expect(
    screen
      .getByRole("heading", { name: /sexta-feira/i })
      .closest("[aria-current=date]")
  ).not.toBeNull();
  unmount();
  expect(vi.getTimerCount()).toBe(0);
});

it("atualiza o dia ao voltar de uma aba suspensa sem esperar o próximo segundo", () => {
  render(<Dashboard />);
  vi.setSystemTime(new Date("2027-01-01T13:00:00Z"));
  act(() => {
    document.dispatchEvent(new Event("visibilitychange"));
  });
  expect(screen.getByText("01/01")).toBeInTheDocument();
  expect(screen.getByLabelText(/horário de Brasília/)).toHaveTextContent(
    "10:00:00"
  );
});

it("incorpora novos lançamentos no mesmo dia sem aguardar o relógio", () => {
  const { rerender } = render(<Dashboard />);
  expect(painel.receitas).toHaveBeenCalledWith(undefined, { staleTime: 10_000, retry: 1 });
  painel.receitas.mockReturnValueOnce({
    isSuccess: true,
    data: [
      { data: "2026-12-31", valor: 50 },
      { data: "2026-12-31", valor: -10 },
    ],
  });
  rerender(<Dashboard />);
  expect(screen.getByText("R$ 40,00", { selector: "p" })).toBeInTheDocument();
});

it("publica o saldo sem esperar logo, casas e preferências, mas aguarda os relatórios", () => {
  const dados = painel.app();
  painel.app.mockReturnValueOnce({...dados, isLoading:true, carregandoRelatorios:true, relatoriosSincronizadosEm:0} as typeof dados);
  const tela=render(<Dashboard />);
  expect(screen.getByText("Conferindo dados…")).toBeInTheDocument();
  painel.app.mockReturnValueOnce({...dados, isLoading:true, carregandoRelatorios:false, relatoriosSincronizadosEm:123} as typeof dados);
  tela.rerender(<Dashboard />);
  expect(screen.queryByText("Conferindo dados…")).not.toBeInTheDocument();
  expect(screen.getByText("R$ 50,00", {selector:"p"})).toBeInTheDocument();
});