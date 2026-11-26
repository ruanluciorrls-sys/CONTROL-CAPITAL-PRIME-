import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Operadores from "../Operadores";

const dados = vi.hoisted(() => {
  const agora = new Date("2026-11-26T15:00:00Z");
  return {
    meta: { id: "m", operadorId: 2, nome: "CPA teste", plataforma: "Rede teste", prazo: "2026-12-01",
      alvo: 100000, quantidade: 10, salario: 25000, status: "andamento", linhas: [],
      depositado: 0, depositos: 0, receita: 0, resultado: 0, revisao: 3, atualizadaEm: agora,
    },
    salvar: vi.fn(),
  };
});

vi.mock("@/lib/trpc", () => ({
  trpc: { operadores: {
    minhasMetas: { useQuery: () => ({ data: { metas: [dados.meta] } }) },
    minhaMeta: { useQuery: () => ({ data: dados.meta }) },
  } },
}));
vi.mock("@/contexts/AppContext", () => ({
  useAcoesEquipeOperadores: () => ({
    iniciar: { isPending: false },
    salvar: { mutateAsync: dados.salvar, isPending: false },
  }),
}));
vi.mock("@/components/RelatorioSpreadsheet", () => ({
  default: ({ onAddRow }: { onAddRow: (linha: object) => void }) => <button onClick={() =>
    onAddRow({ numero: 1, deposito: 20, redeposito: 5, saque: 40, bau: 2, resultado: 0 })
  }>Adicionar ciclo fictício</button>,
}));

beforeEach(() => {
  dados.meta.status = "andamento";
  vi.resetAllMocks();
  dados.salvar.mockImplementation(async entrada => ({ ...dados.meta, ...entrada, revisao: entrada.revisao + 1 }));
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

it("mostra o relatorio finalizado e o salario combinado sem acoes de pagamento", () => {
  dados.meta.status = "finalizada";
  render(<Operadores gestor={false} />);
  fireEvent.click(screen.getByRole("button", { name: "Ver relatório finalizado" }));
  expect(screen.getByRole("heading", { name: "CPA teste · Finalizada" })).toBeInTheDocument();
  expect(screen.getByText(/salário combinado: R\$\s*250,00/i)).toBeInTheDocument();
  expect(screen.queryByText(/chave pix|solicitar pagamento|marcar como pago/i)).not.toBeInTheDocument();
  expect(screen.queryByRole("button", { name: "Salvar alterações" })).not.toBeInTheDocument();
});
