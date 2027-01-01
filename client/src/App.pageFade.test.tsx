import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import App from "./App";
import { navigateToTab } from "@/lib/navigate";

const fixtures = vi.hoisted(() => {
  function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>(done => { resolve = done; });
    return { promise, resolve };
  }

  return {
    saldo: 10,
    isPrimaryAdmin: false,
    operadoresVisiveis: true,
    podeUsarAreaOperador: false,
    role: "user",
    faturamento: deferred(),
    chavesPix: deferred(),
  };
});

vi.mock("@/contexts/AppContext", () => ({
  AppProvider: ({ children }: React.PropsWithChildren) => children,
  useApp: () => ({ state: {} }),
  useAcoesBlocoNotas: () => ({ consulta: {}, salvar: {}, confirmar: vi.fn() }),
}));
vi.mock("@/contexts/SupabaseContext", () => ({
  SupabaseProvider: ({ children }: React.PropsWithChildren) => children,
}));
vi.mock("@/contexts/ThemeContext", () => ({
  ThemeProvider: ({ children }: React.PropsWithChildren) => children,
  useTheme: () => ({ theme: "dark", toggleTheme: vi.fn() }),
}));
vi.mock("@/_core/hooks/useAuth", () => ({
  useAuth: () => ({
    user: { id: 1, name: "Teste", role: fixtures.role, isPrimaryAdmin: fixtures.isPrimaryAdmin,
      operadoresVisiveis: fixtures.operadoresVisiveis, podeUsarAreaOperador: fixtures.podeUsarAreaOperador },
    loading: false,
    isAuthenticated: true,
    logout: vi.fn(),
  }),
}));
const atualizarFonte = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/lib/trpc", () => ({
  trpc: { useUtils: () => {
    const list = {prefetch:vi.fn().mockResolvedValue(undefined),refetch:atualizarFonte};
    return {contas:{list},chavesPix:{list},pixTags:{list},receitas:{list},gastosProxy:{list},notasRede:{list},plataformas:{list},casas:{list},relatorios:{list},settings:{get:list}};
  }, auth: { changePassword: { useMutation: () => ({}) } } },
}));
vi.mock("@/components/NotificationCenter", () => ({ default: () => null }));
vi.mock("@/components/Celebracao", () => ({ default: () => null }));
vi.mock("@/components/InstallButton", () => ({ default: () => null }));
vi.mock("@/pages/Login", () => ({ default: () => null }));
vi.mock("@/pages/Dashboard", () => ({
  default: ({ mostrarOperadores }: { mostrarOperadores?: boolean }) => <>
    <h2>Saldo: {fixtures.saldo}</h2>
    {mostrarOperadores && <p>Resumo de Operadores no Dashboard</p>}
  </>,
}));
vi.mock("@/pages/Faturamento", async () => {
  await fixtures.faturamento.promise;
  return { default: () => <h2>Tela de faturamento</h2> };
});
vi.mock("@/pages/ChavesPix", async () => {
  await fixtures.chavesPix.promise;
  return { default: () => <h2>Tela de PIX</h2> };
});
vi.mock("@/pages/Contas", () => ({
  default: () => <h2>Tela de contas</h2>,
}));
vi.mock("@/pages/Ranking", () => ({
  default: () => <h2>Tela de ranking privado</h2>,
}));
vi.mock("@/pages/AdminPanel", () => ({
  default: () => <h2>Tela de admin</h2>,
}));
vi.mock("@/pages/Operadores", () => ({
  default: ({ gestor }: { gestor: boolean }) => <h2>{gestor ? "Piloto de gestão" : "Piloto do operador"}</h2>,
}));

describe("fade global de paginas", () => {
  const animate = vi.fn(() => ({ cancel: vi.fn() }));
  let motion: EventTarget & { matches: boolean };

  beforeEach(() => {
    fixtures.saldo = 10;
    fixtures.isPrimaryAdmin = false;
    fixtures.operadoresVisiveis = true;
    fixtures.podeUsarAreaOperador = false;
    fixtures.role = "user";
    localStorage.removeItem("lastActiveTab");
    localStorage.removeItem("prime-ambient-pause");
    localStorage.removeItem("prime-ambient-mode");
    motion = Object.assign(new EventTarget(), { matches: false });
    vi.stubGlobal("matchMedia", vi.fn(() => motion));
    Object.defineProperty(Element.prototype, "animate", {
      configurable: true,
      value: animate,
    });
  });

  it.each(["user", "admin"])("não abre o ranking para perfil %s sem acesso de administrador principal", async role => {
    fixtures.role = role;
    localStorage.setItem("lastActiveTab", "ranking");
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Saldo: 10" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Ranking" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Tela de ranking privado" })).not.toBeInTheDocument();
  });

  it("coloca o ranking logo abaixo do Dashboard para o administrador principal", async () => {
    fixtures.role = "admin";
    fixtures.isPrimaryAdmin = true;
    render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    const menu = within(screen.getByRole("group", { name: "Visão geral" }));
    expect(menu.getAllByRole("button").slice(0, 2).map(botao => botao.textContent)).toEqual(["Dashboard", "Ranking"]);
    fireEvent.click(menu.getByRole("button", { name: "Ranking" }));
    expect(await screen.findByRole("heading", { name: "Tela de ranking privado" })).toBeInTheDocument();
  });

  it("agrupa a navegacao e conserva a pausa ambiente ao recarregar", async () => {
    const view = render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    const nav = within(screen.getByRole("navigation"));
    expect(within(nav.getByRole("group", { name: "Visão geral" })).getByRole("button", { name: "Faturamento" })).toBeInTheDocument();
    expect(within(nav.getByRole("group", { name: "Operações" })).getByRole("button", { name: "Minhas Operações" })).toBeInTheDocument();
    expect(nav.queryByRole("group", { name: "Gestão" })).not.toBeInTheDocument();
    const toggle = screen.getByRole("button", { name: "Animação de fundo" });
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    expect(document.querySelector(".prime-atmosphere")).toHaveAttribute("data-paused", "true");
    view.unmount();
    render(<App />);
    expect(screen.getByRole("button", { name: "Animação de fundo" })).toHaveAttribute("aria-pressed", "false");
  });

  it("mostra a pausa do sistema e permite ligar so neste site", async () => {
    const view = render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    const toggle = screen.getByRole("button", { name: "Animação de fundo" });
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    act(() => {
      motion.matches = true;
      motion.dispatchEvent(new Event("change"));
    });
    expect(toggle).toHaveTextContent("Pausada pelo sistema");
    expect(toggle).toHaveAttribute("aria-pressed", "false");
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute("aria-pressed", "true");
    expect(document.querySelector(".prime-atmosphere")).toHaveAttribute("data-force-motion", "true");
    view.unmount();
    render(<App />);
    expect(screen.getByRole("button", { name: "Animação de fundo" })).toHaveAttribute("aria-pressed", "true");
  });

  it("conserva a pausa que ja estava gravada pela versao anterior", () => {
    localStorage.setItem("prime-ambient-pause", "1");
    render(<App />);
    expect(screen.getByRole("button", { name: "Animação de fundo" })).toHaveAttribute("aria-pressed", "false");
    expect(document.querySelector(".prime-atmosphere")).toHaveAttribute("data-paused", "true");
  });

  it("oculta Operadores do menu e do Dashboard quando o admin desliga a visualização", async () => {
    fixtures.role = "admin";
    fixtures.isPrimaryAdmin = true;
    fixtures.operadoresVisiveis = false;
    localStorage.setItem("lastActiveTab", "operadores");
    render(<App />);
    expect(await screen.findByRole("heading", { name: "Saldo: 10" })).toBeInTheDocument();
    const nav = within(screen.getByRole("navigation"));
    expect(nav.queryByRole("button", { name: "Operadores" })).not.toBeInTheDocument();
    expect(nav.getByRole("button", { name: "Painel Admin" })).toBeInTheDocument();
    expect(screen.queryByText("Resumo de Operadores no Dashboard")).not.toBeInTheDocument();
  });

  afterEach(() => {
    cleanup();
    Reflect.deleteProperty(Element.prototype, "animate");
    vi.unstubAllGlobals();
    vi.useRealTimers();
    animate.mockClear();
  });

  it.each([
    { role: "admin", principal: true, operador: false, menu: "Operadores", titulo: "Piloto de gestão" },
    { role: "admin", principal: false, operador: false, menu: null, titulo: null },
    { role: "user", principal: false, operador: true, menu: "Metas recebidas", titulo: "Piloto do operador" },
    { role: "user", principal: false, operador: false, menu: null, titulo: null },
  ])("mostra o piloto somente para perfis autorizados ($role/$principal/$operador)", async ({ role, principal, operador, menu, titulo }) => {
    fixtures.role = role;
    fixtures.isPrimaryAdmin = principal;
    fixtures.podeUsarAreaOperador = operador;
    localStorage.setItem("lastActiveTab", "operadores");
    render(<App />);
    const nav = within(screen.getByRole("navigation"));
    for (const label of ["Operadores", "Metas recebidas"]) {
      if (label === menu) fireEvent.click(nav.getByRole("button", { name: label }));
      else expect(nav.queryByRole("button", { name: label })).not.toBeInTheDocument();
    }
    expect(await screen.findByRole("heading", { name: titulo ?? "Saldo: 10" })).toBeInTheDocument();
  });

  it.each([
    { role: "admin", principal: true, operador: false },
    { role: "admin", principal: false, operador: false },
    { role: "user", principal: false, operador: true },
  ])("limita o resumo da equipe no dashboard ao admin principal ($role/$principal)", async ({ role, principal, operador }) => {
    fixtures.role = role;
    fixtures.isPrimaryAdmin = principal;
    fixtures.podeUsarAreaOperador = operador;
    render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    if (principal) expect(screen.getByText("Resumo de Operadores no Dashboard")).toBeInTheDocument();
    else expect(screen.queryByText("Resumo de Operadores no Dashboard")).not.toBeInTheDocument();
  });

  it("espera a tela lazy e anima so o conteudo, mantendo o shell", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    const main = screen.getByRole("main");
    const menu = screen.getByRole("navigation");
    const mobileMenu = screen.getByRole("button", { name: "Abrir menu" });
    const logos = screen.getAllByRole("heading", { name: "CAPITAL PRIME" });
    expect(within(menu).getByRole("button", { name: "Dashboard" })).toHaveAttribute("aria-current", "page");
    expect(animate).not.toHaveBeenCalled();

    fireEvent.click(within(menu).getByRole("button", { name: "Faturamento" }));
    expect(within(menu).getByRole("button", { name: "Faturamento" })).toHaveAttribute("aria-current", "page");
    expect(animate).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "Tela de faturamento" })).toBeNull();

    fixtures.faturamento.resolve();
    await screen.findByRole("heading", { name: "Tela de faturamento" });
    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(main);
    expect(animate).toHaveBeenCalledWith(
      [{ opacity: 0.75 }, { opacity: 1 }],
      { duration: 180, easing: "ease-out" },
    );
    expect(screen.getByRole("navigation")).toBe(menu);
    expect(screen.getByRole("button", { name: "Abrir menu" })).toBe(mobileMenu);
    screen.getAllByRole("heading", { name: "CAPITAL PRIME" })
      .forEach((logo, index) => expect(logo).toBe(logos[index]));

    fireEvent.click(mobileMenu);
    const [mobileNavigation] = screen.getAllByRole("navigation").filter(nav => nav !== menu);
    fireEvent.click(within(mobileNavigation).getByRole("button", { name: "Dashboard" }));
    await screen.findByRole("heading", { name: "Saldo: 10" });
    expect(animate).toHaveBeenCalledTimes(2);
    expect(animate.mock.results[0].value.cancel).toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Abrir menu" })).toBe(mobileMenu);
  });

  it("recarrega pelo menu lateral com teclado sem animar a pagina", async () => {
    atualizarFonte.mockClear();
    const view = render(<App />);
    const original = await screen.findByRole("heading", { name: "Saldo: 10" });
    const main = screen.getByRole("main");

    fixtures.saldo = 25;
    view.rerender(<App />);
    expect(screen.getByRole("heading", { name: "Saldo: 25" })).toBe(original);
    fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));

    const sidebar = within(screen.getByRole("complementary"));
    expect(sidebar.queryByRole("button", { name: "Atualizar" })).toBeNull();
    expect(screen.queryByRole("menuitem", { name: "Recarregar dados" })).toBeNull();
    const trigger = sidebar.getByRole("button", { name: /^Mais a/ });
    trigger.focus();
    fireEvent.keyDown(trigger, { key: "Enter" });
    const reload = screen.getByRole("menuitem", { name: "Recarregar dados" });
    expect(reload).toHaveFocus();

    vi.useFakeTimers();
    fireEvent.keyDown(reload, { key: "Enter" });
    expect(screen.queryByRole("menuitem", { name: "Recarregar dados" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Saldo: 25" })).toBe(original);
    expect(atualizarFonte).toHaveBeenCalledTimes(7);
    expect(screen.getByRole("main")).toBe(main);
    act(() => vi.advanceTimersByTime(0));
    expect(trigger).toHaveFocus();

    fireEvent.keyDown(trigger, { key: "Enter" });
    expect(screen.getByRole("menuitem", { name: "Recarregar dados" })).toHaveAttribute("aria-disabled", "true");
    await act(async () => { await Promise.resolve(); });
    expect(screen.getByRole("menuitem", { name: "Recarregar dados" })).not.toHaveAttribute("aria-disabled");
    expect(animate).not.toHaveBeenCalled();
  });

  it.each([
    { role: "user", isPrimaryAdmin: false },
    { role: "admin", isPrimaryAdmin: false },
    { role: "admin", isPrimaryAdmin: true },
  ])("usa a logo do app no perfil e preserva o acesso ao Painel Admin (%j)", async ({ role, isPrimaryAdmin }) => {
    fixtures.role = role;
    fixtures.isPrimaryAdmin = isPrimaryAdmin;
    render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });

    const sidebar = within(screen.getByRole("complementary"));
    expect(within(sidebar.getByRole("region", { name: "Conta e atalhos" })).getByAltText(""))
      .toHaveAttribute("src", "/icon.svg?v=05a");
    expect(sidebar.getByText("Teste")).toBeInTheDocument();
    expect(sidebar.queryByText("T", { exact: true })).toBeNull();
    expect(Boolean(sidebar.queryByRole("button", { name: "Painel Admin" }))).toBe(isPrimaryAdmin);
  });

  it("ignora aliases da mesma tela e mudancas de permissao sem navegacao", async () => {
    localStorage.setItem("lastActiveTab", "admin");
    const view = render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    fireEvent.click(screen.getByRole("button", { name: "Dashboard" }));
    expect(animate).not.toHaveBeenCalled();

    act(() => navigateToTab("admin"));
    fixtures.isPrimaryAdmin = true;
    view.rerender(<App />);
    await screen.findByRole("heading", { name: "Tela de admin" });
    expect(animate).not.toHaveBeenCalled();
  });

  it("respeita movimento reduzido, inclusive se ativado durante o fade", async () => {
    motion.matches = true;
    render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });

    act(() => navigateToTab("contas"));
    await screen.findByRole("heading", { name: "Tela de contas" });
    expect(window.matchMedia).toHaveBeenCalledWith("(prefers-reduced-motion: reduce)");
    expect(animate).not.toHaveBeenCalled();

    motion.matches = false;
    act(() => navigateToTab("dashboard"));
    await screen.findByRole("heading", { name: "Saldo: 10" });
    expect(animate).toHaveBeenCalledTimes(1);

    motion.matches = true;
    act(() => motion.dispatchEvent(Object.assign(new Event("change"), { matches: true })));
    expect(animate.mock.results[0].value.cancel).toHaveBeenCalledTimes(1);
  });

  it("nao anima uma tela lazy abandonada em uma troca rapida", async () => {
    render(<App />);
    await screen.findByRole("heading", { name: "Saldo: 10" });
    act(() => navigateToTab("chaves-pix"));
    expect(animate).not.toHaveBeenCalled();

    act(() => navigateToTab("contas"));
    await screen.findByRole("heading", { name: "Tela de contas" });
    expect(animate).toHaveBeenCalledTimes(1);

    await act(async () => fixtures.chavesPix.resolve());
    expect(screen.queryByRole("heading", { name: "Tela de PIX" })).toBeNull();
    expect(screen.getByRole("heading", { name: "Tela de contas" })).toBeTruthy();
    expect(animate).toHaveBeenCalledTimes(1);
  });
});
