import { useState } from "react";
import { ArrowDownRight, ArrowRight, ArrowUpRight, BookOpenText, Coins, Plus, Search, Trash2 } from "lucide-react";
import { createPortal } from "react-dom";
import { toast } from "sonner";
import { useAcoesReceitasManuais } from "@/contexts/AppContext";
import { useConfirm } from "@/hooks/useConfirm";
import { useDiaEmBrasilia } from "@/hooks/useDiaEmBrasilia";
import { navigateToTab } from "@/lib/navigate";
import { trpc } from "@/lib/trpc";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";
import { dataFinanceira, somarDias } from "@shared/meta-faturamento";
import { resumirReceitasManuais, tiposReceitaManual } from "@shared/receitas-manuais";
import {
  dataDaReceita, DetalhesReceita, formatarLancamentoManual, FormularioReceita, textoBuscaLancamento,
  type DadosReceitaManual, type MovimentoBlogueiros, type ReceitaManual,
} from "./FaturamentoReceitas";

type Periodo = "hoje" | "7dias" | "mes" | "todos";
type Editor = { receita: ReceitaManual | null; movimento: MovimentoBlogueiros };
const periodos = { hoje: "Hoje", "7dias": "Últimos 7 dias", mes: "Mês atual", todos: "Todo o histórico" } satisfies Record<Periodo, string>;
const botao = "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border px-4 py-2 text-sm font-bold disabled:opacity-50";
const campo = "min-h-11 min-w-0 w-full rounded-xl border border-white/15 bg-[#070e20] px-3 py-2 text-base text-white";
const lote = 15;

export default function BlogueirosBonus() {
  const consulta = trpc.receitas.list.useQuery();
  const acoes = useAcoesReceitasManuais();
  const { confirm, confirmEl } = useConfirm();
  const [periodo, setPeriodo] = useState<Periodo>("todos");
  const [origem, setOrigem] = useState<"todos" | "manual" | "blogueiros">("todos");
  const [movimento, setMovimento] = useState<"todos" | MovimentoBlogueiros>("todos");
  const [busca, setBusca] = useState("");
  const [limite, setLimite] = useState(lote);
  const [editor, setEditor] = useState<Editor | null>(null);
  const [detalheId, setDetalheId] = useState<string | null>(null);
  const receitas = consulta.data ?? [];
  const daOrigem = receitas.filter(item => origem === "todos" || (item.origem ?? "manual") === origem);
  const detalhe = receitas.find(item => item.id === detalheId);
  const hoje = useDiaEmBrasilia();
  const inicio = periodo === "hoje" ? hoje : periodo === "7dias" ? somarDias(hoje, -6) : hoje.slice(0, 7) + "-01";
  const noPeriodo = periodo === "todos" ? daOrigem : daOrigem.filter(item => {
    const data = dataFinanceira(item.data);
    return data && data >= inicio && data <= hoje;
  });
  const totais = resumirReceitasManuais(noPeriodo);
  const termo = normalizarBuscaRelatorio(busca.trim());
  const filtrados = noPeriodo.filter(item =>
    (movimento === "todos" || (Number(item.valor) < 0 ? movimento === "prejuizo" : movimento === "receita"))
    && (!termo || textoBuscaLancamento(item).includes(termo)));

  async function salvar(dados: DadosReceitaManual) {
    if (editor?.receita) await acoes.editar.mutateAsync({ ...dados, id: editor.receita.id });
    else await acoes.criar.mutateAsync(dados);
    if (periodo !== "todos" && (dados.data < inicio || dados.data > hoje)) setPeriodo("todos");
    setMovimento("todos");
    setOrigem("todos");
    setBusca("");
    setLimite(lote);
    setEditor(null);
    toast.success("Lançamento salvo também no Faturamento.");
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
    <header className="overflow-hidden rounded-2xl border border-[#d4a017]/30 bg-gradient-to-br from-[#162743] to-[#0b1529] p-4 text-white sm:p-6">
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
      <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-4">
        <button type="button" className={botao + " border-[#d4a017] bg-[#d4a017] text-[#050b18] hover:bg-[#eab632]"}
          onClick={() => setEditor({ receita: null, movimento: "receita" })}><Plus size={17} aria-hidden="true" /> Adicionar receita</button>
        <button type="button" className={botao + " border-red-400/40 bg-red-400/10 text-red-200 hover:bg-red-400/20"}
          onClick={() => setEditor({ receita: null, movimento: "prejuizo" })}><ArrowDownRight size={17} aria-hidden="true" /> Registrar prejuízo</button>
      </div>
    </header>

    <section aria-label="Totais do período" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h2 className="font-bold">Totais do período</h2><p className="text-xs text-muted-foreground">Soma da origem e do período selecionados.</p></div>
        <label className="flex w-full items-center gap-2 text-sm font-semibold sm:w-auto">Período
          <select className={campo} value={periodo} onChange={e => { setPeriodo(e.target.value as Periodo); setLimite(lote); }}>
            {Object.entries(periodos).map(([id, rotulo]) => <option key={id} value={id}>{rotulo}</option>)}
          </select>
        </label>
      </div>
      <dl className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {[
          { rotulo: "Receitas", valor: totais.receitas, cor: "text-emerald-300", icone: ArrowUpRight },
          { rotulo: "Prejuízos", valor: -totais.prejuizos, cor: "text-red-300", icone: ArrowDownRight },
          { rotulo: "Saldo", valor: totais.saldo, cor: totais.saldo < 0 ? "text-red-300" : "text-[#f3d078]", icone: Coins },
        ].map(({ rotulo, valor, cor, icone: Icone }) => <div key={rotulo} className={"min-w-0 rounded-xl border bg-[#0d182b] p-3 text-white sm:p-4 " +
          (rotulo === "Saldo" ? "col-span-2 border-[#d4a017]/30 sm:col-span-1" : "border-white/10")}>
          <dt className={"flex items-center gap-2 text-sm font-semibold " + cor}><Icone size={17} aria-hidden="true" /> {rotulo}</dt>
          <dd className={"mt-1 break-words text-lg font-black tabular-nums sm:text-2xl " + cor}>{consulta.data ? formatarLancamentoManual(valor) : "—"}</dd>
        </div>)}
      </dl>
    </section>

    <section aria-label="Diário de receitas e prejuízos" className="min-w-0 space-y-3 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="font-bold">Histórico de lançamentos</h2>
        {consulta.data && <span aria-live="polite" className="text-sm text-muted-foreground">{filtrados.length} {filtrados.length === 1 ? "lançamento" : "lançamentos"}</span>}
      </div>
      <div className="flex flex-col gap-2 lg:flex-row">
        <label className="relative grow">
          <span className="sr-only">Buscar lançamentos</span>
          <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-3.5 text-slate-400" />
          <input type="search" className={campo + " pl-9"} placeholder="Buscar por blogueiro, casa, jogo ou anotação" value={busca}
            onChange={e => { setBusca(e.target.value); setLimite(lote); }} />
        </label>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <select aria-label="Origem dos lançamentos" className={campo} value={origem} onChange={e => { setOrigem(e.target.value as typeof origem); setLimite(lote); }}>
            <option value="todos">Todas as origens</option><option value="blogueiros">Blogueiros / Bônus</option><option value="manual">Receitas manuais</option>
          </select>
          <select aria-label="Filtrar por movimento" className={campo} value={movimento} onChange={e => { setMovimento(e.target.value as typeof movimento); setLimite(lote); }}>
            <option value="todos">Receitas e prejuízos</option><option value="receita">Só receitas</option><option value="prejuizo">Só prejuízos</option>
          </select>
        </div>
      </div>
      {consulta.isPending && !consulta.data && <p role="status" className="text-sm text-muted-foreground">Carregando lançamentos...</p>}
      {consulta.isError && <p role="alert" className="text-sm">Não foi possível atualizar o histórico. <button type="button" className="min-h-11 underline"
        onClick={() => void consulta.refetch()}>Tentar novamente</button></p>}
      {consulta.data && !filtrados.length && <p className="rounded-xl bg-muted/30 p-4 text-sm text-muted-foreground">{
        receitas.length ? "Nenhum lançamento corresponde aos filtros." : "Nenhum lançamento ainda. Registre uma receita ou um prejuízo acima."
      }</p>}
      <div className="space-y-2">
        {filtrados.slice(0, limite).map(item => {
          const valor = Number(item.valor);
          const perda = valor < 0;
          const nome = item.casaNome || item.blogueiro || item.descricao || (perda ? "Prejuízo" : "Receita");
          return <article key={item.id} className="flex flex-wrap gap-2 rounded-xl border border-border bg-background/55 p-2">
            <button type="button" onClick={() => setDetalheId(item.id)} aria-label={"Consultar lançamento: " + nome}
              className="grid min-h-11 min-w-0 flex-1 gap-1 rounded-lg p-2 text-left hover:bg-muted/40 sm:grid-cols-[minmax(0,1fr)_auto]">
              <span className="min-w-0">
                <span className="flex flex-wrap items-center gap-2"><strong className="break-all">{nome}</strong>
                  {item.tipoReceita && <span className="rounded bg-[#d4a017]/10 px-1.5 text-xs font-semibold text-[#d4a017]">{tiposReceitaManual[item.tipoReceita]}</span>}
                </span>
                <span className="block break-words text-xs text-muted-foreground">
                  {dataDaReceita(item.data)} · {item.origem === "blogueiros" ? "Blogueiros / Bônus" : "Receita manual"}
                  {item.blogueiro && item.casaNome && " · " + item.blogueiro}{item.quantidadeDeps != null && " · " + item.quantidadeDeps + " DEPs"}
                </span>
                {(item.jogos || item.descricao && item.descricao !== nome) && <span className="mt-1 block line-clamp-2 whitespace-pre-line break-words text-sm text-muted-foreground">
                  {item.jogos ? "Jogos: " + item.jogos : item.descricao}
                </span>}
              </span>
              <strong className={"text-sm tabular-nums " + (perda ? "text-red-400" : "text-emerald-500")}>{formatarLancamentoManual(valor)}</strong>
            </button>
            <button type="button" onClick={() => void excluir(item)} disabled={acoes.excluir.isPending}
              className="grid size-11 place-items-center rounded-lg text-red-400 hover:bg-red-400/10 disabled:opacity-50" aria-label={"Excluir lançamento: " + nome}><Trash2 size={17} aria-hidden="true" /></button>
          </article>;
        })}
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
