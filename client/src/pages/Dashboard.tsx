import { useState, useEffect, useRef } from "react";
import PrimeEntrada from "@/components/PrimeEntrada";
import { valorRecebidoDoReembolso } from "@shared/reembolso";
import { resumirReceitasManuais } from "@shared/receitas-manuais";
import { useApp } from "@/contexts/AppContext";
import { trpc } from "@/lib/trpc";
import { Calendar, Home, FileText, DollarSign, Wallet, TrendingUp, Clock, Zap, ArrowRight } from "lucide-react";
import DashboardCalendar from "@/components/DashboardCalendar";
import ResultadoEquipeDashboard from "@/components/ResultadoEquipeDashboard";
import { navigateToTab } from "@/lib/navigate";

export default function Dashboard({ mostrarOperadores = false }: { mostrarOperadores?: boolean }) {
  const { state } = useApp();
  const entrada = useRef<HTMLDivElement>(null);

  // Relógio ao vivo
  const [agora, setAgora] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setAgora(new Date()), 1000);
    return () => clearInterval(t);
  }, []);
  const hh = String(agora.getHours()).padStart(2, "0");
  const mm = String(agora.getMinutes()).padStart(2, "0");
  const ss = String(agora.getSeconds()).padStart(2, "0");
  const dataRelogio = agora.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" });

  const { data: gastosProxyList = [] } = trpc.gastosProxy.list.useQuery();
  const { data: contasData = [] } = trpc.contas.list.useQuery();
  const { data: receitasList = [] } = trpc.receitas.list.useQuery();
  const { data: notasRede = [] } = trpc.notasRede.list.useQuery();

  const { data: plataformas = [] } = trpc.plataformas.list.useQuery();

  // Dados
  const relatoriosFinalizados = state.relatorios.filter((r) => r.status === "finalizado");

  const hoje = new Date();
  const inicioMes = new Date(hoje.getFullYear(), hoje.getMonth(), 1);

  // Data em que o relatório foi finalizado (com fallback) — pra saber se conta neste mês
  const dataFinalizacao = (rel: any) => new Date(rel.finalizadoEm || rel.atualizadoEm || rel.criadoEm);
  const ehDesteMes = (d: Date) => !isNaN(d.getTime()) && d >= inicioMes;

  // Lucro APENAS do mês atual (zera quando o mês vira). O histórico completo fica no Faturamento.
  const lucroRelatorios = relatoriosFinalizados
    .filter((rel) => ehDesteMes(dataFinalizacao(rel)))
    .reduce((total, rel) => {
      if (!Array.isArray(rel.rows)) return total;
      const resultado = rel.rows.reduce((s, row) => s + (Number(row.resultado || 0) || 0), 0);
      const coop = Number(rel.cooperacao || 0);
      return total + resultado + (isNaN(coop) ? 0 : coop) + valorRecebidoDoReembolso(rel);
    }, 0);
  // Receitas manuais (bônus, %, rebate...) deste mês
  const totalReceitas = resumirReceitasManuais(receitasList
    .filter(r => ehDesteMes(new Date(String(r.data).length <= 10 ? `${r.data}T12:00:00` : r.data)))).saldo;
  const lucroCaixa = lucroRelatorios + totalReceitas;

  const gastosDoMes = (gastosProxyList as any[]).reduce((sum, g) => {
    const d = new Date(g.data + "T12:00:00");
    if (d >= inicioMes) return sum + parseFloat(g.valor?.toString() || "0");
    return sum;
  }, 0);
  const lucroRealMes = lucroCaixa - gastosDoMes;
  const nomeMes = hoje.toLocaleString("pt-BR", { month: "long" });

  const diasSemana = ["DOMINGO","SEGUNDA-FEIRA","TERÇA-FEIRA","QUARTA-FEIRA","QUINTA-FEIRA","SEXTA-FEIRA","SÁBADO"];
  const diaSemanaHoje = diasSemana[hoje.getDay()];
  const meses = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
  const diasF = ["Domingo","Segunda","Terça","Quarta","Quinta","Sexta","Sábado"];
  const dataFormatada = `${diasF[hoje.getDay()]}, ${hoje.getDate()} de ${meses[hoje.getMonth()]} de ${hoje.getFullYear()}`;

  const plataformasDeHoje = plataformas
    .filter((p) => p.dia === diaSemanaHoje)
    .sort((a, b) => b.diasPrazo - a.diasPrazo);

  const COR_DIA: Record<string, string> = {
    "SEGUNDA-FEIRA": "#60a5fa", "TERÇA-FEIRA": "#34d399", "QUARTA-FEIRA": "#a78bfa",
    "QUINTA-FEIRA": "#f59e0b", "SEXTA-FEIRA": "#f87171", "SÁBADO": "#fb923c", "DOMINGO": "#e879f9",
  };
  const corHoje = COR_DIA[diaSemanaHoje] || "#d4a017";

  // Métricas
  const metricas = [
    {
      title: "Operação CPA",
      value: state.casas.filter((c) => c.status === "ativa").length,
      icon: Home,
      color: "#60a5fa",
      tab: "gerenciar-casas",
      desc: "casas ativas",
    },
    {
      title: "Casas Finalizadas",
      value: state.casas.filter((c) => c.status === "finalizada" && c.dataFim && ehDesteMes(new Date(String(c.dataFim).length <= 10 ? `${c.dataFim}T12:00:00` : c.dataFim))).length,
      icon: TrendingUp,
      color: "#4ade80",
      tab: "gerenciar-casas",
      desc: "neste mês",
    },
    {
      title: "Relatórios Criados",
      value: state.relatorios.filter((r) => r.status !== "finalizado" && r.status !== "lixeira").length,
      icon: FileText,
      color: "#a78bfa",
      tab: "gerenciar-casas",
      desc: "em andamento",
    },
    {
      title: "Contas para Sacar",
      value: (contasData as any[]).filter((c) => c.status !== "bloqueado").length,
      icon: Wallet,
      color: "#f472b6",
      tab: "contas",
      desc: "pendentes",
    },
    {
      title: "Gastos / Despesas",
      value: `R$ ${Number(gastosDoMes).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
      icon: Zap,
      color: "#f59e0b",
      tab: "gasto-proxy",
      desc: "neste mês",
    },
  ];

  return (
    <div ref={entrada} className="min-h-screen p-4 md:p-6">
      <PrimeEntrada scope={entrada} />
      <style>{`
        @keyframes dashShine { 0% { transform: translateX(-60%) skewX(-16deg); } 60%,100% { transform: translateX(360%) skewX(-16deg); } }
        .dash-shine { animation: dashShine 7s ease-in-out infinite; }
        @keyframes dashAura { 0%,100% { opacity: .07; transform: scale(1); } 50% { opacity: .14; transform: scale(1.08); } }
        .dash-aura { animation: dashAura 5s ease-in-out infinite; }
      `}</style>
      <div className="max-w-7xl mx-auto space-y-6">


        {/* Lucro em Caixa — card principal */}
        <div data-prime-entrada="intro" className="relative overflow-hidden rounded-3xl p-6 md:p-8 border border-emerald-500/15 group transition-colors duration-300 hover:border-emerald-500/30"
          style={{ background: "linear-gradient(145deg, #070e20 0%, #071a12 100%)" }}
        >
          {/* Linhas decorativas */}
          <div className="absolute top-0 left-0 w-full h-[1px]"
            style={{ background: "linear-gradient(to right, transparent, rgba(74,222,128,0.4), transparent)" }} />
          <div className="dash-aura absolute -right-20 -top-20 w-64 h-64 rounded-full pointer-events-none"
            style={{ background: "radial-gradient(circle, #4ade80, transparent)" }} />
          {/* Reflexo animado */}
          <div className="absolute inset-0 pointer-events-none overflow-hidden rounded-3xl">
            <div className="dash-shine absolute -inset-y-4 left-0 w-1/4"
              style={{ background: "linear-gradient(90deg, transparent, rgba(74,222,128,0.06), transparent)" }} />
          </div>

          <div className="relative z-10 flex flex-col md:flex-row md:items-center justify-between gap-6">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-3">
                <div className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-emerald-400/60">Lucro do Mês · {nomeMes}</p>
              </div>
              <p className="text-5xl md:text-6xl font-black tracking-tighter mb-2"
                style={{
                  background: "linear-gradient(135deg, #a7f3c8 0%, #4ade80 55%, #22d3a5 100%)",
                  WebkitBackgroundClip: "text",
                  backgroundClip: "text",
                  WebkitTextFillColor: "transparent",
                  filter: "drop-shadow(0 0 26px rgba(74,222,128,0.35))",
                }}
              >
                R$ {lucroCaixa.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </p>
              <p className="text-xs text-white/25">Lucro do mês atual (relatórios + receitas) · histórico no Faturamento</p>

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

            {/* Relógio ao vivo */}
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
          </div>
        </div>

        {mostrarOperadores && <ResultadoEquipeDashboard />}

        {/* Métricas */}
        <div data-prime-entrada="rolagem">
          <div className="flex items-center gap-2 mb-4">
            <div className="w-1 h-4 rounded-full" style={{ background: "#d4a017" }} />
            <h2 className="text-sm font-black text-white/70 uppercase tracking-wider">Métricas Principais</h2>
          </div>
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-5 gap-3">
            {metricas.map((m, i) => {
              const Icon = m.icon;
              return (
                <button
                  key={i}
                  onClick={() => navigateToTab(m.tab)}
                  className="group relative text-left rounded-2xl p-4 border border-white/8 transition-all duration-300 hover:-translate-y-1 hover:bg-white/[0.05] overflow-hidden"
                  style={{ background: "rgba(255,255,255,0.03)" }}
                  onMouseEnter={(e) => { const el = e.currentTarget as HTMLElement; el.style.borderColor = m.color + "55"; el.style.boxShadow = `0 14px 34px ${m.color}1f`; }}
                  onMouseLeave={(e) => { const el = e.currentTarget as HTMLElement; el.style.borderColor = "rgba(255,255,255,0.08)"; el.style.boxShadow = "none"; }}
                >
                  {/* Barra de cor no topo */}
                  <div className="absolute top-0 left-0 w-full h-[2px] opacity-60 group-hover:opacity-100 transition-opacity"
                    style={{ background: m.color }} />
                  {/* Glow sutil no canto */}
                  <div className="absolute -top-8 -right-8 w-24 h-24 rounded-full opacity-0 group-hover:opacity-100 transition-opacity duration-500 pointer-events-none"
                    style={{ background: `radial-gradient(circle, ${m.color}22, transparent 70%)` }} />

                  <div className="relative flex items-start justify-between mb-3">
                    <div className="w-8 h-8 rounded-xl flex items-center justify-center border border-white/8 transition-transform duration-300 group-hover:scale-110"
                      style={{ background: m.color + "15", color: m.color }}
                    >
                      <Icon size={15} />
                    </div>
                    <ArrowRight size={12} className="text-white/15 group-hover:text-white/40 group-hover:translate-x-0.5 transition-all mt-1" />
                  </div>

                  <p className="relative text-[9px] font-black uppercase tracking-widest text-white/35 mb-1">{m.title}</p>
                  <p className="relative text-2xl font-black"
                    style={{
                      background: `linear-gradient(135deg, #ffffff 35%, ${m.color})`,
                      WebkitBackgroundClip: "text",
                      backgroundClip: "text",
                      WebkitTextFillColor: "transparent",
                    }}
                  >{m.value}</p>
                  <p className="relative text-[9px] text-white/20 mt-0.5">{m.desc}</p>
                </button>
              );
            })}
          </div>
        </div>

        {/* Lançamentos de Hoje */}
        <div data-prime-entrada="rolagem" className="rounded-2xl p-5 border border-white/8 relative overflow-hidden"
          style={{ 
            background: "linear-gradient(135deg, rgba(8, 14, 32, 0.95) 0%, rgba(12, 21, 36, 0.85) 100%)",
            backdropFilter: "blur(10px)"
          }}
        >
          {/* Decorative multi-color gradient line at the top */}
          <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-cyan-400 via-emerald-400 via-amber-400 via-rose-400 to-indigo-400" />

          <div className="flex items-center justify-between mb-5">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl flex items-center justify-center border border-white/10"
                style={{ 
                  background: "linear-gradient(135deg, rgba(212,160,23,0.15), rgba(245,158,11,0.05))", 
                  color: "#d4a017",
                  boxShadow: "0 0 10px rgba(212,160,23,0.2)"
                }}
              >
                <Calendar size={16} />
              </div>
              <div>
                <h2 className="text-sm font-black text-white" style={{ textShadow: "0 0 10px rgba(255,255,255,0.1)" }}>Lançamentos de Hoje</h2>
                <p className="text-[10px] text-white/40 font-bold uppercase tracking-wider">{dataFormatada}</p>
              </div>
            </div>
            <span className="text-[10px] font-black uppercase tracking-widest px-3 py-1.5 rounded-lg border border-[#d4a017]/20"
              style={{ 
                background: "rgba(212,160,23,0.08)", 
                color: "#d4a017",
                boxShadow: "0 0 10px rgba(212,160,23,0.05)"
              }}
            >
              {plataformasDeHoje.length} plataforma{plataformasDeHoje.length !== 1 ? "s" : ""}
            </span>
          </div>

          {plataformasDeHoje.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
              {(() => {
                const CORES_DIVERSAS = [
                  { text: "#38bdf8", bg: "rgba(56, 189, 248, 0.08)", border: "rgba(56, 189, 248, 0.25)" }, // Blue
                  { text: "#4ade80", bg: "rgba(74, 222, 128, 0.08)", border: "rgba(74, 222, 128, 0.25)" }, // Green
                  { text: "#fb7185", bg: "rgba(251, 113, 133, 0.08)", border: "rgba(251, 113, 133, 0.25)" }, // Pink/Rose
                  { text: "#f59e0b", bg: "rgba(245, 158, 11, 0.08)", border: "rgba(245, 158, 11, 0.25)" }, // Gold
                  { text: "#a78bfa", bg: "rgba(167, 139, 250, 0.08)", border: "rgba(167, 139, 250, 0.25)" }, // Purple
                  { text: "#22d3ee", bg: "rgba(34, 211, 238, 0.08)", border: "rgba(34, 211, 238, 0.25)" }, // Cyan
                  { text: "#f43f5e", bg: "rgba(244, 63, 94, 0.08)", border: "rgba(244, 63, 94, 0.25)" }, // Red
                  { text: "#fb923c", bg: "rgba(251, 146, 60, 0.08)", border: "rgba(251, 146, 60, 0.25)" }, // Orange
                ];
                return plataformasDeHoje.map((plat, idx) => {
                  const colorConfig = CORES_DIVERSAS[idx % CORES_DIVERSAS.length];
                  return (
                    <div key={plat.id}
                      className="flex items-center justify-between px-4 py-3 rounded-xl border transition-all duration-300 hover:-translate-y-0.5"
                      style={{ 
                        background: "rgba(255,255,255,0.02)", 
                        borderColor: colorConfig.border,
                        boxShadow: `0 4px 20px -8px ${colorConfig.text}10`
                      }}
                    >
                      <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-lg flex items-center justify-center font-black text-xs"
                          style={{ background: colorConfig.bg, color: colorConfig.text, border: `1px solid ${colorConfig.border}` }}
                        >
                          {plat.nome.slice(0, 2)}
                        </div>
                        <span className="font-extrabold text-sm text-white/90">{plat.nome}</span>
                      </div>
                      <span className="text-[10px] font-black px-2 py-1 rounded-lg border"
                        style={{
                          background: plat.diasPrazo === 0 ? "rgba(255,255,255,0.03)" : colorConfig.bg,
                          color: plat.diasPrazo === 0 ? "rgba(255,255,255,0.4)" : colorConfig.text,
                          borderColor: plat.diasPrazo === 0 ? "rgba(255,255,255,0.08)" : colorConfig.border
                        }}
                      >
                        {plat.diasPrazo === 0 ? "Imediato" : `+${plat.diasPrazo}d`}
                      </span>
                    </div>
                  );
                });
              })()}
            </div>
          ) : (
            <div className="py-10 text-center rounded-xl border border-dashed border-white/8">
              <p className="text-white/20 text-sm">✨ Nenhum lançamento agendado para hoje</p>
            </div>
          )}
        </div>

        {/* Avisos das Redes (compartilhados por todos os operadores) */}
        {(notasRede as any[]).filter((n) => n.texto && n.texto.trim()).length > 0 && (
          <div className="rounded-2xl p-5 border border-white/8 relative overflow-hidden" style={{ background: "linear-gradient(135deg, rgba(8,14,32,0.95), rgba(12,21,36,0.85))" }}>
            <div className="absolute inset-x-0 top-0 h-[2px] bg-gradient-to-r from-transparent via-[#d4a017]/50 to-transparent" />
            <div className="flex items-center gap-2 mb-4">
              <span className="text-base">📣</span>
              <h2 className="text-sm font-black text-white">Avisos das Redes</h2>
              <span className="text-[10px] text-white/30 font-bold uppercase tracking-wider">compartilhados por todos</span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              {(notasRede as any[]).filter((n) => n.texto && n.texto.trim()).map((n) => {
                const cor = n.tom === "bom" ? "#4ade80" : n.tom === "ruim" ? "#f87171" : "#94a3b8";
                const emoji = n.tom === "bom" ? "🟢" : n.tom === "ruim" ? "🔴" : "⚪";
                return (
                  <div key={n.rede} className="rounded-xl p-3 border flex items-start gap-2" style={{ borderColor: `${cor}33`, background: `${cor}0f` }}>
                    <span className="text-sm leading-none mt-0.5">{emoji}</span>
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
        )}

        {/* Calendário */}
        <div data-prime-entrada="rolagem">
          <DashboardCalendar plataformas={plataformas} />
        </div>
      </div>
    </div>
  );
}
