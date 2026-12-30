import { sinalSaldo } from "../lib/sinalSaldo";
import { useState } from "react";
import type { FormEvent } from "react";
import { toast } from "sonner";
import { Target } from "lucide-react";
import type { useMetaFaturamento } from "@/contexts/AppContext";
import { intervaloDaMeta, metaFaturamentoInput, progressoDaMeta } from "@shared/meta-faturamento";
import type { MetaFaturamento } from "@shared/meta-faturamento";

export type ProgressoMeta = ReturnType<typeof progressoDaMeta>;
type Acoes = ReturnType<typeof useMetaFaturamento>;
const nomes = { hoje: "Diária", "7dias": "7 dias", mes: "Mensal", acumulada: "Acumulada" };
const dataBR = (data: string) => data.split("-").reverse().join("/");
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const campo = "min-h-11 w-full min-w-0 rounded-xl border border-white/20 bg-[#070e20] px-3 text-base text-white";

const descreverVigencia = (intervalo: ProgressoMeta["intervalo"]) =>
  !intervalo ? "Histórico até hoje" : intervalo.inicio === intervalo.fim
    ? dataBR(intervalo.inicio) : dataBR(intervalo.inicio) + " a " + dataBR(intervalo.fim);

export function ProgressoFaturamento({ progresso, compacto = false }: { progresso: ProgressoMeta; compacto?: boolean }) {
  const situacao = progresso.futura ? "Ainda não iniciada" :
    progresso.atingida ? "Meta atingida" : progresso.vencida ? "Prazo encerrado" : "Em andamento";
  return <div className="space-y-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <p className="text-sm text-white/70">{descreverVigencia(progresso.intervalo)}</p>
      <p className="text-sm font-semibold text-white">{situacao}{!compacto && !progresso.futura ? " · " + progresso.percentual.toFixed(1) + "%" : ""}</p>
    </div>
    <div role="progressbar" aria-label="Progresso da meta" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, progresso.percentual)}
      className="h-2.5 overflow-hidden rounded-full bg-white/10">
      <div className="h-full origin-left rounded-full bg-[#52e498] motion-safe:transition-transform"
        style={{ transform: `scaleX(${Math.min(100, Math.max(0, progresso.percentual)) / 100})` }} />
    </div>
    {compacto ? <p className="text-sm text-white/70"><span data-saldo={sinalSaldo(progresso.resultado)}>{moeda.format(progresso.resultado)}</span> de {moeda.format(progresso.alvo)} · {progresso.percentual.toFixed(1)}%</p> :
      <dl className="grid gap-2 sm:grid-cols-3">
        {[
          { label: "Alvo", valor: progresso.alvo },
          { label: "Resultado após despesas", valor: progresso.resultado, saldo: progresso.resultado },
          { label: progresso.atingida ? "Acima da meta" : "Falta", valor: progresso.atingida ? progresso.ultrapassou : progresso.falta },
        ].map(item => <div key={item.label} className="rounded-xl bg-white/5 p-3">
          <dt className="text-xs text-white/70">{item.label}</dt><dd data-saldo={item.saldo === undefined ? undefined : sinalSaldo(item.saldo)} className="break-words text-lg font-black tabular-nums">{moeda.format(item.valor)}</dd>
        </div>)}
      </dl>}
  </div>;
}

export default function FaturamentoMeta({ acoes, progresso, hoje, periodo }: {
  acoes: Acoes; progresso: ProgressoMeta | null; hoje: string; periodo: MetaFaturamento["tipo"];
}) {
  const [rascunho, setRascunho] = useState<{ tipo: MetaFaturamento["tipo"]; valor: string; data: string } | null>(null);
  const meta = acoes.consulta.data;
  async function salvar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!rascunho) return;
    const entrada = metaFaturamentoInput.safeParse({
      tipo: rascunho.tipo, valorCentavos: Math.round(Number(rascunho.valor) * 100),
      data: rascunho.tipo === "acumulada" ? null : rascunho.tipo === "hoje" ? hoje
        : rascunho.tipo === "mes" ? rascunho.data.slice(0, 7) + "-01" : rascunho.data,
    });
    if (!entrada.success) { toast.error("Informe o valor e a data da meta."); return; }
    try {
      await acoes.salvar.mutateAsync(entrada.data);
      setRascunho(null);
      toast.success("Meta salva.");
    } catch { toast.error("Não foi possível salvar a meta. Tente novamente."); }
  }
  const datas = rascunho?.data && rascunho.tipo === "7dias"
    ? metaFaturamentoInput.safeParse({ tipo: rascunho.tipo, data: rascunho.data, valorCentavos: 1 }) : null;
  return <section aria-label="Meta de faturamento" className="prime-global-goal min-w-0 space-y-4 rounded-3xl border p-5">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="flex items-center gap-2 text-xl font-extrabold tracking-tight"><Target size={20} className="text-[#f3d078]" aria-hidden="true" /> Meta Global</h3>
        <p className="text-sm text-white/65">{meta ? nomes[meta.tipo] + " · Saldo confirmado após prejuízos e despesas" : "Defina o valor e o período da sua meta."}</p>
      </div>
      {!rascunho && !acoes.consulta.isPending && !acoes.consulta.isError && <button type="button"
        className="min-h-11 rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-[#050b18]"
        onClick={() => setRascunho({ tipo: meta?.tipo ?? periodo, valor: meta ? String(meta.valorCentavos / 100) : "", data: meta?.tipo === "hoje" ? hoje : meta?.data ?? hoje })}>
        {meta ? "Editar meta" : "Configurar meta"}
      </button>}
    </div>
    {acoes.consulta.isPending && <p role="status" className="text-sm text-white/70">Carregando meta...</p>}
    {acoes.consulta.isError && <p role="alert" className="text-sm text-red-300">Não foi possível carregar a meta. <button className="underline" onClick={() => void acoes.consulta.refetch()}>Tentar novamente</button></p>}
    {meta && !progresso && !acoes.consulta.isError && <p role="status" className="text-sm text-white/70">O progresso aparece quando o saldo for confirmado.</p>}
    {rascunho && <form className="space-y-3" onSubmit={salvar}>
      <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={acoes.salvar.isPending}>
        <label className="grid gap-1 text-sm">Período da meta<select className={campo} value={rascunho.tipo} onChange={e =>
          setRascunho({ ...rascunho, tipo: e.target.value as MetaFaturamento["tipo"] })}>
          {Object.entries(nomes).map(([chave, nome]) => <option key={chave} value={chave}>{nome}</option>)}
        </select></label>
        <label className="grid gap-1 text-sm">Montante a atingir (R$)<input className={campo} type="number" step="0.01" min="0.01" max="100000000" required
          value={rascunho.valor} onChange={e => setRascunho({ ...rascunho, valor: e.target.value })} /></label>
        {(rascunho.tipo === "7dias" || rascunho.tipo === "mes") && <label className="grid gap-1 text-sm">
          {rascunho.tipo === "7dias" ? "Início dos 7 dias" : "Mês da meta"}
          {rascunho.tipo === "mes" ? <input className={campo} type="month" required min="2000-01" max="2099-12" value={rascunho.data.slice(0, 7)}
            onChange={e => setRascunho({ ...rascunho, data: e.target.value ? e.target.value + "-01" : "" })} />
            : <input className={campo} type="date" required min="2000-01-01" max="2099-12-31" value={rascunho.data}
              onChange={e => setRascunho({ ...rascunho, data: e.target.value })} />}
        </label>}
      </fieldset>
      {datas?.success && <p className="text-sm text-white/70">Validade: {descreverVigencia(intervaloDaMeta(datas.data))}.</p>}
      {rascunho.tipo === "hoje" && <p className="text-sm text-white/70">Repete o mesmo valor todo dia. O progresso reinicia à meia-noite, no horário de Brasília.</p>}
      <div className="flex flex-wrap gap-2">
        <button disabled={acoes.salvar.isPending} className="min-h-11 rounded-xl bg-[#d4a017] px-4 text-sm font-bold text-[#050b18] disabled:opacity-50">Salvar meta</button>
        <button type="button" disabled={acoes.salvar.isPending} onClick={() => setRascunho(null)} className="min-h-11 rounded-xl border border-white/20 px-4 text-sm">Cancelar</button>
      </div>
    </form>}
    {progresso && <>
      <ProgressoFaturamento progresso={progresso} />
      <p className="text-xs text-white/60">{meta?.tipo === "hoje"
        ? "Reinicia à meia-noite (horário de Brasília), mantendo o valor configurado."
        : "O filtro de Visão Geral não altera as datas desta meta."}</p>
    </>}
  </section>;
}
