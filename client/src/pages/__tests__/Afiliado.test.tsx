import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Afiliado from "../Afiliado";

const api = vi.hoisted(() => ({
  consulta: vi.fn(),
  enviar: vi.fn(),
  invalidar: vi.fn(),
}));
vi.mock("@/lib/trpc", () => ({
  trpc: {
    useUtils: () => ({ afiliados: { meu: { invalidate: api.invalidar } } }),
    afiliados: {
      meu: { useQuery: api.consulta },
      solicitar: {
        useMutation: ({ onSuccess }: { onSuccess: () => Promise<void> }) => ({
          mutate: (valor: unknown) => {
            api.enviar(valor);
            return onSuccess();
          },
        }),
      },
    },
  },
}));

const link = "https://pay.cakto.com.br/produto?affiliate=exemplo";
const dados = {
  ativo: true,
  bloqueado: false,
  inicio: null,
  vence: null,
  convite: "https://app.cakto.com.br/affiliate/invite/abc",
  link: null,
  vendas: 0,
  compradores: 0,
  comissaoCentavos: 0,
  pedidos: [],
};
beforeEach(() => {
  vi.clearAllMocks();
  api.consulta.mockReturnValue({ data: dados });
});

it("separa cadastro e divulgação e atualiza o painel ao solicitar aprovação", async () => {
  render(<Afiliado />);
  expect(screen.getByRole("link")).toHaveAttribute("href", dados.convite);
  const campo = screen.getByRole("textbox");
  const enviar = screen.getByRole("button", { name: "Enviar para aprovação" });
  for (const valor of [
    dados.convite,
    "https://pay.cakto.com.br.exemplo.test/venda",
  ]) {
    fireEvent.change(campo, { target: { value: valor } });
    fireEvent.click(enviar);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(api.enviar).not.toHaveBeenCalled();
  }
  fireEvent.change(campo, { target: { value: link } });
  fireEvent.click(enviar);
  expect(api.enviar).toHaveBeenCalledWith({ link });
  await waitFor(() => expect(api.invalidar).toHaveBeenCalledOnce());
  expect(screen.queryByDisplayValue(link)).toBeNull();
  expect(screen.queryByText("Copiar link")).toBeNull();
});

it.each([{ bloqueado: true }, { ativo: false }, { link: dados.convite }])(
  "não divulga link em estado restrito: %o",
  estado => {
    api.consulta.mockReturnValue({ data: { ...dados, link, ...estado } });
    render(<Afiliado />);
    expect(screen.queryByText("Copiar link")).toBeNull();
    expect(screen.queryByDisplayValue(link)).toBeNull();
    if (!("link" in estado)) expect(screen.queryByRole("textbox")).toBeNull();
  }
);

it("mostra apenas o link aprovado e diferencia comissão ausente de zero", () => {
  const pedido = { data: new Date(), status: "aprovado", valorCentavos: 1234 };
  api.consulta.mockReturnValue({
    data: {
      ...dados,
      link,
      comissaoCentavos: 200,
      pedidos: [
        { ...pedido, id: "1", comissaoCentavos: null },
        { ...pedido, id: "2", comissaoCentavos: 0 },
      ],
    },
  });
  render(<Afiliado />);
  expect(screen.getByDisplayValue(link)).toHaveAttribute("readonly");
  expect(screen.queryByRole("link")).toBeNull();
  expect(screen.getByText("Não informada")).toBeInTheDocument();
  expect(screen.getByText(/R\$\s*0,00/)).toBeInTheDocument();
  expect(screen.getByText(/R\$\s*2,00/)).toBeInTheDocument();
  expect(screen.getByText(/não confirmam pagamento/)).toBeInTheDocument();
});
