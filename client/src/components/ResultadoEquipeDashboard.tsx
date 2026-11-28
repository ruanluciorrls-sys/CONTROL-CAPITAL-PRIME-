import { ArrowRight, Users } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { navigateToTab } from "@/lib/navigate";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

export default function ResultadoEquipeDashboard() {
  const consulta = trpc.operadores.resumoEquipe.useQuery(undefined, { refetchInterval: 12000, staleTime: 12000 });
  const resumo = consulta.data;

  return <section aria-label="Resultado dos operadores" className="flex min-w-0 flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#d4a017]/30 bg-gradient-to-r from-[#141e36] to-[#0a101d] p-4 sm:p-5">
    <div className="flex min-w-0 items-start gap-3">
      <Users size={22} className="mt-1 shrink-0 text-[#f3d078]" />
      <div className="min-w-0">
        <h2 className="text-sm font-bold text-[#f3d078]">Resultado dos operadores</h2>
        {resumo && <>
          <p className={"mt-1 break-words text-2xl font-black tabular-nums " +
            (resumo.resultado < 0 ? "text-red-300" : resumo.resultado > 0 ? "text-emerald-300" : "text-white")}>{moeda.format(resumo.resultado / 100)}</p>
          <p className="text-xs text-white/70">
            Acumulado de {resumo.finalizadas} {resumo.finalizadas === 1 ? "meta finalizada" : "metas finalizadas"}. Separado do lucro pessoal.
          </p>
          {typeof resumo.participacao === "number" && <p className="mt-2 text-sm text-[#f3d078]">
            Minha participação nas metas finalizadas: <strong>{moeda.format(resumo.participacao / 100)}</strong>
          </p>}
        </>}
        {!resumo && consulta.isPending && <p role="status" className="text-sm text-white/70">Carregando resultado...</p>}
        {consulta.isError && <p className="text-sm text-amber-300">Não foi possível atualizar o resultado da equipe.</p>}
      </div>
    </div>
    <button type="button" onClick={() => navigateToTab("operadores")}
      className="flex min-h-11 items-center gap-2 rounded-lg border border-[#d4a017]/40 px-3 text-sm font-semibold text-[#f3d078] hover:bg-[#d4a017]/10">
      Ver Operadores <ArrowRight size={15} />
    </button>
  </section>;
}
