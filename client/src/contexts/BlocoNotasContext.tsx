import { createContext, useCallback, useContext, useEffect, useEffectEvent, useRef, useState, type ReactNode } from "react";
import { TRPCClientError } from "@trpc/client";
import { useAcoesBlocoNotas } from "./AppContext";

type Rascunho = { texto: string; revisao: number };
type Falha = "rede" | "conflito" | null;

function useEditorBlocoNotas(contaId: number) {
  const [aberto, setAberto] = useState(false);
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const [falha, setFalha] = useState<Falha>(null);
  const gravando = useRef(false);
  const { consulta, salvar, confirmar } = useAcoesBlocoNotas(contaId, aberto);
  const { mutateAsync, isPending } = salvar;
  const { refetch } = consulta;
  const ativar = useCallback(() => setAberto(true), []);

  function alterarTexto(texto: string) {
    const nota = consulta.data;
    if (!nota) return;
    setRascunho(anterior => {
      if (!gravando.current && falha !== "conflito" && texto === nota.texto) return null;
      return { texto, revisao: anterior?.revisao ?? nota.revisao };
    });
    if (falha === "rede") setFalha(null);
  }

  const gravar = useCallback(async (revisaoConfirmada?: number) => {
    if (!rascunho || gravando.current || (falha === "conflito" && revisaoConfirmada === undefined)) return;
    gravando.current = true;
    try {
      const nota = await mutateAsync({ contaId, texto: rascunho.texto, revisao: revisaoConfirmada ?? rascunho.revisao });
      await confirmar(nota);
      setRascunho(atual => atual && atual.texto !== nota.texto ? { ...atual, revisao: nota.revisao } : null);
      setFalha(null);
    } catch (erro) {
      if (erro instanceof TRPCClientError && erro.data?.code === "CONFLICT") {
        setFalha("conflito");
        void refetch();
      } else {
        setFalha(falha === "conflito" ? "conflito" : "rede");
      }
    } finally {
      gravando.current = false;
    }
  }, [confirmar, contaId, falha, mutateAsync, rascunho, refetch]);

  useEffect(() => {
    if (!rascunho || isPending || falha) return;
    const timer = setTimeout(() => void gravar(), 700);
    return () => clearTimeout(timer);
  }, [falha, gravar, isPending, rascunho]);

  const pendente = rascunho !== null;
  useEffect(() => {
    if (!pendente) return;
    const avisar = (evento: BeforeUnloadEvent) => {
      evento.preventDefault();
      evento.returnValue = true;
    };
    window.addEventListener("beforeunload", avisar);
    return () => window.removeEventListener("beforeunload", avisar);
  }, [pendente]);

  const aoReconectar = useEffectEvent(() => {
    if (falha === "rede" && pendente) void gravar();
  });
  useEffect(() => {
    const reconectou = () => aoReconectar();
    window.addEventListener("online", reconectou);
    return () => window.removeEventListener("online", reconectou);
  }, []);

  const revisaoRemota = falha === "conflito" && !consulta.isFetching && !consulta.isError &&
    consulta.data && consulta.data.revisao !== rascunho?.revisao ? consulta.data.revisao : undefined;

  return {
    ativar, alterarTexto, consulta, falha, isPending, pendente, revisaoRemota,
    texto: rascunho?.texto ?? consulta.data?.texto ?? "",
    gravar,
    usarVersaoSalva: () => {
      if (revisaoRemota === undefined || gravando.current) return;
      setRascunho(null);
      setFalha(null);
    },
  };
}

const BlocoNotasContext = createContext<ReturnType<typeof useEditorBlocoNotas> | null>(null);

export function BlocoNotasProvider({ contaId, children }: { contaId: number; children: ReactNode }) {
  const editor = useEditorBlocoNotas(contaId);
  return <BlocoNotasContext.Provider value={editor}>{children}</BlocoNotasContext.Provider>;
}

export function useBlocoNotas() {
  const editor = useContext(BlocoNotasContext);
  if (!editor) throw new Error("Bloco de notas fora do painel autenticado.");
  return editor;
}
