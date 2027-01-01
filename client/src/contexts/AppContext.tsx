import { createContext, useCallback, useContext, useState, useEffect, useRef } from "react";
import { replaceEqualDeep } from "@tanstack/react-query";
import { AppState, CasaData, RelatorioData } from "@/lib/types";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { celebrar } from "@/lib/celebrar";
import { criarFilaSalvamentoRelatorios, type SalvamentoRelatorios } from "@/lib/salvamentoRelatorios";
import { isEditingActive } from "@/lib/syncLock";
import { valorRecebidoDoReembolso } from "@shared/reembolso";
import { diaEmBrasilia } from "@shared/meta-faturamento";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";

interface AppContextType {
  state: AppState;
  addCasa: (casa: Omit<CasaData, "id" | "criadoEm">) => Promise<boolean>;
  updateCasa: (id: string, casa: Partial<CasaData>) => Promise<boolean>;
  deleteCasa: (id: string) => void;
  finalizarCasa: (id: string) => void;
  restaurarCasa: (id: string) => void;
  esvaziarLixeiraCasas: () => void;
  deletePermanentementeCasa: (id: string) => void;
  addRelatorio: (relatorio: Omit<RelatorioData, "id" | "criadoEm">, iniciarMeta?: boolean) => Promise<boolean>;
  updateRelatorio: (id: string, relatorio: Partial<RelatorioData>) => void;
  registrarReembolso: (id: string, valor: number, concluir: boolean) => Promise<boolean>;
  salvamentoRelatorios?: SalvamentoRelatorios;
  deleteRelatorio: (id: string) => void;
  finalizarRelatorio: (id: string) => void;
  finalizarRelatorioComJogos: (id: string, jogos: string, compartilhamento?: { texto: string }, finalizarMeta?: boolean) => Promise<boolean>;
  reutilizarRelatorio: (id: string) => void;
  duplicarRelatorio: (id: string) => void;
  ordemRelatorios: string[] | undefined;
  salvandoOrdemRelatorios: boolean;
  reordenarRelatorios: (ids: string[]) => Promise<string[]>;
  esvaziarLixeira: () => void;
  updateAppName: (nome: string) => void;
  updateCorPrimaria: (cor: string) => void;
  updateFundo: (url: string) => void;
  updateLogo: (url: string) => void;
  calculateTotalLucros: () => number;
  isLoading: boolean;
  relatoriosSincronizadosEm?: number;
  carregandoRelatorios?: boolean;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const STORAGE_KEY = "cpa-app-state";
const RELATORIOS_FINALIZADOS_EM_KEY = "relatorios-finalizados-em-v1";

export function useAcoesBlocoNotas(contaId: number, aberto: boolean) {
  const utils = trpc.useUtils();
  const consulta = trpc.blocoNotas.obter.useQuery({ contaId }, { enabled: aberto, staleTime: 15_000 });
  const salvar = trpc.blocoNotas.salvar.useMutation({ networkMode: "always" });
  const confirmar = useCallback(async (nota: inferRouterOutputs<AppRouter>["blocoNotas"]["obter"]) => {
    await utils.blocoNotas.obter.cancel({ contaId });
    utils.blocoNotas.obter.setData({ contaId }, anterior =>
      anterior && anterior.revisao > nota.revisao ? anterior : nota);
  }, [contaId, utils]);
  return { consulta, salvar, confirmar };
}

export function useMetaFaturamento() {
  const utils = trpc.useUtils();
  const consulta = trpc.faturamentoMeta.get.useQuery(undefined, { staleTime: 60_000 });
  const salvar = trpc.faturamentoMeta.salvar.useMutation({
    onSuccess: meta => { utils.faturamentoMeta.get.setData(undefined, meta); },
  });
  const registrarAviso = trpc.faturamentoMeta.registrarAviso.useMutation({ retry: 1 });
  return { consulta, salvar, registrarAviso };
}

export function useVisibilidadeOperadores() {
  const utils = trpc.useUtils();
  return trpc.admin.operadoresVisiveis.useMutation({
    onSuccess: async ({ visivel }) => {
      await utils.auth.me.cancel();
      utils.auth.me.setData(undefined, atual => atual?.isPrimaryAdmin
        ? { ...atual, operadoresVisiveis: visivel } : atual);
      void utils.auth.me.invalidate();
    },
  });
}

export function useAcoesReceitasManuais() {
  const utils = trpc.useUtils();
  const atualizarLista = () => { void utils.receitas.list.invalidate(); };
  return {
    criar: trpc.receitas.create.useMutation({ onSuccess: receita => {
      utils.receitas.list.setData(undefined, anteriores => anteriores
        ? [receita, ...anteriores.filter(r => r.id !== receita.id)] : anteriores);
      atualizarLista();
    } }),
    editar: trpc.receitas.update.useMutation({ onSuccess: ({ receita }) => {
      if (receita) utils.receitas.list.setData(undefined, anteriores => anteriores?.map(r => r.id === receita.id ? receita : r));
      atualizarLista();
    } }),
    excluir: trpc.receitas.delete.useMutation({ onSuccess: (_, { id }) => {
      utils.receitas.list.setData(undefined, anteriores => anteriores?.filter(r => r.id !== id));
      atualizarLista();
    } }),
  };
}

export function useAcoesEquipeOperadores() {
  const utils = trpc.useUtils();
  const atualizarEquipe = () => { void utils.operadores.equipe.invalidate(); };
  const atualizarMinhasMetas = () => { void utils.operadores.minhasMetas.invalidate(); };
  const atualizarPlanilha = (meta: { id: string }) => {
    void utils.operadores.minhaMeta.invalidate({ id: meta.id });
    atualizarMinhasMetas();
  };
  const confirmarPlanilha = (meta: inferRouterOutputs<AppRouter>["operadores"]["minhaMeta"]) => {
    utils.operadores.minhaMeta.setData({ id: meta.id }, meta);
    atualizarMinhasMetas();
  };
  const confirmarAcompanhamento = (meta: inferRouterOutputs<AppRouter>["operadores"]["equipe"]["metas"][number]) => {
    utils.operadores.equipe.setData(undefined, equipe => equipe && {
      ...equipe, metas: equipe.metas.map(item => item.id === meta.id ? meta : item),
    });
    void utils.operadores.resumoEquipe.invalidate();
    atualizarEquipe();
  };
  return {
    cadastrar: trpc.operadores.cadastrar.useMutation({ onSuccess: atualizarEquipe }),
    desativar: trpc.operadores.desativar.useMutation({ onSuccess: atualizarEquipe }),
    enviar: trpc.operadores.enviar.useMutation({ onSuccess: atualizarEquipe }),
    iniciar: trpc.operadores.iniciar.useMutation({ onSuccess: atualizarPlanilha }),
    salvar: trpc.operadores.salvar.useMutation({
      onSuccess: confirmarPlanilha,
    }),
    atualizarPrevia: trpc.operadores.atualizarPrevia.useMutation(),
    pedirEdicao: trpc.operadores.pedirEdicao.useMutation({ onSuccess: confirmarPlanilha }),
    alterarLixeira: trpc.operadores.alterarLixeira.useMutation({
      onSuccess: async meta => {
        await utils.operadores.equipe.cancel();
        void utils.operadores.acompanhar.invalidate({ id: meta.id });
        confirmarAcompanhamento(meta);
      },
      onError: atualizarEquipe,
    }),
    editarAcompanhamento: trpc.operadores.editarAcompanhamento.useMutation({
      onSuccess: async meta => {
        await utils.operadores.equipe.cancel();
        await utils.operadores.acompanhar.cancel({ id: meta.id });
        utils.operadores.acompanhar.setData({ id: meta.id }, { ...meta, previa: null });
        confirmarAcompanhamento(meta);
      },
      onError: (_, { id }) => {
        void utils.operadores.acompanhar.invalidate({ id });
        atualizarEquipe();
      },
    }),
    liberarEdicao: trpc.operadores.liberarEdicao.useMutation({ onSuccess: meta => {
      utils.operadores.acompanhar.setData({ id: meta.id }, { ...meta, previa: null });
      atualizarEquipe();
      void utils.operadores.resumoEquipe.invalidate();
    } }),
  };
}

const initialState: AppState = {
  casas: [],
  relatorios: [],
  totalLucros: 0,
  nomeApp: "RUAN DARK CPA",
  corPrimaria: "#2563EB",
  fundoUrl: "/fundo.png",
  logoUrl: "",
};

// O polling pode mudar a ordem ou recriar datas. Compare por ID, inclusive as
// linhas, sem depender de atualizadoEm (o cache otimista também recebe patches).
function reconciliarLista<T extends { id: string }>(
  atuais: T[],
  recebidos: T[],
  protegidos?: ReadonlySet<string>,
): T[] {
  const porId = new Map(atuais.map(item => [item.id, item]));
  const proximos = recebidos.map(item => {
    const anterior = porId.get(item.id);
    if (!anterior) return item;
    if (protegidos?.has(item.id)) return anterior;
    return replaceEqualDeep(anterior, item);
  });
  // Uma leitura em trânsito também pode omitir o registro em gravação.
  if (protegidos?.size) {
    const ids = new Set(recebidos.map(item => item.id));
    atuais.forEach((item, indice) => {
      if (protegidos.has(item.id) && !ids.has(item.id)) proximos.splice(indice, 0, item);
    });
  }
  return proximos.length === atuais.length && proximos.every((item, i) => item === atuais[i])
    ? atuais : proximos;
}

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initialState);
  const [isLoading, setIsLoading] = useState(true);
  const [publicouRelatorios, marcarRelatorios] = useState(false);
  const casasEmGravacao = useRef(new Map<string, number>());
  const [salvamentoRelatorios, setSalvamentoRelatorios] = useState<SalvamentoRelatorios>({});
  const temGravacaoPendente = Object.values(salvamentoRelatorios).some(salvamento => salvamento?.status === "salvando");
  
  // Queries tRPC
  const casasQuery = trpc.casas.list.useQuery(undefined, {
    enabled: true,
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
    refetchOnWindowFocus: false,
  });
  
  const relatoriosQuery = trpc.relatorios.list.useQuery(undefined, {
    enabled: true,
    staleTime: 1000 * 60 * 5, // Cache for 5 minutes
    refetchOnWindowFocus: false,
    refetchOnReconnect: !temGravacaoPendente,
    refetchInterval: () => (temGravacaoPendente || isEditingActive() ? false : 12000),
  });

  const settingsQuery = trpc.settings.get.useQuery(undefined, { staleTime: 30_000, refetchInterval: 60_000 });
  const ordemRelatoriosQuery = trpc.relatorios.ordem.useQuery(undefined, { retry: false, staleTime: 15_000, refetchInterval: 30_000 });

  // Mutations tRPC
  const createCasaMutation = trpc.casas.create.useMutation();
  const updateCasaMutation = trpc.casas.update.useMutation();
  const deleteCasaMutation = trpc.casas.delete.useMutation();
  
  const createRelatorioMutation = trpc.relatorios.create.useMutation();
  const updateRelatorioMutation = trpc.relatorios.update.useMutation();
  const deleteRelatorioMutation = trpc.relatorios.delete.useMutation();
  const [filaSalvamentoRelatorios] = useState(() =>
    criarFilaSalvamentoRelatorios<Parameters<typeof updateRelatorioMutation.mutateAsync>[0]>(
      (id, salvamento) => setSalvamentoRelatorios(atual => ({ ...atual, [id]: salvamento })),
      () => { void relatoriosQuery.refetch(); },
    ),
  );
  const gravarRelatorio = (patch: Parameters<typeof updateRelatorioMutation.mutateAsync>[0]) =>
    filaSalvamentoRelatorios.enfileirar(patch, updateRelatorioMutation.mutateAsync);
  
  const updateSettingsMutation = trpc.settings.update.useMutation({
    onSettled: () => utils.settings.get.invalidate(),
  });

  // Sincroniza o CACHE do tRPC junto com as atualizações otimistas — evita que uma
  // recarga de outra entidade (casas/settings) reconstrua a lista a partir de dados
  // antigos e faça os ciclos salvos "sumirem".
  const utils = trpc.useUtils();
  const reordenarRelatoriosMutation = trpc.relatorios.reordenar.useMutation({
    onMutate: async ({ ids }) => {
      await utils.relatorios.ordem.cancel();
      const anterior = utils.relatorios.ordem.getData();
      utils.relatorios.ordem.setData(undefined, ids);
      return { anterior };
    },
    onError: (_error, _input, context) => {
      if (context?.anterior) utils.relatorios.ordem.setData(undefined, context.anterior);
    },
    onSuccess: async ids => {
      await utils.relatorios.ordem.cancel();
      utils.relatorios.ordem.setData(undefined, ids);
    },
  });
  const patchRelCache = (id: string, patch: Record<string, unknown>) =>
    utils.relatorios.list.setData(undefined, (old: any) =>
      (old || []).map((r: any) => (r.id === id ? { ...r, ...patch } : r))
    );
  const removeRelCache = (id: string) =>
    utils.relatorios.list.setData(undefined, (old: any) => (old || []).filter((r: any) => r.id !== id));
  const patchCasaCache = (id: string, patch: Record<string, unknown>) => {
    void utils.casas.list.cancel();
    utils.casas.list.setData(undefined, (old: any) =>
      (old || []).map((c: any) => (c.id === id ? { ...c, ...patch } : c))
    );
  };
  const removeCasaCache = (id: string) =>
    utils.casas.list.setData(undefined, (old: any) => (old || []).filter((c: any) => c.id !== id));

  // NOTA: as notificações push (meta iniciada / ciclo finalizado / meta finalizada)
  // são disparadas no SERVIDOR (server/routers.ts), não aqui. Isso garante entrega
  // confiável independente do cache do PWA e funciona a partir de qualquer dispositivo.

  // Cada consulta publica o que já recebeu, sem repor as outras fatias do estado.
  useEffect(() => {
    if (!casasQuery.data) return;
    const protegidas = new Set(casasEmGravacao.current.keys());
    const casas = casasQuery.data.map((casa: any) => ({
      ...casa,
      meta: casa.meta ? Number(casa.meta) : 0,
      metaRecarga: casa.metaRecarga == null ? null : Number(casa.metaRecarga),
      salarioRecarga: casa.salarioRecarga == null ? null : Number(casa.salarioRecarga),
      media: casa.media ? Number(casa.media) : 0,
      redeNome: casa.redeNome || "",
      reembolso: casa.reembolso || null,
      reembolsadoEm: casa.reembolsadoEm instanceof Date ? casa.reembolsadoEm.toISOString() : casa.reembolsadoEm,
      prazo: casa.prazo || "",
      linkContaFilha: casa.linkContaFina || "",
      criadoEm: casa.criadoEm instanceof Date ? casa.criadoEm.toISOString() : casa.criadoEm,
    })) as CasaData[];
    setState(prev => {
      const lista = reconciliarLista(prev.casas, casas, protegidas);
      return lista === prev.casas ? prev : { ...prev, casas: lista };
    });
  }, [casasQuery.data]);

  useEffect(() => {
    if (!relatoriosQuery.data) return;
    // A confirmação não deve reaplicar uma resposta antiga. Em caso de erro,
    // a fila já solicita uma nova leitura após a última gravação.
    const protegidos = new Set(Object.keys(salvamentoRelatorios)
      .filter(id => salvamentoRelatorios[id]?.status === "salvando"));

    // Carregar prazos locais (salvo em localStorage por ID do relatório)
    const prazosLocais: Record<string, string> = (() => {
      try { return JSON.parse(localStorage.getItem("relatorio-prazos-v1") || "{}"); } catch { return {}; }
    })();

    const finalizadosEmLocais: Record<string, string> = (() => {
      try { return JSON.parse(localStorage.getItem(RELATORIOS_FINALIZADOS_EM_KEY) || "{}"); } catch { return {}; }
    })();

    const relatorios = relatoriosQuery.data.map((rel: any) => ({
      ...rel,
      cooperacao: rel.cooperacao ? Number(rel.cooperacao) : 0,
      valorReembolso: rel.valorReembolso == null ? null : Number(rel.valorReembolso),
      // Usa prazo do DB se existir, senão usa o salvo localmente
      prazo: rel.prazo || prazosLocais[rel.id] || "",
      finalizadoEm: (rel.finalizadoEm instanceof Date ? rel.finalizadoEm.toISOString() : rel.finalizadoEm)
        || finalizadosEmLocais[rel.id] || undefined,
      rows: rel.rows || [],
      jogos: rel.jogos || undefined,
      reembolso: rel.reembolso || null,
      reembolsadoEm: rel.reembolsadoEm instanceof Date ? rel.reembolsadoEm.toISOString() : rel.reembolsadoEm,
      criadoEm: rel.criadoEm instanceof Date ? rel.criadoEm.toISOString() : rel.criadoEm,
      atualizadoEm: rel.atualizadoEm instanceof Date ? rel.atualizadoEm.toISOString() : rel.atualizadoEm,
    })) as RelatorioData[];
    setState(prev => {
      const lista = reconciliarLista(prev.relatorios, relatorios, protegidos);
      return lista === prev.relatorios ? prev : { ...prev, relatorios: lista };
    });
    marcarRelatorios(true);
  }, [relatoriosQuery.data]);

  useEffect(() => {
    const settings = settingsQuery.data;
    if (!settings) return;
    const valores = {
      nomeApp: settings.nomeApp || initialState.nomeApp,
      corPrimaria: settings.corPrimaria || initialState.corPrimaria,
      fundoUrl: settings.fundoUrl || "",
      logoUrl: settings.logoUrl || "",
    };
    setState(prev => prev.nomeApp === valores.nomeApp && prev.corPrimaria === valores.corPrimaria
      && prev.fundoUrl === valores.fundoUrl && prev.logoUrl === valores.logoUrl
      ? prev : { ...prev, ...valores });
  }, [settingsQuery.data]);

  // Só confirme os totais no mesmo ciclo que publica os dados da última consulta.
  useEffect(() => {
    setIsLoading(Boolean(casasQuery.isLoading || relatoriosQuery.isLoading || settingsQuery.isLoading));
  }, [casasQuery.isLoading, relatoriosQuery.isLoading, settingsQuery.isLoading]);

  // Migração única: envia para o banco os prazos e finalizadoEm que só existiam no localStorage
  const prazosMigrados = useRef(false);
  useEffect(() => {
    if (prazosMigrados.current) return;
    if (!relatoriosQuery.data) return;
    let prazosLocais: Record<string, string> = {};
    let finalizadosLocais: Record<string, string> = {};
    try { prazosLocais = JSON.parse(localStorage.getItem("relatorio-prazos-v1") || "{}"); } catch {}
    try { finalizadosLocais = JSON.parse(localStorage.getItem(RELATORIOS_FINALIZADOS_EM_KEY) || "{}"); } catch {}

    const pendentes = (relatoriosQuery.data as any[])
      .map((rel) => {
        const patch: any = { id: rel.id };
        let temAlgo = false;
        if (!rel.prazo && prazosLocais[rel.id]) { patch.prazo = prazosLocais[rel.id]; temAlgo = true; }
        if (!rel.finalizadoEm && finalizadosLocais[rel.id]) { patch.finalizadoEm = finalizadosLocais[rel.id]; temAlgo = true; }
        return temAlgo ? patch : null;
      })
      .filter(Boolean) as any[];

    if (pendentes.length === 0) { prazosMigrados.current = true; return; }
    prazosMigrados.current = true;
    void utils.relatorios.list.cancel();
    pendentes.forEach(gravarRelatorio);
    filaSalvamentoRelatorios.solicitarReconciliacao();
  }, [relatoriosQuery.data]);

  const addCasa = async (casa: Omit<CasaData, "id" | "criadoEm">) => {
    try {
      const result = await createCasaMutation.mutateAsync({
        nome: casa.nome,
        login: casa.login,
        senha: casa.senha,
        redeNome: casa.redeNome,
        media: casa.media?.toString(),
        linkCasa: casa.linkCasa,
        linkContaFina: casa.linkContaFilha,
        meta: casa.meta?.toString(),
        metaRecarga: casa.metaRecarga == null ? casa.metaRecarga : String(casa.metaRecarga),
        salarioRecarga: casa.salarioRecarga == null ? casa.salarioRecarga : String(casa.salarioRecarga),
        prazo: casa.prazo,
      });
      // Anexa a casa nova ao cache (sem refetch da lista toda = bem mais rápido)
      if (result && (result as any).id) {
        void utils.casas.list.cancel();
        utils.casas.list.setData(undefined, (old: any) => {
          const lista = old || [];
          return lista.some((c: any) => c.id === (result as any).id) ? lista : [...lista, result];
        });
        return true;
      }
      await casasQuery.refetch();
      return false;
    } catch (error) {
      console.error("Erro ao criar casa:", error);
      return false;
    }
  };

  // Várias alterações na mesma casa podem terminar fora de ordem.
  const gravarCasa = async (patch: Parameters<typeof updateCasaMutation.mutateAsync>[0]) => {
    const fila = casasEmGravacao.current;
    fila.set(patch.id, (fila.get(patch.id) ?? 0) + 1);
    try {
      return await updateCasaMutation.mutateAsync(patch);
    } finally {
      const restantes = fila.get(patch.id)! - 1;
      if (restantes) fila.set(patch.id, restantes);
      else fila.delete(patch.id);
    }
  };

  const updateCasa = async (id: string, updates: Partial<CasaData>) => {
    const metaRecarga = updates.metaRecarga == null ? updates.metaRecarga : String(updates.metaRecarga);
    const salarioRecarga = updates.salarioRecarga == null ? updates.salarioRecarga : String(updates.salarioRecarga);
    // ATUALIZAÇÃO OTIMISTA: aplica as mudanças na hora
    setState((prev) => ({
      ...prev,
      casas: prev.casas.map((c) => (c.id === id ? { ...c, ...updates } : c)),
    }));
    patchCasaCache(id, {
      ...(updates.nome !== undefined ? { nome: updates.nome } : {}),
      ...(updates.login !== undefined ? { login: updates.login } : {}),
      ...(updates.senha !== undefined ? { senha: updates.senha } : {}),
      ...(updates.redeNome !== undefined ? { redeNome: updates.redeNome } : {}),
      ...(updates.media !== undefined ? { media: updates.media?.toString() } : {}),
      ...(updates.linkCasa !== undefined ? { linkCasa: updates.linkCasa } : {}),
      ...(updates.linkContaFilha !== undefined ? { linkContaFina: updates.linkContaFilha } : {}),
      ...(updates.meta !== undefined ? { meta: updates.meta?.toString() } : {}),
      ...(metaRecarga !== undefined ? { metaRecarga } : {}),
      ...(salarioRecarga !== undefined ? { salarioRecarga } : {}),
      ...(updates.prazo !== undefined ? { prazo: updates.prazo } : {}),
      ...(updates.status !== undefined ? { status: updates.status } : {}),
      ...(updates.reembolso !== undefined ? { reembolso: updates.reembolso } : {}),
      ...(updates.reembolsadoEm !== undefined ? {
        reembolsadoEm: updates.reembolsadoEm ? new Date(updates.reembolsadoEm) : null,
      } : {}),
    });
    return gravarCasa({
      id,
      nome: updates.nome,
      login: updates.login,
      senha: updates.senha,
      redeNome: updates.redeNome,
      media: updates.media?.toString(),
      linkCasa: updates.linkCasa,
      linkContaFina: updates.linkContaFilha,
      meta: updates.meta?.toString(),
      metaRecarga,
      salarioRecarga,
      prazo: updates.prazo,
      status: updates.status,
      reembolso: updates.reembolso,
      reembolsadoEm: updates.reembolsadoEm,
    }).then(() => true).catch((error) => {
      console.error("Erro ao atualizar casa:", error);
      void casasQuery.refetch();
      return false;
    });
  };

  // Muda só o status da casa na hora (deletar/restaurar/finalizar) — tela + cache
  const setCasaStatusOtimista = (id: string, status: string, extra?: Partial<CasaData>) => {
    setState((prev) => ({
      ...prev,
      casas: prev.casas.map((c) => (c.id === id ? { ...c, status: status as any, ...extra } : c)),
    }));
    patchCasaCache(id, { status, ...(extra as Record<string, unknown>) });
  };

  const deleteCasa = async (id: string) => {
    setCasaStatusOtimista(id, "lixeira");
    gravarCasa({ id, status: "lixeira" as any }).catch((error) => {
      console.error("Erro ao deletar casa:", error);
      toast.error("Não foi possível mover a casa para a lixeira.");
      casasQuery.refetch();
    });
  };

  const restaurarCasa = async (id: string) => {
    setCasaStatusOtimista(id, "ativa");
    gravarCasa({ id, status: "ativa" }).catch((error) => {
      console.error("Erro ao restaurar casa:", error);
      toast.error("Não foi possível restaurar a casa.");
      casasQuery.refetch();
    });
  };

  const deletePermanentementeCasa = async (id: string) => {
    setState((prev) => ({ ...prev, casas: prev.casas.filter((c) => c.id !== id) }));
    void utils.casas.list.cancel();
    removeCasaCache(id);
    deleteCasaMutation.mutateAsync({ id }).catch((error) => {
      console.error("Erro ao deletar permanentemente casa:", error);
      toast.error("Não foi possível excluir a casa.");
      casasQuery.refetch();
    });
  };

  const esvaziarLixeiraCasas = async () => {
    try {
      const casasLixeira = state.casas.filter((c) => c.status === "lixeira");
      for (const casa of casasLixeira) {
        await deleteCasaMutation.mutateAsync({ id: casa.id });
      }
      await casasQuery.refetch();
    } catch (error) {
      console.error("Erro ao esvaziar lixeira de casas:", error);
      toast.error("Não foi possível esvaziar a lixeira.");
    }
  };


  const finalizarCasa = async (id: string) => {
    const hoje = diaEmBrasilia(); // em UTC, depois das 21h já seria o dia seguinte
    setCasaStatusOtimista(id, "finalizada", { dataFim: hoje } as any);
    gravarCasa({ id, status: "finalizada", dataFim: hoje }).catch((error) => {
      console.error("Erro ao finalizar casa:", error);
      toast.error("Não foi possível finalizar a casa.");
      casasQuery.refetch();
    });
  };

  const addRelatorio = async (relatorio: Omit<RelatorioData, "id" | "criadoEm">, iniciarMeta = false) => {
    try {
      // Deep copy dos rows para evitar compartilhamento
      const rowsCopy = JSON.parse(JSON.stringify(relatorio.rows));
      const result = await createRelatorioMutation.mutateAsync({
        casaId: relatorio.casaId,
        agente: relatorio.agente,
        prazo: relatorio.prazo || undefined,
        cooperacao: relatorio.cooperacao.toString(),
        rows: rowsCopy as any,
        iniciarMeta: iniciarMeta || undefined,
      });

      // Salvar prazo em localStorage mapeado pelo ID do relatório criado
      const relId = "id" in result ? result.id : null;
      if (relatorio.prazo && relId) {
        try {
          const prazos = JSON.parse(localStorage.getItem("relatorio-prazos-v1") || "{}");
          prazos[relId] = relatorio.prazo;
          localStorage.setItem("relatorio-prazos-v1", JSON.stringify(prazos));
        } catch {}
      }

      // Anexa o novo relatório ao cache (sem refetch da lista toda, que poderia
      // sobrescrever edições de ciclo ainda não recarregadas).
      if ("id" in result) {
        const { prazoInput, ...novo } = result;
        void utils.relatorios.list.cancel();
        utils.relatorios.list.setData(undefined, old => {
          const lista = old || [];
          return lista.some(r => r.id === novo.id) ? lista : [...lista, novo];
        });
        return true;
      } else {
        filaSalvamentoRelatorios.solicitarReconciliacao();
      }
    } catch (error) {
      console.error("Erro ao criar relatório:", error);
      if (iniciarMeta) {
        filaSalvamentoRelatorios.solicitarReconciliacao();
        void casasQuery.refetch();
      }
    }
    return false;
  };

  const updateRelatorio = async (id: string, relatorio: Partial<RelatorioData>) => {
    try {
      // Salvar prazo em localStorage se fornecido
      if (relatorio.prazo !== undefined) {
        try {
          const prazos = JSON.parse(localStorage.getItem("relatorio-prazos-v1") || "{}");
          prazos[id] = relatorio.prazo;
          localStorage.setItem("relatorio-prazos-v1", JSON.stringify(prazos));
        } catch {}
      }

      // Uma leitura anterior a esta alteracao nao deve substituir o cache otimista.
      void utils.relatorios.list.cancel();
      // ATUALIZAÇÃO OTIMISTA: muda a tela na hora, sem esperar o servidor
      setState((prev) => ({
        ...prev,
        relatorios: prev.relatorios.map((r) =>
          r.id === id
            ? {
                ...r,
                ...(relatorio.rows !== undefined ? { rows: relatorio.rows } : {}),
                ...(relatorio.cooperacao !== undefined ? { cooperacao: relatorio.cooperacao } : {}),
                ...(relatorio.agente !== undefined ? { agente: relatorio.agente } : {}),
                ...(relatorio.status !== undefined ? { status: relatorio.status } : {}),
                ...(relatorio.prazo !== undefined ? { prazo: relatorio.prazo } : {}),
                ...(relatorio.etiqueta !== undefined ? { etiqueta: relatorio.etiqueta } : {}),
                ...(relatorio.jogos !== undefined ? { jogos: relatorio.jogos } : {}),
                ...(relatorio.reembolso !== undefined ? { reembolso: relatorio.reembolso } : {}),
                ...(relatorio.reembolsadoEm !== undefined ? { reembolsadoEm: relatorio.reembolsadoEm } : {}),
              }
            : r
        ),
      }));
      // Mantém o cache do tRPC em sincronia (server-shaped) para não "sumir" ao recarregar
      patchRelCache(id, {
        ...(relatorio.rows !== undefined ? { rows: relatorio.rows } : {}),
        ...(relatorio.cooperacao !== undefined ? { cooperacao: relatorio.cooperacao.toString() } : {}),
        ...(relatorio.agente !== undefined ? { agente: relatorio.agente } : {}),
        ...(relatorio.status !== undefined ? { status: relatorio.status } : {}),
        ...(relatorio.prazo !== undefined ? { prazo: relatorio.prazo } : {}),
        ...(relatorio.etiqueta !== undefined ? { etiqueta: relatorio.etiqueta } : {}),
        ...(relatorio.jogos !== undefined ? { jogos: relatorio.jogos } : {}),
        ...(relatorio.reembolso !== undefined ? { reembolso: relatorio.reembolso } : {}),
        ...(relatorio.reembolsadoEm !== undefined ? { reembolsadoEm: relatorio.reembolsadoEm ? new Date(relatorio.reembolsadoEm) : null } : {}),
      });

      // Deep copy dos rows para evitar compartilhamento
      const rowsCopy = relatorio.rows ? JSON.parse(JSON.stringify(relatorio.rows)) : undefined;
      // Sincroniza com o servidor em segundo plano (não trava a UI; sem refetch da lista inteira)
      void gravarRelatorio({
        id,
        agente: relatorio.agente,
        prazo: relatorio.prazo,
        etiqueta: relatorio.etiqueta,
        jogos: relatorio.jogos,
        cooperacao: relatorio.cooperacao?.toString(),
        rows: rowsCopy as any,
        status: relatorio.status,
        reembolso: relatorio.reembolso,
        reembolsadoEm: relatorio.reembolsadoEm,
      });
    } catch (error) {
      console.error("Erro ao atualizar relatório:", error);
    }
  };

  const deleteRelatorio = async (id: string) => {
    // ATUALIZAÇÃO OTIMISTA: remove da tela na hora
    setState((prev) => ({ ...prev, relatorios: prev.relatorios.filter((r) => r.id !== id) }));
    void utils.relatorios.list.cancel();
    removeRelCache(id);
    deleteRelatorioMutation.mutateAsync({ id }).catch((error) => {
      console.error("Erro ao deletar relatório:", error);
      toast.error("Não foi possível excluir o relatório.");
      filaSalvamentoRelatorios.solicitarReconciliacao();
    });
  };

  const finalizarRelatorioComJogos = async (id: string, jogos?: string, compartilharJogos?: { texto: string }, finalizarMeta?: boolean) => {
    type Resposta = Awaited<ReturnType<typeof updateRelatorioMutation.mutateAsync>>;
    let finalizacao: Resposta["finalizacao"];
    const salvo = await filaSalvamentoRelatorios.enfileirar({ id, status: "finalizado", jogos, compartilharJogos, finalizarMeta }, async patch => {
      const resposta = await updateRelatorioMutation.mutateAsync(patch);
      finalizacao = resposta.finalizacao;
      return resposta;
    });
    if (!salvo) return false;
    const rel = state.relatorios.find(r => r.id === id);
    if (finalizacao) {
      const patch = {
        status: "finalizado" as const,
        ...(jogos !== undefined && { jogos: jogos || null }),
        finalizadoEm: finalizacao.finalizadoEm,
        atualizadoEm: finalizacao.atualizadoEm,
      };
      void utils.relatorios.list.cancel();
      patchRelCache(id, patch);
      setState(prev => ({ ...prev, relatorios: prev.relatorios.map(r => r.id === id ? {
        ...r, ...patch, jogos: jogos === undefined ? r.jogos : jogos || undefined,
        finalizadoEm: patch.finalizadoEm?.toISOString(), atualizadoEm: patch.atualizadoEm.toISOString(),
      } : r) }));
      if (finalizacao.dataFimMeta) {
        setCasaStatusOtimista(finalizacao.casaId, "finalizada", { dataFim: finalizacao.dataFimMeta });
      }
    } else {
      // Compatibilidade durante o deploy, enquanto uma instancia antiga ainda serve a API.
      await relatoriosQuery.refetch();
      if (finalizarMeta && rel) finalizarCasa(rel.casaId);
    }
    if (compartilharJogos) void utils.notasRede.invalidate();
    if (rel && rel.status !== "finalizado" && !rel.finalizadoEm) {
      const lucro = rel.rows.reduce((s, row) => s + (Number(row.resultado) || 0), 0) + (Number(rel.cooperacao) || 0);
      if (lucro > 0) celebrar({ valor: lucro });
    }
    return true;
  };

  const reutilizarRelatorio = async (id: string) => {
    const relatorioParaReutilizar = state.relatorios.find((r) => r.id === id);
    if (relatorioParaReutilizar) {
      if (relatorioParaReutilizar.reembolso === "concluido") {
        updateRelatorio(id, { status: "ativo", reembolso: "pendente", reembolsadoEm: null });
        return;
      }
      void utils.relatorios.list.cancel();
      // ATUALIZAÇÃO OTIMISTA: volta para "ativo" na hora
      setState((prev) => ({
        ...prev,
        relatorios: prev.relatorios.map((r) => (r.id === id ? { ...r, status: "ativo" } : r)),
      }));
      patchRelCache(id, { status: "ativo" });
      void gravarRelatorio({ id, status: "ativo" });
    }
  };

  const duplicarRelatorio = async (id: string) => {
    const relatorioDuplicar = state.relatorios.find((r) => r.id === id);
    if (relatorioDuplicar) {
      try {
        // Deep copy dos rows para evitar compartilhamento
        const rowsCopy = JSON.parse(JSON.stringify(relatorioDuplicar.rows));
        await createRelatorioMutation.mutateAsync({
          casaId: relatorioDuplicar.casaId,
          agente: relatorioDuplicar.agente,
          cooperacao: relatorioDuplicar.cooperacao.toString(),
          rows: rowsCopy as any,
        });
        filaSalvamentoRelatorios.solicitarReconciliacao();
      } catch (error) {
        console.error("Erro ao duplicar relatório:", error);
      }
    }
  };

  const esvaziarLixeira = async () => {
    const relatoriosLixeira = state.relatorios.filter((r) => r.status === "lixeira");
    try {
      for (const rel of relatoriosLixeira) {
        await deleteRelatorioMutation.mutateAsync({ id: rel.id });
      }
      filaSalvamentoRelatorios.solicitarReconciliacao();
    } catch (error) {
      console.error("Erro ao esvaziar lixeira:", error);
      toast.error("Não foi possível esvaziar a lixeira.");
    }
  };

  const updateAppName = async (nome: string) => {
    setState((prev) => ({
      ...prev,
      nomeApp: nome,
    }));
    try {
      await updateSettingsMutation.mutateAsync({ nomeApp: nome });
    } catch (error) {
      console.error("Erro ao salvar nome:", error);
    }
  };

  const updateCorPrimaria = async (cor: string) => {
    setState((prev) => ({
      ...prev,
      corPrimaria: cor,
    }));
    try {
      await updateSettingsMutation.mutateAsync({ corPrimaria: cor });
    } catch (error) {
      console.error("Erro ao salvar cor:", error);
    }
  };

  const updateFundo = async (url: string) => {
    setState((prev) => ({
      ...prev,
      fundoUrl: url,
    }));
    try {
      await updateSettingsMutation.mutateAsync({ fundoUrl: url });
    } catch (error) {
      console.error("Erro ao salvar fundo:", error);
    }
  };

  const updateLogo = async (url: string) => {
    setState((prev) => ({
      ...prev,
      logoUrl: url,
    }));
    try {
      await updateSettingsMutation.mutateAsync({ logoUrl: url });
    } catch (error) {
      console.error("Erro ao salvar logo:", error);
    }
  };

  const calculateTotalLucros = () => {
    return state.relatorios
      .filter((r) => r.status === "finalizado")
      .reduce((total, r) => {
        if (!Array.isArray(r.rows)) {
          return total;
        }
        const resultadosTotal = r.rows.reduce((sum, row) => {
          const resultado = Number(row.resultado || 0);
          return sum + (isNaN(resultado) ? 0 : resultado);
        }, 0);
        const cooperacaoTotal = Number(r.cooperacao || 0);
        const cooperacaoValid = isNaN(cooperacaoTotal) ? 0 : cooperacaoTotal;
        return total + resultadosTotal + cooperacaoValid + valorRecebidoDoReembolso(r);
      }, 0);
  };

  return (
    <AppContext.Provider
      value={{
        state,
        addCasa,
        updateCasa,
        deleteCasa,
        finalizarCasa,
        restaurarCasa,
        esvaziarLixeiraCasas,
        deletePermanentementeCasa,
        addRelatorio,
        updateRelatorio,
        registrarReembolso: async (id, valorReembolso, concluir) => {
          const salvo = await gravarRelatorio({ id, valorReembolso, concluirReembolso: concluir });
          if (!salvo) return false;
          await Promise.all([relatoriosQuery.refetch(), ...(concluir ? [casasQuery.refetch()] : [])]);
          return true;
        },
        salvamentoRelatorios,
        deleteRelatorio,
        finalizarRelatorio: id => { void finalizarRelatorioComJogos(id); },
        finalizarRelatorioComJogos,
        reutilizarRelatorio,
        duplicarRelatorio,
        ordemRelatorios: ordemRelatoriosQuery.data,
        salvandoOrdemRelatorios: reordenarRelatoriosMutation.isPending,
        reordenarRelatorios: ids => reordenarRelatoriosMutation.mutateAsync({ ids }),
        esvaziarLixeira,
        updateAppName,
        updateCorPrimaria,
        updateFundo,
        updateLogo,
        calculateTotalLucros,
        isLoading,
        carregandoRelatorios: relatoriosQuery.isLoading || (!publicouRelatorios && !!relatoriosQuery.data),
        relatoriosSincronizadosEm: publicouRelatorios ? relatoriosQuery.dataUpdatedAt : 0,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error("useApp deve ser usado dentro de AppProvider");
  }
  return context;
}

export function useCompraCakto() {
  const oferta = trpc.cakto.oferta.useQuery(undefined, { staleTime: 60_000, retry: false, refetchOnWindowFocus: false });
  const ativar = trpc.cakto.ativar.useMutation({ retry: false, gcTime: 0 });
  return { oferta, ativar };
}
export function useCaktoAdmin() {
  const utils = trpc.useUtils();
  const consulta = trpc.cakto.painel.useQuery(undefined, { retry: false, refetchInterval: 60_000, gcTime: 0 });
  const vincular = trpc.cakto.vincular.useMutation({gcTime:0, onSuccess: () => { void utils.admin.users.list.invalidate(); } });
  const configurar = trpc.cakto.configurar.useMutation({gcTime:0, onSuccess: () => { void utils.cakto.oferta.invalidate(); } });
  return { consulta, vincular, configurar };
}
