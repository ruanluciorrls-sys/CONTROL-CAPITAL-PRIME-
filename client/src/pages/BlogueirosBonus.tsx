import { sinalSaldo } from "../lib/sinalSaldo";
import { useRef, useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpenText, Coins, Plus, Search, SlidersHorizontal, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useAcoesReceitasManuais } from "@/contexts/AppContext";
import { useConfirm } from "@/hooks/useConfirm";
import { useDiaEmBrasilia } from "@/hooks/useDiaEmBrasilia";
import { usePrimeFlip } from "@/hooks/usePrimeFlip";
import { visualPrime, emPrevia } from "@/previa/modo";
import { celebrar } from "@/lib/celebrar";
import { navigateToTab } from "@/lib/navigate";
import { trpc } from "@/lib/trpc";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";
import { dataFinanceira } from "@shared/meta-faturamento";
import { resumirReceitasManuais, tiposReceitaManual, type TipoReceitaManual } from "@shared/receitas-manuais";
import {
  dataDaReceita, descricaoMovimentoReceita, DetalhesReceita, formatarLancamentoManual, FormularioReceita, textoBuscaLancamento,
  type DadosReceitaManual, type MovimentoBlogueiros, type ReceitaManual,
} from "./FaturamentoReceitas";
import { descreverPeriodoBlogueiros, intervaloBlogueiros, SeletorPeriodoBlogueiros, type PeriodoBlogueiros } from "./BlogueirosPeriodo";

type Editor = { receita: ReceitaManual | null; movimento: MovimentoBlogueiros };
const botao = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50";
const campo = "min-h-11 min-w-0 w-full rounded-xl border border-white/15 bg-[#070e20] px-3 py-2 text-base text-white";
const lote = 15;

export default function BlogueirosBonus() {
  const consulta = trpc.receitas.list.useQuery();
  const acoes = useAcoesReceitasManuais();
  const { confirm, confirmEl } = useConfirm();
  const [periodo, setPeriodo] = useState<PeriodoBlogueiros>({ tipo: "todos" });
  const [origem, setOrigem] = useState<"todos" | "manual" | "blogueiros">("todos");
  const [movimento, setMovimento] = useState<"todos" | MovimentoBlogueiros | "equilibrio">("todos");
  const [tipo, setTipo] = useState<"todos" | TipoReceitaManual | "sem-tipo">("todos");
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(lote);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const [reinicio, setReinicio] = useState(0);
  const historico = useRef<HTMLDivElement>(null);
  const moverHistorico = usePrimeFlip(historico);
  const receitas = consulta.data ?? [];
  const daOrigem = receitas.filter(item => origem === "todos" || (item.origem ?? "manual") === origem);
  const detalhe = receitas.find(item => item.id === detalheId);
  const hoje = useDiaEmBrasilia();
  const intervalo = intervaloBlogueiros(periodo, hoje);
  const noPeriodo = !intervalo ? daOrigem : daOrigem.filter(item => {
    const data = dataFinanceira(item.data);
    return data && data >= intervalo.inicio && data <= intervalo.fim;
  });
  const totais = resumirReceitasManuais(noPeriodo);
  const termo = normalizarBuscaRelatorio(busca.trim());
  const filtrados = noPeriodo.filter(item =>
    (movimento === "todos" || movimento === (Number(item.valor) < 0 ? "prejuizo" : Number(item.valor) > 0 ? "receita" : "equilibrio"))
    && (tipo === "todos" || tipo === (item.tipoReceita ?? "sem-tipo"))
    && (!termo || textoBuscaLancamento(item).includes(termo)));
  const porDia = new Map<string, ReceitaManual[]>();
  for (const { item, dia } of filtrados.map(item => ({ item, dia: dataFinanceira(item.data) ?? "" }))
    .sort((a, b) => b.dia.localeCompare(a.dia)).slice(0, limite)) {
    const grupo = porDia.get(dia);
    if (grupo) grupo.push(item);
    else porDia.set(dia, [item]);
  }
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const temFiltros = periodo.tipo !== "todos" || origem !== "todos" || movimento !== "todos" || tipo !== "todos" || busca !== "";

  function limparFiltros() {
    moverHistorico();
    setPeriodo({ tipo: "todos" });
    setOrigem("todos");
    setMovimento("todos");
    setTipo("todos");
    setBusca("");
    setLimite(lote);
    setReinicio(atual => atual + 1);
  }

  async function salvar(dados: DadosReceitaManual) {
    const editando = editor?.receita;
    const criada = !editando ? await acoes.criar.mutateAsync(dados) : null;
    if (editando) await acoes.editar.mutateAsync({ ...dados, id: editando.id });
    setEditor(null);
    if (criada && Number(criada.valor) > 0) celebrar({ valor: Number(criada.valor), mensagem: "Receita adicionada!" });
    else toast.success(emPrevia ? "Salvo no Faturamento de teste." : "Lançamento salvo também no Faturamento.");
  }

  async function excluir(item: ReceitaManual) {
    if (!await confirm({ titulo: "Excluir lançamento", mensagem: "O lançamento será removido de Blogueiros / Bônus e do Faturamento.",
      confirmar: "Excluir lançamento", perigo: true })) return;
    try {
      await acoes.excluir.mutateAsync({ id: item.id });
      toast.success("Lançamento excluído.");
    } catch { toast.error("Não foi possível excluir o lançamento."); }
  }

  return <div className="mx-auto max-w-6xl min-w-0 space-y-5">
    <header className="overflow-hidden rounded-3xl border border-[#d4a017]/30 bg-[radial-gradient(ellipse_at_top_right,#263653,#0b1529_70%)] p-4 text-white sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-[#d4a017]/30 bg-[#d4a017]/10 text-[#f3d078]"><BookOpenText size={19} aria-hidden="true" /></span>
          <div className="min-w-0">
            <h1 className="text-xl font-black tracking-tight sm:text-3xl">Blogueiros / Bônus</h1>
            <p className="mt-1 text-sm text-slate-300">Receitas e prejuízos no mesmo histórico do Faturamento.</p>
          </div>
        </div>
        <button type="button" className={botao + " border-white/20 text-white hover:bg-white/10"} onClick={() => navigateToTab("faturamento")}>
          Abrir Faturamento <ArrowRight size={16} aria-hidden="true" />
        </button>
      </div>

      <section aria-label="Totais do período" className="mt-5 space-y-3 border-t border-white/10 pt-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-black">Totais do período</h2>
          <p className="rounded-lg border border-[#d4a017]/25 bg-[#d4a017]/10 px-2.5 py-1 text-sm font-semibold text-[#f3d078]">
            {descreverPeriodoBlogueiros(periodo)}
          </p>
        </div>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-[1fr_1fr_1.2fr]">
          {[
            { rotulo: "Receitas", valor: totais.receitas, cor: "text-emerald-300", icone: ArrowUpRight },
            { rotulo: "Prejuízos", valor: -totais.prejuizos, cor: "text-red-300", icone: ArrowDownRight },
            { rotulo: "Saldo", valor: totais.saldo, cor: totais.saldo < 0 ? "text-red-300" : "text-[#f3d078]", icone: Coins },
          ].map(({ rotulo, valor, cor, icone: Icone }) => <div key={rotulo} className={"min-w-0 rounded-2xl border p-3 sm:p-4 " +
            (rotulo === "Saldo" ? "col-span-2 border-[#d4a017]/40 bg-gradient-to-br from-[#34301f] to-[#152035] sm:col-span-1" : "border-white/12 bg-[#0a1426]/80")}>
            <dt className={"flex items-center gap-2 text-sm font-semibold " + cor}><Icone size={17} aria-hidden="true" /> {rotulo}</dt>
            <dd data-saldo={sinalSaldo(consulta.data ? valor : 0)} className={"mt-1 break-words font-black tabular-nums " +
              (rotulo === "Saldo" ? "text-3xl lg:text-4xl " : "text-xl sm:text-2xl lg:text-3xl ") + cor}>{consulta.data ? formatarLancamentoManual(valor) : "—"}</dd>
          </div>)}
        </dl>
        <p className="text-xs text-slate-300">Calculados pelo período e pela origem. Os outros filtros mudam apenas o histórico.</p>
      </section>
      <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <button type="button" className={botao + " border-[#d4a017] bg-[#d4a017] text-[#050b18] hover:bg-[#eab632]"}
          onClick={() => setEditor({ receita: null, movimento: "receita" })}><Plus size={17} aria-hidden="true" /> Adicionar receita</button>
        {visualPrime && <button type="button" className={botao + " cp-bonus"}
          onClick={() => setEditor({ receita: null, movimento: "bonus" })}><Coins size={17} aria-hidden="true" /> Adicionar bônus</button>}
        <button type="button" className={botao + " border-red-400/40 bg-red-400/10 text-red-200 hover:bg-red-400/20"}
          onClick={() => setEditor({ receita: null, movimento: "prejuizo" })}><ArrowDownRight size={17} aria-hidden="true" /> Registrar prejuízo</button>
      </div>
    </header>

    <section aria-label="Diário de receitas e prejuízos" className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">Histórico de lançamentos</h2>
        {consulta.data && <span aria-live="polite" className="text-sm text-muted-foreground">{filtrados.length} {filtrados.length === 1 ? "lançamento" : "lançamentos"}</span>}
      </div>
      <div className="space-y-3 rounded-2xl border border-border bg-muted/20 p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-2 text-sm font-bold"><SlidersHorizontal size={16} className="text-[#d4a017]" aria-hidden="true" /> Filtros do histórico</h3>
          <button type="button" aria-expanded={filtrosAbertos} onClick={() => setFiltrosAbertos(v => !v)}
            className={botao + " border-border hover:bg-muted md:hidden"}>{filtrosAbertos ? "Recolher" : "Mostrar"}</button>
          {temFiltros && <button type="button" className={botao + " border-border hover:bg-muted"} onClick={limparFiltros}>Limpar filtros</button>}
        </div>
        <div className={filtrosAbertos ? undefined : "max-md:hidden"}><SeletorPeriodoBlogueiros key={reinicio} periodo={periodo} hoje={hoje}
          onChange={valor => { moverHistorico(); setPeriodo(valor); setLimite(lote); }} /></div>
        <label className="relative block">
          <span className="sr-only">Buscar lançamentos</span>
          <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" />
          <input type="search" className={campo + " pl-9"} placeholder="Buscar por blogueiro, casa, jogo ou anotação" value={busca}
            onChange={e => { setBusca(e.target.value); setLimite(lote); }} />
        </label>
        <div className={"grid gap-2 sm:grid-cols-3" + (filtrosAbertos ? "" : " max-md:hidden")}>
          <label className="grid gap-1 text-sm font-semibold">Origem
            <select aria-label="Origem dos lançamentos" className={campo} value={origem} onChange={e => { moverHistorico(); setOrigem(e.target.value as typeof origem); setLimite(lote); }}>
              <option value="todos">Todas as origens</option><option value="blogueiros">Blogueiros / Bônus</option><option value="manual">Receitas manuais</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Movimento
            <select aria-label="Filtrar por movimento" className={campo} value={movimento} onChange={e => { moverHistorico(); setMovimento(e.target.value as typeof movimento); setLimite(lote); }}>
              <option value="todos">Todos os movimentos</option><option value="receita">Só receitas</option><option value="prejuizo">Só prejuízos</option>
              <option value="equilibrio">Sem lucro ou prejuízo</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm font-semibold">Tipo
            <select className={campo} value={tipo} onChange={e => { moverHistorico(); setTipo(e.target.value as typeof tipo); setLimite(lote); }}>
              <option value="todos">Todos os tipos</option>
              <option value="dep">DEP</option><option value="montante">Montante</option><option value="sem-tipo">Sem tipo</option>
            </select>
          </label>
        </div>
      </div>
      {consulta.isPending && !consulta.data && <p role="status" className="text-sm text-muted-foreground">Carregando lançamentos...</p>}
      {consulta.isError && <p role="alert" className="text-sm">Não foi possível atualizar o histórico. <button type="button" className="min-h-11 underline"
        onClick={() => void consulta.refetch()}>Tentar novamente</button></p>}
      {consulta.data && !filtrados.length && <p className="rounded-xl bg-muted/30 p-4 text-sm text-muted-foreground">{
        receitas.length ? "Nenhum lançamento corresponde aos filtros." : "Nenhum lançamento ainda. Registre uma receita ou um prejuízo acima."
      }</p>}
      <div ref={historico} className="space-y-4">
        {[...porDia].map(([dia, itens]) => <div key={dia} className="overflow-hidden rounded-xl border border-border">
          <h3 className="bg-muted/55 px-3 py-2 text-sm font-bold">
            {dia ? <time dateTime={dia}>{dataDaReceita(dia)}</time> : "Sem data"}
          </h3>
          <div className="divide-y divide-border">
            {itens.map(item => {
              const valor = Number(item.valor);
              const nome = item.casaNome || item.blogueiro || item.descricao || descricaoMovimentoReceita(valor);
              return <article key={item.id} data-flip-id={item.id} className="flex gap-1 bg-background/55 p-1.5 sm:gap-2 sm:p-2">
                <button type="button" onClick={() => setDetalheId(item.id)} aria-label={"Consultar lançamento: " + nome}
                  className="grid min-h-11 min-w-0 flex-1 gap-1 rounded-lg p-2 text-left hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_auto]">
                  <span className="min-w-0">
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5"><strong className="break-words [overflow-wrap:anywhere]">{nome}</strong>
                      {item.tipoReceita && <span className="rounded bg-[#d4a017]/10 px-1.5 text-xs font-semibold text-[#d4a017]">{tiposReceitaManual[item.tipoReceita]}</span>}
                    </span>
                    <span className="block break-words text-xs text-muted-foreground">
                      {item.origem === "blogueiros" ? "Blogueiros / Bônus" : "Receita manual"}
                      {item.composicao && " · Cálculo automático"}
                      {visualPrime && <ResumoReferencia item={item} />}
                      {item.blogueiro && item.casaNome && " · " + item.blogueiro}{item.quantidadeDeps != null && " · " + item.quantidadeDeps + " DEPs"}
                    </span>
                    {(item.jogos || item.descricao && item.descricao !== nome) && <span className="mt-1 block line-clamp-2 whitespace-pre-line break-words text-sm text-muted-foreground">
                      {item.jogos ? "Jogos: " + item.jogos : item.descricao}
                    </span>}
                  </span>
                  <strong data-saldo={sinalSaldo(valor)} className={"text-sm tabular-nums sm:text-base " + (valor < 0 ? "text-red-400" : valor > 0 ? "text-emerald-500" : "text-muted-foreground")}>{formatarLancamentoManual(valor)}</strong>
                </button>
                <button type="button" onClick={() => void excluir(item)} disabled={acoes.excluir.isPending}
                  className="grid size-11 shrink-0 place-items-center rounded-lg text-muted-foreground hover:bg-red-400/10 hover:text-red-400 disabled:opacity-50"
                  aria-label={"Excluir lançamento: " + nome}><Trash2 size={17} aria-hidden="true" /></button>
              </article>;
            })}
          </div>
        </div>)}
      </div>
      {filtrados.length > limite && <button type="button" className={botao + " border-border hover:bg-muted"} onClick={() => setLimite(atual => atual + lote)}>Mostrar mais</button>}
    </section>
    {editor && <FormularioReceita receita={editor.receita} receitasSalvas={receitas} movimentoInicial={editor.movimento}
      salvando={acoes.criar.isPending || acoes.editar.isPending} onFechar={() => setEditor(null)} onSalvar={salvar} />}
    {detalhe && <DetalhesReceita receita={detalhe} onFechar={() => setDetalheId(null)} onEditar={() => {
      setDetalheId(null);
      setEditor({ receita: detalhe, movimento: Number(detalhe.valor) < 0 ? "prejuizo" : "receita" });
    }} />}
    {confirmEl && createPortal(confirmEl, document.body)}
  </div>;
}

function ResumoReferencia({ item }: { item: ReceitaManual & import("@/previa/LancamentoPrime").ReferenciaPrime }) {
  const brl = (valor: string) => Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  if (item.tipoReceita === "montante" && item.montanteAlvo) return <> · {brl(item.montanteAlvo)} × {item.multiplicador ?? 1}</>;
  if (item.tipoReceita === "dep" && item.valorDep) return <> · {brl(item.valorDep)}</>;
  return null;
}
