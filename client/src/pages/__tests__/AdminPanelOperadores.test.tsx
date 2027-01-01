import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import AdminPanel from "../AdminPanel";

const dados = vi.hoisted(() => ({ visivel: true, salvar: vi.fn(), criar: vi.fn() }));

vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({ user: { id: 1, role: "admin", isPrimaryAdmin: true, operadoresVisiveis: dados.visivel } }),
}));
vi.mock("@/contexts/AppContext", () => ({
  useVisibilidadeOperadores: () => ({ mutateAsync: dados.salvar, isPending: false }),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: { cakto: { oferta: { useQuery: () => ({data: {checkout:"https://pay.cakto.com.br/test?coupon=prime20"}}) } }, useUtils: () => ({ afiliados:{admin:{invalidate:vi.fn()}} }), admin: { users: {
    list: { useQuery: () => ({ data: [] }) },
    create: { useMutation: () => ({ mutate: dados.criar }) },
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

it("aplica 1 mês ao voltar de outra duração ou data, sem enviar o prazo antigo", () => {
  render(<AdminPanel />);
  fireEvent.click(screen.getByRole("button", { name: /Novo Usuário/i }));
  const mensal = screen.getByRole("button", { name: "1 mês" });
  expect(mensal).toHaveAttribute("aria-pressed","true");
  fireEvent.click(screen.getByRole("button",{name:"3 meses"}));
  expect(mensal).toHaveAttribute("aria-pressed","false");
  const dia = screen.getByLabelText(/último dia de acesso/i);
  fireEvent.change(dia, {target:{value:"2099-03-05"}});
  fireEvent.click(mensal);
  expect(dia).toHaveValue("");
  expect(screen.getByText(/1 mês selecionado/)).toBeVisible();
  fireEvent.change(screen.getByLabelText("Nome completo"),{target:{value:"Exemplo"}});
  fireEvent.change(screen.getByLabelText("E-mail"),{target:{value:"teste@example.com"}});
  fireEvent.change(screen.getByLabelText(/Senha \(mínimo/),{target:{value:"ficticia-123"}});
  fireEvent.click(screen.getByRole("button",{name:"Criar usuário"}));
  expect(dados.criar).toHaveBeenCalledWith(expect.objectContaining({meses:1}));
  expect(dados.criar.mock.calls[0][0]).not.toHaveProperty("subscriptionExpiresAt");
});
it("copia o checkout direto com cupom e sem affiliate", async () => {
  const writeText = vi.fn().mockResolvedValue(undefined);
  const old=Object.getOwnPropertyDescriptor(navigator,"clipboard");
  Object.defineProperty(navigator,"clipboard",{configurable:true,value:{writeText}});
  try {
    render(<AdminPanel/>);
    const url="https://pay.cakto.com.br/test?coupon=prime20";
    expect(screen.getByRole("link",{name:"Ver checkout"})).toHaveAttribute("href",url);
    fireEvent.click(screen.getByRole("button",{name:"Copiar link"}));
    expect(await screen.findByText("Link copiado!")).toBeVisible();
    expect(writeText).toHaveBeenCalledWith(url);
  } finally {
    if(old) Object.defineProperty(navigator,"clipboard",old);
    else Reflect.deleteProperty(navigator,"clipboard");
  }
});
