import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Ranking from "../Ranking";

const { useQuery } = vi.hoisted(() => ({ useQuery: vi.fn() }));
vi.mock("@/lib/trpc", () => ({ trpc: { ranking: { useQuery } } }));
vi.mock("@/components/PrimeEntrada", () => ({ default: () => null }));
vi.mock("@/hooks/usePrimeFlip", () => ({ usePrimeFlip: () => () => {} }));

const dados = {
  inicio: "2026-12-01",
  fim: "2026-12-15",
  usuarios: [
    { id: 1, nome: "Léo", saldo: 100_000, fechados: 3, comMovimento: true },
    { id: 2, nome: "Juan", saldo: 20_000, fechados: 1, comMovimento: true },
    { id: 3, nome: "Lia", saldo: 0, fechados: 1, comMovimento: true },
    { id: 4, nome: "Bia", saldo: -1_200, fechados: 1, comMovimento: true },
    { id: 5, nome: "Ana", saldo: 0, fechados: 0, comMovimento: false },
  ],
  plataformas: [
    { nome: "Manga", casas: 8, pessoas: 2, resultado: 500, fechados: 1 },
    { nome: "Voy", casas: 2, pessoas: 1, resultado: 9_000, fechados: 1 },
    { nome: "Aberta", casas: 10, pessoas: 1, resultado: 0, fechados: 0 },
  ],
};

afterEach(() => { cleanup(); vi.resetAllMocks(); });

describe("Ranking privado", () => {
  it("destaca somente saldos positivos sem omitir os prejuízos da classificação", () => {
    useQuery.mockReturnValue({ data: dados });
    render(<Ranking />);
    const podio = within(screen.getByRole("region", { name: "Pódio de usuários" }));
    expect(podio.getAllByRole("listitem")).toHaveLength(2);
    expect(podio.getAllByRole("listitem")[0]).toHaveTextContent("Léo");
    const lista = within(screen.getByRole("region", { name: "Usuários por saldo líquido" }));
    expect(lista.getByText("Bia").closest("li")).toHaveTextContent(/-R\$\s*12,00/);
    fireEvent.click(lista.getByRole("button", { name: /Ver sem movimentação/ }));
    expect(lista.getByText("Ana")).toBeInTheDocument();
  });

  it("separa as visões e ordena plataformas por volume ou resultado confirmado", () => {
    useQuery.mockReturnValue({ data: dados });
    render(<Ranking />);
    fireEvent.click(screen.getByRole("button", { name: "Plataformas" }));
    expect(screen.queryByRole("region", { name: "Pódio de usuários" })).not.toBeInTheDocument();
    const tabela = within(screen.getByRole("region", { name: "Casas por plataforma" }));
    expect(tabela.getAllByRole("listitem")[0]).toHaveTextContent("Aberta");
    fireEvent.click(tabela.getByRole("button", { name: "Melhor resultado" }));
    expect(tabela.getAllByRole("listitem")[0]).toHaveTextContent("Voy");
    expect(tabela.getAllByRole("listitem")[2]).toHaveTextContent("Sem fechamento");
    fireEvent.change(screen.getByLabelText("Período"), { target: { value: "hoje" } });
    expect(useQuery).toHaveBeenLastCalledWith({ periodo: "hoje" }, expect.any(Object));
  });

  it("não inventa ganhadores quando não há saldo positivo", () => {
    useQuery.mockReturnValue({ data: { ...dados, usuarios: dados.usuarios.slice(2) } });
    render(<Ranking />);
    expect(screen.queryByRole("region", { name: "Pódio de usuários" })).not.toBeInTheDocument();
    expect(screen.getByText("Bia")).toBeInTheDocument();
  });
});
