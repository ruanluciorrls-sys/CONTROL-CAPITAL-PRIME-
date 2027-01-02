import { useRef, useState, type CSSProperties } from "react";
import { useDiaEmBrasilia } from "@/hooks/useDiaEmBrasilia";
import { visualPrime } from "@/previa/modo";
import { trpc } from "@/lib/trpc";
import { toast } from "sonner";
import { useConfirm } from "@/hooks/useConfirm";
import { Plus, X, Edit2, Trash2, ChevronLeft, ChevronRight, DollarSign, Calendar, Wifi, MessageSquare, Camera, Bot, Server, MoreHorizontal } from "lucide-react";
import { addMonths, format, getDaysInMonth, getISODay, parseISO } from "date-fns";
import { ptBR } from "date-fns/locale";

if (visualPrime) void import("@/previa/despesas.css");

// ─── Tipos de custo ──────────────────────────────────────────
const TIPOS = [
  { id: "Proxy",                icon: Wifi,            color: "#60a5fa" },
  { id: "SMS",                  icon: MessageSquare,   color: "#34d399" },
  { id: "Postagem Instagram",   icon: Camera,          color: "#e879f9" },
  { id: "Bot / Automação",      icon: Bot,             color: "#f59e0b" },
  { id: "VPS / Servidor",       icon: Server,          color: "#a78bfa" },
  { id: "Outros",               icon: MoreHorizontal,  color: "#94a3b8" },
] as const;

type TipoId = typeof TIPOS[number]["id"];

const tons: Record<TipoId, string> = {
  Proxy: "#ff8492",
  SMS: "#ffbfd3",
  "Postagem Instagram": "#d999aa",
  "Bot / Automação": "#ff536a",
  "VPS / Servidor": "#eeeeef",
  Outros: "#a1a1aa",
};
const sinalCusto = (valor: number) => visualPrime ? (valor === 0 ? "neutro" : "despesa") : undefined;

// Guardar tipo na descricao com separador
const encodeTipo = (tipo: TipoId, nota: string) => `${tipo}:::${nota}`;
const decodeTipo = (descricao: string | null): { tipo: TipoId; nota: string } => {
  if (!descricao) return { tipo: "Outros", nota: "" };
  const idx = descricao.indexOf(":::");
  if (idx === -1) return { tipo: "Proxy", nota: descricao };
  return { tipo: descricao.slice(0, idx) as TipoId, nota: descricao.slice(idx + 3) };
};

const getTipoConfig = (id: string) => TIPOS.find((t) => t.id === id) ?? TIPOS[TIPOS.length - 1];

type Custo = { id: string; data: string; valor: string; descricao: string | null };
const somarCustos = (itens: Custo[]) =>
  itens.reduce((s, g) => s + Math.round(Number(g.valor) * 100), 0) / 100;
const fmt = (v: number) => `R$ ${v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const compacto = new Intl.NumberFormat("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const semanas = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];
const tituloMes = (data: Date) => format(data, "MMMM", { locale: ptBR }).replace(/^./, c => c.toUpperCase());

function CalendarioCustos({ gastos, hoje, dia, selecionar, abrirDia }: {
  gastos: Custo[];
  hoje: string;
  dia: string;
  abrirDia: (data: string | null) => void;
  selecionar: (data: string | null) => void;
}) {
  const mes = dia.slice(0, 7);
  const inicio = parseISO(mes + "-01");
  const atual = mes === hoje.slice(0, 7);
  const dias = Array.from({ length: getDaysInMonth(inicio) }, (_, i) => ({
    data: mes + "-" + String(i + 1).padStart(2, "0"),
    itens: [] as Custo[],
  }));
  for (const gasto of gastos) {
    if (gasto.data.startsWith(mes + "-")) dias[Number(gasto.data.slice(8)) - 1]?.itens.push(gasto);
  }
  const totais = dias.map(d => somarCustos(d.itens));
  const maior = Math.max(0, ...totais);
  const indice = Number(dia.slice(8)) - 1;
  const limite = atual ? Number(hoje.slice(8)) : dias.length;
  const total = somarCustos(dias.slice(0, limite).flatMap(d => d.itens));
  const navegar = (passo: number) => {
    const destino = addMonths(inicio, passo);
    if (destino.getFullYear() < 1 || destino.getFullYear() > 9999) return;
    const chave = format(destino, "yyyy-MM");
    selecionar(chave === hoje.slice(0, 7) ? null : chave + "-01");
  };

  return (
    <div role="region" className="cp-cal" aria-label="Custos por dia">
      <div className="cp-cal-mes">
        <div className="cp-cal-barra">
          <h2 aria-live="polite">{tituloMes(inicio)} <span>de {inicio.getFullYear()}</span></h2>
          <div>
            <button type="button" aria-label="Mês anterior" onClick={() => navegar(-1)}><ChevronLeft /></button>
            <button type="button" onClick={() => abrirDia(null)}>Hoje</button>
            <button type="button" aria-label="Próximo mês" onClick={() => navegar(1)}><ChevronRight /></button>
          </div>
        </div>
        <div className="cp-cal-grade" role="group" aria-label="Valores em reais">
          {semanas.map(nome => <span key={nome}>{nome}</span>)}
          {dias.map(({ data }, i) => {
            const valor = totais[i];
            const rotulo = format(parseISO(data), "EEEE, d 'de' MMMM 'de' yyyy", { locale: ptBR }) + ": " + fmt(valor);
            return (
              <button key={data} type="button" aria-label={rotulo} title={rotulo}
                aria-pressed={data === dia} aria-current={data === hoje ? "date" : undefined}
                data-futuro={data > hoje} aria-controls="historico-custos" onClick={() => abrirDia(data)}
                style={{
                  gridColumnStart: i === 0 ? getISODay(inicio) : undefined,
                  backgroundColor: valor > 0
                    ? `hsl(349 83% ${14 + 31 * valor / maior}%)`
                    : undefined,
                }}>
                <span>{i + 1}</span>
                <strong className="max-md:hidden">{valor >= 1000 ? compacto.format(valor) : valor.toLocaleString("pt-BR")}</strong>
                <strong className="md:hidden">{valor === 0 ? "·" : valor >= 1000 ? compacto.format(valor) : Math.round(valor).toLocaleString("pt-BR")}</strong>
              </button>
            );
          })}
        </div>
        <div className="cp-cal-legenda">
          <span>Sem despesa</span><span>Valores em R$</span><span>Maior gasto: {fmt(maior)}</span>
        </div>
      </div>
      <div className="cp-cal-painel">
        <div aria-live="polite">
          <h3>{format(parseISO(dia), "EEEE", { locale: ptBR }).replace("-feira", "")}, dia {indice + 1}</h3>
          <p>{dia === hoje ? "Gastos de hoje" : dia > hoje ? "Gastos agendados" : "Gastos do dia"}</p>
          <strong>{totais[indice] > 0 && "− "}{fmt(totais[indice])}</strong>
        </div>
        <ul>
          {dias[indice].itens.map(item => {
            const { tipo, nota } = decodeTipo(item.descricao);
            const Icon = getTipoConfig(tipo).icon;
            return <li key={item.id}>
              <Icon size={16} aria-hidden="true" />
              <div><b>{tipo}</b>{nota && <p>{nota}</p>}</div>
              <span>{fmt(Number(item.valor))}</span>
            </li>;
          })}
          {!dias[indice].itens.length && <li>Sem despesas neste dia.</li>}
        </ul>
        <dl>
          <div><dt>{atual ? "Mês até hoje" : "Total do mês"}</dt><dd>{fmt(total)}</dd></div>
          <div><dt>Média diária</dt><dd>{fmt(total / limite)}</dd></div>
        </dl>
      </div>
    </div>
  );
}

// ─── Modal de Novo/Editar Custo ──────────────────────────────
function ModalCusto({
  onClose,
  editItem,
  diaInicial,
  onSuccess,
}: {
  onClose: () => void;
  editItem?: any;
  diaInicial: string;
  onSuccess: () => void;
}) {
  const decoded = editItem ? decodeTipo(editItem.descricao) : { tipo: "Proxy" as TipoId, nota: "" };
  const [tipo, setTipo] = useState<TipoId>(decoded.tipo);
  const [valor, setValor] = useState(editItem ? editItem.valor.toString() : "");
  const [data, setData] = useState(editItem ? editItem.data : diaInicial);
  const [nota, setNota] = useState(decoded.nota);

  const createMutation = trpc.gastosProxy.create.useMutation({
    onSuccess: () => { onSuccess(); onClose(); toast.success("Custo adicionado!"); },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });
  const updateMutation = trpc.gastosProxy.update.useMutation({
    onSuccess: () => { onSuccess(); onClose(); toast.success("Custo atualizado!"); },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const handleSubmit = () => {
    const valorNum = parseFloat(valor);
    if (!valor || isNaN(valorNum) || valorNum <= 0) {
      toast.error("Informe um valor válido maior que zero.");
      return;
    }
    if (!data) {
      toast.error("Selecione uma data.");
      return;
    }
    const descricao = encodeTipo(tipo, nota);
    if (editItem) {
      updateMutation.mutate({ id: editItem.id, valor: valorNum.toString(), descricao, data });
    } else {
      createMutation.mutate({ valor: valorNum.toString(), descricao, data });
    }
  };

  const isPending = createMutation.isPending || updateMutation.isPending;

  return (
    <div className="cp-custo-overlay fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,0.75)", backdropFilter: "blur(8px)" }}
      onClick={onClose}
    >
      <div className="cp-custo-modal rounded-2xl p-6 w-full max-w-sm space-y-5 relative border"
        style={{
          background: "var(--card-bg-gradient)",
          borderColor: "var(--card-border-highlight)",
          boxShadow: "0 30px 80px rgba(0,0,0,0.5)",
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute top-0 left-0 w-full h-[1px]"
          style={{ background: "linear-gradient(to right, transparent, rgba(212,160,23,0.5), transparent)" }}
        />

        {/* Header modal */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center text-[#050b18]"
              style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
            >
              <DollarSign size={18} />
            </div>
            <div>
              <h3 className="text-sm font-black text-white/90">{editItem ? "Editar custo" : "Novo custo"}</h3>
              <p className="text-[10px] text-white/30">Registre um gasto operacional</p>
            </div>
          </div>
          <button aria-label="Fechar" onClick={onClose}
            className="w-7 h-7 rounded-lg flex items-center justify-center text-white/30 hover:text-white/60 hover:bg-white/8 transition-colors"
          >
            <X size={14} />
          </button>
        </div>

        {/* Tipo */}
        <div>
          <label className="text-[10px] font-black uppercase tracking-widest text-white/35 block mb-2">Tipo</label>
          <div className="grid grid-cols-3 gap-2">
            {TIPOS.map(({ id, icon: Icon, color }) => (
              <button key={id} type="button" aria-pressed={visualPrime ? tipo === id : undefined} onClick={() => setTipo(id)}
                className="flex flex-col items-center gap-1 py-2.5 px-2 rounded-xl text-[10px] font-bold transition-all"
                style={visualPrime ? { "--tipo": tons[id] } as CSSProperties : tipo === id ? {
                  background: `${color}18`,
                  border: `1px solid ${color}40`,
                  color,
                  boxShadow: `0 0 12px ${color}15`,
                } : {
                  background: "rgba(255,255,255,0.03)",
                  border: "1px solid rgba(255,255,255,0.08)",
                  color: "rgba(255,255,255,0.35)",
                }}
              >
                <Icon size={14} />
                <span className="text-center leading-tight">{id}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Valor */}
        <div>
          <label className="text-[10px] font-black uppercase tracking-widest text-white/35 block mb-1">Valor (R$)</label>
          <div className="relative">
            <span className="absolute left-4 top-1/2 -translate-y-1/2 text-white/30 text-sm font-bold">R$</span>
            <input
              aria-label="Valor em reais" type="number" step="0.01" min="0.01" placeholder="0.00" value={valor}
              onChange={(e) => setValor(e.target.value)}
              className="w-full pl-10 pr-4 py-3 rounded-xl bg-transparent border border-white/15 text-white text-sm font-bold focus:outline-none focus:ring-1 focus:ring-[#d4a017] placeholder:text-white/20"
            />
          </div>
        </div>

        {/* Data */}
        <div>
          <label className="text-[10px] font-black uppercase tracking-widest text-white/35 block mb-1">Data</label>
          <input aria-label="Data" type="date" value={data} onChange={(e) => setData(e.target.value)}
            className="w-full px-4 py-3 rounded-xl bg-transparent border border-white/15 text-white text-sm focus:outline-none focus:ring-1 focus:ring-[#d4a017]"
          />
        </div>

        {/* Nota */}
        <div>
          <label className="text-[10px] font-black uppercase tracking-widest text-white/35 block mb-1">Nota (opcional)</label>
          <textarea aria-label="Nota opcional" value={nota} onChange={(e) => setNota(e.target.value)} rows={3}
            placeholder="Descrição do custo..."
            className="w-full px-4 py-3 rounded-xl bg-transparent border border-white/15 text-white text-sm resize-none focus:outline-none focus:ring-1 focus:ring-[#d4a017] placeholder:text-white/20"
          />
        </div>

        {/* Botão */}
        <button onClick={handleSubmit} disabled={isPending}
          className="cp-custo-cta w-full py-3 rounded-xl font-black text-sm text-[#050b18] transition-all hover:scale-[1.01] disabled:opacity-50 flex items-center justify-center gap-2"
          style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
        >
          <Plus size={16} />
          {isPending ? "Salvando..." : editItem ? "Salvar alterações" : "Adicionar custo"}
        </button>
      </div>
    </div>
  );
}

// ─── Página principal ─────────────────────────────────────────
export default function GastoProxy() {
  const [showModal, setShowModal] = useState(false);
  const [editItem, setEditItem] = useState<any>(null);
  const hoje = useDiaEmBrasilia();
  const mesAtual = hoje.slice(0,7);
  const [selecao, setSelecao] = useState<string | null>(null);
  const dia = selecao ?? hoje;
  const [periodo, setFiltroMes] = useState("atual");
  const historico = useRef<HTMLHeadingElement>(null);
  const porDia = periodo.length === 10;
  const selecionar = (data: string | null) => {
    setSelecao(data);
    setFiltroMes(data ? data.slice(0, 7) : "atual");
  };
  const abrirDia = (data: string | null) => {
    setSelecao(data);
    setFiltroMes(data ?? "hoje");
    requestAnimationFrame(() => {
      historico.current?.focus({ preventScroll: true });
      historico.current?.scrollIntoView({ block: "start" });
    });
  };
  const filtroMes = periodo === "atual" ? mesAtual : periodo;
  const [categoria, setCategoria] = useState("");
  const [busca, setBusca] = useState("");

  const { data: gastos = [], refetch, isError, isPending } = trpc.gastosProxy.list.useQuery();
  const deleteMutation = trpc.gastosProxy.delete.useMutation({
    onSuccess: () => { refetch(); toast.success("Custo removido!"); },
    onError: (e) => toast.error(`Erro: ${e.message}`),
  });

  const { confirm, confirmEl } = useConfirm();
  const excluir = async (custo: Custo) => {
    if (await confirm({ titulo: "Excluir despesa", mensagem: `${decodeTipo(custo.descricao).tipo}, ${fmt(Number(custo.valor))}. Esta exclusão não pode ser desfeita.`, confirmar: "Excluir", perigo: true }))
      deleteMutation.mutate({ id: custo.id });
  };

  const doDia = gastos.filter(g => g.data === hoje);
  const nesteMes = (data: string) => data.startsWith(mesAtual + "-") && data <= hoje;
  const doMes = gastos.filter(g => nesteMes(g.data));
  const custoHoje = somarCustos(doDia);
  const custoMes = somarCustos(doMes);

  const mediaDia = custoMes > 0 ? custoMes / Number(hoje.slice(-2)) : 0;

  // ── Filtro de mês do histórico (organizado por mês) ──
  const mesesComGasto = gastos.map(g => g.data.slice(0, 7));
  const termo = busca.trim().toLocaleLowerCase("pt-BR");
  const gastosFiltrados = gastos.filter(g => {
    if (porDia && g.data !== periodo) return false;
    if (periodo === "hoje" && g.data !== hoje) return false;
    if (periodo === "atual" && !nesteMes(g.data)) return false;
    if (/^\d{4}-\d{2}$/.test(periodo) && !g.data.startsWith(periodo + "-")) return false;
    const item = decodeTipo(g.descricao);
    return (!categoria || item.tipo === categoria) && item.nota.toLocaleLowerCase("pt-BR").includes(termo);
  });
  const totalFiltrado = somarCustos(gastosFiltrados);
  const agendados = periodo === "atual" ? gastos.filter(g => g.data > hoje).length : 0;
  const mesLabel = (key: string) => {
    const [a, m] = key.split("-");
    return new Date(parseInt(a), parseInt(m) - 1).toLocaleDateString("pt-BR", { month: visualPrime ? "long" : "short", year: "numeric" });
  };

  if (isError || isPending) return <section role="status" className="p-6 text-white">
    {isError ? <>Não foi possível consultar as despesas. <button type="button" className="underline p-3" onClick={()=>void refetch()}>Tentar novamente</button></> : "Consultando despesas…"}
  </section>;
  const resumo = (
      <div className="cp-custo-resumo grid grid-cols-1 md:grid-cols-3 gap-4">
        {/* Custo do Dia */}
        <div className="rounded-2xl p-5 border relative overflow-hidden"
          style={{ background: "var(--card-bg-gradient)", borderColor: "var(--card-border-highlight)" }}
        >
          <div className="absolute left-0 top-0 w-[3px] h-full rounded-l-2xl" style={{ background: "#f87171" }} />
          <p className="text-[9px] font-black uppercase tracking-widest text-white/60 dark:text-white/45 mb-3">Custo do Dia</p>
          <p data-custo={sinalCusto(custoHoje)} className="text-3xl font-black" style={{ color: "#f87171" }}>{fmt(custoHoje)}</p>
          <p className="text-[10px] text-white/50 dark:text-white/40 mt-2">
            {custoHoje === 0 ? "sem custo registrado hoje" : `${doDia.length} lançamento(s)`}
          </p>
        </div>

        {/* Lucro vs Custo Hoje */}
        <div className="rounded-2xl p-5 border"
          style={{ background: "var(--card-bg-gradient)", borderColor: "var(--card-border-highlight)" }}
        >
          <p className="text-[9px] font-black uppercase tracking-widest text-white/60 dark:text-white/45 mb-3">{visualPrime ? "Por tipo · " + mesLabel(mesAtual) : "Resumo de Custos (Mês)"}</p>
          <div className="space-y-2">
            {TIPOS.map(({ id, color }) => {
              const v = somarCustos(doMes.filter(g => decodeTipo(g.descricao).tipo === id));
              if (v === 0) return null;
              return (
                <div key={id} className="cp-custo-tipo flex items-center justify-between">
                  <span className="text-[10px] font-bold text-white/70 dark:text-white/50">{visualPrime && <i style={{ background: tons[id] }} />}{id}</span>
                  <span className="text-xs font-black" style={{ color: visualPrime ? "#fff" : color }}>– {fmt(v)}</span>
                </div>
              );
            })}
            {visualPrime && custoMes === 0 && <p>Sem gastos neste mês.</p>}
            <div className="border-t border-white/8 pt-2 flex items-center justify-between">
              <span className="text-[10px] font-black uppercase tracking-wider text-white/70 dark:text-white/55">Total mês</span>
              <span className="text-sm font-black text-white/90 dark:text-white">{fmt(custoMes)}</span>
            </div>
          </div>
        </div>

        {/* Custo do Mês */}
        <div className="rounded-2xl p-5 border relative overflow-hidden"
          style={{ background: "var(--card-bg-gradient)", borderColor: "var(--card-border-highlight)" }}
        >
          <div className="absolute left-0 top-0 w-[3px] h-full rounded-l-2xl" style={{ background: "#d4a017" }} />
          <p className="text-[9px] font-black uppercase tracking-widest text-white/60 dark:text-white/45 mb-3">Custo do Mês</p>
          <p data-custo={sinalCusto(custoMes)} className="text-3xl font-black" style={{ color: "#d4a017" }}>{fmt(custoMes)}</p>
          <p className="text-[10px] text-white/50 dark:text-white/40 mt-2">Média de {fmt(mediaDia)}/dia</p>
        </div>
      </div>

  );

  return (
    <div className={visualPrime ? "cp-despesas" : "space-y-6"}>

      {/* Header */}
      <div className="cp-custo-topo flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl md:text-3xl font-black"
            style={{
              background: "linear-gradient(135deg, #ffffff 10%, #f5eef0 50%, #ffffff 90%)",
              WebkitBackgroundClip: "text", WebkitTextFillColor: "transparent",
            }}
          >{visualPrime ? "Calendário de custos" : "Gastos / Despesas"}</h1>
          {!visualPrime && <p className="text-[10px] text-white/30 uppercase tracking-widest mt-0.5">Controle de custos operacionais</p>}
        </div>
        {visualPrime && <span className="cp-cal-periodo">{tituloMes(parseISO(dia))} de {dia.slice(0, 4)}</span>}
        <button onClick={() => { setEditItem(null); setShowModal(true); }}
          className="cp-custo-cta flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm text-[#050b18] transition-all hover:scale-[1.02]"
          style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
        >
          <Plus size={16} /> Adicionar custo
        </button>
      </div>

      {visualPrime ? (
        <>
          <CalendarioCustos gastos={gastos} hoje={hoje} dia={dia} selecionar={selecionar} abrirDia={abrirDia} />
          <details className="cp-cal-resumo">
            <summary>Resumo do mês atual por tipo</summary>
            {resumo}
          </details>
        </>
      ) : resumo}

      {/* Histórico */}
      <div className="cp-custo-historico rounded-2xl border overflow-hidden"
        style={{ background: "var(--card-bg-gradient)", borderColor: "var(--card-border-highlight)" }}
      >
            {visualPrime ? (
          <div className="cp-custo-periodo">
            <h2 id="historico-custos" ref={historico} tabIndex={-1}>
              Histórico de custos
              {(porDia || periodo === "hoje") && <span> · {format(parseISO(dia), "dd/MM/yyyy")}</span>}
            </h2>
            {(porDia || periodo === "hoje") && (
              <button type="button" className="cp-voltar-mes" onClick={() => {
                setFiltroMes(dia.slice(0, 7));
                historico.current?.focus();
              }}>Voltar ao mês</button>
            )}
            {agendados > 0 && <span>{agendados} com data futura · selecione o mês pelo nome para conferir</span>}
            <label>
              <Calendar size={18} />
              Período
              <select value={periodo} onChange={(e) => {
                const valor = e.target.value;
                setFiltroMes(valor);
                if (valor === "hoje" || valor === "atual") setSelecao(null);
                else if (valor !== "todos" && valor !== dia.slice(0, 7)) setSelecao(valor + "-01");
              }}>
                {porDia && <option value={periodo}>{format(parseISO(periodo), "dd/MM/yyyy")}</option>}
                <option value="hoje">Hoje</option>
                <option value="atual">Este mês até hoje</option>
                <option value="todos">Todos os meses</option>
                {Array.from(new Set([mesAtual, dia.slice(0, 7), ...mesesComGasto])).sort().reverse().map((key) => (
                  <option key={key} value={key}>{mesLabel(key)}</option>
                ))}
              </select>
            </label>
            <label>Tipo<select value={categoria} onChange={e => setCategoria(e.target.value)}>
              <option value="">Todos os tipos</option>
              {TIPOS.map(t=><option key={t.id} value={t.id}>{t.id}</option>)}
            </select></label>
            <label>Nota<input type="search" placeholder="Buscar na nota" value={busca} onChange={e => setBusca(e.target.value)} /></label>
            <div aria-live="polite">
              <span>{gastosFiltrados.length} {gastosFiltrados.length === 1 ? "registro" : "registros"}</span>
              <span>Total filtrado <strong data-custo={sinalCusto(totalFiltrado)}>{fmt(totalFiltrado)}</strong></span>
            </div>
          </div>
        ) : (
          <>
        <div className="px-5 py-4 border-b border-white/6 flex items-center justify-between flex-wrap gap-2">
              <div className="flex items-center gap-2">
                <div className="w-1 h-4 rounded-full" style={{ background: "#d4a017" }} />
                <h3 className="text-sm font-black text-white/90">Histórico de custos</h3>
              </div>
              <span className="text-[10px] font-bold text-white/25 uppercase tracking-widest">{gastosFiltrados.length} registro(s) · Total: {fmt(totalFiltrado)}</span>
            </div>

            {/* Filtro por mês */}
            <div className="px-5 py-3 border-b border-white/6 flex items-center gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 mr-1">
                <Calendar size={13} className="text-[#d4a017]" />
                <span className="text-[9px] font-black uppercase tracking-widest text-white/35">Mês</span>
              </div>
              {[{ key: "todos", label: "Todos" }, ...mesesComGasto.map((k) => ({ key: k, label: mesLabel(k) }))].map((m) => (
                <button key={m.key} onClick={() => setFiltroMes(m.key)}
                  className="px-3 py-1.5 rounded-lg text-[11px] font-bold capitalize transition-all"
                  style={filtroMes === m.key
                    ? { background: "linear-gradient(135deg, #d4a017, #f6b51b)", color: "#050b18" }
                    : { background: "rgba(255,255,255,0.055)", color: "rgba(255,255,255,0.6)", border: "1px solid rgba(255,255,255,0.1)" }}
                >{m.label}</button>
              ))}
            </div>
          </>
        )}

        {gastosFiltrados.length === 0 ? (
          <div className="cp-custo-vazio flex flex-col items-center gap-4 py-16">
            <div className="w-14 h-14 rounded-2xl flex items-center justify-center border border-white/8"
              style={{ background: "rgba(255,255,255,0.03)" }}
            >
              <DollarSign size={24} className="text-white/15" />
            </div>
            <div className="text-center">
              <p className="text-white/30 text-sm font-bold">{visualPrime ? "Nenhum custo neste período" : "Adicione seu primeiro custo"}</p>
              <p className="text-white/15 text-xs mt-1">{visualPrime ? "Escolha outro período ou adicione um custo." : "e entenda para onde seu dinheiro está indo"}</p>
            </div>
            <button onClick={() => setShowModal(true)}
              className="cp-custo-cta flex items-center gap-2 px-5 py-2.5 rounded-xl font-bold text-sm text-[#050b18]"
              style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
            >
              <Plus size={15} /> Adicionar custo
            </button>
          </div>
        ) : (
          <div className="divide-y divide-white/5">
            {[...gastosFiltrados].sort((a, b) => b.data.localeCompare(a.data)).map((g) => {
              const { tipo, nota } = decodeTipo(g.descricao);
              const cfg = getTipoConfig(tipo);
              const Icon = cfg.icon;
              const cor = visualPrime ? tons[cfg.id] : cfg.color;
              return (
                <div key={g.id}
                  className="cp-custo-item flex items-center gap-4 px-5 py-3.5 transition-colors"
                  onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.02)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "")}
                >
                  {/* Ícone do tipo */}
                  <div className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0 border border-white/6"
                    style={{ background: cor + "12", color: cor }}
                  >
                    <Icon size={15} />
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-white/80">{tipo}</span>
                      <span className="text-[9px] font-bold px-1.5 py-0.5 rounded-md"
                        style={{ background: cor + "15", color: cor }}
                      >
                        {format(new Date(g.data + "T12:00:00"), visualPrime ? "dd/MM/yyyy" : "dd/MM", { locale: ptBR })}
                      </span>
                    </div>
                    {nota && <p className="text-[10px] text-white/25 truncate mt-0.5">{nota}</p>}
                  </div>

                  {/* Valor */}
                  <span data-custo={sinalCusto(Number(g.valor))} className="font-black text-sm shrink-0" style={{ color: "#f87171" }}>
                    {visualPrime && Number(g.valor) === 0 ? "" : "– "}{fmt(Number(g.valor))}
                  </span>

                  {/* Ações */}
                  <div className="flex gap-1.5 shrink-0">
                    <button aria-label="Editar custo" onClick={() => { setEditItem(g); setShowModal(true); }}
                      className="w-7 h-7 rounded-lg flex items-center justify-center border border-white/8 text-white/25 hover:text-[#d4a017] hover:border-[#d4a017]/30 transition-colors"
                      style={{ background: "rgba(255,255,255,0.03)" }}
                    >
                      <Edit2 size={12} />
                    </button>
                    <button aria-label="Excluir custo" onClick={() => excluir(g)}
                      className="w-7 h-7 rounded-lg flex items-center justify-center border border-red-500/12 text-red-400/35 hover:text-red-400 hover:border-red-500/30 transition-colors"
                      style={{ background: "rgba(239,68,68,0.04)" }}
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {confirmEl}
      {showModal && (
        <ModalCusto
          onClose={() => { setShowModal(false); setEditItem(null); }}
          editItem={editItem}
          diaInicial={dia}
          onSuccess={refetch}
        />
      )}
    </div>
  );
}
