import { prepararAba, anteciparConsultas, registrarAba } from "@/lib/prepararAba";
import { carregarDashboard, prepararDashboard, atualizarDashboard } from "@/lib/abrirDashboard";
import { isEditingActive } from "@/lib/syncLock";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import MobileNav from "@/components/MobileNav";
import PageFade from "@/components/PageFade";
import PrimeScroll from "@/components/PrimeScroll";
import { AmbientControl, PrimeAtmosphere, PrimeEmblem } from "@/components/PrimeAtmosphere";
import { PrimeIcon, PrimeNavigation, type PrimeTab } from "@/components/PrimeNavigation";
import { AppProvider, useApp } from "@/contexts/AppContext";
import { BlocoNotasProvider } from "@/contexts/BlocoNotasContext";
import { SupabaseProvider } from "@/contexts/SupabaseContext";
import Login from "@/pages/Login";
import { Ellipsis, Moon, Sun, LogOut, Crown, Key, RefreshCw, X } from "lucide-react";
import { useState, useEffect, useRef, lazy, Suspense } from "react";
import { toast } from "sonner";
import { useAuth } from "@/_core/hooks/useAuth";
import { usePrimeAmbient } from "@/hooks/usePrimeAmbient";
import { trpc } from "@/lib/trpc";
import { setNavigateFn } from "@/lib/navigate";
import NotificationCenter from "@/components/NotificationCenter";
import Celebracao from "@/components/Celebracao";
import InstallButton from "@/components/InstallButton";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider, useTheme } from "./contexts/ThemeContext";
import "./prime-motion.css";
import "./prime-identity.css";
import { emPrevia, visualPrime } from "./previa/modo";

// Páginas carregadas sob demanda (code-splitting) — deixa a 1ª carga mais leve
const Dashboard = lazy(carregarDashboard);
// Carrega somente o código da tela inicial enquanto a sessão é conferida.
if (typeof window !== "undefined" && location.pathname !== "/login" &&
    (!localStorage.getItem("lastActiveTab") || localStorage.getItem("lastActiveTab") === "dashboard")) {
  void carregarDashboard().catch(() => {});
}
const Ranking = lazy(registrarAba("ranking", () => import("@/pages/Ranking")));
const Faturamento = lazy(registrarAba("faturamento", () => import("@/pages/Faturamento")));
const BlogueirosBonus = lazy(registrarAba("blogueiros-bonus", () => import("@/pages/BlogueirosBonus")));
const GastoProxy = lazy(registrarAba("gasto-proxy", () => import("@/pages/GastoProxy")));
const MinhasOperacoes = lazy(registrarAba("gerenciar-casas", () => import("@/pages/MinhasOperacoes")));
const Contas = lazy(registrarAba("contas", () => import("@/pages/Contas")));
const ChavesPix = lazy(registrarAba("chaves-pix", () => import("@/pages/ChavesPix")));
const Calendario = lazy(registrarAba("calendario", () => import("@/pages/Calendario")));
const EditarDados = lazy(registrarAba("editar-dados", () => import("@/pages/EditarDados")));
const Slots = lazy(registrarAba("slots", () => import("@/pages/Slots")));
const Assinatura = lazy(registrarAba("assinatura", () => import("@/pages/Assinatura")));
const Afiliado = lazy(registrarAba("afiliados", () => import("@/pages/Afiliado")));
const AdminPanel = lazy(registrarAba("admin", () => import("@/pages/AdminPanel")));
const Operadores = lazy(registrarAba("operadores", () => import("@/pages/Operadores")));

const publicTabs: PrimeTab[] = [
  { id: "dashboard", label: "Dashboard", group: "Visão geral", icon: <PrimeIcon nome="dashboard" /> },
  { id: "faturamento", label: "Faturamento", group: "Visão geral", icon: <PrimeIcon nome="faturamento" /> },
  { id: "blogueiros-bonus", label: "Blogueiros / Bônus", group: "Visão geral", icon: <PrimeIcon nome="diario" /> },
  { id: "gasto-proxy", label: "Gastos / Despesas", group: "Visão geral", icon: <PrimeIcon nome="despesas" /> },
  { id: "gerenciar-casas", label: "Minhas Operações", group: "Operações", icon: <PrimeIcon nome="operacoes" /> },
  { id: "contas", label: "Contas não sacadas", group: "Operações", icon: <PrimeIcon nome="contas" /> },
  { id: "chaves-pix", label: "Chaves Pix", group: "Operações", icon: <PrimeIcon nome="pix" /> },
  { id: "editar-dados", label: "Plataformas", group: "Operações", icon: <PrimeIcon nome="plataformas" /> },
  { id: "slots", label: "Slots Premium", group: "Operações", icon: <PrimeIcon nome="slots" /> },
];

const assinaturaTab: PrimeTab = { id: "assinatura", label: "Minha assinatura", group: "Visão geral", icon: <PrimeIcon nome="faturamento" /> };
const afiliadoTab: PrimeTab = { id: "afiliados", label: "Afiliados", group: "Gestão", icon: <PrimeIcon nome="afiliados" /> };
const adminTab: PrimeTab = { id: "admin", label: "Painel Admin", group: "Gestão", icon: <PrimeIcon nome="admin" /> };
const rankingTab: PrimeTab = { id: "ranking", label: "Ranking", group: "Visão geral", icon: <PrimeIcon nome="ranking" /> };
const operadoresTab: PrimeTab = { id: "operadores", label: "Operadores", group: "Gestão", icon: <PrimeIcon nome="operadores" /> };
const metasRecebidasTab: PrimeTab = { id: "metas-recebidas", label: "Metas recebidas", group: "Operações", icon: <PrimeIcon nome="metas" /> };

function AppContent() {
  const { state, salvamentoRelatorios } = useApp();
  const consultas = trpc.useUtils();
  const [refreshKey, setRefreshKey] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const pageContainer = useRef<HTMLElement>(null);
  const [activeTab, setActiveTab] = useState(() => {
    return localStorage.getItem("lastActiveTab") || "dashboard";
  });
  const { user, loading, isAuthenticated, logout } = useAuth({ redirectOnUnauthenticated: true });

  const entradaInicial = useRef(activeTab);
  useEffect(() => {
    // Antecipar o saldo na primeira abertura, sem esperar o carregamento da página.
    // As consultas são protegidas no servidor e dividem o cache da própria sessão.
    if (entradaInicial.current === "dashboard" && !emPrevia) prepararDashboard(consultas);
  }, [consultas]);

  useEffect(() => {
    if (!user || emPrevia || activeTab !== "dashboard") return;
    const conexao = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
    if (conexao?.saveData || /2g/.test(conexao?.effectiveType ?? "")) return;
    // Só código: sem consultas extras nem montagem das planilhas em segundo plano.
    const timers = ["gerenciar-casas", "faturamento", "blogueiros-bonus"].map((id, i) =>
      window.setTimeout(() => {
        if (!document.hidden) prepararAba(id);
      }, 1500 + i * 1100));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, [user?.id, activeTab]);

  const [isChangePasswordOpen, setIsChangePasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [mouseDownOnBackdrop, setMouseDownOnBackdrop] = useState(false);

  const changePasswordMutation = trpc.auth.changePassword.useMutation({
    onSuccess: () => {
      toast.success("Senha atualizada com sucesso!");
      setIsChangePasswordOpen(false);
      setNewPassword("");
      setConfirmPassword("");
    },
    onError: (error) => {
      toast.error(error.message || "Erro ao atualizar senha");
    }
  });

  const handleChangePasswordSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("A senha deve ter no mínimo 6 caracteres!");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("As senhas não coincidem!");
      return;
    }
    changePasswordMutation.mutate({ newPassword });
  };

  const handleRefreshSite = async () => {
    if (isRefreshing) return;
    if (activeTab === "dashboard") {
      if (isEditingActive() || Object.values(salvamentoRelatorios ?? {}).some(r => r?.status === "salvando")) {
        toast.info("Aguarde a edição terminar antes de atualizar."); return;
      }
      setIsRefreshing(true);
      try {
        const ok = await atualizarDashboard(consultas);
        if (ok) toast.success("Dados atualizados!");
        else toast.error("Parte do painel não atualizou. Os dados anteriores foram mantidos.");
      } finally {
        setIsRefreshing(false);
      }
      return;
    }
    setIsRefreshing(true);
    setRefreshKey(prev => prev + 1);
    toast.success("Dados atualizados!");
    setTimeout(() => setIsRefreshing(false), 800);
  };

  // Tabs visíveis para este usuário
  const canUseAdmin = user?.isPrimaryAdmin ?? user?.role === "admin";
  const ambient = usePrimeAmbient();
  const podeGerirOperadores = user?.isPrimaryAdmin === true && user.operadoresVisiveis !== false;
  const podeUsarAreaOperador = user?.podeUsarAreaOperador === true;
  const podeVerRanking = !visualPrime && user?.isPrimaryAdmin === true;
  const menu = visualPrime ? publicTabs.flatMap(tab => {
    if (tab.id === "blogueiros-bonus" || tab.id === "slots") return [];
    if (tab.id !== "gerenciar-casas") return [tab];
    return [tab, { ...publicTabs.find(t => t.id === "blogueiros-bonus")!, group: tab.group }];
  }) : publicTabs;
  const tabs = [
    ...menu.flatMap(tab => tab.id === "dashboard" && podeVerRanking ? [tab, rankingTab] : [tab]),
    ...(podeGerirOperadores ? [operadoresTab] : []),
    ...(podeUsarAreaOperador ? [metasRecebidasTab] : []),
    ...(!emPrevia && user?.role === "user" ? [assinaturaTab] : []),
    ...(!emPrevia && user?.role === "user" && user.subscriptionStatus === "active" && (!user.subscriptionExpiresAt || +new Date(user.subscriptionExpiresAt) > Date.now()) ? [afiliadoTab] : []),
    ...(canUseAdmin ? [adminTab] : []),
  ];

  useEffect(() => {
    localStorage.setItem("lastActiveTab", activeTab);
  }, [activeTab]);

  useEffect(() => {
    if (visualPrime && (activeTab === "ranking" || activeTab === "slots")) setActiveTab("dashboard");
  }, [activeTab]);

  const handleTabChange = (tabId: string) => {
    if (visualPrime && (tabId === "ranking" || tabId === "slots")) return;
    if (user && activeTab !== tabId && !emPrevia) {
      prepararAba(tabId);
      if (tabId === "dashboard") prepararDashboard(consultas);
      else anteciparConsultas(tabId, consultas);
    }
    setActiveTab(tabId);
  };

  // Registra função de navegação global
  useEffect(() => {
    setNavigateFn(handleTabChange);
  }, [activeTab, user, consultas]);

  const renderContent = (tab: string) => {
    const dashboard = <Dashboard mostrarOperadores={podeGerirOperadores} />;
    switch (tab) {
      case "dashboard": return dashboard;
      case "ranking": return podeVerRanking ? <Ranking /> : dashboard;
      case "faturamento": return <Faturamento />;
      case "blogueiros-bonus": return <BlogueirosBonus />;
      case "gasto-proxy": return <GastoProxy />;
      case "gerenciar-casas": return <MinhasOperacoes />;
      case "contas": return <Contas />;
      case "chaves-pix": return <ChavesPix />;
      case "calendario": return <Calendario />;
      case "editar-dados": return <EditarDados />;
      case "slots": return visualPrime ? dashboard : <Slots />;
      case "operadores": return podeGerirOperadores ? <Operadores gestor /> : dashboard;
      case "metas-recebidas": return podeUsarAreaOperador ? <Operadores gestor={false} /> : dashboard;
      case "assinatura": return !emPrevia && user?.role==="user"? <Assinatura />:dashboard;
      case "afiliados": return !emPrevia && user?.role === "user" && user.subscriptionStatus === "active" && (!user.subscriptionExpiresAt || +new Date(user.subscriptionExpiresAt) > Date.now()) ? <Afiliado /> : dashboard;
      case "admin": return canUseAdmin ? <AdminPanel /> : dashboard;
      default: return dashboard;
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center">
        <div className="text-center">
          <div style={{
            width: 48, height: 48,
            border: "3px solid rgba(26,58,143,0.2)",
            borderTopColor: "#1a3a8f",
            borderRadius: "50%",
            animation: "spin 0.8s linear infinite",
            margin: "0 auto 16px",
          }} />
          <p className="text-foreground font-medium">Capital Prime Control</p>
          <p className="text-muted-foreground text-sm">Carregando...</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated || !user) return null;
  if (emPrevia && user.isPrimaryAdmin !== true) return <p role="alert">Prévia restrita ao administrador principal.</p>;

  return (
    <div className="prime-shell relative min-h-screen bg-background flex flex-col md:flex-row w-full" data-ambient-paused={ambient.paused}>
      <PrimeAtmosphere meteoros={visualPrime && activeTab === "dashboard"} fundo={state.fundoUrl} paused={ambient.paused} forceMotion={ambient.forceMotion} />
      <Celebracao />

      {/* ── MOBILE HEADER (ONLY VISIBLE ON MOBILE SCREENS) ── */}
      <div className="md:hidden w-full sticky top-0 z-20">
        <HeaderWithThemeToggle
          nomeApp={state.nomeApp || "CAPITAL PRIME CONTROL"}
          activeTab={activeTab}
          onTabChange={handleTabChange}
          tabs={tabs}
          onRefresh={handleRefreshSite}
          isRefreshing={isRefreshing}
          onChangePasswordClick={() => setIsChangePasswordOpen(true)}
          ambientControl={<AmbientControl {...ambient} />}
        />
      </div>

      {/* ── DESKTOP SIDEBAR (ONLY VISIBLE ON DESKTOP SCREENS) ── */}
      <aside className="prime-sidebar hidden md:flex w-72 h-screen sticky top-0 flex-col flex-shrink-0 z-20" style={{
        background: "linear-gradient(180deg, rgba(7, 14, 32, 0.75) 0%, rgba(15, 30, 69, 0.65) 70%, rgba(5, 11, 24, 0.8) 100%)",
        backdropFilter: "blur(16px)",
        borderRight: "2px solid rgba(212,160,23,0.35)",
        boxShadow: "4px 0 30px rgba(0,0,0,0.3)",
      }}>
        {/* Sidebar Header branding */}
        <div className="prime-sidebar-brand flex items-center gap-3 border-b border-white/5 relative">
          <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-[#d4a017] to-transparent opacity-85" />
          <PrimeEmblem />
          <div className="min-w-0">
            <h1 className="prime-wordmark">CAPITAL PRIME</h1>
            <p className="prime-wordmark-sub">{emPrevia ? "PRÉVIA PRIVADA" : "CONTROL"}</p>
          </div>
        </div>

        {/* Sidebar Scrollable Vertical Navigation Menu */}
        <nav className="prime-side-nav flex-1 min-h-0 overflow-y-auto custom-scrollbar">
          <PrimeNavigation tabs={tabs} activeTab={activeTab} onSelect={handleTabChange} />
        </nav>

        <section className="prime-account-area" aria-label="Conta e atalhos">
          {visualPrime ? <>
            <ContaPrime alterarSenha={() => setIsChangePasswordOpen(true)} nome={user.name || user.email || ""} atualizar={handleRefreshSite} sair={logout} carregando={isRefreshing} />
            <div className="cp-acoes-rodape"><InstallButton /><NotificationCenter atalho /></div>
          </> : <>
          <div className="prime-account-profile">
            {visualPrime ? <PrimeEmblem /> : <img src="/icon.svg" alt="" width="38" height="38" draggable={false} />}
            <div className="min-w-0">
              <p className="prime-account-caption">Logado como</p>
              <p className="prime-account-email" title={user.email || user.name || undefined}>{user.email || user.name}</p>
            </div>
          </div>
          <div className="prime-account-actions" role="group" aria-label="Ações da conta">
            <button type="button" className="prime-account-action" onClick={() => setIsChangePasswordOpen(true)}
              title="Alterar senha" aria-label="Alterar senha">
              <Key size={17} aria-hidden="true" /><span>Senha</span>
            </button>
            <NotificationCenter atalho />
            <DropdownMenu>
              <DropdownMenuTrigger
                type="button"
                className="prime-account-action"
                title="Mais ações"
                aria-label="Mais ações"
              >
                <Ellipsis size={18} aria-hidden="true" />
                <span>Mais</span>
              </DropdownMenuTrigger>
              <DropdownMenuContent side="top" align="start" sideOffset={8} className="rounded-xl border-[#d4a017]/25 bg-[#0f1e45] text-white/85 shadow-xl">
                <DropdownMenuItem
                  onSelect={handleRefreshSite}
                  disabled={isRefreshing}
                  className="min-h-11 px-3 focus:bg-[#d4a017]/15 focus:text-[#f3d078]"
                >
                  <RefreshCw className="text-[#d4a017]" aria-hidden="true" />
                  Recarregar dados
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>

            <button
              type="button"
              onClick={logout}
              className="prime-account-action prime-account-signout"
              title="Sair da conta"
            >
              <LogOut size={17} aria-hidden="true" /><span>Sair</span>
            </button>
          </div>

          <InstallButton />
          </>}
          <AmbientControl {...ambient} />
          <p className="prime-account-update"><RefreshCw size={12} aria-hidden="true" /> Atualizações automáticas</p>
        </section>
      </aside>

      {/* ── MAIN CONTENT AREA ── */}
      <div className="flex-1 flex flex-col min-h-screen overflow-x-hidden relative">
        <main
          ref={pageContainer}
          data-prime-aba={visualPrime ? activeTab : undefined}
          data-prime-page={activeTab === "slots" ? undefined : ""}
          tabIndex={-1}
          className="relative z-10 mx-auto w-full max-w-7xl flex-1 overflow-y-auto p-4 focus:outline-none md:p-8"
        >
          {emPrevia && <div className="previa-aviso">
            <span><b>Teste privado · RC4</b> · Dados reais em leitura. Lançamentos e calendário de teste só nesta aba.</span>
            <a href="https://control-capital-prime.vercel.app/" rel="noreferrer">Voltar ao painel ↗</a>
          </div>}
          <BlocoNotasProvider key={user.id} contaId={user.id}>
            <Suspense fallback={
              <div className="flex items-center justify-center py-24">
                <div style={{ width: 36, height: 36, border: "3px solid rgba(212,160,23,0.2)", borderTopColor: "#d4a017", borderRadius: "50%", animation: "spin 0.8s linear infinite" }} />
              </div>
            }>
              <PageFade target={pageContainer} tab={activeTab} refreshKey={refreshKey}>
                {renderContent(activeTab)}
              </PageFade>
            </Suspense>
          </BlocoNotasProvider>
        </main>
      </div>
      <PrimeScroll target={pageContainer} tab={activeTab} />

      {/* Change Password Modal */}
      {isChangePasswordOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-md"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) {
              setMouseDownOnBackdrop(true);
            }
          }}
          onMouseUp={(e) => {
            if (e.target === e.currentTarget && mouseDownOnBackdrop) {
              setIsChangePasswordOpen(false);
            }
            setMouseDownOnBackdrop(false);
          }}
        >
          <div className="rounded-3xl p-6 max-w-md w-full space-y-5 relative overflow-hidden border border-white/10"
            style={{
              background: "linear-gradient(135deg, rgba(7,14,32,0.98) 0%, rgba(15,30,69,0.95) 100%)",
              boxShadow: "0 25px 50px -12px rgba(212,160,23,0.25)"
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-[#d4a017]/40 to-transparent" />
            
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-[#d4a017]/10 text-[#d4a017] border border-[#d4a017]/30">
                  <Key size={16} />
                </div>
                <h3 className="text-base font-black tracking-tight text-white">Alterar Minha Senha</h3>
              </div>
              <button 
                type="button"
                aria-label="Fechar alteração de senha"
                onClick={() => setIsChangePasswordOpen(false)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-white/40 hover:text-white/80 hover:bg-white/5 transition-all"
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleChangePasswordSubmit} className="space-y-4 pt-2">
              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-wider">Nova Senha</label>
                <input
                  type="password"
                  required
                  placeholder="Mínimo 6 caracteres"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl border border-white/10 bg-black/35 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-[#d4a017]/70"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-bold text-white/40 uppercase tracking-wider">Confirmar Nova Senha</label>
                <input
                  type="password"
                  required
                  placeholder="Repita a nova senha"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="w-full h-11 px-4 rounded-xl border border-white/10 bg-black/35 text-xs text-white placeholder:text-white/20 focus:outline-none focus:border-[#d4a017]/70"
                />
              </div>

              <button
                type="submit"
                disabled={changePasswordMutation.isPending}
                className="w-full h-11 mt-4 rounded-xl bg-[#d4a017] text-[#050b18] hover:bg-[#c39010] text-xs font-black tracking-wider uppercase transition-all shadow-[0_4px_12px_rgba(212,160,23,0.2)] disabled:opacity-50"
              >
                {changePasswordMutation.isPending ? "Salvando..." : "Confirmar Alteração"}
              </button>
            </form>
          </div>
        </div>
      )}

    </div>
  );
}

function App() {
  // Check if we're on the login page
  const isLoginPage = typeof window !== "undefined" && window.location.pathname === "/login";

  return (
    <ErrorBoundary>
      <ThemeProvider defaultTheme="dark" shared={!isLoginPage}>
        <TooltipProvider>
          {isLoginPage ? (
            <Login />
          ) : (
            <SupabaseProvider>
              <AppProvider>
                <Toaster />
                <AppContent />
              </AppProvider>
            </SupabaseProvider>
          )}
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

function ContaPrime({ alterarSenha, nome, atualizar, sair, carregando }: { alterarSenha: () => void; nome: string; atualizar: () => void; sair: () => void; carregando: boolean }) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef<HTMLButtonElement>(null);
  return <DropdownMenu modal={false} open={aberto} onOpenChange={setAberto}>
    <DropdownMenuTrigger
      type="button"
      ref={botao}
      className="cp-perfil"
      title={nome}
      aria-label="Minha conta"
      // Abre ao concluir o clique ou toque, não no início da rolagem.
      onPointerDown={event => {
        if (event.button === 0) event.preventDefault();
      }}
      onClick={event => {
        if (!event.ctrlKey) setAberto(atual => !atual);
      }}
    >
      <PrimeEmblem /><span className="min-w-0"><b className="block text-sm">Minha conta</b><small className="block min-w-0 truncate" title={nome}>{nome}</small></span><Ellipsis size={16} />
    </DropdownMenuTrigger>
    <DropdownMenuContent
      side="top"
      align="start"
      sideOffset={8}
      className="cp-menu-perfil min-w-52 border-white/20 bg-[#19191c] text-white"
      collisionPadding={12}
      onInteractOutside={event => {
        // No próprio botão, somente o clique alterna o menu.
        if (event.target instanceof Node && botao.current?.contains(event.target)) event.preventDefault();
      }}
    >
      <DropdownMenuItem className="min-h-11" disabled={emPrevia} onSelect={alterarSenha}><Key /> Alterar senha {emPrevia && <small>(painel normal)</small>}</DropdownMenuItem>
      <DropdownMenuItem className="min-h-11" onSelect={atualizar} disabled={carregando}><RefreshCw /> Recarregar dados</DropdownMenuItem>
      <DropdownMenuItem className="min-h-11" onSelect={sair}><LogOut /> Sair da conta</DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>;
}

function HeaderWithThemeToggle({
  nomeApp,
  activeTab,
  onTabChange,
  tabs,
  onRefresh,
  isRefreshing,
  onChangePasswordClick,
  ambientControl,
}: {
  nomeApp: string;
  activeTab: string;
  onTabChange: (tabId: string) => void;
  tabs: typeof publicTabs;
  onRefresh: () => void;
  isRefreshing: boolean;
  onChangePasswordClick: () => void;
  ambientControl: React.ReactNode;
}) {
  const { theme, toggleTheme } = useTheme();
  const { logout, user } = useAuth();

  return (
    <div className="relative z-20 border-b border-border sticky top-0" style={{
      background: "linear-gradient(135deg, rgba(7, 14, 32, 0.8) 0%, rgba(15, 30, 69, 0.7) 50%, rgba(21, 39, 87, 0.75) 100%)",
      backdropFilter: "blur(16px)",
      borderBottom: "2px solid rgba(212,160,23,0.35)",
      boxShadow: "0 4px 30px rgba(0,0,0,0.3), 0 1px 0 rgba(255,255,255,0.05)",
    }}>
      {/* Glossy top-border highlight */}
      <div className="absolute top-0 left-0 w-full h-[2px] bg-gradient-to-r from-transparent via-[#d4a017] to-transparent opacity-80" />
      
      <div className="px-4 md:px-8 py-4 flex flex-col md:flex-row items-center justify-between gap-4 md:gap-0">
        
        {/* Left Side: Hexagonal Premium Logo and Badge */}
        <div className="flex items-center gap-3 w-full md:w-1/4 justify-center md:justify-start">
          <div className="relative group cursor-pointer shrink-0">
            <div className="absolute -inset-1.5 rounded-xl blur-lg opacity-30 group-hover:opacity-60 transition duration-500"
              style={{ background: "linear-gradient(135deg, #d4a017, #f97316)" }}
            />
            <div className="relative flex items-center justify-center"
              style={{
                width: 42, height: 42,
                background: "linear-gradient(145deg, #241400, #0d0500)",
                borderRadius: 12,
                border: "1.5px solid rgba(243,208,120,0.65)",
                boxShadow: "0 0 20px rgba(212,160,23,0.45)",
                flexShrink: 0,
              }}
            >
              {visualPrime ? <PrimeEmblem /> : <Crown style={{ color: "#ffe9a8", filter: "drop-shadow(0 0 12px rgba(243,208,120,0.95))" }}
                size={20} strokeWidth={2} className="group-hover:scale-110 transition duration-300"
              />}
            </div>
          </div>
          <div className="hidden lg:flex flex-col">
            <span className="text-[10px] uppercase font-bold tracking-[0.2em] text-[#d4a017]">Premium Client</span>
            <span className="text-[11px] text-white/60 font-medium">Dashboard v2026</span>
          </div>
        </div>

        {/* Center: Large, Elegant & Professional Title */}
        <div className="flex flex-col items-center justify-center text-center flex-1 w-full md:w-2/4">
          <div className="relative group">
            <h1 className="font-extrabold tracking-[0.25em] uppercase transition-all duration-300 hover:scale-[1.02]" style={{
              color: "#ffffff",
              fontSize: "clamp(1.5rem, 3.5vw, 2.4rem)",
              textShadow: "0 0 20px rgba(212,160,23,0.35)",
              background: "linear-gradient(135deg, #ffffff 10%, #f3d078 50%, #ffffff 90%)",
              WebkitBackgroundClip: "text",
              WebkitTextFillColor: "transparent",
              lineHeight: 1.1,
              fontWeight: 900,
            }}>
              CAPITAL PRIME
            </h1>
          </div>
          <div className="flex items-center gap-3 mt-1">
            <span className="w-8 h-[1px]" style={{ background: "linear-gradient(to right, transparent, rgba(212,160,23,0.5))" }}></span>
            <p className="text-[#d4a017]" style={{
              fontSize: "clamp(0.65rem, 1.2vw, 0.8rem)",
              letterSpacing: "0.5em",
              fontWeight: 800,
              textTransform: "uppercase",
              textShadow: "0 0 10px rgba(212,160,23,0.5)",
              marginRight: "-0.5em" /* Compensa o letter-spacing da última letra */
            }}>
              CONTROL
            </p>
            <span className="w-8 h-[1px]" style={{ background: "linear-gradient(to left, transparent, rgba(212,160,23,0.5))" }}></span>
          </div>
        </div>

        {/* Right Side: Account and Utility Actions */}
        <div className={visualPrime ? "cp-cabecalho-conta flex flex-wrap items-center gap-2 justify-center" : "flex flex-wrap items-center gap-1.5 sm:gap-2 w-full md:w-1/4 justify-center md:justify-end"}>
          {!visualPrime && user && (
            <div className="hidden sm:flex flex-col text-right mr-1">
              <span className="text-[10px] text-white/40 uppercase tracking-wider font-semibold">Logado como</span>
              <span className="text-xs font-semibold text-white/80">{user.email || user.name}</span>
            </div>
          )}

          <div className="h-6 w-[1px] bg-white/10 hidden sm:block"></div>

          {visualPrime && user && <><ContaPrime alterarSenha={onChangePasswordClick} nome={user.name || user.email || ""} atualizar={onRefresh} sair={logout} carregando={isRefreshing} /><InstallButton variant="compact" /></>}
          {!visualPrime && user && (
            <button
              onClick={onChangePasswordClick}
              className="p-2 rounded-xl transition-all duration-300 min-h-[42px] min-w-[42px] flex items-center justify-center hover:scale-105 active:scale-95"
              style={{
                color: "#d4a017",
                background: "rgba(212,160,23,0.08)",
                border: "1px solid rgba(212,160,23,0.2)",
              }}
              title="Alterar Senha"
              aria-label="Alterar Senha"
            >
              <Key size={18} />
            </button>
          )}

          <NotificationCenter />

          {!visualPrime && <button
            onClick={onRefresh}
            disabled={isRefreshing}
            className="p-2 rounded-xl transition-all duration-300 min-h-[42px] min-w-[42px] flex items-center justify-center hover:scale-105 active:scale-95"
            style={{
              color: "#d4a017",
              background: "rgba(212,160,23,0.08)",
              border: "1px solid rgba(212,160,23,0.2)",
            }}
            title="Atualizar dados"
            aria-label="Atualizar"
          >
            <RefreshCw size={18} className={isRefreshing ? "animate-spin" : ""} />
          </button>}

          <button
            onClick={toggleTheme}
            className="p-2 rounded-xl transition-all duration-300 min-h-[42px] min-w-[42px] flex items-center justify-center hover:bg-white/10 hover:scale-105 active:scale-95"
            style={{
              color: "rgba(255,255,255,0.85)",
              background: "rgba(255,255,255,0.05)",
              border: "1px solid rgba(255,255,255,0.08)",
              boxShadow: "0 4px 12px rgba(0,0,0,0.15)"
            }}
            title={`Alternar para modo ${theme === "light" ? "noturno" : "claro"}`}
            aria-label="Alternar tema"
          >
            {theme === "light" ? <Moon size={19} /> : <Sun size={19} />}
          </button>

          {!visualPrime && <button
            onClick={logout}
            className="p-2 rounded-xl transition-all duration-300 min-h-[42px] min-w-[42px] flex items-center justify-center hover:bg-red-500/20 hover:scale-105 active:scale-95"
            style={{
              color: "#ff6b6b",
              background: "rgba(229,62,62,0.08)",
              border: "1px solid rgba(229,62,62,0.2)",
              boxShadow: "0 4px 12px rgba(229,62,62,0.05)"
            }}
            title="Fazer logout"
            aria-label="Fazer logout"
          >
            <LogOut size={19} />
          </button>}

          <div className="md:hidden">
            <MobileNav tabs={tabs} activeTab={activeTab} onTabChange={onTabChange} ambientControl={ambientControl} />
          </div>
        </div>

      </div>
    </div>
  );
}

export default App;
