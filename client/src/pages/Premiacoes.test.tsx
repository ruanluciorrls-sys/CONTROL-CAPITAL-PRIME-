import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import Premiacoes from "./Premiacoes";

const t = vi.hoisted(() => ({ consulta: {} as any, solicitar: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: {
  useUtils: () => ({ premiacoes: { minhas: { invalidate: vi.fn() } } }),
  premiacoes: {
    minhas: { useQuery: () => t.consulta },
    solicitar: { useMutation: () => ({ mutate: t.solicitar, isPending: false }) },
  },
} }));

const placa = (nivel: number, extra = {}) => ({ nivel, liberada: false, taxaCentavos: 19900, pedido: null, ...extra });
const mostrar = (placas: unknown[], totalCentavos = 1_250_000) => { t.consulta = { data: { totalCentavos, placas } }; render(<Premiacoes />); };
beforeEach(() => t.solicitar.mockReset());

it("mostra quanto falta e só oferece pedido nas placas liberadas", () => {
  mostrar([placa(10_000, { liberada: true }), placa(20_000)]);
  expect(screen.getAllByText(/7\.500,00/).length).toBe(2);
  expect(screen.getAllByRole("button", { name: "Pedir minha placa" })).toHaveLength(1);
  expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "62");
});
it("valida o endereço antes de enviar", () => {
  mostrar([placa(10_000, { liberada: true }), placa(20_000)]);
  fireEvent.click(screen.getByRole("button", { name: "Pedir minha placa" }));
  fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
  expect(screen.getByRole("alert")).toHaveTextContent("O nome na placa precisa ter");
  const nome = screen.getByLabelText("Nome que vai na placa");
  expect(nome).toHaveValue("");
  fireEvent.change(nome, { target: { value: "Rei do CPA 77" } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
  expect(screen.getByRole("alert")).toHaveTextContent("Informe quem vai receber.");
  const form = within(screen.getByRole("region", { name: /Pedido da placa/ }));
  for (const [rotulo, valor] of [["Quem vai receber", "Ana Souza"], ["Telefone com DDD", "(11) 91234-5678"], ["CEP", "01001-000"], ["Rua", "Rua Um"], ["Número", "10"], ["Bairro", "Centro"], ["Cidade", "São Paulo"], ["Estado (UF)", "sp"]])
    fireEvent.change(form.getByLabelText(rotulo), { target: { value: valor } });
  fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
  expect(t.solicitar).toHaveBeenCalledWith(expect.objectContaining({ nivel: 10_000, nomePlaca: "Rei do CPA 77", entrega: expect.objectContaining({ cep: "01001000", uf: "SP" }) }));
});
it("mostra pagamento, rastreio, recusa e faixa ainda fechada", () => {
  const p = (situacao: string, extra = {}) => ({ situacao, nomePlaca: "Ana", motivo: null, rastreio: null, link: null, ...extra });
  mostrar([
    placa(10_000, { liberada: true, pedido: p("enviada", { rastreio: "BR123" }) }),
    placa(20_000, { liberada: true, pedido: p("aguardando_pagamento", { link: "https://pay.cakto.com.br/abc" }) }),
    placa(30_000, { liberada: true, pedido: p("recusada", { motivo: "Falta comprovante" }) }),
    placa(40_000, { liberada: true, taxaCentavos: null }),
  ]);
  expect(screen.getByText("BR123")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: /Pagar/ })).toHaveAttribute("href", "https://pay.cakto.com.br/abc");
  expect(screen.getByText(/Falta comprovante/)).toBeInTheDocument();
  expect(screen.getByRole("button", { name: "Pedir novamente" })).toBeInTheDocument();
  expect(screen.getByText(/abrem em breve/)).toBeInTheDocument();
  expect(screen.getByText("Você liberou todas as placas!")).toBeInTheDocument();
});
it("avisa que os pedidos são em breve e não mostra valor enquanto nenhuma taxa existe", () => {
  mostrar([placa(10_000, { liberada: true, taxaCentavos: null }), placa(20_000, { taxaCentavos: null })]);
  expect(screen.getByText("Pedidos em breve")).toBeInTheDocument();
  expect(screen.queryByRole("button", { name: /Pedir/ })).toBeNull();
  expect(screen.queryByText(/Taxa|Pagar/)).toBeNull();
});
