import { sinalSaldo } from "../lib/sinalSaldo";
import { visualPrime } from "../previa/modo";
import React, { useState, useEffect, useRef } from "react";
import PrimeEntrada from "@/components/PrimeEntrada";
import { apurarMovimentosPorDia, diaDoRelatorioFinanceiro, saldoAposDespesasEmCentavos, resultadoDoRelatorioCentavos, totaisNoPeriodo } from "@shared/faturamento-diario";
import { trpc } from "@/lib/trpc";
import { celebrar } from "@/lib/celebrar";
import { toast } from "sonner";
import { useConfirm } from "@/hooks/useConfirm";
import { useDiaEmBrasilia } from "@/hooks/useDiaEmBrasilia";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";
import {
  Presentation,
  Filter,
  Calendar as CalendarIcon,
  Activity,
  TrendingDown,
  TrendingUp,
  Edit3,
  X,
  BarChart3,
  Crown,
  DollarSign,
  Zap,
  ChevronDown,
  Clock,
  Award,
  Percent,
} from "lucide-react";
import { useApp, useMetaFaturamento, useAcoesReceitasManuais } from "@/contexts/AppContext";
import { dataFinanceira, diaEmBrasilia, metaParaDia, progressoDaMeta, somarDias } from "@shared/meta-faturamento";
import { resumirReceitasManuais, tiposReceitaManual } from "@shared/receitas-manuais";
import FaturamentoMeta, { ProgressoFaturamento } from "./FaturamentoMeta";
import FaturamentoDiario from "./FaturamentoDiario";
import ExtratoAberto from "./ExtratoAberto";
import { FormularioReceita, DetalhesReceita, dataDaReceita, descricaoMovimentoReceita, formatarLancamentoManual, textoBuscaLancamento, type DadosReceitaManual, type ReceitaManual } from "./FaturamentoReceitas";
if (visualPrime) void import("../previa/faturamento.css");

const HISTORICO_KEY = "faturamento-historico-v1";
const rotulosPeriodo = { hoje: "Hoje", ontem: "Ontem", "7dias": "Últimos 7 dias", mes: "Mês atual", total: "Histórico" };

interface HistoricoMes {
  mes: string; // "2026-06"
  label: string; // "Jun 2026"
  lucro: number;
  depositos: number;
  saques: number;
  operacoes: number;
}

const MESES_NOMES = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

function getMesLabel(mesKey: string): string {
  const [ano, mes] = mesKey.split("-");
  return `${MESES_NOMES[parseInt(mes) - 1]} ${ano}`;
}

function getMesAtual(): string {
  return diaEmBrasilia().slice(0, 7);
}

function fimDoMes(chave: string) {
  const [ano, mes] = chave.split("-").map(Number);
  return new Date(Date.UTC(ano, mes, 0)).toISOString().slice(0, 10);
}

function parseLocalDate(value?: string | Date | null): Date | null {
  if (!value) return null;
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value;
  const normalized = String(value);
  const date = /^\d{4}-\d{2}-\d{2}$/.test(normalized)
    ? new Date(`${normalized}T12:00:00`)
    : new Date(normalized);
  return Number.isNaN(date.getTime()) ? null : date;
}

export default function Faturamento() {
  const { state, isLoading, relatoriosSincronizadosEm } = useApp();
  const acoesMeta = useMetaFaturamento();
  const consultaGastos = trpc.gastosProxy.list.useQuery();
  const gastosProxyList = consultaGastos.data ?? [];
  const consultaReceitas = trpc.receitas.list.useQuery();
  const receitasList = consultaReceitas.data ?? [];
  const acoesReceita = useAcoesReceitasManuais();
  const [editorReceita, setEditorReceita] = useState<{ receita: ReceitaManual | null } | null>(null);
  const [consultandoReceita, setConsultandoReceita] = useState<ReceitaManual | null>(null);
  const [buscaReceita, setBuscaReceita] = useState("");
  const { confirm, confirmEl } = useConfirm();
  const avisoTentado = useRef<string | null>(null);
  const avisoElegivel = useRef<{ chave: string; saldo: number } | null>(null);
  const abrirNovaReceita = () => setEditorReceita({ receita: null });
  const abrirEditarReceita = (receita: ReceitaManual) => {
    setConsultandoReceita(null);
    setEditorReceita({ receita });
  };
  const [activeTab, setActiveTab] = useState("visao-geral");
  const entrada = useRef<HTMLDivElement>(null);
  const [period, setPeriod] = useState<keyof typeof rotulosPeriodo>("mes");
  const apresentacao = useRef<HTMLDialogElement>(null);
  const [historico, setHistorico] = useState<HistoricoMes[]>(() => {
    try { return JSON.parse(localStorage.getItem(HISTORICO_KEY) || "[]"); } catch { return []; }
  });
  const [novoMes, setNovoMes] = useState({
    mes: getMesAtual(),
    lucro: 0,
    depositos: 0,
    saques: 0,
    operacoes: 0,
  });
  const [showAddMes, setShowAddMes] = useState(false);
  // Abre no MÊS ATUAL por padrão (separa tudo por mês). "Todos" mostra o histórico completo.
  const [financeFilterQuick, setFinanceFilterQuick] = useState<"hoje" | "ontem" | "7dias" | "30dias" | "todos" | "custom">("custom");
  const [financeStartManual, setFinanceStartDate] = useState(() => getMesAtual() + "-01");
  const [financeEndManual, setFinanceEndDate] = useState(() => fimDoMes(getMesAtual()));
  const [financeMonthSel, setFinanceMonthSel] = useState<string>(getMesAtual()); // mês escolhido no seletor ("" = personalizado/todos)
  const [financeOperator, setFinanceOperator] = useState("todos");
  const [financeNetwork, setFinanceNetwork] = useState("todos");
  const [financeResultType, setFinanceResultType] = useState<"todos" | "lucro" | "prejuizo">("todos");

  // Calcular lucros do sistema
  const relatoriosFinalizados = state.relatorios.filter((r) => r.status === "finalizado");

  const diaHoje = useDiaEmBrasilia();
  const diaOntem = somarDias(diaHoje, -1);
  const inicio7Dias = somarDias(diaHoje, -6);
  const inicioMes = diaHoje.slice(0, 7) + "-01";
  const datasRapidas = {
    hoje: [diaHoje, diaHoje],
    ontem: [diaOntem, diaOntem],
    "7dias": [inicio7Dias, diaHoje],
    "30dias": [somarDias(diaHoje, -29), diaHoje],
    todos: ["", ""],
    custom: [financeStartManual, financeEndManual],
  };
  const [financeStartDate, financeEndDate] = datasRapidas[financeFilterQuick];

  const getDataFaturamento = (relatorio: typeof relatoriosFinalizados[number]) => {
    return (
      parseLocalDate(relatorio.finalizadoEm) ||
      parseLocalDate(relatorio.atualizadoEm) || // atualização fica bem próxima de quando foi finalizado
      parseLocalDate(relatorio.criadoEm)
    );
  };

  const diasPorRelatorio = new Map(relatoriosFinalizados.map(rel => [rel.id, diaDoRelatorioFinanceiro(rel)]));
  const diaDoRelatorio = (rel: typeof relatoriosFinalizados[number]) => diasPorRelatorio.get(rel.id) ?? null;
  const dentroDoPeriodo = (data: string | null, inicio: string, fim = diaHoje) =>
    data !== null && data >= inicio && data <= fim;

  // Meses com movimento (para o seletor de mês)
  const mesesFinance = (() => {
    const set = new Set<string>();
    const add = (dia: string | null) => { if (dia) set.add(dia.slice(0, 7)); };
    relatoriosFinalizados.forEach((r) => add(diaDoRelatorio(r)));
    receitasList.forEach((r) => add(dataFinanceira(r.data)));
    gastosProxyList.forEach((g) => add(dataFinanceira(g.data)));
    add(diaHoje);
    return Array.from(set).sort().reverse();
  })();

  const relHoje = relatoriosFinalizados.filter(r => dentroDoPeriodo(diaDoRelatorio(r), diaHoje));
  const relOntem = relatoriosFinalizados.filter(r => dentroDoPeriodo(diaDoRelatorio(r), diaOntem, diaOntem));
  const rel7Dias = relatoriosFinalizados.filter(r => dentroDoPeriodo(diaDoRelatorio(r), inicio7Dias));
  const relMes = relatoriosFinalizados.filter(r => dentroDoPeriodo(diaDoRelatorio(r), inicioMes));
  const relAteHoje = relatoriosFinalizados.filter(r => dentroDoPeriodo(diaDoRelatorio(r), ""));

  const movimentos = apurarMovimentosPorDia(relatoriosFinalizados, receitasList, gastosProxyList);
  const totaisHoje = totaisNoPeriodo(movimentos, diaHoje, diaHoje);
  const totaisOntem = totaisNoPeriodo(movimentos, diaOntem, diaOntem);
  const totais7Dias = totaisNoPeriodo(movimentos, inicio7Dias, diaHoje);
  const totaisMes = totaisNoPeriodo(movimentos, inicioMes, diaHoje);
  const totais = {
    hoje: totaisHoje, ontem: totaisOntem, "7dias": totais7Dias, mes: totaisMes,
    total: totaisNoPeriodo(movimentos, "", diaHoje),
  };
  const lucroHoje = totaisHoje.lucro / 100;
  const lucro7Dias = totais7Dias.lucro / 100;
  const lucroMes = totaisMes.lucro / 100;

  async function salvarReceita(dados: DadosReceitaManual) {
    if (editorReceita?.receita) {
      await acoesReceita.editar.mutateAsync({ ...dados, id: editorReceita.receita.id });
      toast.success(editorReceita.receita.origem === "blogueiros" ? "Lançamento atualizado." : "Receita atualizada.");
    } else {
      const criada = await acoesReceita.criar.mutateAsync(dados);
      celebrar({ valor: Number(criada.valor), mensagem: "Receita adicionada!" });
    }
    setEditorReceita(null);
  }

  async function excluirReceita(receita: ReceitaManual) {
    if (!await confirm({ titulo: "Excluir lançamento", mensagem: receita.origem === "blogueiros"
      ? "O lançamento será removido de Blogueiros / Bônus e do Faturamento."
      : "O lançamento será removido do seu Histórico e do Faturamento.", confirmar: "Excluir", perigo: true })) return;
    try { await acoesReceita.excluir.mutateAsync({ id: receita.id }); toast.success("Lançamento excluído."); }
    catch { toast.error("Não foi possível excluir o lançamento."); }
  }

  const lucroExibido = totais[period].lucro / 100;

  const relExibidos =
    period === "hoje" ? relHoje :
    period === "ontem" ? relOntem :
    period === "7dias" ? rel7Dias :
    period === "mes" ? relMes : relAteHoje;

  const meta = acoesMeta.consulta.data;
  const saldoConfirmado = !isLoading && relatoriosSincronizadosEm && consultaReceitas.isSuccess && consultaGastos.isSuccess;
  const progresso = meta && saldoConfirmado ? progressoDaMeta(meta, Array.from(movimentos, ([data, dia]) => ({
    data, valor: saldoAposDespesasEmCentavos(dia) / 100,
  })), diaHoje) : null;
  const { mutateAsync: registrarAviso } = acoesMeta.registrarAviso;
  const resultadoDaMeta = progresso?.atingida ? progresso.resultado : null;
  useEffect(() => {
    avisoElegivel.current = null;
    if (!meta || resultadoDaMeta === null || isLoading || !consultaReceitas.isSuccess || !consultaGastos.isSuccess ||
      consultaReceitas.isFetching || consultaGastos.isFetching || !relatoriosSincronizadosEm) return;
    const vigente = metaParaDia(meta, diaHoje);
    const chave = JSON.stringify([vigente.tipo, vigente.data, vigente.valorCentavos]);
    avisoElegivel.current = { chave, saldo: resultadoDaMeta };
    if (avisoTentado.current !== chave) {
      avisoTentado.current = chave;
      void registrarAviso(vigente).then(({ exibir }) => {
        const elegivel = avisoElegivel.current;
        if (exibir && elegivel?.chave === chave) celebrar({ tipo: "meta", mensagem: "Meta Global atingida!", valor: elegivel.saldo });
      }).catch(() => { if (avisoTentado.current === chave) avisoTentado.current = null; });
    }
    return () => { avisoElegivel.current = null; };
  }, [consultaGastos.isFetching, consultaGastos.isSuccess, consultaReceitas.isFetching, consultaReceitas.isSuccess,
    diaHoje, isLoading, meta, registrarAviso, relatoriosSincronizadosEm, resultadoDaMeta]);

  // Comparação: mês atual vs mês anterior (tendência)
  const fimMesAnterior = somarDias(inicioMes, -1);
  const inicioMesAnterior = fimMesAnterior.slice(0, 7) + "-01";
  const lucroMesAnterior = totaisNoPeriodo(movimentos, inicioMesAnterior, fimMesAnterior).lucro / 100;
  const variacaoMes = lucroMesAnterior !== 0
    ? ((lucroMes - lucroMesAnterior) / Math.abs(lucroMesAnterior)) * 100
    : null;
  const labelMesAtual = MESES_NOMES[Number(inicioMes.slice(5, 7)) - 1];
  const labelMesAnterior = MESES_NOMES[Number(inicioMesAnterior.slice(5, 7)) - 1];

  const saveHistorico = (novoHistorico: HistoricoMes[]) => {
    setHistorico(novoHistorico);
    localStorage.setItem(HISTORICO_KEY, JSON.stringify(novoHistorico));
  };

  const handleAddMes = () => {
    const label = getMesLabel(novoMes.mes);
    const exists = historico.find((h) => h.mes === novoMes.mes);
    const entry: HistoricoMes = { ...novoMes, label };
    if (exists) {
      saveHistorico(historico.map((h) => (h.mes === novoMes.mes ? entry : h)));
    } else {
      saveHistorico([...historico, entry].sort((a, b) => a.mes.localeCompare(b.mes)));
    }
    setNovoMes({ mes: getMesAtual(), lucro: 0, depositos: 0, saques: 0, operacoes: 0 });
    setShowAddMes(false);
  };

  const corLucro = lucroExibido >= 0 ? "#4ade80" : "#f87171";

  // Gastos proxy filtrados pelo período
  const gastosNoPeriodo = totais[period].despesas / 100;
  const lucroRealPeriodo = totais[period].liquido / 100;
  const saldoEmTela = saldoConfirmado ? formatCurrency(lucroRealPeriodo) :
    consultaGastos.isError || consultaReceitas.isError ? "Saldo indisponível" : "Conferindo dados…";

  const operacoesAbertas = state.relatorios.filter(r => r.status === "ativo" && r.reembolso !== "pendente");
  const casasPorId = new Map(state.casas.map(casa => [casa.id, casa]));
  const prazosOperacoes = operacoesAbertas.map(relatorio =>
    dataFinanceira(relatorio.prazo || casasPorId.get(relatorio.casaId)?.prazo));
  const atrasadas = prazosOperacoes.filter(prazo => prazo && prazo < diaHoje).length;
  const vencemHoje = prazosOperacoes.filter(prazo => prazo === diaHoje).length;
  const limiteProximo = somarDias(diaHoje, 2);
  const vencemEmBreve = prazosOperacoes.filter(prazo => prazo && prazo > diaHoje && prazo <= limiteProximo).length;
  const alertas = [
    ...(atrasadas ? [atrasadas + (atrasadas === 1 ? " operação com prazo vencido." : " operações com prazo vencido.")] : []),
    ...(vencemHoje ? [vencemHoje + (vencemHoje === 1 ? " operação vence hoje." : " operações vencem hoje.")] : []),
    ...(vencemEmBreve ? [vencemEmBreve + (vencemEmBreve === 1 ? " operação vence nos próximos 2 dias." : " operações vencem nos próximos 2 dias.")] : []),
    ...(progresso && !progresso.atingida && progresso.intervalo?.fim === diaHoje
      ? [meta?.tipo === "hoje" ? "A meta diária ainda não foi atingida." : "A meta de faturamento vence hoje e ainda não foi atingida."] : []),
    ...(saldoConfirmado && lucroRealPeriodo < 0 ? ["O resultado após despesas está negativo no período selecionado."] : []),
  ];

  function formatCurrency(value: number) {
    return `R$ ${value.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  }

  const getCasaNome = (casaId: string) => state.casas.find((casa) => casa.id === casaId)?.nome || "Sem casa";
  const getRede = (casaNome: string) => casaNome.trim().split(/\s+/)[0]?.replace(/[-_]/g, "").toUpperCase() || "GERAL";

  const setQuickFinanceFilter = (quick: typeof financeFilterQuick) => {
    setFinanceFilterQuick(quick);
    setFinanceMonthSel(""); // saiu do modo "mês selecionado"
  };

  // Seletor de MÊS: escolhe um mês inteiro (ou "" = Todos)
  const selecionarMesFinance = (key: string) => {
    setFinanceMonthSel(key);
    if (!key) { setFinanceFilterQuick("todos"); setFinanceStartDate(""); setFinanceEndDate(""); return; }
    setFinanceFilterQuick("custom");
    setFinanceStartDate(key + "-01");
    setFinanceEndDate(fimDoMes(key));
  };
  const definirDatasFinanceiras = (inicio: string, fim: string) => {
    setFinanceStartDate(inicio);
    setFinanceEndDate(fim);
    setFinanceFilterQuick("custom");
    setFinanceMonthSel("");
  };
  const noFiltroFinanceiro = (dia: string | null) => Boolean(dia &&
    (!financeStartDate || dia >= financeStartDate) && (!financeEndDate || dia <= financeEndDate));

  const financialEntries = relatoriosFinalizados.flatMap((relatorio) => {
    const data = getDataFaturamento(relatorio);
    const dia = diaDoRelatorio(relatorio);
    const casaNome = getCasaNome(relatorio.casaId);
    const rede = getRede(casaNome);
    const operador = relatorio.agente || "Sem operador";
    const rows = relatorio.rows.length > 0 ? relatorio.rows : [{ numero: 1, deposito: 0, redeposito: 0, saque: 0, bau: 0, resultado: 0 }];

    return rows.map((row) => {
      const deposito = (Number(row.deposito) || 0) + (Number(row.redeposito) || 0);
      const saque = Number(row.saque) || 0;
      const bau = Number(row.bau) || 0;
      const resultado = Number(row.resultado) || 0;

      return {
        id: `${relatorio.id}-${row.numero}`,
        relatorioId: relatorio.id,
        data,
        dia,
        operador,
        rede,
        plataforma: casaNome,
        deposito,
        saque,
        bau,
        resultado,
      };
    });
  });

  const filteredFinancialEntries = financialEntries.filter((entry) => {
    if (!noFiltroFinanceiro(entry.dia)) return false;
    if (financeOperator !== "todos" && entry.operador !== financeOperator) return false;
    if (financeNetwork !== "todos" && entry.rede !== financeNetwork) return false;
    if (financeResultType === "lucro" && entry.resultado <= 0) return false;
    if (financeResultType === "prejuizo" && entry.resultado >= 0) return false;
    return true;
  });

  const operadoresDisponiveis = Array.from(new Set(financialEntries.map((entry) => entry.operador))).sort();
  const redesDisponiveis = Array.from(new Set(financialEntries.map((entry) => entry.rede))).sort();

  // Resumo geral (respeitando os filtros) — para um card de visão geral
  const resumoGeral = filteredFinancialEntries.reduce(
    (acc, entry) => {
      acc.resultado += entry.resultado;
      acc.deposito += entry.deposito;
      acc.saque += entry.saque;
      acc.bau += entry.bau;
      if (entry.resultado >= 0) acc.lucro += entry.resultado;
      else acc.prejuizo += Math.abs(entry.resultado);
      acc.operacoes += 1;
      if (entry.resultado > 0) acc.acertos += 1;
      return acc;
    },
    { resultado: 0, deposito: 0, saque: 0, bau: 0, lucro: 0, prejuizo: 0, operacoes: 0, acertos: 0 }
  );
  const taxaAcerto = resumoGeral.operacoes > 0 ? (resumoGeral.acertos / resumoGeral.operacoes) * 100 : 0;

  // ── Resumo por CASA finalizada (lucro real = ciclos + cooperação) ──
  const casasResumo = relatoriosFinalizados
    .map((rel) => {
      const data = getDataFaturamento(rel);
      const dia = diaDoRelatorio(rel);
      const casaNome = getCasaNome(rel.casaId);
      const rede = getRede(casaNome);
      const operador = rel.agente || "Sem operador";
      const deposito = rel.rows.reduce((s, r) => s + (Number(r.deposito) || 0) + (Number(r.redeposito) || 0), 0);
      const saque = rel.rows.reduce((s, r) => s + (Number(r.saque) || 0), 0);
      const bau = rel.rows.reduce((s, r) => s + (Number(r.bau) || 0), 0);
      const cooperacao = Number(rel.cooperacao) || 0;
      const lucroReal = resultadoDoRelatorioCentavos(rel) / 100;
      return {
        id: rel.id,
        nome: `${casaNome.replace(/[\s-]+$/, "").trim()}${rel.agente ? `-${rel.agente}` : ""}`,
        rede, operador, data, dia, deposito, saque, bau, cooperacao, lucroReal, ciclos: rel.rows.length,
      };
    })
    .filter((c) => {
      if (!noFiltroFinanceiro(c.dia)) return false;
      if (financeOperator !== "todos" && c.operador !== financeOperator) return false;
      if (financeNetwork !== "todos" && c.rede !== financeNetwork) return false;
      return true;
    })
    .sort((a, b) => (b.data?.getTime() || 0) - (a.data?.getTime() || 0));

  // Receitas dentro do período filtrado
  const receitasNoPeriodo = receitasList.filter(r => noFiltroFinanceiro(dataFinanceira(r.data)));
  const totalReceitasPeriodo = resumirReceitasManuais(receitasNoPeriodo).saldo;
  const buscaReceitasNormalizada = normalizarBuscaRelatorio(buscaReceita.trim());
  const receitasVisiveis = buscaReceitasNormalizada ? receitasNoPeriodo.filter(r =>
    textoBuscaLancamento(r).includes(buscaReceitasNormalizada)) : receitasNoPeriodo;

  const totalLucroCasas = casasResumo.reduce((s, c) => s + c.lucroReal, 0);
  const totalDepositoCasas = casasResumo.reduce((s, c) => s + c.deposito, 0);
  const totalSaqueCasas = casasResumo.reduce((s, c) => s + c.saque, 0);
  const totalCoopCasas = casasResumo.reduce((s, c) => s + c.cooperacao, 0);
  const lucroHistPeriodo = totalLucroCasas + totalReceitasPeriodo;
  const casasLucrativas = casasResumo.filter((c) => visualPrime ? c.lucroReal > 0 : c.lucroReal >= 0).length;
  const lucroHistoricoTotal = historico.reduce((s, h) => s + h.lucro, 0);

  const detailedHistoryRows = [...filteredFinancialEntries].sort(
    (a, b) => (b.data?.getTime() || 0) - (a.data?.getTime() || 0)
  );

  const metaGlobal = (
    <FaturamentoMeta acoes={acoesMeta} progresso={progresso} hoje={diaHoje}
      periodo={period === "total" ? "acumulada" : period === "ontem" ? "hoje" : period} />
  );

  return (
    <div data-faturamento={visualPrime ? "b" : undefined} ref={entrada} className="cp-financas min-h-screen text-white p-4 md:p-6 font-sans">
      <PrimeEntrada scope={entrada} fase={activeTab} />
      <div className="max-w-7xl mx-auto space-y-5">

        {/* Header */}
        <div className="fat-cabecalho flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl md:text-3xl font-black tracking-tight"
              style={{
                background: "linear-gradient(135deg, #ffffff 10%, #f3d078 50%, #ffffff 90%)",
                WebkitBackgroundClip: "text",
                WebkitTextFillColor: "transparent",
              }}
            >
              Faturamento
            </h1>
            <p className="text-xs text-white/40 mt-0.5 uppercase tracking-widest">{visualPrime ? "Resultados da operação" : "Painel financeiro premium"}</p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={abrirNovaReceita}
              className="flex items-center gap-2 px-4 py-2 rounded-xl font-bold text-xs uppercase tracking-wider transition-all hover:scale-105 border border-[#d4a017]/30"
              style={{ background: "rgba(212,160,23,0.1)", color: "#f3d078" }}
              title="Registrar receita manual, inclusive resultado de operador"
            >
              <DollarSign size={14} />
              + Receita
            </button>
            <button
              aria-haspopup="dialog"
              onClick={() => apresentacao.current?.showModal()}
              className="flex min-h-11 items-center gap-2 rounded-xl border border-red-400/40 bg-[#ae112d] px-4 text-sm font-bold text-white transition-colors hover:bg-[#cf1636] focus-visible:outline-2 focus-visible:outline-white"
            >
              <Presentation size={18} aria-hidden="true" />
              Apresentar
            </button>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="fat-abas flex gap-1 p-1 rounded-xl border border-white/10"
          style={{ background: "rgba(255,255,255,0.03)" }}
        >
          {[
            { id: "visao-geral", label: "Visão Geral" },
            { id: "historico", label: "Histórico" },
          ].map((tab) => (
            <button
              key={tab.id}
              aria-pressed={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`flex-1 px-4 py-2 rounded-lg text-xs font-bold transition-all ${
                activeTab === tab.id
                  ? "text-[#050b18]"
                  : "text-white/40 hover:text-white/70"
              }`}
              style={activeTab === tab.id ? {
                background: "linear-gradient(135deg, #d4a017, #f59e0b)",
              } : {}}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Filters Bar */}
        {activeTab === "visao-geral" && (
          <div className="fat-periodo rounded-2xl p-3 flex flex-wrap items-center gap-3 border border-white/8"
            style={{ background: "rgba(255,255,255,0.03)" }}
          >
            <div className="flex items-center gap-2 pr-3 border-r border-white/10">
              <Filter size={14} className="text-[#d4a017]" />
              <span className="text-[10px] uppercase font-bold tracking-wider text-white/40">Período</span>
            </div>
            <div className="flex flex-wrap gap-1 rounded-xl p-1 border border-white/8"
              style={{ background: "rgba(0,0,0,0.3)" }}
            >
              {([
                { id: "hoje", label: "Hoje" },
                { id: "ontem", label: "Ontem" },
                { id: "7dias", label: "7 dias" },
                { id: "mes", label: visualPrime ? "Mês" : "Mês Atual" },
                { id: "total", label: visualPrime ? "Histórico" : "Total" },
              ] as const).map((p) => (
                <button
                  key={p.id}
                  onClick={() => setPeriod(p.id)}
                  aria-pressed={period === p.id}
                  className={`px-4 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    period === p.id
                      ? "bg-[#d4a017] text-[#050b18]"
                      : "text-white/40 hover:text-white/70"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* ===== VISÃO GERAL ===== */}
        {activeTab === "visao-geral" && (
          <>
            {visualPrime && <ExtratoAberto key={period} meta={<div className="mb-5">{metaGlobal}</div>}
              titulo={period === "mes" ? "Extrato de " + new Intl.DateTimeFormat("pt-BR", { month: "long", timeZone: "UTC" }).format(new Date(inicioMes)) : "Extrato · " + rotulosPeriodo[period]}
              inicio={{ hoje: diaHoje, ontem: diaOntem, "7dias": inicio7Dias, mes: inicioMes, total: "" }[period]}
              fim={period === "ontem" ? diaOntem : diaHoje} totais={saldoConfirmado ? totais[period] : null}
              relatorios={relExibidos} casas={casasPorId} receitas={receitasList} despesas={gastosProxyList}
              abrirReceita={setConsultandoReceita} aviso={saldoEmTela}
              tentarNovamente={consultaGastos.isError || consultaReceitas.isError
                ? () => { void consultaReceitas.refetch(); void consultaGastos.refetch(); } : undefined}
            />}
            {visualPrime && !saldoConfirmado && metaGlobal}
            {/* Top Grid: Main + Stats */}
            <div data-resumo-financeiro data-prime-entrada="intro" className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {/* Main Revenue Card */}
              <div className="lg:col-span-2 rounded-3xl p-6 md:p-8 relative overflow-hidden flex flex-col justify-between min-h-[220px]"
                style={{
                  background: "linear-gradient(145deg, #070e20 0%, #0f1e45 100%)",
                  border: "1px solid rgba(212,160,23,0.2)",
                  boxShadow: "0 8px 40px rgba(0,0,0,0.4)",
                }}
              >
                <div className="absolute top-0 left-0 w-full h-[1px]"
                  style={{ background: "linear-gradient(to right, transparent, rgba(212,160,23,0.6), transparent)" }}
                />
                <div className="absolute bottom-0 left-0 w-full h-1/3 pointer-events-none opacity-10">
                  <svg viewBox="0 0 1000 100" preserveAspectRatio="none" className="w-full h-full">
                    <path d="M0,80 Q200,20 400,60 T800,40 T1000,10" stroke="#d4a017" strokeWidth="2" fill="none" />
                  </svg>
                </div>
                <div className="relative z-10">
                  <div className="flex items-center gap-2 mb-2">
                    <div className="w-1 h-4 rounded-full" style={{ background: "#d4a017" }} />
                    <span className="text-[10px] font-bold tracking-widest text-white/40 uppercase">
                      {period === "hoje" ? "Lucro de Hoje" :
                       period === "ontem" ? "Lucro de Ontem" :
                       period === "7dias" ? "Lucro — Últimos 7 Dias" :
                       period === "mes" ? "Lucro do Mês Atual" : "Lucro Total"}
                    </span>
                  </div>
                  <h3 data-saldo={sinalSaldo(lucroExibido)} className="text-4xl md:text-5xl font-black tracking-tighter mt-2 mb-1"
                    style={{ color: corLucro }}
                  >
                    R$ {lucroExibido.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </h3>
                  <p className="text-xs text-white/30">
                    {relExibidos.length} relatório(s) finalizado(s) no período
                  </p>
                </div>
                <div className="relative z-10 flex items-center gap-6 border-t border-white/5 pt-4 mt-4">
                  <div>
                    <p className="text-[9px] uppercase font-bold tracking-widest text-white/30 mb-1">Hoje</p>
                    <p data-saldo={sinalSaldo(lucroHoje)} className="font-bold text-sm" style={{ color: lucroHoje >= 0 ? "#4ade80" : "#f87171" }}>
                      R$ {lucroHoje.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold tracking-widest text-white/30 mb-1">7 Dias</p>
                    <p data-saldo={sinalSaldo(lucro7Dias)} className="font-bold text-sm" style={{ color: lucro7Dias >= 0 ? "#4ade80" : "#f87171" }}>
                      R$ {lucro7Dias.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                  <div>
                    <p className="text-[9px] uppercase font-bold tracking-widest text-white/30 mb-1">Mês</p>
                    <p data-saldo={sinalSaldo(lucroMes)} className="font-bold text-sm" style={{ color: lucroMes >= 0 ? "#4ade80" : "#f87171" }}>
                      R$ {lucroMes.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </p>
                  </div>
                </div>

                {/* Linha sutil: gastos proxy + lucro real */}
                {!visualPrime && gastosNoPeriodo > 0 && (
                  <div className="relative z-10 mt-3 pt-3 border-t border-white/5 flex flex-wrap items-center gap-5">
                    <div className="flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full bg-red-400/50"></span>
                      <span className="text-[9px] font-semibold uppercase tracking-widest text-white/25">Gasto/Despesas</span>
                      <span className="text-[11px] font-bold text-red-400/60">
                        – R$ {gastosNoPeriodo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <span className="w-1 h-1 rounded-full" style={{ background: lucroRealPeriodo >= 0 ? "#4ade8066" : "#f8717166" }}></span>
                      <span className="text-[9px] font-semibold uppercase tracking-widest text-white/25">Lucro Real</span>
                      <span data-saldo={sinalSaldo(saldoConfirmado ? lucroRealPeriodo : null)} className="text-[11px] font-bold" style={{ color: lucroRealPeriodo >= 0 ? "#4ade8099" : "#f8717199" }}>
                        R$ {lucroRealPeriodo.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </span>
                    </div>
                  </div>
                )}
              </div>

              <div className="grid gap-3 sm:grid-cols-3 lg:grid-cols-1">
                {[
                  { label: "Rel. finalizados", sub: "no período", value: relExibidos.length, color: "#4ade80", icon: <Award size={14} /> },
                  { label: "Total casas ativas", sub: "no sistema", value: state.casas.filter(c => c.status === "ativa").length, color: "#60a5fa", icon: <BarChart3 size={14} /> },
                  { label: "Casas finalizadas", sub: "histórico", value: state.casas.filter(c => c.status === "finalizada").length, color: "#a78bfa", icon: <CheckCircleIcon /> },
                ].map((s, i) => (
                  <div key={i} data-prime-entrada={visualPrime ? "intro" : undefined} className="rounded-2xl p-4 flex items-center justify-between transition-all hover:border-opacity-50"
                    style={{
                      background: "rgba(255,255,255,0.03)",
                      border: `1px solid rgba(255,255,255,0.06)`,
                      borderLeft: `3px solid ${s.color}`,
                    }}
                  >
                    <div>
                      <h4 className="text-xs font-bold text-white/70 mb-0.5">{s.label}</h4>
                      <p className="text-[10px] text-white/30">{s.sub}</p>
                    </div>
                    <span className="font-black font-mono text-lg" style={{ color: s.color }}>
                      {s.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <FaturamentoDiario hoje={{ dia: diaHoje, totais: totaisHoje }} ontem={{ dia: diaOntem, totais: totaisOntem }}
              meta={meta?.tipo === "hoje" ? progresso : null}
              consultaPendente={Boolean(isLoading || consultaReceitas.isPending || consultaGastos.isPending)}
              erro={Boolean(consultaReceitas.isError || consultaGastos.isError)} />

            {/* Comparação: mês atual vs mês anterior */}
            <div className="rounded-2xl border border-white/8 p-5"
              style={{ background: "linear-gradient(145deg, #070e20, #0c1524)" }}
            >
              <div className="flex items-center justify-between gap-3 flex-wrap">
                <div className="flex items-center gap-2">
                  {variacaoMes === null || (visualPrime && variacaoMes === 0) ? <Activity size={16} className="text-white/60" />
                    : variacaoMes >= 0 ? <TrendingUp size={16} className="text-emerald-400" /> : <TrendingDown size={16} className="text-red-400" />}
                  <span className="text-sm font-black text-white/85">Comparativo mensal</span>
                </div>
                {variacaoMes !== null && <span data-saldo={sinalSaldo(variacaoMes)} className={`rounded-full px-3 py-1 text-xs font-black ${variacaoMes >= 0 ? "text-emerald-300 bg-emerald-300/10 border border-emerald-300/20" : "text-red-300 bg-red-300/10 border border-red-300/20"}`}>
                  {visualPrime && variacaoMes === 0 ? "=" : variacaoMes >= 0 ? "▲" : "▼"} {Math.abs(variacaoMes).toFixed(0)}% vs {labelMesAnterior}
                </span>}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3">
                <div className="rounded-xl border border-white/8 bg-white/[0.03] p-4">
                  <p className="text-[9px] font-bold uppercase tracking-widest text-white/30">{labelMesAnterior} (anterior)</p>
                  <p data-saldo={sinalSaldo(lucroMesAnterior)} className="mt-1 font-mono text-xl font-black text-white/60">{formatCurrency(lucroMesAnterior)}</p>
                </div>
                <div className="rounded-xl border p-4" style={{ borderColor: "rgba(212,160,23,0.2)", background: "rgba(212,160,23,0.05)" }}>
                  <p className="text-[9px] font-bold uppercase tracking-widest text-[#d4a017]/60">{labelMesAtual} (atual)</p>
                  <p data-saldo={sinalSaldo(lucroMes)} className="mt-1 font-mono text-xl font-black" style={{ color: lucroMes >= 0 ? "#4ade80" : "#f87171" }}>{formatCurrency(lucroMes)}</p>
                </div>
              </div>
              <p className="mt-3 text-[11px] text-white/35">
                {variacaoMes === null ? "O resultado do mês anterior foi zero, sem base para comparação percentual."
                  : variacaoMes === 0 ? "O resultado está igual ao do mês anterior."
                  : variacaoMes > 0
                    ? `Resultado ${Math.abs(variacaoMes).toFixed(0)}% acima de ${labelMesAnterior}.`
                    : `Resultado ${Math.abs(variacaoMes).toFixed(0)}% abaixo de ${labelMesAnterior}.`}
              </p>
            </div>

            <div className={visualPrime ? "grid gap-4" : "grid items-start gap-4 lg:grid-cols-2"}>
              {!visualPrime && metaGlobal}
              <section data-prime-entrada="rolagem" aria-label="Performance da Operação" className="min-w-0 space-y-4 rounded-3xl border border-white/10 bg-gradient-to-br from-[#0c1524] to-[#070e20] p-5">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <h3 className="flex items-center gap-2 text-lg font-black"><Activity size={19} className="text-[#f3d078]" /> Performance da Operação</h3>
                    <p className="mt-1 text-sm text-white/65">Com base nos dados salvos no painel.</p>
                  </div>
                  {relatoriosSincronizadosEm ? <span className="text-xs text-white/70">
                    Relatórios atualizados às {new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" }).format(relatoriosSincronizadosEm)}
                  </span> : null}
                </div>
                <dl className="grid grid-cols-2 gap-2">
                  <div className="rounded-xl bg-white/5 p-3">
                    <dt className="text-xs text-white/70">Operações em andamento</dt>
                    <dd className="text-xl font-black text-[#f3d078]">{operacoesAbertas.length}</dd>
                  </div>
                  <div className="min-w-0 rounded-xl bg-white/5 p-3">
                    <dt className="text-xs text-white/70">Resultado após despesas · {rotulosPeriodo[period]}</dt>
                    <dd data-saldo={sinalSaldo(saldoConfirmado ? lucroRealPeriodo : null)} className={"break-words text-xl font-black " + (!saldoConfirmado ? "text-white/75" : lucroRealPeriodo < 0 ? "text-red-300" : "text-emerald-300")}>{saldoEmTela}</dd>
                  </div>
                </dl>
                <div className="space-y-2 border-t border-white/10 pt-3">
                  <h4 className="text-sm font-bold">Alertas</h4>
                  {alertas.length ? <ul className="space-y-1.5">{alertas.map(alerta =>
                    <li key={alerta} className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-2 text-sm text-amber-200">{alerta}</li>
                  )}</ul> : <p className="text-sm text-white/65">Nenhum alerta no momento.</p>}
                </div>
              </section>
            </div>
          </>
        )}

        {/* ===== HISTÓRICO ===== */}
        {activeTab === "historico" && (
          <div className="space-y-5">
            <FinanceFilters
              quick={financeFilterQuick}
              startDate={financeStartDate}
              endDate={financeEndDate}
              operator={financeOperator}
              network={financeNetwork}
              resultType={financeResultType}
              operadores={operadoresDisponiveis}
              redes={redesDisponiveis}
              meses={mesesFinance}
              mesSelecionado={financeMonthSel}
              onMonthChange={selecionarMesFinance}
              onQuickChange={setQuickFinanceFilter}
              onStartDateChange={value => definirDatasFinanceiras(value, financeEndDate)}
              onEndDateChange={value => definirDatasFinanceiras(financeStartDate, value)}
              onOperatorChange={setFinanceOperator}
              onNetworkChange={setFinanceNetwork}
              onResultTypeChange={setFinanceResultType}
            />

            <div className="flex flex-col gap-2 md:flex-row md:items-end md:justify-between">
              <div>
                <h2 className="text-xl font-black text-white/95">Histórico das casas</h2>
                <p className="text-xs text-white/30">Resultado dos ciclos, cooperação e reembolsos concluídos.</p>
              </div>
              <span className="w-fit rounded-full border border-[#d4a017]/25 bg-[#d4a017]/10 px-3 py-1 text-[10px] font-black text-[#d4a017]">
                {casasResumo.length} casa(s)
              </span>
            </div>

            {/* Resumo do período — LUCRO REAL (ciclos + cooperação + receitas), sem "prejuízo" */}
            <div className="rounded-2xl border border-white/10 p-5"
              style={{ background: "linear-gradient(145deg, #070e20, #0f1e45)" }}
            >
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-widest text-white/35">Lucro do período</p>
                  <p data-saldo={sinalSaldo(lucroHistPeriodo)} className={`mt-1 font-mono text-3xl font-black ${lucroHistPeriodo >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                    {visualPrime && lucroHistPeriodo === 0 ? "" : lucroHistPeriodo >= 0 ? "+" : "-"}{formatCurrency(Math.abs(lucroHistPeriodo))}
                  </p>
                  <p className="mt-1 text-[10px] text-white/50">Casas + cooperação + saldo dos lançamentos manuais</p>
                </div>
                <button
                  onClick={abrirNovaReceita}
                  className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-black text-[#050b18] transition-all hover:scale-[1.02]"
                  style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
                >
                  <DollarSign size={15} /> + Receita
                </button>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-2 md:grid-cols-3 xl:grid-cols-6">
                {[
                  { label: "Lucro das casas", saldo: totalLucroCasas, value: formatCurrency(totalLucroCasas), color: "#4ade80" },
                  { label: "Saldo manual", saldo: totalReceitasPeriodo, value: formatarLancamentoManual(totalReceitasPeriodo), color: totalReceitasPeriodo < 0 ? "#f87171" : "#f3d078" },
                  { label: "Cooperação", value: formatCurrency(totalCoopCasas), color: "#22d3ee" },
                  { label: "Depósitos", value: formatCurrency(totalDepositoCasas), color: "#60a5fa" },
                  { label: "Saques", value: formatCurrency(totalSaqueCasas), color: "#fb923c" },
                  { label: visualPrime ? "Casas lucrativas" : "Casas", value: `${casasLucrativas}/${casasResumo.length}`, color: "#a78bfa" },
                ].map((s) => (
                  <div key={s.label} className="rounded-xl border border-white/8 bg-white/[0.03] p-3">
                    <p className="text-[9px] font-bold uppercase tracking-widest text-white/30">{s.label}</p>
                    <p data-saldo={s.saldo === undefined ? undefined : sinalSaldo(s.saldo)} className="mt-1 text-sm font-black" style={{ color: s.color }}>{s.value}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Lista de receitas manuais do período */}
            {receitasNoPeriodo.length > 0 && (
              <section data-prime-entrada="rolagem" aria-label="Receitas manuais" className="rounded-2xl border border-[#d4a017]/15 p-4" style={{ background: "rgba(212,160,23,0.04)" }}>
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-[#d4a017]/15 pb-2">
                  <h3 className="text-sm font-bold text-[#f3d078]">
                    Receitas manuais {financeMonthSel ? `· ${getMesLabel(financeMonthSel)}` : "· período"}
                  </h3>
                  <span data-saldo={sinalSaldo(totalReceitasPeriodo)} className={"font-mono text-xs font-black " + (totalReceitasPeriodo < 0 ? "text-red-300" : "text-emerald-300")}>
                    Saldo do período: {formatarLancamentoManual(totalReceitasPeriodo)}
                  </span>
                </div>
                <input type="search" aria-label="Buscar receitas" placeholder="Buscar por casa, tipo, descrição ou jogo"
                  value={buscaReceita} onChange={e => setBuscaReceita(e.target.value)}
                  className="mb-3 min-h-11 w-full max-w-lg rounded-xl border border-white/15 bg-[#070e20] px-3 text-base text-white" />
                {receitasVisiveis.length === 0 && <p className="text-sm text-white/70">Nenhuma receita corresponde à busca.</p>}
                <div className="space-y-2">
                  {receitasVisiveis.map(r => {
                    const valor = Number(r.valor);
                    const movimento = valor < 0 ? "prejuízo" : valor > 0 ? "receita" : "lançamento";
                    const titulo = r.casaNome || r.blogueiro || r.descricao || descricaoMovimentoReceita(valor);
                    return (
                    <div key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/5 p-2 text-sm">
                      <button type="button" onClick={() => setConsultandoReceita(r)}
                        className="min-h-11 min-w-0 flex-1 rounded-lg px-2 text-left hover:bg-white/5" aria-label={`Consultar ${movimento}: ${titulo}`}>
                        <span className="flex min-w-0 flex-wrap items-baseline gap-2">
                          <span className="truncate font-bold text-white/90">{titulo}</span>
                          {r.origem === "blogueiros" && <span className="rounded bg-white/10 px-1.5 text-xs font-semibold">Blogueiros / Bônus</span>}
                          {r.tipoReceita && <span className="rounded bg-[#d4a017]/15 px-1.5 text-xs font-semibold text-[#f3d078]">{tiposReceitaManual[r.tipoReceita]}</span>}
                        </span>
                        <span className="block truncate text-xs text-white/65">{dataDaReceita(r.data)}{r.casaNome && r.descricao && " · " + r.descricao}</span>
                      </button>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span data-saldo={sinalSaldo(valor)} className={"font-mono font-black " + (valor < 0 ? "text-red-300" : valor > 0 ? "text-emerald-300" : "text-slate-200")}>{formatarLancamentoManual(valor)}</span>
                        <button type="button" onClick={() => abrirEditarReceita(r)} className="grid size-11 place-items-center rounded-lg text-white/60 hover:bg-white/5 hover:text-[#f3d078]" aria-label={"Editar " + movimento}>
                          <Edit3 size={14} />
                        </button>
                        <button type="button" onClick={() => void excluirReceita(r)} className="grid size-11 place-items-center rounded-lg text-red-300 hover:bg-red-400/10" aria-label={"Excluir " + movimento}>
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                  ); })}
                </div>
              </section>
            )}

            {/* Tabela por casa finalizada */}
            <div className="overflow-hidden rounded-3xl border border-white/10 shadow-[0_18px_60px_rgba(0,0,0,0.28)]"
              style={{ background: "linear-gradient(145deg, #070e20, #0c1524)" }}
            >
              {casasResumo.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead>
                      <tr className="border-b border-white/10 bg-white/[0.025]">
                        {["Casa", "Depósito", "Saque", "Baú", "Cooperação", "Lucro real", "Data"].map((heading) => (
                          <th key={heading} className="px-5 py-4 text-left text-[10px] font-black uppercase tracking-widest text-white/35">
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {casasResumo.map((c) => (
                        <tr key={c.id} className="border-b border-white/7 transition-colors hover:bg-white/[0.03]">
                          <td className="px-5 py-4 font-bold text-white/80">{c.nome}</td>
                          <td className="px-5 py-4 font-mono text-white/70">{formatCurrency(c.deposito)}</td>
                          <td className="px-5 py-4 font-mono text-white/70">{formatCurrency(c.saque)}</td>
                          <td className="px-5 py-4 font-mono text-white/50">{formatCurrency(c.bau)}</td>
                          <td className="px-5 py-4 font-mono text-cyan-300/80">{formatCurrency(c.cooperacao)}</td>
                          <td data-saldo={sinalSaldo(c.lucroReal)} className={`px-5 py-4 font-mono font-black ${c.lucroReal >= 0 ? "text-emerald-300" : "text-red-300"}`}>
                            {visualPrime && c.lucroReal === 0 ? "" : c.lucroReal >= 0 ? "+" : "-"}{formatCurrency(Math.abs(c.lucroReal))}
                          </td>
                          <td className="px-5 py-4 text-white/45">
                            {c.dia ? dataDaReceita(c.dia) : "-"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyFinanceState icon={<Clock size={38} />} title="Nenhuma casa finalizada" subtitle="Finalize relatórios (ou ajuste os filtros) para ver o histórico das casas." />
              )}
            </div>
          </div>
        )}

        {false && activeTab === "historico" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-lg font-black text-white/90">Histórico de Faturamento</h2>
                <p className="text-xs text-white/30">{historico.length} meses registrados</p>
              </div>
              <button
                onClick={() => setShowAddMes(true)}
                className="flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-[#050b18]"
                style={{ background: "linear-gradient(135deg, #d4a017, #f59e0b)" }}
              >
                + Registrar Mês
              </button>
            </div>

            {showAddMes && (
              <div className="rounded-2xl p-5 border border-[#d4a017]/20 space-y-4"
                style={{ background: "rgba(212,160,23,0.05)" }}
              >
                <h3 className="text-sm font-bold text-white/80">Registrar Faturamento do Mês</h3>
                <div className="grid grid-cols-2 md:grid-cols-3 gap-3">
                  <div>
                    <label className="text-[10px] text-white/40 uppercase font-bold tracking-wider block mb-1">Mês</label>
                    <input type="month" value={novoMes.mes}
                      onChange={(e) => setNovoMes({ ...novoMes, mes: e.target.value })}
                      className="w-full px-3 py-2 rounded-lg text-sm text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#d4a017]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-white/40 uppercase font-bold tracking-wider block mb-1">Lucro (R$)</label>
                    <input type="number" value={novoMes.lucro || ""}
                      onChange={(e) => setNovoMes({ ...novoMes, lucro: Number(e.target.value) })}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg text-sm text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#d4a017]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-white/40 uppercase font-bold tracking-wider block mb-1">Operações</label>
                    <input type="number" value={novoMes.operacoes || ""}
                      onChange={(e) => setNovoMes({ ...novoMes, operacoes: Number(e.target.value) })}
                      placeholder="0"
                      className="w-full px-3 py-2 rounded-lg text-sm text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#d4a017]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-white/40 uppercase font-bold tracking-wider block mb-1">Depósitos (R$)</label>
                    <input type="number" value={novoMes.depositos || ""}
                      onChange={(e) => setNovoMes({ ...novoMes, depositos: Number(e.target.value) })}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg text-sm text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#d4a017]"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] text-white/40 uppercase font-bold tracking-wider block mb-1">Saques (R$)</label>
                    <input type="number" value={novoMes.saques || ""}
                      onChange={(e) => setNovoMes({ ...novoMes, saques: Number(e.target.value) })}
                      placeholder="0.00"
                      className="w-full px-3 py-2 rounded-lg text-sm text-white bg-transparent border border-white/20 focus:outline-none focus:border-[#d4a017]"
                    />
                  </div>
                </div>
                <div className="flex gap-2 pt-2">
                  <button onClick={handleAddMes}
                    className="px-6 py-2 rounded-xl text-xs font-bold text-[#050b18]"
                    style={{ background: "#d4a017" }}
                  >Salvar</button>
                  <button onClick={() => setShowAddMes(false)}
                    className="px-4 py-2 rounded-xl text-xs text-white/40 border border-white/10"
                  >Cancelar</button>
                </div>
              </div>
            )}

            {historico.length > 0 ? (
              <div className="rounded-3xl border border-white/8 overflow-hidden"
                style={{ background: "linear-gradient(145deg, #070e20, #0c1524)" }}
              >
                <table className="w-full text-sm">
                  <thead>
                    <tr style={{ borderBottom: "1px solid rgba(255,255,255,0.06)", background: "rgba(212,160,23,0.05)" }}>
                      {["Mês", "Lucro", "Depósitos", "Saques", "Operações", ""].map((h) => (
                        <th key={h} className="text-left px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white/30">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {[...historico].reverse().map((h, i) => (
                      <tr key={h.mes}
                        className="transition-colors"
                        style={{ borderBottom: "1px solid rgba(255,255,255,0.04)" }}
                        onMouseEnter={(e) => (e.currentTarget.style.background = "rgba(255,255,255,0.02)")}
                        onMouseLeave={(e) => (e.currentTarget.style.background = "")}
                      >
                        <td className="px-5 py-4 font-bold text-white/80">{h.label}</td>
                        <td data-saldo={sinalSaldo(h.lucro)} className="px-5 py-4 font-black" style={{ color: h.lucro >= 0 ? "#4ade80" : "#f87171" }}>
                          R$ {h.lucro.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                        </td>
                        <td className="px-5 py-4 text-white/50">R$ {h.depositos.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                        <td className="px-5 py-4 text-white/50">R$ {h.saques.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</td>
                        <td className="px-5 py-4 text-white/50">{h.operacoes}</td>
                        <td className="px-5 py-4">
                          <button
                            onClick={() => saveHistorico(historico.filter((x) => x.mes !== h.mes))}
                            className="text-red-400/50 hover:text-red-400 transition-colors text-xs"
                          >✕</button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr style={{ borderTop: "1px solid rgba(255,255,255,0.08)", background: "rgba(212,160,23,0.05)" }}>
                      <td className="px-5 py-3 text-[10px] font-bold uppercase tracking-widest text-white/30">TOTAL</td>
                      <td data-saldo={sinalSaldo(lucroHistoricoTotal)} className="px-5 py-3 font-black text-sm" style={{ color: "#d4a017" }}>
                        R$ {lucroHistoricoTotal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-5 py-3 text-white/40 text-xs">
                        R$ {historico.reduce((s, h) => s + h.depositos, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-5 py-3 text-white/40 text-xs">
                        R$ {historico.reduce((s, h) => s + h.saques, 0).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                      </td>
                      <td className="px-5 py-3 text-white/40 text-xs">
                        {historico.reduce((s, h) => s + h.operacoes, 0)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            ) : (
              <div className="rounded-3xl p-12 border border-white/8 text-center"
                style={{ background: "rgba(255,255,255,0.02)" }}
              >
                <Clock size={40} className="text-white/20 mx-auto mb-3" />
                <p className="text-white/30 text-sm">Nenhum histórico registrado ainda.</p>
                <p className="text-white/20 text-xs mt-1">Registre os faturamentos mensais para ver o histórico aqui.</p>
              </div>
            )}
          </div>
        )}
      </div>

      {editorReceita && <FormularioReceita key={editorReceita.receita?.id ?? "nova"} receita={editorReceita.receita}
        receitasSalvas={receitasList}
        salvando={acoesReceita.criar.isPending || acoesReceita.editar.isPending}
        onFechar={() => setEditorReceita(null)} onSalvar={salvarReceita} />}
      {consultandoReceita && <DetalhesReceita receita={consultandoReceita}
        onFechar={() => setConsultandoReceita(null)} onEditar={() => abrirEditarReceita(consultandoReceita)} />}
      {confirmEl}

      <dialog
        ref={apresentacao}
        aria-labelledby="titulo-apresentacao"
        className="fixed inset-0 m-auto max-h-[94dvh] w-[min(94vw,54rem)] max-w-none overflow-y-auto rounded-3xl border border-white/15 bg-[#0c0c0f] text-white shadow-2xl backdrop:bg-black/85 backdrop:backdrop-blur-md"
        onClick={e => { if (e.target === e.currentTarget) e.currentTarget.close(); }}
      >
        <div className="bg-[radial-gradient(ellipse_at_top_right,#590e20,transparent_55%)] p-5 tabular-nums [overflow-wrap:anywhere] sm:p-10">
          <header className="flex items-center justify-between gap-3">
            <div>
              <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.16em]">
                <Crown size={20} className="text-red-400" aria-hidden="true" /> Capital Prime
              </p>
              <h2 id="titulo-apresentacao" className="mt-1 text-sm text-white/70">
                Faturamento · {new Intl.DateTimeFormat("pt-BR", { dateStyle: "long", timeZone: "UTC" }).format(new Date(diaHoje))}
              </h2>
            </div>
            <button aria-label="Fechar apresentação" onClick={() => apresentacao.current?.close()}
              className="grid size-11 shrink-0 place-items-center rounded-full border border-white/25 hover:bg-white/15">
              <X size={20} />
            </button>
          </header>

          {saldoConfirmado ? <>
            <div className="my-8 border-l-4 border-red-600 pl-4 sm:my-12 sm:pl-6">
              <p className="text-sm font-semibold uppercase tracking-widest">Saldo líquido · {rotulosPeriodo[period]}</p>
              <p data-saldo={sinalSaldo(lucroRealPeriodo)}
                className="my-2 text-[clamp(2rem,7vw,4.5rem)] font-black leading-tight tracking-tight"
                style={{ color: lucroRealPeriodo > 0 ? "#4ade80" : lucroRealPeriodo < 0 ? "#f87171" : "white" }}>
                {saldoEmTela}
              </p>
              <div className="flex flex-wrap gap-x-6 gap-y-1 text-sm text-white/75">
                <span>Antes das despesas: {formatCurrency(lucroExibido)}</span>
                <span>Despesas: {formatCurrency(gastosNoPeriodo)}</span>
              </div>
            </div>

            <h3 className="mb-3 text-xs font-bold uppercase tracking-widest text-white/70">Lucro antes das despesas</h3>
            <dl className="grid grid-cols-1 gap-px overflow-hidden rounded-xl border border-white/10 bg-white/10 sm:grid-cols-2 lg:grid-cols-4">
              {(["hoje", "7dias", "mes", "total"] as const).map(chave => {
                const lucro = totais[chave].lucro / 100;
                return <div key={chave} className="flex flex-wrap items-center justify-between gap-2 bg-[#141417] p-4 sm:block">
                  <dt className="text-sm text-white/70">{chave === "total" ? "Total acumulado" : rotulosPeriodo[chave]}</dt>
                  <dd data-saldo={sinalSaldo(lucro)} className="text-lg font-bold sm:mt-2"
                    style={{ color: lucro > 0 ? "#4ade80" : lucro < 0 ? "#f87171" : "white" }}>
                    {formatCurrency(lucro)}
                  </dd>
                </div>;
              })}
            </dl>
            {progresso && <section className="mt-6 space-y-2">
              <h3 className="font-bold">Meta Global</h3>
              <ProgressoFaturamento progresso={progresso} compacto />
            </section>}
          </> : <p role="status" className="py-12 text-xl">{saldoEmTela}</p>}
        </div>
      </dialog>
    </div>
  );
}

function CheckCircleIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="12" cy="12" r="10" />
      <path d="M9 12l2 2 4-4" />
    </svg>
  );
}

function FinanceFilters({
  quick,
  startDate,
  endDate,
  operator,
  network,
  resultType,
  operadores,
  redes,
  meses,
  mesSelecionado,
  onMonthChange,
  onQuickChange,
  onStartDateChange,
  onEndDateChange,
  onOperatorChange,
  onNetworkChange,
  onResultTypeChange,
}: {
  quick: "hoje" | "ontem" | "7dias" | "30dias" | "todos" | "custom";
  startDate: string;
  endDate: string;
  operator: string;
  network: string;
  resultType: "todos" | "lucro" | "prejuizo";
  operadores: string[];
  redes: string[];
  meses: string[];
  mesSelecionado: string;
  onMonthChange: (value: string) => void;
  onQuickChange: (value: "hoje" | "ontem" | "7dias" | "30dias" | "todos" | "custom") => void;
  onStartDateChange: (value: string) => void;
  onEndDateChange: (value: string) => void;
  onOperatorChange: (value: string) => void;
  onNetworkChange: (value: string) => void;
  onResultTypeChange: (value: "todos" | "lucro" | "prejuizo") => void;
}) {
  const inputClass = "h-10 rounded-xl border border-white/10 bg-black/25 px-3 text-xs font-bold text-white/75 outline-none transition-colors focus:border-[#d4a017]/70";
  const selectClass = `${inputClass} min-w-[150px]`;

  return (
    <div className="rounded-2xl border border-white/10 p-3 shadow-[0_14px_42px_rgba(0,0,0,0.22)]"
      style={{ background: "rgba(255,255,255,0.03)" }}
    >
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-2 pr-3">
          <Filter size={14} className="text-[#d4a017]" />
          <span className="text-[10px] font-black uppercase tracking-widest text-white/40">Filtros</span>
        </div>
        {[
          { id: "hoje", label: "Hoje" },
          { id: "ontem", label: "Ontem" },
          { id: "7dias", label: "7 dias" },
          { id: "30dias", label: "30 dias" },
          { id: "todos", label: "Todos" },
        ].map((item) => (
          <button
            key={item.id}
            onClick={() => onQuickChange(item.id as typeof quick)}
            className={`h-10 rounded-xl px-4 text-xs font-black transition-all ${
              quick === item.id ? "text-[#050b18]" : "border border-white/10 bg-black/25 text-white/45 hover:text-white/75"
            }`}
            style={quick === item.id ? { background: "linear-gradient(135deg, #d4a017, #f59e0b)" } : {}}
          >
            {item.label}
          </button>
        ))}
        {/* Seletor de MÊS (destaque) */}
        <select
          value={mesSelecionado}
          onChange={(e) => onMonthChange(e.target.value)}
          className={`${inputClass} min-w-[150px] font-black`}
          style={mesSelecionado ? { borderColor: "rgba(212,160,23,0.6)", color: "#f3d078" } : {}}
        >
          <option value="">📅 Escolher mês…</option>
          {meses.map((k) => <option key={k} value={k}>{getMesLabel(k)}</option>)}
        </select>

        <input type="date" value={startDate} onChange={(e) => onStartDateChange(e.target.value)} className={inputClass} />
        <input type="date" value={endDate} onChange={(e) => onEndDateChange(e.target.value)} className={inputClass} />

        <select value={network} onChange={(e) => onNetworkChange(e.target.value)} className={selectClass}>
          <option value="todos">Todas redes</option>
          {redes.map((item) => <option key={item} value={item}>{item}</option>)}
        </select>
        <select value={resultType} onChange={(e) => onResultTypeChange(e.target.value as "todos" | "lucro" | "prejuizo")} className={selectClass}>
          <option value="todos">Lucro + Prejuizo</option>
          <option value="lucro">Somente lucro</option>
          <option value="prejuizo">Somente prejuizo</option>
        </select>
      </div>
    </div>
  );
}

function EmptyFinanceState({ icon, title, subtitle }: { icon: React.ReactNode; title: string; subtitle: string }) {
  return (
    <div className="flex min-h-[220px] flex-col items-center justify-center rounded-2xl border border-white/8 bg-white/[0.02] p-8 text-center">
      <div className="mb-3 text-white/20">{icon}</div>
      <p className="text-sm font-bold text-white/45">{title}</p>
      <p className="mt-1 text-xs text-white/25">{subtitle}</p>
    </div>
  );
}
