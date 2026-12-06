import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Operadores from "../Operadores";
import { calcularPrazo } from "@/lib/prazo";
import { diaBrasil } from "@/components/FiltrosMetasOperador";
import type { LinhaOperador, RascunhoOperador } from "@shared/operadores";

const dados = vi.hoisted(() => {
  const agora = new Date("2026-11-26T15:00:00Z");
  return {
    meta: { id: "m", operadorId: 2, nome: "CPA teste", plataforma: "Rede teste", prazo: "2026-12-01",
      alvo: 100000, quantidade: 10, salario: 25000, status: "andamento", linhas: [] as LinhaOperador[],
      previa: null as RascunhoOperador | null,
      depositado: 0, depositos: 0, receita: 0, resultado: 0, revisao: 3, atualizadaEm: agora,
      pedidoEdicaoEm: null as Date | null, motivoEdicao: null as string | null,
      lixeiraEm: null as Date | null, acordo: null,
    },
    extras: [] as { id: string; nome: string; plataforma: string; operadorId: number; status: string; resultado: number }[],
    biaAtiva: true,
    salvar: vi.fn(), previa: vi.fn(), acompanharQuery: vi.fn(), pedir: vi.fn(), liberar: vi.fn(), enviar: vi.fn(), lixeira: vi.fn(), editar: vi.fn(),
  };
});

vi.mock("@/lib/trpc", () => ({
  trpc: {
    operadores: {
      minhasMetas: { useQuery: () => ({ data: {
        metas: [...(dados.meta.lixeiraEm ? [] : [dados.meta]), ...dados.extras.filter(meta => meta.operadorId === 2).map(meta => ({ ...dados.meta, ...meta }))],
      } }) },
      minhaMeta: { useQuery: () => ({ data: dados.meta }) },
      acompanhar: { useQuery: (input: unknown, opcoes: unknown) => {
        dados.acompanharQuery(input, opcoes);
        return { data: dados.meta, dataUpdatedAt: Date.now() };
      } },
      equipe: { useQuery: () => ({ data: {
        metas: [dados.meta, ...dados.extras.map(meta => ({ ...dados.meta, ...meta }))],
        pessoas: [
          { id: 2, nome: "Ana", email: "ana@example.test", ativo: true },
          { id: 3, nome: "Bia", email: "bia@example.test", ativo: dados.biaAtiva },
        ],
      } }) },
    },
    plataformas: { list: { useQuery: () => ({ data: [{ id: "rede", nome: "MANGA", dia: "TERÇA-FEIRA", diasPrazo: 3 }] }) } },
  },
}));
vi.mock("@/contexts/AppContext", () => ({
  useAcoesEquipeOperadores: () => ({
    iniciar: { isPending: false },
    salvar: { mutateAsync: dados.salvar, isPending: false },
    atualizarPrevia: { mutateAsync: dados.previa, isPending: false },
    pedirEdicao: { mutateAsync: dados.pedir, isPending: false },
    liberarEdicao: { mutateAsync: dados.liberar, isPending: false },
    alterarLixeira: { mutateAsync: dados.lixeira, isPending: false },
    editarAcompanhamento: { mutateAsync: dados.editar, isPending: false },
    enviar: { mutateAsync: dados.enviar, isPending: false },
    cadastrar: { isPending: false },
    desativar: { isPending: false },
  }),
}));
vi.mock("@/components/RelatorioSpreadsheet", () => ({
  default: ({ onAddRow, onRascunhoPendente, onPreviaOperador }: {
    onAddRow: (linha: object) => void;
    onRascunhoPendente: (valor: boolean) => void;
    onPreviaOperador: (valor: RascunhoOperador) => void;
  }) => <>
    <button onClick={() => onAddRow({ numero: 1, deposito: 20, redeposito: 5, saque: 40, bau: 2, resultado: 0 })}>Adicionar ciclo fictício</button>
    <button onClick={() => {
      onRascunhoPendente(true);
      onPreviaOperador({ edicao: null, nova: { deposito: 0, redeposito: 0, saque: 0, bau: 15.25 }, receita: null });
    }}>Digitar baú na próxima linha</button>
  </>,
}));

beforeEach(() => {
  dados.meta.status = "andamento";
  dados.meta.resultado = 0;
  dados.meta.linhas = [];
  dados.meta.previa = null;
  dados.meta.lixeiraEm = null;
  dados.meta.revisao = 3;
  dados.meta.prazo = "2026-12-01";
  dados.biaAtiva = true;
  dados.extras = [];
  dados.meta.pedidoEdicaoEm = null;
  dados.meta.motivoEdicao = null;
  vi.resetAllMocks();
  dados.salvar.mockImplementation(async entrada => ({ ...dados.meta, ...entrada, revisao: entrada.revisao + 1 }));
  dados.previa.mockResolvedValue({ atualizado: true });
  dados.enviar.mockResolvedValue({ id: "m" });
  dados.pedir.mockResolvedValue(dados.meta);
  dados.liberar.mockResolvedValue(dados.meta);
  dados.lixeira.mockImplementation(async ({ naLixeira }) => {
    dados.meta.lixeiraEm = naLixeira ? new Date() : null;
    dados.meta.revisao++;
    return dados.meta;
  });
  dados.editar.mockResolvedValue(dados.meta);
});

it("salva ciclos automaticamente e exige a confirmacao do bau para finalizar", async () => {
  render(<Operadores gestor={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Abrir planilha" }));
  const editor = within(screen.getByRole("region", { name: "Planilha do operador" }));
  expect(editor.getByRole("button", { name: "Finalizar relatório" })).toBeDisabled();
  fireEvent.click(editor.getByRole("button", { name: "Adicionar ciclo fictício" }));
  await waitFor(() => expect(dados.salvar).toHaveBeenCalledTimes(1), { timeout: 2500 });
  expect(dados.salvar.mock.calls[0][0]).toMatchObject({ id: "m", revisao: 3, receita: 0, linhas: [{ resultado: 17 }] });
  fireEvent.click(editor.getByRole("checkbox", { name: "Confirmei o baú" }));
  fireEvent.click(editor.getByRole("button", { name: "Finalizar relatório" }));
  expect(dados.salvar).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getAllByRole("button", { name: "Finalizar relatório" }).at(-1)!);
  await waitFor(() => expect(dados.salvar.mock.calls[1][0]).toMatchObject({ id: "m", revisao: 4, bauConfirmado: true }));
});

it("sincroniza o bau da linha confirmada mesmo enquanto o operador ja digita a proxima", async () => {
  render(<Operadores gestor={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Abrir planilha" }));
  fireEvent.click(screen.getByRole("button", { name: "Digitar baú na próxima linha" }));
  await waitFor(() => expect(dados.previa).toHaveBeenCalledWith({
    id: "m", revisao: 3, rascunho: { edicao: null, nova: { deposito: 0, redeposito: 0, saque: 0, bau: 15.25 }, receita: null },
  }));
  expect(dados.salvar).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Adicionar ciclo fictício" }));
  await waitFor(() => expect(dados.salvar).toHaveBeenCalledWith(expect.objectContaining({
    revisao: 3, linhas: [expect.objectContaining({ bau: 2, resultado: 17 })],
  })), { timeout: 2500 });
  await waitFor(() => expect(dados.previa).toHaveBeenLastCalledWith(expect.objectContaining({ revisao: 4 })));
  expect(screen.getByRole("button", { name: "Finalizar relatório" })).toBeDisabled();
});

it("mostra o bau em tempo de digitação sem somar a prévia e mantém o detalhe após a meta finalizar", () => {
  dados.meta.linhas = [{ numero: 1, deposito: 20, redeposito: 5, saque: 40, bau: 2, resultado: 17 }];
  dados.meta.previa = { edicao: null, nova: { deposito: 0, redeposito: 0, saque: 0, bau: 15.25 }, receita: null };
  const view = render(<Operadores gestor />);
  fireEvent.click(screen.getByRole("button", { name: /^Em andamento/ }));
  fireEvent.click(screen.getByRole("button", { name: "Acompanhar relatório" }));
  const detalhe = within(screen.getByRole("region", { name: "Relatório do operador" }));
  const previa = within(detalhe.getByRole("region", { name: "Prévia da digitação" }));
  expect(previa.getAllByText(/R\$\s*15,25/)).toHaveLength(2);
  const tabela = within(detalhe.getByRole("table", { name: "Lançamentos confirmados" }));
  expect(tabela.queryByText(/R\$\s*15,25/)).not.toBeInTheDocument();
  expect(within(tabela.getByRole("row", { name: /^Totais/ })).getByText(/R\$\s*2,00/)).toBeInTheDocument();
  expect(dados.acompanharQuery.mock.lastCall?.[1].refetchInterval({ state: { data: dados.meta } })).toBe(2000);
  dados.meta.status = "finalizada";
  dados.meta.previa = null;
  view.rerender(<Operadores gestor />);
  expect(screen.getByRole("region", { name: "Relatório do operador" })).toBeInTheDocument();
  expect(screen.queryByRole("region", { name: "Prévia da digitação" })).not.toBeInTheDocument();
});

it("mostra o relatorio finalizado e o salario combinado sem acoes de pagamento", () => {
  dados.meta.status = "finalizada";
  render(<Operadores gestor={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Ver relatório finalizado" }));
  expect(screen.getByRole("heading", { name: "CPA teste · Finalizada" })).toBeInTheDocument();
  expect(screen.getByText(/salário combinado: R\$\s*250,00/i)).toBeInTheDocument();
  expect(screen.queryByText(/chave pix|solicitar pagamento|marcar como pago/i)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Salvar alterações" })).not.toBeInTheDocument();
});

it("puxa o prazo do catálogo na seleção e permite ajustar a data antes de enviar", async () => {
  render(<Operadores gestor />);
  fireEvent.change(screen.getByLabelText("Operador"), { target: { value: "2" } });
  expect(screen.getByText(/vai receber esta meta/)).toHaveTextContent("Somente Ana vai receber esta meta.");
  fireEvent.change(screen.getByLabelText("Tipo"), { target: { value: "recarga" } });
  fireEvent.change(screen.getByLabelText("Nome da casa"), { target: { value: "Casa Manga" } });
  fireEvent.click(screen.getByRole("button", { name: /selecionar rede/i }));
  fireEvent.click(screen.getByRole("button", { name: /MANGA/ }));
  const prazo = screen.getByLabelText("Prazo");
  expect(prazo).toHaveValue(calcularPrazo("TERÇA-FEIRA", 3));
  fireEvent.change(prazo, { target: { value: "2026-12-03" } });
  fireEvent.change(screen.getByLabelText("Salário combinado (R$)"), { target: { value: "250" } });
  fireEvent.change(screen.getByLabelText("Montante a atingir (R$)"), { target: { value: "1500" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar meta" }));
  await waitFor(() => expect(dados.enviar).toHaveBeenCalledWith(expect.objectContaining({
    operadorId: 2, nome: "Casa Manga", plataforma: "MANGA", prazo: "2026-12-03", quantidade: null, salario: 25000, alvo: 150000,
  })));
});

it("solicita edição sem abrir a planilha e mostra o pedido para o gestor liberar", async () => {
  dados.meta.status = "finalizada";
  const operador = render(<Operadores gestor={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Ver relatório finalizado" }));
  fireEvent.change(screen.getByLabelText("Motivo da edição (opcional)"), { target: { value: "Corrigir saque" } });
  fireEvent.click(screen.getByRole("button", { name: "Solicitar edição" }));
  await waitFor(() => expect(dados.pedir).toHaveBeenCalledWith({ id: "m", motivo: "Corrigir saque" }));
  expect(screen.queryByRole("region", { name: "Planilha do operador" })).not.toBeInTheDocument();
  operador.unmount();

  dados.meta.pedidoEdicaoEm = new Date();
  dados.meta.motivoEdicao = "Corrigir saque";
  render(<Operadores gestor />);
  fireEvent.click(screen.getByRole("button", { name: "Acompanhar relatório" }));
  expect(screen.getByText("Corrigir saque")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Liberar edição" }));
  expect(dados.liberar).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole("button", { name: "Liberar edição" }).at(-1)!);
  await waitFor(() => expect(dados.liberar).toHaveBeenCalledWith({ id: "m" }));
});

function prepararResultados() {
  dados.meta.resultado = 90000;
  dados.extras = [
    { id: "f1", nome: "Meta São Paulo", plataforma: "MANGÁ", operadorId: 2, status: "finalizada", resultado: 15000 },
    { id: "f2", nome: "Meta Centro", plataforma: "Centro", operadorId: 2, status: "finalizada", resultado: -2500 },
    { id: "p1", nome: "Operação futura", plataforma: "Rede", operadorId: 2, status: "enviada", resultado: 0 },
    { id: "f3", nome: "Meta da Bia", plataforma: "Manga", operadorId: 3, status: "finalizada", resultado: 5000 },
  ];
}

it("filtra as metas recebidas por situação e busca sem mudar seu resultado confirmado", () => {
  prepararResultados();
  render(<Operadores gestor={false} />);
  const resultado = within(screen.getByRole("region", { name: "Meu resultado" }));
  expect(resultado.getByText(/R\$\s*125,00/)).toBeInTheDocument();
  const lista = within(screen.getByRole("region", { name: "Lista de metas recebidas" }));
  expect(lista.queryByText("Meta da Bia")).not.toBeInTheDocument();
  fireEvent.click(lista.getByRole("button", { name: "Finalizadas 2" }));
  expect(lista.queryByText("CPA teste")).not.toBeInTheDocument();
  expect(lista.queryByText("Operação futura")).not.toBeInTheDocument();
  expect(lista.getByText("Meta Centro")).toBeInTheDocument();
  fireEvent.change(lista.getByRole("searchbox", { name: "Buscar por casa ou plataforma" }), { target: { value: "manga" } });
  expect(lista.getByText("Meta São Paulo")).toBeInTheDocument();
  expect(lista.queryByText("Meta Centro")).not.toBeInTheDocument();
  expect(resultado.getByText(/R\$\s*125,00/)).toBeInTheDocument();
});

it("mostra o resultado da equipe e dos operadores e abre o filtro no operador selecionado", () => {
  prepararResultados();
  render(<Operadores gestor />);
  const equipe = within(screen.getByRole("region", { name: "Resultado da equipe" }));
  expect(equipe.getByText(/R\$\s*175,00/)).toBeInTheDocument();
  const porOperador = within(screen.getByRole("region", { name: "Resultados por operador" }));
  expect(within(porOperador.getByRole("button", { name: "Ver metas de Ana" })).getByText(/R\$\s*125,00/)).toBeInTheDocument();
  const bia = porOperador.getByRole("button", { name: "Ver metas de Bia" });
  expect(within(bia).getByText(/R\$\s*50,00/)).toBeInTheDocument();
  fireEvent.click(bia);
  expect(screen.getByRole("combobox", { name: "Filtrar por operador" })).toHaveValue("3");
  expect(screen.getByRole("heading", { name: "Meta da Bia" })).toBeInTheDocument();
  expect(screen.queryByRole("heading", { name: "Meta São Paulo" })).not.toBeInTheDocument();
});

it("move para a lixeira com confirmação e permite restaurar sem mostrar a meta ao operador", async () => {
  const tela = render(<Operadores gestor />);
  fireEvent.click(screen.getByRole("button", { name: "Mover para a lixeira" }));
  fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
  expect(dados.lixeira).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: "Mover para a lixeira" }));
  fireEvent.click(screen.getAllByRole("button", { name: "Mover para a lixeira" }).at(-1)!);
  await waitFor(() => expect(dados.lixeira).toHaveBeenCalledWith({ id: "m", revisao: 3, naLixeira: true }));
  tela.rerender(<Operadores gestor />);
  fireEvent.click(screen.getByRole("button", { name: "Lixeira 1" }));
  expect(screen.getByText("Na lixeira · Em andamento")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Ver relatório" }));
  expect(screen.queryByRole("button", { name: "Editar meta e acordo" })).not.toBeInTheDocument();
  const operador = render(<Operadores gestor={false} />);
  expect(within(operador.container).queryByRole("button", { name: /Lixeira/ })).not.toBeInTheDocument();
  expect(within(operador.container).queryByText("CPA teste")).not.toBeInTheDocument();
  operador.unmount();
  fireEvent.click(within(tela.container).getByRole("button", { name: "Restaurar" }));
  await waitFor(() => expect(dados.lixeira).toHaveBeenLastCalledWith({ id: "m", revisao: 4, naLixeira: false }));
  tela.rerender(<Operadores gestor />);
  fireEvent.click(screen.getByRole("button", { name: "Em andamento 1" }));
  expect(screen.getByRole("heading", { name: "CPA teste" })).toBeInTheDocument();
});

it("mantém o rascunho aberto sem permitir gravação se a meta for arquivada", () => {
  const tela = render(<Operadores gestor={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Abrir planilha" }));
  fireEvent.click(screen.getByRole("button", { name: "Adicionar ciclo fictício" }));
  expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeEnabled();
  dados.meta.lixeiraEm = new Date();
  tela.rerender(<Operadores gestor={false} />);
  expect(screen.getByRole("alert")).toHaveTextContent("Esta meta saiu da sua lista.");
  expect(screen.getByRole("region", { name: "Planilha do operador" })).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeDisabled();
  expect(dados.salvar).not.toHaveBeenCalled();
});

it("edita prazo e calcula a participação sobre a sobra informada, separada do resultado", async () => {
  dados.meta.resultado = 32000;
  dados.meta.prazo = diaBrasil();
  render(<Operadores gestor />);
  fireEvent.click(screen.getByRole("button", { name: "Vence em breve 1" }));
  expect(screen.getByText("Sem acordo")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Acompanhar relatório" }));
  fireEvent.click(screen.getByRole("button", { name: "Editar meta e acordo" }));
  fireEvent.change(screen.getByLabelText("Editar nome da meta"), { target: { value: "CPA corrigido" } });
  fireEvent.change(screen.getByLabelText("Base da participação"), { target: { value: "sobra" } });
  fireEvent.change(screen.getByLabelText("Valor da sobra (R$)"), { target: { value: "200" } });
  expect(screen.getByText("Participação calculada:")).toHaveTextContent(/R\$\s*60,00/);
  expect(screen.getByText(/Resultado do operador/)).toHaveTextContent(/R\$\s*320,00/);
  fireEvent.click(screen.getByRole("button", { name: "Salvar acompanhamento" }));
  await waitFor(() => expect(dados.editar).toHaveBeenCalledWith({
    id: "m", revisao: 3, acordo: { base: "sobra", percentual: 3000, sobra: 20000 },
    meta: { nome: "CPA corrigido", prazo: diaBrasil(), link: "" },
  }));
});

it("não oferece operador desvinculado como destinatário e mantém o histórico sob demanda", () => {
  dados.biaAtiva = false;
  render(<Operadores gestor />);
  const destinatarios = within(screen.getByLabelText("Operador"));
  expect(destinatarios.queryByRole("option", { name: "Bia" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Ver metas de Bia" })).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Vincular novamente" })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Desvinculados (1)" }));
  expect(screen.getByRole("button", { name: "Vincular novamente" })).toBeInTheDocument();
});
