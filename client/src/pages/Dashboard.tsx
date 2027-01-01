import Observatorio from "@/components/Observatorio";
import { sinalSaldo } from "../lib/sinalSaldo";
import { visualPrime } from "../previa/modo";
import { memo, useState, useEffect, useRef, useMemo } from "react";
import PrimeEntrada from "@/components/PrimeEntrada";
import { PrimeEmblem } from "@/components/PrimeAtmosphere";
import { apurarMovimentosPorDia, totaisNoPeriodo } from "@shared/faturamento-diario";
import { diaEmBrasilia, somarDias } from "@shared/meta-faturamento";
import { useApp } from "@/contexts/AppContext";
import { trpc } from "@/lib/trpc";
import { Calendar, Clock, ArrowRight } from "lucide-react";
import DashboardCalendar from "@/components/DashboardCalendar";
import ResultadoEquipeDashboard from "@/components/ResultadoEquipeDashboard";

if (visualPrime) void import("../previa/dashboard.css");
import { navigateToTab } from "@/lib/navigate";

const fusoBrasilia = "America/Sao_Paulo";
const relogio = new Intl.DateTimeFormat("pt-BR", {
  timeZone: fusoBrasilia, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23",
});
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const Calendario = memo(DashboardCalendar);
const diasSemana = ["DOMINGO","SEGUNDA-FEIRA","TERÇA-FEIRA","QUARTA-FEIRA","QUINTA-FEIRA","SEXTA-FEIRA","SÁBADO"];
// Revalida mais cedo ao voltar à aba, sem alterar o polling ou as invalidações.
import { dadosDashboard as consultaPainel } from "@/lib/abrirDashboard";
const dataCurta = new Intl.DateTimeFormat("pt-BR", {
  weekday: "long", day: "2-digit", month: "long", timeZone: fusoBrasilia,
});

function RelogioBrasilia({ dia, mudarDia }: { dia: string; mudarDia: (dia: string) => void }) {
  const [agora, setAgora] = useState(() => new Date());
  useEffect(() => {
    function atualizar() {
      const instante = new Date();
      setAgora(instante);
      const atual = diaEmBrasilia(instante);
      if (atual !== dia) mudarDia(atual);
    }
    // Uma aba suspensa pode perder a virada do dia.
    const timer = setInterval(atualizar, 1000);
    document.addEventListener("visibilitychange", atualizar);
    atualizar();
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, [dia, mudarDia]);

  const [hh, mm, ss] = relogio.format(agora).split(":");
  const dataRelogio = dataCurta.format(agora);
  return visualPrime ? (
    <time aria-label={dataRelogio + ", horário de Brasília"}>
      <Clock size={15} /> {hh}:{mm}<small>:{ss}</small>
    </time>
  ) : (
    <div className="hidden md:flex items-center gap-5 self-start">
      {/* Relógio elegante */}
      <div className="hidden lg:flex flex-col items-end justify-center pr-1">
        <div className="flex items-center gap-1.5 mb-1.5">
          <Clock size={11} className="text-emerald-400/50" />
          <span className="text-[9px] font-black uppercase tracking-[0.25em] text-emerald-400/45">Agora</span>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="font-mono text-4xl xl:text-5xl font-black tabular-nums tracking-tight"
            style={{
              background: "linear-gradient(135deg, #a7f3c8, #4ade80)",
              WebkitBackgroundClip: "text",
              backgroundClip: "text",
              WebkitTextFillColor: "transparent",
              filter: "drop-shadow(0 0 20px rgba(74,222,128,0.3))",
            }}
          >
            {hh}:{mm}
          </span>
          <span className="font-mono text-lg font-bold tabular-nums text-emerald-400/40 w-7">{ss}</span>
        </div>
        <span className="text-[10px] font-bold uppercase tracking-[0.18em] text-white/30 mt-1.5 capitalize">{dataRelogio}</span>
      </div>
    </div>
  );
}

export default function Dashboard({ mostrarOperadores = false }: { mostrarOperadores?: boolean }) {
  const { state, isLoading, carregandoRelatorios = isLoading, relatoriosSincronizadosEm } = useApp();
  const entrada = useRef<HTMLDivElement>(null);

  const [diaHoje, setDiaHoje] = useState(() => diaEmBrasilia());

  const consultaGastos = trpc.gastosProxy.list.useQuery(undefined, consultaPainel);
  const consultaReceitas = trpc.receitas.list.useQuery(undefined, consultaPainel);
  const { data: notasRede = [] } = trpc.notasRede.list.useQuery(undefined, consultaPainel);

  const { data: plataformas = [] } = trpc.plataformas.list.useQuery(undefined, consultaPainel);

  // Dados

  const { diaOntem, diaSemanaHoje, nomeMes, dataFormatada } = useMemo(() => {
    const data = new Date(diaHoje + "T12:00:00Z");
    return {
      diaOntem: somarDias(diaHoje, -1),
      diaSemanaHoje: diasSemana[data.getUTCDay()],
      nomeMes: data.toLocaleString("pt-BR", { month: "long", timeZone: fusoBrasilia }),
      dataFormatada: data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: fusoBrasilia }),
    };
  }, [diaHoje]);
  const movimento = useMemo(() => apurarMovimentosPorDia(state.relatorios, consultaReceitas.data ?? [], consultaGastos.data ?? []),
    [state.relatorios, consultaReceitas.data, consultaGastos.data]);
  const { totaisMes, totaisHoje, totaisOntem } = useMemo(() => ({
    totaisMes: totaisNoPeriodo(movimento, diaHoje.slice(0, 7) + "-01", diaHoje),
    totaisHoje: totaisNoPeriodo(movimento, diaHoje, diaHoje),
    totaisOntem: totaisNoPeriodo(movimento, diaOntem, diaOntem),
  }), [movimento, diaHoje, diaOntem]);
  const confirmado = !carregandoRelatorios && Boolean(relatoriosSincronizadosEm) && consultaReceitas.isSuccess && consultaGastos.isSuccess;
  const lucroCaixa = totaisMes.lucro / 100;
  const gastosDoMes = totaisMes.despesas / 100;
  const lucroRealMes = totaisMes.liquido / 100;
  const plataformasDeHoje = useMemo(() => plataformas
    .filter(p => p.dia === diaSemanaHoje)
    .sort((a, b) => b.diasPrazo - a.diasPrazo), [plataformas, diaSemanaHoje]);

  const notasComTexto = useMemo(() => notasRede.filter(n => n.texto?.trim()), [notasRede]);
  const avisosDasRedes = notasComTexto.length > 0 && (
          <div data-rede-aviso={visualPrime || undefined} className="cpa-avisos rounded-2xl p-5 border border-white/8 relative overflow-hidden" style={{ background: "linear-gradient(135deg, rgba(8,14,32,0.95), rgba(12,21,36,0.85))" }}>
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#ef3654]/50 to-transparent" />
            <div className="flex items-center gap-2 mb-4">

              <h2 className="text-sm font-black text-white">Avisos das Redes</h2>
              <span className="text-[10px] text-white/30 font-bold uppercase tracking-wider">compartilhados por todos</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {notasComTexto.map((n) => {
                const cor = n.tom === "bom" ? "#52e498" : n.tom === "ruim" ? "#ff6782" : "#dddde1";
                return (
                  <div key={n.rede} className="rounded-xl p-3 border flex items-start gap-2" style={{ borderColor: `${cor}33`, background: `${cor}0f` }}>
                    <span aria-hidden="true" className="mt-1 size-2 shrink-0 rounded-full" style={{ background: cor }} />
                    <div className="min-w-0">
                      <p className="text-[10px] font-black uppercase tracking-wider" style={{ color: cor }}>{n.rede}</p>
                      <p className="text-xs text-white/80 break-words whitespace-pre-wrap">{n.texto}</p>
                      {n.atualizadoPor && <p className="text-[9px] text-white/25 mt-0.5">por {n.atualizadoPor}</p>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );

  return (
    <div ref={entrada} className={visualPrime ? "cp-financas cpa-painel min-h-screen p-4 md:p-6" : "cp-financas min-h-screen p-4 md:p-6"}>
      <PrimeEntrada scope={entrada} />
      <div className="max-w-7xl mx-auto space-y-6">


        {visualPrime ? <>
          <div className="cpa-fechamento prime-profit-card" data-prime-entrada="intro">
            <div className="cpa-mes">
              <div className="cpa-cabecalho">
                <h2>Saldo líquido em {nomeMes}</h2>
                <RelogioBrasilia dia={diaHoje} mudarDia={setDiaHoje} />
              </div>
              <p className="cpa-total prime-profit-value" data-saldo={sinalSaldo(confirmado ? lucroRealMes : null)}>
                {confirmado ? "R$ " + lucroRealMes.toLocaleString("pt-BR", { minimumFractionDigits: 2 }) : "—"}
              </p>
              {!confirmado && <p role="status">{consultaReceitas.isError || consultaGastos.isError || (!carregandoRelatorios && !relatoriosSincronizadosEm) ? "Saldo indisponível. Confira o Faturamento." : "Conferindo dados…"}</p>}
              {confirmado && <small>Até {Number(diaHoje.slice(8))}/{diaHoje.slice(5,7)}, após despesas</small>}
            </div>
            {confirmado && <Observatorio movimento={movimento} hoje={diaHoje} mes={nomeMes} />}
          </div>

          <div className="cpa-resumos">
            {confirmado && <section aria-label="Resultado do mês" className="cpa-composicao">
              <h2>Resultado do mês</h2>
              <dl className="cpa-liquido">
                {([
                  ["Operações CPA / Recarga", totaisMes.ganhosOperacoes, totaisMes.perdasOperacoes],
                  ["Blogueiros / Bônus", totaisMes.bonus, totaisMes.perdasBlogueiros],
                ] as const).map(([nome, ganho, perda]) => <div key={nome} className="cpa-origem">
                  <dt>{nome}</dt>
                  <dd><small>Lucros</small><b data-saldo={sinalSaldo(ganho)}>{moeda.format(ganho/100)}</b></dd>
                  <dd><small>Perdas</small><b data-saldo={sinalSaldo(perda)}>{moeda.format(perda/100)}</b></dd>
                </div>)}
                {totaisMes.outrasReceitas !== 0 && <div><dt>Outras receitas</dt>
                  <dd data-saldo={sinalSaldo(totaisMes.outrasReceitas)}>{moeda.format(totaisMes.outrasReceitas/100)}</dd>
                </div>}
                <div><dt>Despesas do mês</dt><dd data-saldo={sinalSaldo(-gastosDoMes)}>{moeda.format(-gastosDoMes || 0)}</dd></div>
                <div className="cpa-final"><dt>Saldo líquido</dt><dd data-saldo={sinalSaldo(lucroRealMes)}>{moeda.format(lucroRealMes)}</dd></div>
              </dl>
            </section>}
            {confirmado &&
              <section aria-label="Lucro confirmado por dia" className="cpa-dias">
                <h2>Lucro confirmado por dia</h2>
                <p>Antes das despesas</p>
                <dl>
                  {[{ nome: "Hoje", dia: diaHoje, valor: totaisHoje.lucro }, { nome: "Ontem", dia: diaOntem, valor: totaisOntem.lucro }].map(item =>
                    <div key={item.nome}>
                      <dt>{item.nome} <time dateTime={item.dia}>{item.dia.slice(8, 10)}/{item.dia.slice(5, 7)}</time></dt>
                      <dd data-saldo={sinalSaldo(item.valor)}>{moeda.format(item.valor / 100)}</dd>
                    </div>)}
                </dl>
                <button type="button" onClick={() => navigateToTab("faturamento")}>
                  Conferir bônus, prejuízos e meta <ArrowRight size={16} />
                </button>
              </section>}
          </div>

          {mostrarOperadores && <ResultadoEquipeDashboard />}

          {avisosDasRedes}
        </> : <>
        {/* Lucro em Caixa — card principal */}
        <div data-prime-entrada="intro" className="prime-profit-card relative overflow-hidden rounded-3xl p-6 md:p-8 border border-[#e2b95e]/25">
          <div className="prime-profit-decoration" aria-hidden="true">
            <PrimeEmblem />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-1.5 h-1.5 rounded-full bg-[#efcf8a]" aria-hidden="true" />
                <p className="prime-profit-label">Lucro do Mês · {nomeMes}</p>
              </div>
              <p data-saldo={sinalSaldo(lucroCaixa)} className="prime-profit-value font-black tabular-nums tracking-tighter mb-2"
                style={{
                  background: lucroCaixa < 0
                    ? "linear-gradient(135deg, #ffd4d4, #f87171)"
                    : "linear-gradient(135deg, #b4f5d0, #60dc93 65%, #42cea2)",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                }}
              >
                R$ {lucroCaixa.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </p>
              <p className="max-w-[39ch] text-sm text-slate-300">Lucro do mês atual (relatórios + receitas) · histórico no Faturamento</p>

              {/* Gasto/Despesa + Lucro Real */}
              {gastosDoMes > 0 && (
                <div className="grid grid-cols-2 gap-3 mt-5 pt-5 border-t border-white/5">
                  {/* Gasto/Despesa */}
                  <div className="rounded-xl px-4 py-3 border border-red-500/15"
                    style={{ background: "rgba(248,113,113,0.05)" }}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full bg-red-400" />
                      <span className="text-[10px] font-black uppercase tracking-widest text-red-400/60">Gasto / Despesa (mês)</span>
                    </div>
                    <p className="text-lg font-black text-red-400">
                      – R$ {gastosDoMes.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                  </div>

                  {/* Lucro Real */}
                  <div className="rounded-xl px-4 py-3 border"
                    style={{
                      background: lucroRealMes >= 0 ? "rgba(74,222,128,0.05)" : "rgba(248,113,113,0.05)",
                      borderColor: lucroRealMes >= 0 ? "rgba(74,222,128,0.15)" : "rgba(248,113,113,0.15)",
                    }}
                  >
                    <div className="flex items-center gap-1.5 mb-1">
                      <span className="w-1.5 h-1.5 rounded-full" style={{ background: lucroRealMes >= 0 ? "#4ade80" : "#f87171" }} />
                      <span className="text-[10px] font-black uppercase tracking-widest"
                        style={{ color: lucroRealMes >= 0 ? "rgba(74,222,128,0.6)" : "rgba(248,113,113,0.6)" }}
                      >Lucro Real</span>
                    </div>
                    <p className="text-lg font-black" style={{ color: lucroRealMes >= 0 ? "#4ade80" : "#f87171" }}>
                      R$ {lucroRealMes.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>
              )}
            </div>

            <RelogioBrasilia dia={diaHoje} mudarDia={setDiaHoje} />
          </div>
        </div>

        {confirmado && !consultaReceitas.isPending && !consultaGastos.isPending && !consultaReceitas.isError && !consultaGastos.isError &&
          <section aria-label="Lucro confirmado por dia" className="rounded-2xl border border-white/10 bg-[#0b1424]/95 p-4">
            <p className="text-sm font-bold text-slate-200">Lucro confirmado por dia <span className="font-normal text-white/65">· antes das despesas</span></p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[{ nome: "Hoje", dia: diaHoje, valor: totaisHoje.lucro }, { nome: "Ontem", dia: diaOntem, valor: totaisOntem.lucro }].map(item =>
                <div key={item.nome} className="rounded-xl bg-white/5 p-2.5">
                  <p className="text-sm text-white/75">{item.nome} · <time dateTime={item.dia}>{item.dia.slice(8, 10)}/{item.dia.slice(5, 7)}</time></p>
                  <p className={`break-words font-bold tabular-nums ${item.valor < 0 ? "text-red-300" : "text-emerald-300"}`}>{moeda.format(item.valor / 100)}</p>
                </div>)}
            </div>
            <button type="button" onClick={() => navigateToTab("faturamento")} className="mt-1 min-h-11 text-sm font-bold text-[#f3d078] hover:underline">
              Conferir bônus, prejuízos e meta
            </button>
          </section>}
        {mostrarOperadores && <ResultadoEquipeDashboard />}

        </>}

        <section className="cpa-agenda" aria-label="Lançamentos de hoje" data-prime-entrada="rolagem">
          <header>
            <Calendar aria-hidden="true" size={23} />
            <div>
              <h2>Lançamentos de hoje</h2>
              <time dateTime={diaHoje}>{dataFormatada}</time>
            </div>
            <span>{plataformasDeHoje.length} {plataformasDeHoje.length === 1 ? "plataforma" : "plataformas"}</span>
          </header>
          {plataformasDeHoje.length ? <ul>
            {plataformasDeHoje.map(plat =>
              <li key={plat.id}>
                <span aria-hidden="true">{plat.nome.slice(0, 2).toUpperCase()}</span>
                <strong>{plat.nome}</strong>
                <small>{plat.diasPrazo === 0 ? "Imediato" : "+" + plat.diasPrazo + (plat.diasPrazo === 1 ? " dia" : " dias")}</small>
              </li>)}
          </ul> : <p>Nenhum lançamento agendado para hoje.</p>}
        </section>

        {!visualPrime && avisosDasRedes}

        {/* Calendário */}
        <div className={visualPrime ? "cpa-semana" : undefined} data-prime-entrada="rolagem">
          <Calendario diaAtual={diaSemanaHoje} plataformas={plataformas} />
        </div>
      </div>
    </div>
  );
}
