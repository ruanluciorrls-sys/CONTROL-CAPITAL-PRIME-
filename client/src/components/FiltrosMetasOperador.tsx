import { Clock3, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { useId } from "react";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";

type Status = "enviada" | "andamento" | "finalizada";
type MetaFiltravel = { status: Status; nome: string; plataforma: string; prazo: string; pedidoEdicaoEm?: Date | null; lixeiraEm?: Date | null };
export type FiltroMetasOperador = "todas" | Status | "pedidos" | "lixeira" | "vence";
export const diaBrasil = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format();
export const diasAtePrazo = (prazo: string, hoje: string) => (Date.parse(prazo) - Date.parse(hoje)) / 86400000;
const venceEmBreve = (meta: MetaFiltravel, hoje: string) => {
  const dias = diasAtePrazo(meta.prazo, hoje);
  return meta.status !== "finalizada" && dias >= 0 && dias <= 2;
};

const situacoes: { id: FiltroMetasOperador; rotulo: string }[] = [
  { id: "todas", rotulo: "Todas" },
  { id: "enviada", rotulo: "Não iniciadas" },
  { id: "andamento", rotulo: "Em andamento" },
  { id: "finalizada", rotulo: "Finalizadas" },
  { id: "vence", rotulo: "Vence em breve" },
  { id: "pedidos", rotulo: "Pedidos de edição" },
  { id: "lixeira", rotulo: "Lixeira" },
];

export function filtrarMetasOperador<T extends MetaFiltravel>(metas: readonly T[], filtro: FiltroMetasOperador, busca: string): T[] {
  const texto = normalizarBuscaRelatorio(busca.trim());
  const hoje = diaBrasil();
  return metas.filter(meta =>
    (meta.lixeiraEm ? filtro === "lixeira" :
      filtro === "todas" ||
      (filtro === "vence" ? venceEmBreve(meta, hoje) : filtro === "pedidos" ? Boolean(meta.pedidoEdicaoEm) : meta.status === filtro))
    && (!texto || normalizarBuscaRelatorio(meta.nome + " " + meta.plataforma).includes(texto)));
}

export default function FiltrosMetasOperador({ metas, filtro, onFiltro, busca, onBusca, gestor = false, visiveis }: {
  metas: readonly MetaFiltravel[]; filtro: FiltroMetasOperador; onFiltro: (valor: FiltroMetasOperador) => void;
  busca: string; onBusca: (valor: string) => void; gestor?: boolean; visiveis: number;
}) {
  const id = useId();
  const hoje = diaBrasil();
  const contagens = { todas: 0, enviada: 0, andamento: 0, finalizada: 0, pedidos: 0, lixeira: 0, vence: 0 };
  for (const meta of metas) {
    if (meta.lixeiraEm) { contagens.lixeira++; continue; }
    contagens.todas++;
    contagens[meta.status]++;
    if (venceEmBreve(meta, hoje)) contagens.vence++;
    if (meta.pedidoEdicaoEm) contagens.pedidos++;
  }

  return <div className="space-y-3 rounded-xl border border-border bg-background/50 p-3">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-bold"><SlidersHorizontal size={16} className="text-[#d4a017]" /> Filtrar metas</h4>
      <span className="text-xs text-muted-foreground" aria-live="polite">{visiveis === 1 ? "1 meta exibida" : visiveis + " metas exibidas"}</span>
    </div>
    <div role="group" aria-label="Situação das metas" className="flex flex-wrap gap-2">
      {situacoes.filter(opcao => gestor || (opcao.id !== "pedidos" && opcao.id !== "lixeira")).map(opcao => (
        <button type="button" key={opcao.id} aria-pressed={filtro === opcao.id} onClick={() => onFiltro(opcao.id)}
          className={"flex min-h-11 items-center gap-2 rounded-lg border px-3 text-sm font-semibold " +
            (filtro === opcao.id ? "border-[#d4a017] bg-[#d4a017] text-[#050b18]" : "border-border text-foreground hover:bg-muted")}>
          {opcao.id === "lixeira" && <Trash2 size={15} aria-hidden="true" />}
          {opcao.id === "vence" && <Clock3 size={15} aria-hidden="true" />}
          {opcao.rotulo} <span className="min-w-4 rounded-full bg-black/15 px-1 text-center text-xs tabular-nums">{contagens[opcao.id]}</span>
        </button>
      ))}
    </div>
    <div className="relative max-w-md">
      <label htmlFor={id} className="sr-only">Buscar por casa ou plataforma</label>
      <Search size={16} className="pointer-events-none absolute left-3 top-3.5 text-muted-foreground" />
      <input id={id} type="search" value={busca} onChange={e => onBusca(e.target.value)}
        placeholder="Buscar por casa ou plataforma" className="min-h-11 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-base" />
    </div>
  </div>;
}
