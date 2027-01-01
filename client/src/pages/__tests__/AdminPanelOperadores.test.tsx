import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import AdminPanel from "../AdminPanel";

const dados = vi.hoisted(() => ({ visivel: true, salvar: vi.fn() }));

vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 1, role: "admin", isPrimaryAdmin: true, operadoresVisiveis: dados.visivel } }),
}));
vi.mock("@/contexts/AppContext", () => ({
  useVisibilidadeOperadores: () => ({ mutateAsync: dados.salvar, isPending: false }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: { useUtils: () => ({ afiliados:{admin:{invalidate:vi.fn()}} }), admin: { users: {
    list: { useQuery: () => ({ data: [] }) },
    toggleActive: { useMutation: () => ({}) },
  } } },
}));

beforeEach(() => {
  dados.visivel = true;
  dados.salvar.mockReset().mockImplementation(async ({ visivel }) => { dados.visivel = visivel; });
});

it("permite ocultar e reativar Operadores pelo Painel Admin", async () => {
  const tela = render(<AdminPanel />);
  const alternar = screen.getByRole("checkbox", { name: "Mostrar Operadores" });
  expect(alternar).toBeChecked();
  fireEvent.click(alternar);
  await waitFor(() => expect(dados.salvar).toHaveBeenCalledWith({ visivel: false }));
  tela.rerender(<AdminPanel />);
  expect(alternar).not.toBeChecked();
  fireEvent.click(alternar);
  await waitFor(() => expect(dados.salvar).toHaveBeenCalledWith({ visivel: true }));
});
