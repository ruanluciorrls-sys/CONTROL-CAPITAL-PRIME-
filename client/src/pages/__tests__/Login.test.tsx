import { afterEach, expect, it, vi } from "vitest";
import { render, cleanup, fireEvent, screen } from "@testing-library/react";
import Login from "../Login";

const dados = vi.hoisted(()=>({ pedir:vi.fn(), salvar:vi.fn(), login:vi.fn(), ativar:vi.fn() }));
vi.mock("@/contexts/AppContext",()=>({useCompraCakto:()=>({
  oferta:{data:{checkout:"https://pay.cakto.com.br/teste?coupon=prime20"}},
  ativar:{mutateAsync:dados.ativar},
})}));
vi.mock("@/lib/trpc",()=>({trpc:{auth:{
  login:{useMutation:()=>({mutate:dados.login})},
  pedirSenha:{useMutation:()=>({mutateAsync:dados.pedir})},
  novaSenha:{useMutation:()=>({mutateAsync:dados.salvar})},
}}}));
afterEach(()=>{cleanup();vi.clearAllMocks();window.history.replaceState({}, "", "/login")});
it("mantém movimento na entrada, suporte direto e checkout da oferta",()=>{
  const {container}=render(<Login/>);
  expect(container.querySelector(".prime-atmosphere")).toHaveAttribute("data-force-motion","true");
  expect(screen.queryByText("Animação de fundo")).toBeNull();
  expect(screen.getByRole("link",{name:/Falar com o suporte/})).toHaveAttribute("href",expect.stringMatching(/^https:\/\/wa\.me\/5521985720912\?/));
  expect(screen.getByRole("link",{name:/Assinar agora/})).toHaveAttribute("href","https://pay.cakto.com.br/teste?coupon=prime20");
  fireEvent.click(screen.getByRole("button",{name:"Mostrar senha"}));
  expect(screen.getByLabelText("Senha")).toHaveAttribute("type","text");
});
it("usa e-mail já digitado, sem confirmar se existe e sem redirecionar para cobrança",async()=>{
  render(<Login/>);
  fireEvent.change(screen.getByLabelText("E-mail"),{target:{value:"teste@example.org"}});
  fireEvent.click(screen.getByText("Esqueci minha senha"));
  expect(screen.getByLabelText("E-mail cadastrado")).toHaveValue("teste@example.org");
  fireEvent.click(screen.getByText("Enviar link por e-mail"));
  expect(await screen.findByRole("status")).toHaveTextContent(/Se esse e-mail/);
  expect(dados.pedir).toHaveBeenCalledWith({email:"teste@example.org"});
  fireEvent.click(screen.getByText("Voltar para o login"));
  expect(screen.getByLabelText("E-mail")).toHaveValue("teste@example.org");
});
it("não confirma envio se o remetente não está pronto", async()=>{
  dados.pedir.mockRejectedValueOnce(new Error("indisponivel"));
  render(<Login/>);
  fireEvent.click(screen.getByText("Esqueci minha senha"));
  fireEvent.change(screen.getByLabelText("E-mail cadastrado"),{target:{value:"teste@example.org"}});
  fireEvent.click(screen.getByText("Enviar link por e-mail"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/WhatsApp/);
});
it("limpa o código da URL, exige confirmação e não faz login automático",async()=>{
  const codigo="a".repeat(43);
  window.history.replaceState({}, "", "/login#redefinir="+codigo);
  render(<Login/>);
  expect(location.hash).toBe("");
  expect(dados.salvar).not.toHaveBeenCalled();
  const senha="teste-de-senha-123";
  fireEvent.change(screen.getByLabelText("Nova senha"),{target:{value:senha}});
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"),{target:{value:senha+"x"}});
  fireEvent.click(screen.getByText("Salvar nova senha"));
  expect(await screen.findByRole("alert")).toHaveTextContent(/coincidem/);
  expect(dados.salvar).not.toHaveBeenCalled();
  fireEvent.change(screen.getByLabelText("Confirmar nova senha"),{target:{value:senha}});
  fireEvent.click(screen.getByText("Salvar nova senha"));
  expect(await screen.findByText(/Senha atualizada!/)).toBeVisible();
  expect(dados.salvar).toHaveBeenCalledWith({senha,codigo});
  expect(dados.login).not.toHaveBeenCalled();
});
it("mantém a ativação da compra separada da troca de senha",()=>{
  window.history.replaceState({}, "", "/login#ativar="+"a".repeat(43));
  render(<Login/>);
  expect(screen.getByText("Ativar conta")).toBeVisible();
  expect(location.hash).toBe("");
  expect(dados.ativar).not.toHaveBeenCalled();
});
