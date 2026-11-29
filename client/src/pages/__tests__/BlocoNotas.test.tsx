import { useCallback, useState } from "react";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { TRPCClientError } from "@trpc/client";
import { beforeEach, expect, it, vi } from "vitest";
import BlocoNotas from "../BlocoNotas";
import MinhasOperacoes from "../MinhasOperacoes";
import { BlocoNotasProvider } from "@/contexts/BlocoNotasContext";

type Nota = { texto: string; revisao: number; salvoEm: Date | null };
const teste = vi.hoisted(() => ({
  remoto: { texto: "", revisao: 0, salvoEm: null } as Nota,
  gravar: vi.fn(),
}));
vi.mock("@/contexts/AppContext", () => ({
  useAcoesBlocoNotas: (_contaId: number, aberto: boolean) => {
    const [data, setData] = useState(teste.remoto);
    const confirmar = useCallback(async (nota: Nota) => { setData(nota); }, []);
    const refetch = useCallback(async () => { setData(teste.remoto); }, []);
    return {
      consulta: { data: aberto ? data : undefined, refetch },
      salvar: { mutateAsync: teste.gravar, isPending: false },
      confirmar,
    };
  },
}));
vi.mock("../Relatorios", () => ({ default: () => <p>Operação inicial</p> }));
vi.mock("../GerenciarCasas", () => ({ default: () => null }));
vi.mock("../CasasFinalizadas", () => ({ default: () => null }));
vi.mock("../RelatoriosFinalizados", () => ({ default: () => null }));

beforeEach(() => {
  teste.remoto = { texto: "", revisao: 0, salvoEm: null };
  teste.gravar.mockReset().mockImplementation(async ({ texto, revisao }) => {
    teste.remoto = { texto, revisao: revisao + 1, salvoEm: new Date("2026-11-28T15:00:00Z") };
    return teste.remoto;
  });
});

function Painel({ mostraEditor }: { mostraEditor: boolean }) {
  return <BlocoNotasProvider contaId={10}>
    {mostraEditor ? <BlocoNotas /> : <p>Outra página do painel</p>}
  </BlocoNotasProvider>;
}

it("abre o bloco como aba de Minhas Operações sem alterar a tela inicial", async () => {
  render(<BlocoNotasProvider contaId={10}><MinhasOperacoes /></BlocoNotasProvider>);
  expect(screen.getByText("Operação inicial")).toBeInTheDocument();
  expect(screen.queryByRole("textbox", { name: "Minhas anotações" })).not.toBeInTheDocument();
  const aba = screen.getByRole("button", { name: "Bloco de notas" });
  fireEvent.click(aba);
  expect(await screen.findByRole("textbox", { name: "Minhas anotações" })).toBeInTheDocument();
  expect(aba).toHaveAttribute("aria-pressed", "true");
});

it("salva automaticamente a última digitação mesmo ao navegar para outra página", async () => {
  const tela = render(<Painel mostraEditor />);
  const campo = await screen.findByRole("textbox", { name: "Minhas anotações" });
  fireEvent.change(campo, { target: { value: "Lembrete" } });
  fireEvent.change(campo, { target: { value: "Lembrete\nConferir amanhã" } });
  tela.rerender(<Painel mostraEditor={false} />);
  expect(teste.gravar).not.toHaveBeenCalled();
  await waitFor(() => expect(teste.gravar).toHaveBeenCalledWith({
    contaId: 10, texto: "Lembrete\nConferir amanhã", revisao: 0,
  }), { timeout: 2000 });
  tela.rerender(<Painel mostraEditor />);
  expect(await screen.findByText(/Salvo em/)).toBeInTheDocument();
  expect(screen.getByRole("textbox")).toHaveValue("Lembrete\nConferir amanhã");
  expect(teste.gravar).toHaveBeenCalledTimes(1);
});

it("não perde texto digitado durante uma gravação", async () => {
  let terminar!: (nota: Nota) => void;
  teste.gravar.mockImplementationOnce(() => new Promise<Nota>(resolve => { terminar = resolve; }));
  render(<Painel mostraEditor />);
  const campo = await screen.findByRole("textbox");
  fireEvent.change(campo, { target: { value: "Parte um" } });
  fireEvent.blur(campo);
  await waitFor(() => expect(teste.gravar).toHaveBeenCalledTimes(1));
  fireEvent.change(campo, { target: { value: "Parte um e dois" } });
  expect(teste.gravar).toHaveBeenCalledTimes(1);
  terminar({ texto: "Parte um", revisao: 1, salvoEm: new Date() });
  await waitFor(() => expect(teste.gravar).toHaveBeenLastCalledWith({
    contaId: 10, texto: "Parte um e dois", revisao: 1,
  }), { timeout: 2000 });
  expect(await screen.findByText(/Salvo em/)).toBeInTheDocument();
  expect(campo).toHaveValue("Parte um e dois");
});

it("mantém o rascunho após falhar e tenta novamente quando a internet volta", async () => {
  teste.gravar.mockRejectedValueOnce(new Error("Sem conexão"));
  render(<Painel mostraEditor />);
  const campo = await screen.findByRole("textbox");
  fireEvent.change(campo, { target: { value: "Nota offline" } });
  fireEvent.blur(campo);
  expect(await screen.findByText("Ainda não foi possível salvar")).toBeInTheDocument();
  expect(campo).toHaveValue("Nota offline");
  fireEvent(window, new Event("online"));
  expect(await screen.findByText(/Salvo em/, {}, { timeout: 2500 })).toBeInTheDocument();
  expect(teste.gravar).toHaveBeenCalledTimes(2);
});

it("mostra a outra versão sem substituir o texto local sem confirmação", async () => {
  teste.gravar.mockImplementationOnce(async () => {
    teste.remoto = { texto: "Escrito no celular", revisao: 2, salvoEm: new Date() };
    throw Object.assign(new TRPCClientError("Conflito"), { data: { code: "CONFLICT" } });
  });
  render(<Painel mostraEditor />);
  const campo = await screen.findByRole("textbox");
  fireEvent.change(campo, { target: { value: "Escrito no PC" } });
  fireEvent.blur(campo);
  expect(await screen.findByText("Há duas versões da nota")).toBeInTheDocument();
  expect(campo).toHaveValue("Escrito no PC");
  expect(screen.getByText("Escrito no celular")).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Salvar meu texto" }));
  expect(teste.gravar).toHaveBeenCalledTimes(1);
  fireEvent.click(screen.getByRole("button", { name: "Substituir versão salva" }));
  await waitFor(() => expect(teste.gravar).toHaveBeenLastCalledWith({
    contaId: 10, texto: "Escrito no PC", revisao: 2,
  }));
  expect(await screen.findByText(/Salvo em/)).toBeInTheDocument();
});
