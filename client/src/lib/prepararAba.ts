import type { trpc } from "@/lib/trpc";
import { carregarDashboard } from "./abrirDashboard";

const modulos = new Map<string, () => Promise<unknown>>([["dashboard", carregarDashboard]]);
export function registrarAba<T>(id: string, importar: () => Promise<T>) {
  let pendente: Promise<T> | undefined;
  const carregar = () => pendente ??= importar().catch(erro => {
    pendente = undefined;
    throw erro;
  });
  modulos.set(id, carregar);
  return carregar;
}

export function prepararAba(id: string) {
  void modulos.get(id === "metas-recebidas" ? "operadores" : id)?.().catch(() => {});
}

// O cache da sessão compartilha a requisição com a tela e respeita invalidações.
export function anteciparConsultas(id: string, utils: ReturnType<typeof trpc.useUtils>) {
  const opcoes = { staleTime: 5000 };
  switch (id) {
    case "faturamento":
      void utils.gastosProxy.list.prefetch(undefined, opcoes);
      void utils.receitas.list.prefetch(undefined, opcoes);
      break;
    case "blogueiros-bonus": void utils.receitas.list.prefetch(undefined, opcoes); break;
    case "gasto-proxy": void utils.gastosProxy.list.prefetch(undefined, opcoes); break;
    case "calendario": void utils.plataformas.list.prefetch(undefined, opcoes); break;
    case "contas":
      void utils.contas.list.prefetch(undefined, opcoes);
      void utils.chavesPix.list.prefetch(undefined, opcoes);
      break;
    case "chaves-pix":
      void utils.chavesPix.list.prefetch(undefined, opcoes);
      void utils.pixTags.list.prefetch(undefined, opcoes);
      break;
  }
}
