import { trpc } from "@/lib/trpc";
import { UNAUTHED_ERR_MSG } from '@shared/const';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { httpBatchLink, splitLink, TRPCClientError } from "@trpc/client";
import { createRoot } from "react-dom/client";
import superjson from "superjson";
import App from "./App";
import { getLoginUrl } from "./const";
import { isEditingActive } from "./lib/syncLock";
import { destinoNovo, receberMudanca } from "./lib/endereco";
import { iniciarAutoUpdate } from "./lib/autoUpdate";
import "./index.css";
import { emPrevia, visualPrime } from "./previa/modo";
import { laboratorio } from "./previa/laboratorio";

if (visualPrime) {
  document.documentElement.dataset.primeTeste = "on";
  void import("./previa/identidade.css");
  void import("./previa/celular.css");
}
if (emPrevia) {
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void trpcClient.auth.me.query().then(perfil => {
      if (perfil?.isPrimaryAdmin !== true) window.location.replace("/login");
    }).catch(() => window.location.replace("/login"));
  });
}

// Sincronização automática entre dispositivos, SEM atrapalhar a edição:
// - Atualiza a cada 12s (sincroniza dados entre computadores/celular)
// - PAUSA o polling enquanto o usuário está digitando/editando (trava de edição)
// - Atualiza ao voltar para a aba e ao reconectar
// - Cada ação (criar/editar/finalizar) já atualiza via refetch após a mutação
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchInterval: () => (isEditingActive() ? false : 12000),
      refetchIntervalInBackground: false,
      refetchOnWindowFocus: true,
      refetchOnReconnect: true,
      staleTime: 5000,
    },
  },
});

const redirectToLoginIfUnauthorized = (error: unknown) => {
  if (!(error instanceof TRPCClientError)) return;
  if (typeof window === "undefined") return;

  const isUnauthorized = error.message === UNAUTHED_ERR_MSG;

  if (!isUnauthorized) return;

  window.location.href = getLoginUrl();
};

queryClient.getQueryCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.query.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Query Error]", error);
  }
});

queryClient.getMutationCache().subscribe(event => {
  if (event.type === "updated" && event.action.type === "error") {
    const error = event.mutation.state.error;
    redirectToLoginIfUnauthorized(error);
    console.error("[API Mutation Error]", error);
  }
});

const lote = () => httpBatchLink<import("../../server/routers").AppRouter>({
  url: "/api/trpc",
  transformer: superjson,
  fetch(input, init) { return globalThis.fetch(input, { ...init, credentials: "include" }); }
});

// Não deixar o resumo do time, notificações ou calendário segurarem a planilha.
const financeiras = new Set(["relatorios.list","receitas.list","gastosProxy.list"]);
const secundarias = new Set(["settings.get","relatorios.ordem","notasRede.list","plataformas.list","operadores.resumoEquipe","push.historico","push.publicKey","push.soCelular"]);
const trpcClient = trpc.createClient({
  links: [
    ...(emPrevia ? [laboratorio] : []),
    splitLink({
      condition: op => op.type === "query" && financeiras.has(op.path),
      true: lote(),
      false: splitLink({ condition: op => op.type === "query" && secundarias.has(op.path), true: lote(), false: lote() }),
    }),
  ],
});

// Um endereço só: quem abrir o antigo vai para capitalprime.site.
const novoEndereco = destinoNovo(window.location, window.localStorage);
if (novoEndereco) window.location.replace(novoEndereco);
else {
  if (receberMudanca(window.location.hash, window.localStorage))
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
  createRoot(document.getElementById("root")!).render(
    <trpc.Provider client={trpcClient} queryClient={queryClient}>
      <QueryClientProvider client={queryClient}>
        <App />
      </QueryClientProvider>
    </trpc.Provider>
  );
}

// Auto-update: recarrega o app quando uma nova versão é publicada (todos pegam as atualizações)
if (!emPrevia && !novoEndereco) iniciarAutoUpdate();

// Registra o service worker (necessário para notificações push no celular)
if (!emPrevia && "serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}

// Captura o evento de instalação do app (PWA) para o botão "Instalar app"
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  (window as any).__deferredInstallPrompt = e;
  window.dispatchEvent(new Event("pwa-installable"));
});
