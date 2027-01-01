import ExtratoAberto from "../ExtratoAberto";
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Faturamento from "../Faturamento";
import BlogueirosBonus from "../BlogueirosBonus";
import Dashboard from "../Dashboard";
import { diaEmBrasilia, somarDias, type MetaFaturamento } from "@shared/meta-faturamento";
import { calcularComposicaoReceita, type ComposicaoReceita } from "@shared/receitas-manuais";

const graficos = vi.hoisted(() => ({ importar: vi.fn() }));
const dados = vi.hoisted(() => ({
  meta: null as MetaFaturamento | null, extrato: false, salvar: vi.fn(), avisar: vi.fn(),
  finalizadoEm: null as string | null,
  movimentacaoDiaria: false,
  despesas: [] as { data: string; valor: string }[],
  carregandoDespesas: false,
  criarReceita: vi.fn(), editarReceita: vi.fn(), excluirReceita: vi.fn(),
  receitas: [] as { id: string; data: string; valor: string; descricao: string; jogos: string; casaNome: string; casaId: string | null;
    tipoReceita?: "montante" | "dep"; origem?: "manual" | "blogueiros"; blogueiro?: string; quantidadeDeps?: number;
    proximaNota?: string; composicao?: ComposicaoReceita }[],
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
        finalizadoEm: dados.finalizadoEm ?? new Date().toISOString(),
        rows: [{ numero: 1, deposito: 100, redeposito: 0, saque: 135, bau: 0, resultado: 35 }],
      }, ...(dados.movimentacaoDiaria ? [
        { id: "perda", casaId: "casa", agente: "Ana", status: "finalizado", finalizadoEm: "2026-12-06T03:00:00Z", cooperacao: 0,
          rows: [{ numero: 1, deposito: 80, redeposito: 0, saque: 20, bau: 0, resultado: -60 }] },
        { id: "ganho", casaId: "casa", agente: "Ana", status: "finalizado", finalizadoEm: "2026-12-06T03:00:00Z", cooperacao: 10,
          rows: [{ numero: 1, deposito: 10, redeposito: 0, saque: 20, bau: 10, resultado: 20 }] },
        { id: "pendente", casaId: "casa", agente: "Ana", status: "ativo", reembolso: "pendente", valorReembolso: 90,
          rows: [{ numero: 1, deposito: 500, redeposito: 0, saque: 0, bau: 0, resultado: -500 }] },
      ] : []), ...(dados.extrato ? [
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
    gastosProxy: { list: { useQuery: () => ({
      isSuccess: !dados.carregandoDespesas, isPending: dados.carregandoDespesas,
      data: dados.movimentacaoDiaria ? [{ data: "2026-12-06", valor: "5.00" }] : dados.despesas,
    }) } },
    contas: { list: { useQuery: () => ({ data: [] }) } },
    notasRede: { list: { useQuery: () => ({ data: [] }) } },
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
  dados.finalizadoEm = null;
  dados.movimentacaoDiaria = false;
  dados.despesas = [];
  dados.carregandoDespesas = false;
  dados.receitas = [];
  vi.resetAllMocks();
  dados.salvar.mockResolvedValue(null);
  dados.avisar.mockResolvedValue({ exibir: true });
  dados.criarReceita.mockImplementation(async (entrada: { valor?: string; composicao?: ComposicaoReceita }) => ({
    valor: entrada.composicao ? calcularComposicaoReceita(entrada.composicao).valor : entrada.valor,
  }));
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
    const salva = { id: "r-salva", casaNome: "", casaId: null, descricao: "", ...entrada };
    dados.receitas = [salva];
    return salva;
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

it("registra o prejuízo com DEPs e notas, desconta uma vez e reutiliza o lançamento no Faturamento", async () => {
  const base = { data: diaEmBrasilia(), casaNome: "", casaId: null, descricao: "", jogos: "" };
  dados.receitas = [
    { ...base, id: "regular", valor: "20.00", descricao: "Receita regular" },
    { ...base, id: "bonus", origem: "blogueiros", valor: "100.25", casaNome: "Outra plataforma" },
  ];
  dados.criarReceita.mockImplementationOnce(async entrada => {
    const salva = { ...base, ...entrada, id: "perda", casaNome: "GAME" };
    dados.receitas = [salva, ...dados.receitas];
    return salva;
  });
  const diario = render(<BlogueirosBonus />);
  expect(screen.getByRole("button", { name: "Consultar lançamento: Receita regular" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Registrar prejuízo" }));
  const form = within(screen.getByRole("dialog", { name: "Registrar prejuízo" }));
  fireEvent.change(form.getByLabelText("Valor (R$)"), { target: { value: "40,10" } });
  fireEvent.change(form.getByLabelText("Nome da casa (opcional)"), { target: { value: "GAME" } });
  expect(form.queryByRole("option", { name: "GAME" })).not.toBeInTheDocument();
  expect(form.getByText(/^Hoje · /)).toBeInTheDocument();
  expect(form.queryByLabelText("Quantidade de DEPs (opcional)")).not.toBeInTheDocument();
  fireEvent.change(form.getByLabelText("Tipo de lançamento"), { target: { value: "dep" } });
  fireEvent.change(form.getByLabelText("Blogueiro ou campanha (opcional)"), { target: { value: "Campanha Luz" } });
  fireEvent.change(form.getByLabelText("Quantidade de DEPs (opcional)"), { target: { value: "30" } });
  fireEvent.change(form.getByLabelText("Jogos"), { target: { value: "Coelho" } });
  fireEvent.change(form.getByLabelText("Descrição"), { target: { value: "Resultado do último dia" } });
  expect(form.queryByLabelText(/Próxima observação/)).not.toBeInTheDocument();
  fireEvent.click(form.getByRole("button", { name: "Registrar prejuízo" }));
  await waitFor(() => expect(dados.criarReceita).toHaveBeenCalledWith({
    valor: "-40.10", data: diaEmBrasilia(), casa: { tipo: "manual", nome: "GAME" }, tipoReceita: "dep", origem: "blogueiros",
    blogueiro: "Campanha Luz", quantidadeDeps: 30, montanteAlvo: null, descricao: "Resultado do último dia", jogos: "Coelho",
  }));
  await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  const totais = within(screen.getByRole("region", { name: "Totais do período" }));
  expect(totais.getByText(/\+R\$\s*80,15/)).toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Origem dos lançamentos" }), { target: { value: "blogueiros" } });
  expect(screen.queryByRole("button", { name: "Consultar lançamento: Receita regular" })).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("combobox", { name: "Filtrar por movimento" }), { target: { value: "prejuizo" } });
  expect(screen.queryByText("Outra plataforma")).not.toBeInTheDocument();
  fireEvent.change(screen.getByRole("searchbox", { name: "Buscar lançamentos" }), { target: { value: "campanha luz" } });
  expect(screen.getByRole("button", { name: "Consultar lançamento: GAME" })).toBeInTheDocument();
  expect(totais.getByText(/\+R\$\s*60,15/)).toBeInTheDocument();
  diario.unmount();

  render(<Faturamento />);
  fireEvent.click(screen.getByRole("button", { name: "Histórico" }));
  const historico = within(screen.getByRole("region", { name: "Receitas manuais" }));
  expect(historico.getByText(/Saldo do período: \+R\$\s*80,15/)).toBeInTheDocument();
  expect(historico.getAllByRole("button", { name: "Consultar prejuízo: GAME" })).toHaveLength(1);
  fireEvent.click(historico.getByRole("button", { name: "Consultar prejuízo: GAME" }));
  const detalhes = within(screen.getByRole("dialog", { name: "Detalhes do lançamento" }));
  expect(detalhes.getByText("Resultado do último dia")).toBeInTheDocument();
  fireEvent.click(detalhes.getByRole("button", { name: "Editar lançamento" }));
  const editar = within(screen.getByRole("dialog", { name: "Editar lançamento" }));
  expect(editar.getByLabelText("Valor (R$)")).toHaveValue("40.10");
  expect(editar.getByLabelText("Movimento")).toHaveValue("prejuizo");
});

it("registra montante de referência opcional sem somá-lo ao valor da receita", async () => {
  render(<BlogueirosBonus />);
  fireEvent.click(screen.getByRole("button", { name: "Adicionar receita" }));
  const form = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
  fireEvent.click(form.getByRole("button", { name: "Valor manual / Bônus" }));
  expect(form.queryByLabelText(/Montante de referência/)).not.toBeInTheDocument();
  fireEvent.change(form.getByLabelText("Tipo de lançamento"), { target: { value: "montante" } });
  fireEvent.change(form.getByLabelText("Montante de referência (R$, opcional)"), { target: { value: "2000,50" } });
  fireEvent.change(form.getByLabelText("Valor (R$)"), { target: { value: "75" } });
  fireEvent.click(form.getByRole("button", { name: "Adicionar receita" }));
  await waitFor(() => expect(dados.criarReceita).toHaveBeenCalledWith(expect.objectContaining({
    tipoReceita: "montante", montanteAlvo: "2000.50", valor: "75", quantidadeDeps: null,
  })));
});

it("calcula o lucro de Blogueiros ao digitar e envia apenas a composição para gravar", async () => {
  render(<BlogueirosBonus />);
  fireEvent.click(screen.getByRole("button", { name: "Adicionar receita" }));
  const form = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
  expect(form.getByRole("button", { name: "Calcular operação" })).toHaveAttribute("aria-pressed", "true");
  expect(form.queryByLabelText("Valor (R$)")).not.toBeInTheDocument();
  fireEvent.change(form.getByLabelText("Depositei (R$)"), { target: { value: "500" } });
  fireEvent.change(form.getByLabelText("Saquei (R$)"), { target: { value: "464" } });
  expect(form.getByRole("status")).toHaveTextContent(/Prejuízo líquido.*-R\$\s*36,00/);
  fireEvent.change(form.getByLabelText("Recebi do blogueiro (R$)"), { target: { value: "100,00" } });
  expect(form.getByRole("status")).toHaveTextContent(/Lucro líquido.*\+R\$\s*64,00/);
  fireEvent.click(form.getByRole("button", { name: "Adicionar receita" }));
  await waitFor(() => expect(dados.criarReceita).toHaveBeenCalledTimes(1));
  const [envio] = dados.criarReceita.mock.calls[0];
  expect(envio).toMatchObject({ origem: "blogueiros", data: diaEmBrasilia(), composicao: { deposito: "500", saque: "464", pagamento: "100.00" } });
  expect(envio).not.toHaveProperty("valor");
});

it("mostra a composição no Faturamento e permite editar a operação na mesma data", async () => {
  const data = somarDias(diaEmBrasilia(), -1);
  dados.receitas = [{ id: "calculada", data, valor: "64.00", origem: "blogueiros", descricao: "", jogos: "",
    casaNome: "CASA TESTE", casaId: null, composicao: { deposito: "500.00", saque: "464.00", pagamento: "100.00" } }];
  render(<Faturamento />);
  fireEvent.click(screen.getByRole("button", { name: "Histórico" }));
  // Ontem pode pertencer ao mês anterior.
  fireEvent.click(screen.getByRole("button", { name: "Ontem" }));
  fireEvent.click(screen.getByRole("button", { name: "Consultar receita: CASA TESTE" }));
  const detalhes = within(screen.getByRole("dialog", { name: "Detalhes do lançamento" }));
  expect(detalhes.getByText("Depositado")).toBeInTheDocument();
  expect(detalhes.getByText("Sacado")).toBeInTheDocument();
  expect(detalhes.getByText("Pagamento do blogueiro")).toBeInTheDocument();
  fireEvent.click(detalhes.getByRole("button", { name: "Editar lançamento" }));
  const form = within(screen.getByRole("dialog", { name: "Editar lançamento" }));
  expect(form.getByLabelText("Depositei (R$)")).toHaveValue("500.00");
  fireEvent.change(form.getByLabelText("Recebi do blogueiro (R$)"), { target: { value: "36" } });
  expect(form.getByRole("status")).toHaveTextContent(/Resultado líquido.*R\$\s*0,00/);
  fireEvent.click(form.getByRole("button", { name: "Salvar alterações" }));
  await waitFor(() => expect(dados.editarReceita).toHaveBeenCalledWith(expect.objectContaining({
    id: "calculada", data, composicao: { deposito: "500.00", saque: "464.00", pagamento: "36" },
  })));
  expect(dados.criarReceita).not.toHaveBeenCalled();
});

it("combina atalhos e datas personalizadas com os filtros do histórico de Blogueiros", () => {
  vi.setSystemTime(new Date("2026-12-01T15:00:00Z"));
  try {
    const base = { descricao: "", jogos: "", casaId: null, origem: "blogueiros" as const };
    dados.receitas = [
      { ...base, id: "hoje", data: "2026-12-01", casaNome: "Casa de hoje", valor: "30.00", tipoReceita: "montante" },
      { ...base, id: "antiga", data: "2026-11-24", casaNome: "Casa anterior", valor: "9.00" },
      { ...base, id: "ontem", data: "2026-11-30", casaNome: "Casa de ontem", valor: "-8.00", tipoReceita: "dep" },
      { ...base, id: "semana", data: "2026-11-25", casaNome: "Casa da semana", valor: "5.00", tipoReceita: "montante" },
    ];
    render(<BlogueirosBonus />);
    const historico = within(screen.getByRole("region", { name: "Diário de receitas e prejuízos" }));
    const totais = within(screen.getByRole("region", { name: "Totais do período" }));
    const casa = (nome: string) => historico.queryByRole("button", { name: "Consultar lançamento: " + nome });
    fireEvent.click(historico.getByRole("button", { name: "Hoje" }));
    expect(casa("Casa de hoje")).toBeInTheDocument();
    expect(casa("Casa de ontem")).not.toBeInTheDocument();
    fireEvent.click(historico.getByRole("button", { name: "Ontem" }));
    expect(casa("Casa de hoje")).not.toBeInTheDocument();
    expect(casa("Casa de ontem")).toBeInTheDocument();
    expect(historico.getByRole("heading", { name: "30/11/2026" })).toBeInTheDocument();
    fireEvent.click(historico.getByRole("button", { name: "Últimos 7 dias" }));
    expect(casa("Casa da semana")).toBeInTheDocument();
    expect(casa("Casa anterior")).not.toBeInTheDocument();
    fireEvent.click(historico.getByRole("button", { name: "Mês atual" }));
    expect(casa("Casa de hoje")).toBeInTheDocument();
    expect(casa("Casa de ontem")).not.toBeInTheDocument();
    fireEvent.click(historico.getByRole("button", { name: "Escolher data" }));
    fireEvent.change(historico.getByLabelText("Data escolhida"), { target: { value: "2026-11-24" } });
    fireEvent.click(historico.getByRole("button", { name: "Aplicar data" }));
    expect(casa("Casa anterior")).toBeInTheDocument();
    expect(casa("Casa da semana")).not.toBeInTheDocument();
    fireEvent.click(historico.getByRole("button", { name: "Escolher período" }));
    fireEvent.change(historico.getByLabelText("Data inicial"), { target: { value: "2026-11-30" } });
    fireEvent.change(historico.getByLabelText("Data final"), { target: { value: "2026-11-25" } });
    fireEvent.click(historico.getByRole("button", { name: "Aplicar período" }));
    expect(historico.getByRole("alert")).toHaveTextContent("A data final não pode ser anterior à inicial.");
    expect(casa("Casa anterior")).toBeInTheDocument();
    fireEvent.change(historico.getByLabelText("Data inicial"), { target: { value: "2026-11-25" } });
    fireEvent.change(historico.getByLabelText("Data final"), { target: { value: "2026-11-30" } });
    fireEvent.click(historico.getByRole("button", { name: "Aplicar período" }));
    expect(casa("Casa de ontem")).toBeInTheDocument();
    expect(casa("Casa da semana")).toBeInTheDocument();
    expect(casa("Casa de hoje")).not.toBeInTheDocument();
    expect(totais.getByText("25/11/2026 a 30/11/2026")).toBeInTheDocument();
    expect(totais.getByText(/-R\$\s*3,00/)).toBeInTheDocument();
    fireEvent.change(historico.getByRole("combobox", { name: "Tipo" }), { target: { value: "dep" } });
    expect(casa("Casa de ontem")).toBeInTheDocument();
    expect(casa("Casa da semana")).not.toBeInTheDocument();
    expect(totais.getByText(/-R\$\s*3,00/)).toBeInTheDocument();
    fireEvent.click(historico.getByRole("button", { name: "Limpar filtros" }));
    expect(casa("Casa de hoje")).toBeInTheDocument();
    expect(casa("Casa anterior")).toBeInTheDocument();
  } finally { vi.useRealTimers(); }
});

it("comemora uma nova receita confirmada no diário sem comemorar prejuízo ou falha", async () => {
  const evento = vi.fn();
  window.addEventListener("cpa-celebrar", evento);
  try {
    dados.criarReceita.mockRejectedValueOnce(new Error("Servidor indisponível"));
    render(<BlogueirosBonus />);
    fireEvent.click(screen.getByRole("button", { name: "Ontem" }));
    fireEvent.click(screen.getByRole("button", { name: "Adicionar receita" }));
    const receita = within(screen.getByRole("dialog", { name: "Adicionar receita" }));
    fireEvent.click(receita.getByRole("button", { name: "Valor manual / Bônus" }));
    fireEvent.change(receita.getByLabelText("Valor (R$)"), { target: { value: "75,00" } });
    fireEvent.click(receita.getByRole("button", { name: "Adicionar receita" }));
    expect(await receita.findByRole("alert")).toHaveTextContent("Servidor indisponível");
    expect(evento).not.toHaveBeenCalled();
    fireEvent.click(receita.getByRole("button", { name: "Adicionar receita" }));
    await waitFor(() => expect(evento).toHaveBeenCalledTimes(1));
    expect(evento.mock.calls[0][0].detail).toEqual({ valor: 75, mensagem: "Receita adicionada!" });
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByRole("button", { name: "Ontem" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.click(screen.getByRole("button", { name: "Registrar prejuízo" }));
    const perda = within(screen.getByRole("dialog", { name: "Registrar prejuízo" }));
    fireEvent.change(perda.getByLabelText("Valor (R$)"), { target: { value: "30" } });
    fireEvent.click(perda.getByRole("button", { name: "Registrar prejuízo" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(evento).toHaveBeenCalledTimes(1);
  } finally { window.removeEventListener("cpa-celebrar", evento); }
});

it("reinicia a meta diária na virada de Brasília com o painel aberto, sem mudar o alvo", () => {
  vi.setSystemTime(new Date("2026-12-04T02:59:59Z"));
  try {
    dados.meta = { tipo: "hoje", data: "2026-11-29", valorCentavos: 30000 };
    dados.finalizadoEm = "2026-12-04T02:00:00Z";
    render(<Faturamento />);
    const meta = within(screen.getByRole("region", { name: "Meta de faturamento" }));
    expect(meta.getByText(/R\$\s*265,00/)).toBeInTheDocument();
    vi.setSystemTime(new Date("2026-12-04T03:00:00Z"));
    fireEvent(window, new Event("focus"));
    expect(meta.getByText(/04\/12\/2026/)).toBeInTheDocument();
    expect(meta.queryByText(/R\$\s*265,00/)).not.toBeInTheDocument();
    expect(meta.getAllByText(/R\$\s*300,00/)).toHaveLength(2);
  } finally { vi.useRealTimers(); }
});

it("reconcilia hoje e ontem incluindo bonus, prejuizos confirmados e despesas no fuso de Brasilia", () => {
  vi.setSystemTime(new Date("2026-12-06T03:00:00Z"));
  try {
    dados.movimentacaoDiaria = true;
    dados.finalizadoEm = "2026-12-06T02:59:59Z";
    dados.meta = { tipo: "hoje", data: "2026-12-05", valorCentavos: 10000 };
    const base = { casaNome: "", casaId: null, jogos: "" };
    dados.receitas = [
      { ...base, id: "ontem", data: "2026-12-05", valor: "100.00", origem: "blogueiros", descricao: "Bônus do dia 5" },
      { ...base, id: "hoje", data: "2026-12-06", valor: "70.00", origem: "blogueiros", descricao: "Bônus do dia 6" },
      { ...base, id: "prejuizo", data: "2026-12-06", valor: "-8.00", origem: "blogueiros", descricao: "Perda do dia 6" },
      { ...base, id: "manual", data: "2026-12-06", valor: "10.00", origem: "manual", descricao: "Outra receita" },
      { ...base, id: "futuro", data: "2026-12-07", valor: "500.00", origem: "manual", descricao: "Lançamento futuro" },
    ];
    const painel = render(<Dashboard />);
    const dashboard = within(screen.getByRole("region", { name: "Lucro confirmado por dia" }));
    expect(dashboard.getByText("06/12")).toBeInTheDocument();
    expect(dashboard.getByText(/^R\$\s*42,00$/)).toBeInTheDocument();
    expect(dashboard.getByText(/^R\$\s*135,00$/)).toBeInTheDocument();
    painel.unmount();

    render(<Faturamento />);
    const hoje = within(screen.getByRole("region", { name: "Fechamento de hoje" }));
    const ontem = within(screen.getByRole("region", { name: "Fechamento de ontem" }));
    expect(hoje.getByText("06/12/2026")).toBeInTheDocument();
    expect(ontem.getByText("05/12/2026")).toBeInTheDocument();
    expect(hoje.getByText(/^-R\$\s*60,00$/)).toBeInTheDocument();
    expect(hoje.getByText(/^-R\$\s*8,00$/)).toBeInTheDocument();
    expect(hoje.getByText(/^R\$\s*42,00$/)).toBeInTheDocument();
    expect(hoje.getByText(/^R\$\s*37,00$/)).toBeInTheDocument();
    expect(hoje.getByText(/Faltam R\$\s*63,00 para a meta/)).toBeInTheDocument();
    expect(ontem.getAllByText(/^R\$\s*135,00$/)).toHaveLength(2);
    const meta = within(screen.getByRole("region", { name: "Meta de faturamento" }));
    expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "37");
    fireEvent.click(screen.getByRole("button", { name: "Ontem", exact: true }));
    expect(screen.getByText("Lucro de Ontem")).toBeInTheDocument();
    expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "37");

    fireEvent.click(screen.getByRole("button", { name: "Histórico", exact: true }));
    fireEvent.click(screen.getByRole("button", { name: "Ontem", exact: true }));
    expect(screen.getByRole("button", { name: "Consultar receita: Bônus do dia 5" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Consultar receita: Bônus do dia 6" })).not.toBeInTheDocument();
    expect(screen.getAllByText("05/12/2026").length).toBeGreaterThanOrEqual(2);
  } finally { vi.useRealTimers(); }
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

it("deduz perdas e despesas do saldo da meta e não celebra se o saldo cair antes da resposta", async () => {
  const evento = vi.fn();
  window.addEventListener("cpa-celebrar", evento);
  try {
    const hoje = diaEmBrasilia();
    dados.meta = { tipo: "hoje", data: hoje, valorCentavos: 100000 };
    dados.finalizadoEm = somarDias(hoje, -1);
    const base = { data: hoje, casaNome: "", casaId: null, jogos: "", descricao: "Teste", origem: "blogueiros" as const };
    const ganho = { ...base, id: "receita", valor: "1000.00" };
    const perda = { ...base, id: "perda", valor: "-500.00" };
    dados.receitas = [ganho, perda];
    const tela = render(<Faturamento />);
    const meta = within(screen.getByRole("region", { name: "Meta de faturamento" }));
    expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    expect(dados.avisar).not.toHaveBeenCalled();
    dados.receitas = [ganho];
    dados.despesas = [{ data: hoje, valor: "500.00" }];
    tela.rerender(<Faturamento />);
    expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    expect(dados.avisar).not.toHaveBeenCalled();
    dados.despesas = [];
    dados.carregandoDespesas = true;
    tela.rerender(<Faturamento />);
    expect(screen.getAllByText("Conferindo dados…").length).toBeGreaterThan(0);
    expect(meta.queryByRole("progressbar")).not.toBeInTheDocument();
    expect(dados.avisar).not.toHaveBeenCalled();
    let confirmar!: (retorno: { exibir: boolean }) => void;
    dados.avisar.mockReturnValueOnce(new Promise(resolve => { confirmar = resolve; }));
    dados.carregandoDespesas = false;
    tela.rerender(<Faturamento />);
    expect(dados.avisar).toHaveBeenCalledTimes(1);
    dados.receitas = [ganho, perda];
    tela.rerender(<Faturamento />);
    await act(async () => { confirmar({ exibir: true }); });
    expect(meta.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "50");
    expect(evento).not.toHaveBeenCalled();
  } finally { window.removeEventListener("cpa-celebrar", evento); }
});

it("mantém visão geral e histórico sem a aba Evolução nem a biblioteca de gráficos", async () => {
  render(<Faturamento />);
  expect(screen.getByRole("button", { name: "Visão Geral" })).toBeInTheDocument();
  expect(graficos.importar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Histórico" }));
  expect(graficos.importar).not.toHaveBeenCalled();
  expect(screen.queryByRole("button", { name: "Evolução" })).not.toBeInTheDocument();
});

it("mantém a meta diária no dia atual independentemente do filtro e mostra alertas reais", () => {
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
  expect(performance.getByText("A meta diária ainda não foi atingida.")).toBeInTheDocument();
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

it("ordena o extrato pela hora de Brasília, sem deslocar despesas retroativas nem inventar horários", () => {
  const data = "2026-03-16";
  const despesas = [
    { id: "1", data, descricao: "Primeira:::A", valor: "10", criadoEm: "2026-03-16T12:25:00Z" },
    { id: "2", data, descricao: "Recente:::B", valor: "20", criadoEm: new Date("2026-03-17T01:30:00Z") },
    { id: "3", data: "2026-03-15", descricao: "Retroativa:::C", valor: "5", criadoEm: "2026-03-19T20:00:00Z" },
  ];
  render(<ExtratoAberto titulo="Extrato" inicio="2026-03-01" fim={data}
    totais={{ ganhosOperacoes:0, perdasOperacoes:0, outrasReceitas:0, bonus:0, perdasBlogueiros:0, despesas:3500, lucro:0, liquido:-3500 }}
    relatorios={[]} casas={new Map()} receitas={[]} despesas={despesas} abrirReceita={vi.fn()} aviso="" />);
  const lista = within(screen.getByRole("region", {name:"Extrato de faturamento"})).getAllByRole("button");
  expect(lista[0]).toHaveTextContent(/22:30.*Recente/);
  expect(lista[1]).toHaveTextContent(/09:25.*Primeira/);
  expect(lista[2]).toHaveTextContent(/15\/03.*Retroativa/);
  expect(lista[2]).not.toHaveTextContent(/\d\d:\d\d/);
});
