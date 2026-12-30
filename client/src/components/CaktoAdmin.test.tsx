import { render, screen, fireEvent } from "@testing-library/react";
import { expect, it, vi } from "vitest";
import CaktoAdmin from "./CaktoAdmin";

const hook = vi.hoisted(() => vi.fn());
vi.mock("@/contexts/AppContext", () => ({ useCaktoAdmin: hook }));

const venda = {
  id: "1",
  pedidoId: "A",
  evento: "compra",
  email: "a@example.test",
  produtoId: "prime",
  assinaturaId: null,
  status: "aprovado",
  valorCentavos: 1234,
  afiliado: "Ana",
  comissaoCentavos: 200,
  ocorridoEm: new Date("2026-01-01T10:00:00Z"),
  vencimento: null,
  usuarioId: null,
};
const dados = {
  configurado: true,
  podeConfigurar: true,
  temSegredo: true,
  urlWebhook: "",
  checkout: null,
  convite: null,
  diasPlano: 30,
  produtoId: "prime",
  eventos: [
    venda,
    {
      ...venda,
      id: "2",
      status: "reembolsado",
      ocorridoEm: new Date("2026-01-02T10:00:00Z"),
    },
    {
      ...venda,
      id: "3",
      pedidoId: "B",
      afiliado: "Bia",
      email: "b@example.test",
      valorCentavos: 9876,
      comissaoCentavos: null,
    },
    {
      ...venda,
      id: "4",
      pedidoId: "C",
      usuarioId: 42,
      afiliado: null,
      comissaoCentavos: null,
    },
  ],
};

it("consulta só ao abrir, conta o último estado por pedido e filtra por afiliado e situação", () => {
  hook.mockReturnValue({
    consulta: { data: dados },
    configurar: {},
    vincular: {},
  });
  render(<CaktoAdmin />);
  expect(hook).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole("button", { name: /Cakto/ }));
  expect(screen.getByText("2 / 3")).toBeTruthy();
  expect(screen.getByText(/111,10/)).toBeTruthy();
  expect(screen.getAllByRole("button", { name: /Vincular/ })).toHaveLength(1);
  fireEvent.change(screen.getByLabelText("Afiliado"), {
    target: { value: JSON.stringify("Ana") },
  });
  expect(screen.getByText("0 / 1")).toBeTruthy();
  expect(screen.getByText(/Reembolsado/, { selector: "span" })).toBeTruthy();
  expect(screen.queryByText("b@example.test")).toBeNull();
  fireEvent.change(screen.getByLabelText("Situação"), {
    target: { value: "aprovado" },
  });
  expect(screen.getByText(/Nenhum pedido/)).toBeTruthy();
});

it("reprocessa somente o pedido escolhido e não anuncia sucesso sem confirmação", async () => {
  const mutateAsync = vi.fn().mockResolvedValue({});
  const refetch = vi.fn().mockResolvedValue({ data: dados });
  hook.mockReturnValue({
    consulta: { data: dados, refetch },
    configurar: {},
    vincular: { mutateAsync, reset: vi.fn() },
  });
  render(<CaktoAdmin />);
  fireEvent.click(screen.getByRole("button", { name: /Cakto/ }));
  fireEvent.click(screen.getByRole("button", { name: /Vincular/ }));
  expect(await screen.findByText(/Vínculo não confirmado/)).toBeTruthy();
  expect(mutateAsync).toHaveBeenCalledWith({ pedidoId: "B" });
  expect(refetch).toHaveBeenCalledTimes(1);
});

function abrir(opcoes = {}, resultado = {}) {
  const salvar = vi.fn().mockResolvedValue({ ok: true });
  hook.mockReturnValue({
    consulta: {
      data: { ...dados, podeConfigurar: true, temSegredo: true, ...opcoes },
      refetch: vi.fn(),
    },
    configurar: { mutateAsync: salvar, reset: vi.fn() },
    vincular: {
      mutateAsync: vi.fn().mockResolvedValue(resultado),
      reset: vi.fn(),
    },
  });
  render(<CaktoAdmin />);
  fireEvent.click(screen.getByRole("button", { name: /Cakto/ }));
  fireEvent.click(screen.getByText("Configurar Cakto"));
  return salvar;
}

it("bloqueia configuração sem chave de proteção", () => {
  abrir({ podeConfigurar: false });
  expect(screen.getByText(/chave de proteção/)).toBeTruthy();
  expect(screen.getByLabelText("ID do produto")).toBeDisabled();
});

it("preserva o segredo existente e envia opcionais vazios como nulos", async () => {
  const salvar = abrir();
  fireEvent.click(screen.getByText("Salvar configuração"));
  expect(await screen.findByText("Configuração salva.")).toBeTruthy();
  expect(salvar).toHaveBeenCalledWith({
    produtoId: "prime",
    diasPlano: 30,
    checkout: null,
    convite: null,
  });
});

it("exige duração sem sugerir prazo, valida URLs e limpa o segredo novo", async () => {
  const salvar = abrir({ diasPlano: null, temSegredo: false });
  const dias = screen.getByLabelText(/Duração/) as HTMLInputElement;
  const segredo = screen.getByLabelText(/Novo segredo/) as HTMLInputElement;
  const checkout = screen.getByLabelText(/Checkout/);
  const convite = screen.getByLabelText(/Convite/);
  const enviar = () => fireEvent.submit(dias.form!);
  expect(dias.value).toBe("");
  expect(segredo.type).toBe("password");
  for (const value of ["", "0", "1.5", "3661", "3660"]) {
    fireEvent.change(dias, { target: { value } });
    enviar();
  }
  fireEvent.change(segredo, { target: { value: "x".repeat(19) } });
  enviar();
  fireEvent.change(segredo, { target: { value: "x".repeat(20) } });
  fireEvent.change(checkout, {
    target: { value: "https://pay.cakto.com.br.example.test/" },
  });
  enviar();
  fireEvent.change(checkout, {
    target: { value: "https://pay.cakto.com.br/a" },
  });
  fireEvent.change(convite, { target: { value: "http://app.cakto.com.br/a" } });
  enviar();
  expect(salvar).not.toHaveBeenCalled();
  fireEvent.change(convite, {
    target: { value: "https://app.cakto.com.br/a" },
  });
  enviar();
  expect(await screen.findByText("Configuração salva.")).toBeTruthy();
  expect(salvar).toHaveBeenCalledWith({
    produtoId: "prime",
    diasPlano: 3660,
    checkout: "https://pay.cakto.com.br/a",
    convite: "https://app.cakto.com.br/a",
    segredo: "x".repeat(20),
  });
  expect(segredo.value).toBe("");
});

it("não expõe link para conta existente", async () => {
  abrir({}, { usuarioId: 12, link: "nao-exibir", enviado: false });
  fireEvent.click(screen.getByRole("button", { name: /Vincular/ }));
  expect(await screen.findByText(/Conta existente #12/)).toBeTruthy();
  expect(screen.queryByText("nao-exibir")).toBeNull();
  expect(screen.queryByText("Copiar link")).toBeNull();
});

it.each([true, false])(
  "permite copiar o link de uso único e sinaliza envio automático: %s",
  async enviado => {
    const link = "https://example.test/acesso";
    const writeText = vi.fn().mockResolvedValue(undefined);
    const original = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    try {
      abrir({}, { usuarioId: null, link, enviado });
      fireEvent.click(screen.getByRole("button", { name: /Vincular/ }));
      expect(await screen.findByText(/uso único válido por 24h/)).toBeTruthy();
      expect(screen.getByText(/Gerar outro invalida/)).toBeTruthy();
      expect(!!screen.queryByText(/enviou o link automaticamente/)).toBe(
        enviado
      );
      fireEvent.click(screen.getByText("Copiar link"));
      expect(await screen.findByText("Link copiado.")).toBeTruthy();
      expect(writeText).toHaveBeenCalledWith(link);
      fireEvent.click(screen.getByText("Ocultar link"));
      expect(screen.queryByText(link)).toBeNull();
    } finally {
      if (original) Object.defineProperty(navigator, "clipboard", original);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  }
);

it("oferece os três links de entrada ao administrador antes de conectar as vendas", () => {
  hook.mockReturnValue({
    consulta: {
      data: {
        ...dados,
        produtoId: null,
        diasPlano: 0,
        configurado: false,
        eventos: [],
      },
    },
    configurar: {},
    vincular: {},
  });
  render(<CaktoAdmin />);
  fireEvent.click(screen.getByRole("button", { name: /Cakto/ }));
  const links = screen
    .getAllByRole("link", { name: /Abrir checkout/ })
    .map(e => (e as HTMLAnchorElement).href);
  expect(links).toHaveLength(3);
  expect(links[1]).toBe(links[0] + "?coupon=prime10");
  expect(links[2]).toBe(links[0] + "?coupon=prime20");
  expect(screen.getByText("R$ 45,00")).toBeTruthy();
  expect(screen.getByText("R$ 40,00")).toBeTruthy();
});
