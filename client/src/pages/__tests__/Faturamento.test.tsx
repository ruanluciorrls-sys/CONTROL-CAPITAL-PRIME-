import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Faturamento from "../Faturamento";
import { diaEmBrasilia, somarDias, type MetaFaturamento } from "@shared/meta-faturamento";

const graficos = vi.hoisted(() => ({ importar: vi.fn() }));
const dados = vi.hoisted(() => ({
  meta: null as MetaFaturamento | null, extrato: false, salvar: vi.fn(), avisar: vi.fn(),
  criarReceita: vi.fn(), editarReceita: vi.fn(), excluirReceita: vi.fn(),
  receitas: [] as { id: string; data: string; valor: string; descricao: string; jogos: string; casaNome: string; casaId: string | null; tipoReceita?: "montante" | "dep" }[],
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
  useMetaFaturamento: () => ({
    consulta: { data: dados.meta }, salvar: { mutateAsync: dados.salvar }, registrarAviso: { mutateAsync: dados.avisar },
  }),
  useAcoesReceitasManuais: () => ({
    criar: { mutateAsync: dados.criarReceita }, editar: { mutateAsync: dados.editarReceita }, excluir: { mutateAsync: dados.excluirReceita },
  }),
  useApp: () => ({
    relatoriosSincronizadosEm: 1000,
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
    plataformas: { list: { useQuery: () => ({ data: [
      { id: "game", nome: "GAME" }, { id: "game-sab", nome: "GAME" }, { id: "manga", nome: "MANGA" },
    ] }) } },
    receitas: {
      list: { useQuery: () => ({ isSuccess: true, data: [...dados.receitas, ...(dados.extrato ? [
        { id: "receita", data: diaEmBrasilia(), valor: "10", descricao: "Receita manual" },
        { id: "futura", data: somarDias(diaEmBrasilia(), 1), valor: "200", descricao: "Futura" },
      ] : [])] }) },
      create: { useMutation: () => ({}) },
      update: { useMutation: () => ({}) },
      delete: { useMutation: () => ({}) },
    },
  },
}));

beforeEach(() => {
  dados.meta = null;
  dados.extrato = false;
  dados.receitas = [];
  vi.resetAllMocks();
  dados.salvar.mockResolvedValue(null);
  dados.avisar.mockResolvedValue({ exibir: true });
  dados.criarReceita.mockResolvedValue(undefined);
  dados.editarReceita.mockResolvedValue(undefined);
});

it("preenche Hoje e salva plataforma ou nome manual com o tipo e os jogos", async () => {
  render(<Faturamento />);
  fireEvent.click(screen.getByRole("button", { name: /\+ Receita/ }));
  const form = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
  const data = form.getByLabelText("Data");
  fireEvent.change(data, { target: { value: "2026-01-10" } });
  fireEvent.click(form.getByRole("button", { name: "Hoje" }));
  expect(data).toHaveValue(diaEmBrasilia());
  fireEvent.change(form.getByLabelText("Valor (R$)"), { target: { value: "25,50" } });
  expect(form.getAllByRole("option", { name: "GAME", exact: true })).toHaveLength(1);
  expect(form.queryByRole("option", { name: "Exemplo", exact: true })).not.toBeInTheDocument();
  fireEvent.change(form.getByLabelText("Casa"), { target: { value: "plataforma:game" } });
  fireEvent.change(form.getByLabelText("Tipo de receita"), { target: { value: "dep" } });
  fireEvent.change(form.getByLabelText("Descrição"), { target: { value: "Bônus de terça" } });
  fireEvent.change(form.getByLabelText("Jogos"), { target: { value: "Jogo A\nJogo B" } });
  fireEvent.click(form.getByRole("button", { name: "Adicionar receita" }));
  await waitFor(() => expect(dados.criarReceita).toHaveBeenCalledWith({
    valor: "25.50", data: diaEmBrasilia(), casa: { tipo: "plataforma", id: "game" }, tipoReceita: "dep", descricao: "Bônus de terça", jogos: "Jogo A\nJogo B",
  }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: /\+ Receita/ }));
  const manual = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
  fireEvent.change(manual.getByLabelText("Valor (R$)"), { target: { value: "40" } });
  fireEvent.change(manual.getByLabelText("Casa"), { target: { value: "manual" } });
  fireEvent.change(manual.getByLabelText("Nome da casa"), { target: { value: "Manga nova" } });
  fireEvent.click(manual.getByRole("button", { name: "Adicionar receita" }));
  await waitFor(() => expect(dados.criarReceita).toHaveBeenLastCalledWith(expect.objectContaining({ casa: { tipo: "manual", nome: "Manga nova" } })));
});

it("consulta e edita o lançamento encontrado pelos jogos no Histórico", async () => {
  dados.receitas = [
    { id: "r1", data: diaEmBrasilia(), casaNome: "Manga", casaId: "antiga", valor: "125.00", descricao: "Bônus", jogos: "Jóia rara", tipoReceita: "montante" },
    { id: "r2", data: diaEmBrasilia(), casaNome: "Outra receita", casaId: null, valor: "25.00", descricao: "Extra", jogos: "Jogo B" },
  ];
  render(<Faturamento />);
  fireEvent.click(screen.getByRole("button", { name: "Histórico" }));
  const historico = within(screen.getByRole("region", { name: "Receitas manuais" }));
  fireEvent.change(historico.getByRole("searchbox", { name: "Buscar receitas" }), { target: { value: "joia" } });
  expect(historico.queryByRole("button", { name: "Consultar receita: Outra receita" })).not.toBeInTheDocument();
  fireEvent.click(historico.getByRole("button", { name: "Consultar receita: Manga" }));
  const detalhes = within(screen.getByRole("dialog", { name: "Detalhes da receita" }));
  expect(detalhes.getByText("Jóia rara")).toBeInTheDocument();
  expect(detalhes.getByText("Montante")).toBeInTheDocument();
  expect(detalhes.getByText("Manga")).toBeInTheDocument();
  fireEvent.click(detalhes.getByRole("button", { name: "Editar receita" }));
  const form = within(screen.getByRole("dialog", { name: "Editar receita" }));
  expect(form.getByLabelText("Jogos")).toHaveValue("Jóia rara");
  fireEvent.change(form.getByLabelText("Descrição"), { target: { value: "Bônus atualizado" } });
  fireEvent.click(form.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() => expect(dados.editarReceita).toHaveBeenCalledWith(expect.objectContaining({
    id: "r1", descricao: "Bônus atualizado", jogos: "Jóia rara", casa: undefined, tipoReceita: "montante",
  })));
});

it("oferece jogos usados em receitas salvas e inclui ou remove do lançamento com um clique", async () => {
  dados.criarReceita.mockImplementationOnce(async entrada => {
    dados.receitas = [{ id: "r-salva", casaNome: "", casaId: null, descricao: "", ...entrada }];
  });
  render(<Faturamento />);
  fireEvent.click(screen.getByRole("button", { name: /\+ Receita/ }));
  const primeiro = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
  fireEvent.change(primeiro.getByLabelText("Valor (R$)"), { target: { value: "10" } });
  fireEvent.change(primeiro.getByLabelText("Jogos"), { target: { value: "Minas\nJóia, minas" } });
  fireEvent.click(primeiro.getByRole("button", { name: "Adicionar receita" }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  fireEvent.click(screen.getByRole("button", { name: /\+ Receita/ }));
  const form = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
  const salvos = within(form.getByRole("group", { name: "Jogos salvos" }));
  expect(salvos.getAllByRole("button", { name: /^minas$/i })).toHaveLength(1);
  const minas = salvos.getByRole("button", { name: "Minas" });
  fireEvent.click(minas);
  expect(form.getByLabelText("Jogos")).toHaveValue("Minas");
  expect(minas).toHaveAttribute("aria-pressed", "true");
  fireEvent.click(salvos.getByRole("button", { name: "Jóia" }));
  fireEvent.click(minas);
  expect(form.getByLabelText("Jogos")).toHaveValue("Jóia");
});

it("celebra a Meta Global só uma vez após o servidor confirmar o aviso", async () => {
  const evento = vi.fn();
  window.addEventListener("cpa-celebrar", evento);
  try {
    dados.meta = { tipo: "hoje", data: diaEmBrasilia(), valorCentavos: 10000 };
    const tela = render(<Faturamento />);
    expect(dados.avisar).not.toHaveBeenCalled();
    dados.extrato = true;
    dados.meta = { ...dados.meta, valorCentavos: 4000 };
    tela.rerender(<Faturamento />);
    await waitFor(() => expect(evento).toHaveBeenCalledTimes(1));
    expect(evento.mock.calls[0][0].detail).toEqual({ tipo: "meta", mensagem: "Meta Global atingida!", valor: 45 });
    tela.rerender(<Faturamento />);
    expect(dados.avisar).toHaveBeenCalledTimes(1);
  } finally { window.removeEventListener("cpa-celebrar", evento); }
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
