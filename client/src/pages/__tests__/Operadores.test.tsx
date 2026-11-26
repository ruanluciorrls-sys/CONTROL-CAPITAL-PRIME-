import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Operadores from "../Operadores";

const dados = vi.hoisted(() => {
  const agora = new Date("2026-11-26T15:00:00Z");
  return {
    meta: { id: "m", operadorId: 2, nome: "CPA teste", plataforma: "Rede teste", prazo: "2026-12-01",
      alvo: 100000, quantidade: 10, salario: 25000, status: "andamento", linhas: [],
      depositado: 0, depositos: 0, receita: 0, resultado: 0, revisao: 3, atualizadaEm: agora,
      solicitadaEm: null as Date | null, pagaEm: null },
    salvar: vi.fn(), solicitar: vi.fn(), salvarPix: vi.fn(), reset: vi.fn(),
  };
});

vi.mock("@/lib/trpc", () => ({
  trpc: { operadores: {
    minhasMetas: { useQuery: () => ({ data: { temPix: true, metas: [dados.meta] } }) },
    minhaMeta: { useQuery: () => ({ data: dados.meta }) },
  } },
}));
vi.mock("@/contexts/AppContext", () => ({
  useAcoesEquipeOperadores: () => ({
    iniciar: { isPending: false },
    salvar: { mutateAsync: dados.salvar, isPending: false },
    solicitar: { mutateAsync: dados.solicitar, isPending: false },
    salvarPix: { mutateAsync: dados.salvarPix, reset: dados.reset, isPending: false },
  }),
}));
vi.mock("@/components/RelatorioSpreadsheet", () => ({
  default: ({ onAddRow }: { onAddRow: (linha: object) => void }) => <button onClick={() =>
    onAddRow({ numero: 1, deposito: 20, redeposito: 5, saque: 40, bau: 2, resultado: 0 })
  }>Adicionar ciclo fictício</button>,
}));

beforeEach(() => {
  dados.meta.status = "andamento";
  dados.meta.solicitadaEm = null;
  vi.resetAllMocks();
  dados.salvar.mockImplementation(async entrada => ({ ...dados.meta, ...entrada, revisao: entrada.revisao + 1 }));
  dados.solicitar.mockResolvedValue({});
  dados.salvarPix.mockResolvedValue(undefined);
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

it("cadastra a chave sem exibir o valor salvo e pede confirmacao para solicitar", async () => {
  dados.meta.status = "finalizada";
  render(<Operadores gestor={false} />);
  const entrada = screen.getByLabelText("Nova chave Pix");
  fireEvent.change(entrada, { target: { value: "pay@example.test" } });
  fireEvent.click(screen.getByRole("button", { name: "Salvar chave" }));
  await waitFor(() => expect(dados.salvarPix).toHaveBeenCalledWith({ pix: "pay@example.test" }));
  await waitFor(() => expect(entrada).toHaveValue(""));
  fireEvent.click(screen.getByRole("button", { name: "Ver relatório e pagamento" }));
  fireEvent.click(screen.getByRole("button", { name: "Solicitar pagamento" }));
  expect(dados.solicitar).not.toHaveBeenCalled();
  fireEvent.click(screen.getAllByRole("button", { name: "Solicitar pagamento" }).at(-1)!);
  await waitFor(() => expect(dados.solicitar).toHaveBeenCalledWith({ id: "m" }));
});
