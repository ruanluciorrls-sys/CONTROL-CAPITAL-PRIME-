import { useState, type FormEvent } from "react";
import { CalendarDays } from "lucide-react";
import { somarDias } from "@shared/meta-faturamento";
import { dataDaReceita } from "./FaturamentoReceitas";

const atalhos = {
  todos: "Todo o histórico", hoje: "Hoje", ontem: "Ontem", "7dias": "Últimos 7 dias", mes: "Mês atual",
} as const;
type Atalho = keyof typeof atalhos;
type ModoData = "data" | "intervalo";
type Intervalo = { inicio: string; fim: string };
export type PeriodoBlogueiros = { tipo: Atalho } | ({ tipo: ModoData } & Intervalo);

export function intervaloBlogueiros(periodo: PeriodoBlogueiros, hoje: string): Intervalo | null {
  switch (periodo.tipo) {
    case "todos": return null;
    case "hoje": return { inicio: hoje, fim: hoje };
    case "ontem": {
      const ontem = somarDias(hoje, -1);
      return { inicio: ontem, fim: ontem };
    }
    case "7dias": return { inicio: somarDias(hoje, -6), fim: hoje };
    case "mes": return { inicio: hoje.slice(0, 7) + "-01", fim: hoje };
    default: return { inicio: periodo.inicio, fim: periodo.fim };
  }
}

export function descreverPeriodoBlogueiros(periodo: PeriodoBlogueiros) {
  if (periodo.tipo === "data") return dataDaReceita(periodo.inicio);
  if (periodo.tipo === "intervalo") return dataDaReceita(periodo.inicio) + " a " + dataDaReceita(periodo.fim);
  return atalhos[periodo.tipo];
}

const campoData = "block min-h-11 w-full min-w-0 rounded-xl border border-border bg-background px-3 text-base text-foreground";
const botaoPeriodo = "inline-flex min-h-11 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold";
const estiloAtivo = (ativo: boolean) => ativo ? "border-[#d4a017] bg-[#d4a017] text-[#050b18]" : "border-border hover:bg-muted";

export function SeletorPeriodoBlogueiros({ periodo, hoje, onChange }: {
  periodo: PeriodoBlogueiros; hoje: string; onChange: (periodo: PeriodoBlogueiros) => void;
}) {
  const [rascunho, setRascunho] = useState<(Intervalo & { tipo: ModoData }) | null>(null);
  const [erro, setErro] = useState("");

  function abrir(tipo: ModoData) {
    const atual = intervaloBlogueiros(periodo, hoje);
    setErro("");
    setRascunho({ tipo, inicio: atual?.inicio ?? hoje, fim: atual?.fim ?? hoje });
  }

  function aplicar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rascunho) return;
    const fim = rascunho.tipo === "data" ? rascunho.inicio : rascunho.fim;
    if (!rascunho.inicio || !fim || rascunho.inicio > fim) {
      setErro("A data final não pode ser anterior à inicial.");
      return;
    }
    onChange({ ...rascunho, fim });
    setRascunho(null);
    setErro("");
  }

  return <div className="space-y-3">
    <div role="group" aria-label="Atalhos de período" className="flex flex-wrap gap-2">
      {(Object.entries(atalhos) as [Atalho, string][]).map(([id, nome]) => <button type="button" key={id}
        aria-pressed={periodo.tipo === id} className={botaoPeriodo + " " + estiloAtivo(periodo.tipo === id)}
        onClick={() => { setRascunho(null); setErro(""); onChange({ tipo: id }); }}>{nome}</button>)}
      {(["data", "intervalo"] as const).map(tipo => <button type="button" key={tipo} aria-expanded={rascunho?.tipo === tipo}
        className={botaoPeriodo + " " + estiloAtivo(periodo.tipo === tipo)}
        onClick={() => rascunho?.tipo === tipo ? setRascunho(null) : abrir(tipo)}>
        <CalendarDays size={15} aria-hidden="true" /> {tipo === "data" ? "Escolher data" : "Escolher período"}
      </button>)}
    </div>
    {rascunho && <form onSubmit={aplicar} className="space-y-2 rounded-xl border border-[#d4a017]/25 bg-background/50 p-3">
      <div className="grid items-end gap-2 sm:grid-cols-2">
        <label className="min-w-0 text-sm font-semibold">{rascunho.tipo === "data" ? "Data escolhida" : "Data inicial"}
          <input type="date" required className={campoData + " mt-1"} value={rascunho.inicio}
            onChange={e => { setErro(""); setRascunho({ ...rascunho, inicio: e.target.value }); }} />
        </label>
        {rascunho.tipo === "intervalo" && <label className="min-w-0 text-sm font-semibold">Data final
          <input type="date" required className={campoData + " mt-1"} value={rascunho.fim}
            onChange={e => { setErro(""); setRascunho({ ...rascunho, fim: e.target.value }); }} />
        </label>}
      </div>
      {erro && <p role="alert" className="text-sm text-red-500">{erro}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="submit" className={botaoPeriodo + " " + estiloAtivo(true)}>{rascunho.tipo === "data" ? "Aplicar data" : "Aplicar período"}</button>
        <button type="button" className={botaoPeriodo + " " + estiloAtivo(false)} onClick={() => setRascunho(null)}>Cancelar seleção</button>
      </div>
    </form>}
  </div>;
}
