import { CarregandoPrime } from "@/components/PrimeAtmosphere";
import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import { TRPCClientError } from "@trpc/client";
import type { AppRouter } from "../../../server/routers";
import { CalendarDays, Check, Clock3, Plus, ClipboardCheck, Coins, RotateCcw, Trash2 } from "lucide-react";
import "../previa/equipe.css";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAcoesEquipeOperadores } from "@/contexts/AppContext";
import { useConfirm } from "@/hooks/useConfirm";
import { navigateToTab } from "@/lib/navigate";
import RelatorioSpreadsheet from "@/components/RelatorioSpreadsheet";
import RedesDropdown from "@/components/RedesDropdown";
import FiltrosMetasOperador, { diaBrasil, diasAtePrazo, filtrarMetasOperador, type FiltroMetasOperador } from "@/components/FiltrosMetasOperador";
import type { RelatorioRow } from "@/lib/types";
import { calcularPrazo } from "@/lib/prazo";
import { calcularLinhasOperador, calcularParticipacaoOperador, centavos, editarAcompanhamentoOperadorInput, metaOperadorInput, resumirMetasOperador, type RascunhoOperador } from "@shared/operadores";

type Saidas = inferRouterOutputs<AppRouter>["operadores"];
type Meta = Saidas["equipe"]["metas"][number];
type MetaRecebida = Saidas["minhasMetas"]["metas"][number];
type Detalhe = Saidas["minhaMeta"];
type DetalheGestor = Saidas["acompanhar"];
type Acoes = ReturnType<typeof useAcoesEquipeOperadores>;
type Resumo = ReturnType<typeof resumirMetasOperador>;
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dinheiro = (cent: number) => moeda.format(cent / 100);
const dataBR = (data: string) => data.split("-").reverse().join("/");
const statusTexto = { enviada: "Não iniciada", andamento: "Em andamento", finalizada: "Finalizada" };
const quando = (data: Date) => new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
}).format(data);
const painel = "rounded-2xl border border-border bg-card p-4 sm:p-5 min-w-0";
const campo = "min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base";
const botao = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 py-2 text-sm font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
const destaque = botao + " border-[#d4a017] bg-[#d4a017] text-[#050b18] hover:bg-[#eab632]";
const camposPlanilha = [
  ["deposito", "Depósito"], ["redeposito", "Redepósito"], ["saque", "Saque"], ["bau", "Baú"], ["resultado", "Resultado"],
] as const;

function Campo({ nome, children }: { nome: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{nome}{children}</label>;
}

function erro(e: unknown) {
  toast.error(e instanceof Error ? e.message : "Não foi possível concluir. Tente novamente.");
}

function ValorResultado({ valor }: { valor: number }) {
  return <strong className={"break-words font-black tabular-nums " +
    (valor < 0 ? "text-red-400" : valor > 0 ? "text-green-500" : "text-current")}>{dinheiro(valor)}</strong>;
}

function contarMetas(resumo: Resumo) {
  const total = resumo.finalizadas + resumo.emAndamento + resumo.naoIniciadas;
  return total === 1 ? "1 meta" : total + " metas";
}

function ResumoResultados({ resumo, gestor }: { resumo: Resumo; gestor?: boolean }) {
  const titulo = gestor ? "Resultado da equipe" : "Meu resultado";
  return <section aria-label={titulo}
    className={(gestor ? "cp-equipe-resumo " : "") + painel + " grid items-center gap-4 border-[#d4a017]/30 bg-gradient-to-br from-[#14213b] to-[#090e1b] text-white md:grid-cols-2"}>
    <div>
      <h3 className="text-sm font-black text-[#f3d078]">{titulo}</h3>
      <p className="mt-1 text-2xl sm:text-3xl"><span className="sr-only">Total: </span><ValorResultado valor={resumo.resultado} /></p>
      <p className="mt-1 text-xs text-white/70">Acumulado das metas finalizadas, sem descontar o salário combinado.</p>
      {gestor && <div className="mt-3 rounded-xl border border-[#d4a017]/30 bg-black/20 px-3 py-2">
        <h4 className="flex items-center gap-2 text-sm font-semibold text-[#f3d078]"><Coins size={16} aria-hidden="true" /> Minha participação</h4>
        <p className="mt-1 text-xl"><ValorResultado valor={resumo.participacao} /></p>
        <p className="text-xs text-white/70">Acordos de metas finalizadas. Não representa pagamentos recebidos.</p>
      </div>}
    </div>
    <dl className="grid grid-cols-3 gap-2 text-center">
      {[
        { nome: "Finalizadas", valor: resumo.finalizadas },
        { nome: "Em andamento", valor: resumo.emAndamento },
        { nome: "Não iniciadas", valor: resumo.naoIniciadas },
      ].map(item => <div key={item.nome} className="rounded-xl bg-white/5 p-2">
        <dt className="text-xs text-white/75">{item.nome}</dt><dd className="text-lg font-black tabular-nums">{item.valor}</dd>
      </div>)}
    </dl>
  </section>;
}

export default function Operadores({ gestor }: { gestor: boolean }) {
  if (gestor) return <PainelGestor />;
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <header className={painel + " border-[#d4a017]/30"}>
        <div className="flex items-center gap-3">
          <ClipboardCheck className="text-[#d4a017]" />
          <h2 className="prime-page-heading text-2xl font-black">Metas recebidas</h2>
          <span className="rounded-full border border-[#d4a017]/40 px-2 py-1 text-xs font-bold text-[#d4a017]">Piloto</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">Acesse as metas atribuídas a você, registre os ciclos e finalize seus relatórios.</p>
      </header>
      <PainelOperador />
    </div>
  );
}

function PainelGestor() {
  const acoes = useAcoesEquipeOperadores();
  const equipe = trpc.operadores.equipe.useQuery(undefined, {
    refetchInterval: query => query.state.data?.metas.some(meta => meta.status !== "finalizada" && !meta.lixeiraEm) ? 5000 : 12000,
    refetchOnWindowFocus: "always",
  });
  const [selecionada, setSelecionada] = useState("");
  const [filtro, setFiltro] = useState<FiltroMetasOperador>("todas");
  const [busca, setBusca] = useState("");
  const [operadorEscolhido, setOperadorFiltro] = useState<string>();
  const cadastroRef = useRef<HTMLElement>(null);
  const envioRef = useRef<HTMLDivElement>(null);
  const [mostrarDesvinculados, setMostrarDesvinculados] = useState(false);
  const relatorioRef = useRef<HTMLDivElement>(null);
  const acompanhamentoRef = useRef<HTMLElement>(null);
  const { confirm, confirmEl } = useConfirm();
  const pessoas = equipe.data?.pessoas ?? [];
  const metas = equipe.data?.metas ?? [];
  const pessoasPorId = new Map(pessoas.map(pessoa => [pessoa.id, pessoa]));
  const metasPorPessoa = new Map<number, Meta[]>();
  for (const meta of metas) {
    const grupo = metasPorPessoa.get(meta.operadorId);
    if (grupo) grupo.push(meta);
    else metasPorPessoa.set(meta.operadorId, [meta]);
  }
  const ativas = pessoas.filter(pessoa => pessoa.ativo);
  const desvinculadas = pessoas.filter(pessoa => !pessoa.ativo);
  const operadorFiltro = operadorEscolhido ?? String(ativas[0]?.id ?? "");
  const pessoaAtual = pessoasPorId.get(Number(operadorFiltro));
  const metasDoFiltro = operadorFiltro ? metasPorPessoa.get(Number(operadorFiltro)) ?? [] : metas;
  const visiveis = filtrarMetasOperador(metasDoFiltro, filtro, busca);
  const metaAtual = metas.find(meta => meta.id === selecionada);
  function selecionarOperador(valor: string) {
    setSelecionada("");
    setOperadorFiltro(valor);
  }
  useEffect(() => {
    if (selecionada) relatorioRef.current?.scrollIntoView?.({ block: "nearest" });
  }, [selecionada]);
  async function cadastrar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const email = String(new FormData(form).get("email")).trim();
    try {
      await acoes.cadastrar.mutateAsync({ email });
      form.reset();
      toast.success("Operador vinculado à equipe.");
    } catch (e) { erro(e); }
  }
  async function alterarLixeira(meta: Meta) {
    const mover = !meta.lixeiraEm;
    if (mover && !(await confirm({
      mensagem: `Mover “${meta.nome}” para a Lixeira? A meta sai da lista do operador e dos totais, mas seus dados ficam salvos.`,
      confirmar: "Mover para a lixeira", perigo: true,
    }))) return;
    try {
      await acoes.alterarLixeira.mutateAsync({ id: meta.id, revisao: meta.revisao, naLixeira: mover });
      setSelecionada(atual => atual === meta.id ? "" : atual);
      toast.success(mover ? "Meta movida para a lixeira." : "Meta restaurada.");
    } catch (e) { erro(e); }
  }

  return <div className="cp-equipe mx-auto w-full max-w-7xl space-y-5">
    <div className="cp-equipe-topo">
      <h2 className="prime-page-heading text-3xl font-black">Operadores</h2>
      <div className="flex flex-wrap gap-2">
        <button type="button" className={botao} onClick={() => cadastroRef.current?.focus()}>Gerenciar equipe</button>
        <button type="button" className={destaque + " gap-1"} onClick={() => envioRef.current?.focus()}>
          <Plus size={16} aria-hidden="true" /> Nova meta
        </button>
      </div>
    </div>
    <div className="cp-equipe-grade">
      <div className="min-w-0">
        <section className="cp-equipe-lista" aria-label="Resultados por operador">
          <h3>Equipe ativa</h3>
          {equipe.data && !ativas.length && <p>Vincule um operador para começar.</p>}
          <div>
            {ativas.map(pessoa => {
              const resumo = resumirMetasOperador(metasPorPessoa.get(pessoa.id) ?? []);
              const nome = pessoa.nome || pessoa.email || "Operador";
              return <button key={pessoa.id} type="button" aria-label={"Ver metas de " + nome}
                aria-pressed={operadorFiltro === String(pessoa.id)}
                onClick={() => {
                  selecionarOperador(String(pessoa.id));
                  setFiltro("todas");
                  setBusca("");
                  acompanhamentoRef.current?.scrollIntoView?.({ block: "nearest" });
                }}>
                <span className="cp-equipe-icone" aria-hidden="true">{Array.from(nome.trim())[0]?.toUpperCase()}</span>
                <span className="min-w-0">
                  <b>{nome}</b>
                  <small>{contarMetas(resumo)} · {resumo.finalizadas === 1 ? "1 finalizada" : resumo.finalizadas + " finalizadas"}</small>
                  <small>Minha parte: {dinheiro(resumo.participacao)}</small>
                </span>
                <ValorResultado valor={resumo.resultado} />
              </button>;
            })}
          </div>
        </section>
        {equipe.data && <ResumoResultados resumo={resumirMetasOperador(metas)} gestor />}
      </div>
      <section className="cp-equipe-metas space-y-3" ref={acompanhamentoRef} aria-label="Acompanhamento">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-xl font-black">{pessoaAtual ? "Metas de " + (pessoaAtual.nome || pessoaAtual.email) : "Metas da equipe"}</h3>
          <select aria-label="Filtrar por operador" className={campo + " sm:w-auto max-w-full"} value={operadorFiltro} onChange={e => selecionarOperador(e.target.value)}>
            <option value="">Todos os operadores</option>
            {ativas.map(pessoa => <option key={pessoa.id} value={pessoa.id}>{pessoa.nome || pessoa.email}</option>)}
            {desvinculadas.length > 0 && <optgroup label="Histórico dos desvinculados">
              {desvinculadas.map(pessoa => <option key={pessoa.id} value={pessoa.id}>{pessoa.nome || pessoa.email}</option>)}
            </optgroup>}
          </select>
        </div>
        {equipe.isPending && <CarregandoPrime texto="Carregando equipe..." />}
        {equipe.isError && <p role="alert">Não foi possível atualizar a equipe. <button className={botao} onClick={() => void equipe.refetch()}>Tentar novamente</button></p>}
        {equipe.data && <FiltrosMetasOperador metas={metasDoFiltro} filtro={filtro} onFiltro={setFiltro} busca={busca} onBusca={setBusca} gestor visiveis={visiveis.length} />}
        {filtro === "lixeira" && <p className="text-sm text-muted-foreground">As metas na lixeira não aparecem para o operador nem entram nos totais. Você pode restaurá-las a qualquer momento.</p>}
        {equipe.data && !visiveis.length && <p className="text-sm text-muted-foreground">
          {filtro === "lixeira" && !metasDoFiltro.some(meta => meta.lixeiraEm) ? "A lixeira está vazia." : "Nenhuma meta neste filtro."}
        </p>}
        <div className="cp-equipe-linhas">
          {visiveis.map(meta => <Cartao key={meta.id} meta={meta} pessoa={operadorFiltro ? null : pessoasPorId.get(meta.operadorId)?.nome}
            acordo={meta.acordo ?? null}
            acao={<div className="flex flex-wrap gap-2">
              <button type="button" className={botao + " grow"} aria-expanded={meta.id === selecionada}
                onClick={() => setSelecionada(meta.id === selecionada ? "" : meta.id)}>
                {meta.lixeiraEm ? "Ver relatório" : "Acompanhar relatório"}
              </button>
              <button type="button" disabled={acoes.alterarLixeira.isPending} onClick={() => void alterarLixeira(meta)}
                aria-label={meta.lixeiraEm ? "Restaurar" : "Mover para a lixeira"} title={meta.lixeiraEm ? "Restaurar" : "Mover para a lixeira"}
                className={botao + " px-3 text-red-400"}>
                {meta.lixeiraEm ? <RotateCcw size={16} aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
              </button>
            </div>} />)}
        </div>
      </section>
    </div>
    {metaAtual && <div ref={relatorioRef}><AcompanharMeta key={metaAtual.id} id={metaAtual.id} naLixeira={Boolean(metaAtual.lixeiraEm)}
      editarAcompanhamento={acoes.editarAcompanhamento} liberarEdicao={acoes.liberarEdicao} onFechar={() => setSelecionada("")} /></div>}
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section tabIndex={-1} ref={cadastroRef} className={painel + " space-y-3"}>
        <h3 className="font-bold">Cadastrar operador</h3>
        <p className="text-sm text-muted-foreground">Use o e-mail de uma conta comum já criada no Painel Admin. O acesso aparece no próximo login ou atualização da página.</p>
        <button className={botao} onClick={() => navigateToTab("admin")}>Abrir Painel Admin</button>
        <form className="grid gap-3" onSubmit={cadastrar}>
          <Campo nome="E-mail do operador"><input className={campo} type="email" autoComplete="off" name="email" required /></Campo>
          <button disabled={acoes.cadastrar.isPending} className={destaque}>Vincular operador</button>
        </form>
        <h4 className="text-sm font-semibold">Equipe ativa <span className="ml-1 rounded-full bg-muted px-2 py-1 tabular-nums">{ativas.length}</span></h4>
        {!ativas.length && <p className="text-sm text-muted-foreground">Nenhum operador ativo. Vincule uma conta para enviar metas.</p>}
        {ativas.map(pessoa => (
          <div key={pessoa.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <div className="min-w-0 break-all text-sm"><b>{pessoa.nome || pessoa.email}</b><p className="text-muted-foreground">{pessoa.email}</p></div>
            <button className={botao} disabled={acoes.desativar.isPending} onClick={async () => {
              if (!(await confirm({ mensagem: "O operador perde acesso às metas. O histórico da equipe será mantido.", confirmar: "Desvincular", perigo: true }))) return;
              try {
                await acoes.desativar.mutateAsync({ operadorId: pessoa.id });
                toast.success("Acesso à equipe desativado.");
              } catch (e) { erro(e); }
            }}>Desvincular</button>
          </div>
        ))}
        {desvinculadas.length > 0 && <div className="space-y-2 border-t border-border pt-2">
          <button type="button" className={botao} aria-expanded={mostrarDesvinculados}
            onClick={() => setMostrarDesvinculados(atual => !atual)}>Desvinculados ({desvinculadas.length})</button>
          {mostrarDesvinculados && desvinculadas.map(pessoa => <div key={pessoa.id} className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-muted/35 p-2 text-sm">
            <span className="break-all">{pessoa.nome || pessoa.email}</span>
            <button type="button" className={botao} disabled={acoes.cadastrar.isPending || !pessoa.email} onClick={async () => {
              if (!pessoa.email) return;
              if (!await confirm({ mensagem: "O operador voltará a ter acesso às metas dele que não estão na lixeira.", confirmar: "Restaurar vínculo" })) return;
              try { await acoes.cadastrar.mutateAsync({ email: pessoa.email }); toast.success("Vínculo restaurado."); }
              catch (e) { erro(e); }
            }}>Vincular novamente</button>
          </div>)}
        </div>}
      </section>
      <div className="min-w-0" ref={envioRef} tabIndex={-1}><EnviarMeta pessoas={ativas} acao={acoes.enviar} /></div>
    </div>
    {confirmEl}
  </div>;
}

function EnviarMeta({ pessoas, acao }: { pessoas: Saidas["equipe"]["pessoas"]; acao: Acoes["enviar"] }) {
  const [operadorId, setOperadorId] = useState("");
  const [tipo, setTipo] = useState<"cpa" | "recarga">("cpa");
  const [rede, setRede] = useState<{ nome: string; dia: string; diasPrazo: number } | null>(null);
  const [prazo, setPrazo] = useState("");
  const catalogo = trpc.plataformas.list.useQuery();
  const destinatario = pessoas.find(pessoa => String(pessoa.id) === operadorId);
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const dados = new FormData(form);
    const entrada = metaOperadorInput.safeParse({
      operadorId: destinatario?.id, nome: dados.get("nome"), plataforma: rede?.nome,
      link: dados.get("link"), prazo: dados.get("prazo"), quantidade: tipo === "cpa" ? Number(dados.get("quantidade")) : null,
      alvo: centavos(Number(dados.get("alvo"))), salario: centavos(Number(dados.get("salario"))),
    });
    if (!entrada.success) { toast.error("Confira a data, os valores e o link antes de enviar."); return; }
    try {
      await acao.mutateAsync(entrada.data);
      form.reset();
      setOperadorId("");
      setTipo("cpa");
      setRede(null);
      setPrazo("");
      toast.success("Meta enviada à conta do operador.");
    } catch (e) { erro(e); }
  }

  return <form className={painel + " space-y-3"} onSubmit={enviar}>
    <h3 className="font-bold">Enviar meta</h3>
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={!pessoas.length || acao.isPending}>
      <Campo nome="Operador"><select className={campo} name="operador" required value={destinatario ? operadorId : ""} onChange={e => setOperadorId(e.target.value)}><option value="">Selecione</option>
        {pessoas.map(p => <option value={p.id} key={p.id}>{p.nome || p.email}</option>)}</select></Campo>
      <Campo nome="Tipo"><select className={campo} value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>
        <option value="cpa">CPA</option><option value="recarga">Recarga</option></select></Campo>
      <Campo nome="Nome da casa"><input className={campo} name="nome" maxLength={150} required /></Campo>
      <div className="grid min-w-0 gap-1.5 text-sm font-semibold">
        <span>Plataforma</span>
        {catalogo.isPending ? <p role="status">Carregando plataformas...</p>
          : catalogo.isError ? <button type="button" className={botao} onClick={() => void catalogo.refetch()}>Tentar carregar plataformas</button>
          : <RedesDropdown plataformas={catalogo.data ?? []} value={rede} onSelect={(dia, diasPrazo, nome) => {
            setRede({ dia, diasPrazo, nome });
            setPrazo(calcularPrazo(dia, diasPrazo));
          }} />}
      </div>
      <Campo nome="Prazo"><input className={campo} name="prazo" type="date" value={prazo} onChange={e => setPrazo(e.target.value)} required /></Campo>
      <Campo nome="Salário combinado (R$)"><input className={campo} name="salario" type="number" min="0" max="1000000" step="0.01" required /></Campo>
      {tipo === "cpa" && <Campo nome="Quantidade de depósitos"><input className={campo} name="quantidade" type="number" min="1" max="100000" required /></Campo>}
      <Campo nome="Montante a atingir (R$)"><input className={campo} name="alvo" type="number" min="0.01" max="1000000" step="0.01" required /></Campo>
      <div className="sm:col-span-2"><Campo nome="Link da conta-filha (opcional)"><input className={campo} name="link" type="url" maxLength={1000} placeholder="https://..." /></Campo></div>
    </fieldset>
    {destinatario && <p className="rounded-xl border border-[#d4a017]/30 p-3 text-sm">Somente <b>{destinatario.nome || destinatario.email}</b> vai receber esta meta.</p>}
    <button disabled={!destinatario || !rede || acao.isPending} className={destaque}>{acao.isPending ? "Enviando..." : "Enviar meta"}</button>
  </form>;
}

function Cartao({ meta, pessoa, acao, acordo }: { meta: MetaRecebida; pessoa?: string | null; acao: ReactNode; acordo?: Meta["acordo"] }) {
  const dias = diasAtePrazo(meta.prazo, diaBrasil());
  const avisoPrazo = meta.lixeiraEm || meta.status === "finalizada" ? "" :
    dias < 0 ? " · Atrasada" : dias === 0 ? " · Vence hoje" : dias <= 2 ? " · Vence em " + dias + (dias === 1 ? " dia" : " dias") : "";
  const detalhes = <>
    <p className="break-words text-sm text-muted-foreground">{meta.plataforma}{pessoa ? " · " + pessoa : ""} · {meta.quantidade == null ? "Recarga" : "CPA"}</p>
    <p className={"text-sm " + (avisoPrazo ? "font-bold text-amber-500" : "")}>Prazo: {dataBR(meta.prazo)}{avisoPrazo}</p>
    <p className="text-sm">Alvo: <b>{dinheiro(meta.alvo)}</b>{meta.quantidade !== null && " · " + meta.quantidade + " depósitos"}</p>
    <p className="text-sm">Depositado: <b>{dinheiro(meta.depositado)}</b>{meta.quantidade !== null && " · " + meta.depositos + " de " + meta.quantidade}</p>
    <p className="text-sm">Resultado: <b className={meta.resultado >= 0 ? "text-green-500" : "text-red-400"}>{dinheiro(meta.resultado)}</b></p>
    <p className="text-sm">Salário combinado: <b>{dinheiro(meta.salario)}</b></p>
    <p className="text-xs text-muted-foreground">{meta.lixeiraEm ? "Na lixeira desde: " + quando(meta.lixeiraEm) : "Última atividade: " + quando(meta.atualizadaEm)}</p>
  </>;
  const edicao = <>
    {!meta.lixeiraEm && meta.pedidoEdicaoEm && <p className="text-sm font-bold text-amber-500">Edição solicitada</p>}
    {!meta.lixeiraEm && meta.status === "andamento" && meta.edicaoLiberadaEm && <p className="text-sm font-bold text-emerald-400">Edição liberada</p>}
  </>;
  if (acordo !== undefined) {
    const participacao = calcularParticipacaoOperador(meta.resultado, acordo);
    const finalizada = meta.status === "finalizada";
    const Icone = finalizada ? Check : meta.status === "andamento" ? Clock3 : CalendarDays;
    return <article>
      <div className="cp-equipe-linha">
        <span className="cp-equipe-icone"><Icone size={16} aria-hidden="true" /></span>
        <div className="min-w-0">
          <h4 className="font-extrabold">{meta.nome}</h4>
          <small>{meta.lixeiraEm ? "Na lixeira · " : ""}{statusTexto[meta.status]}</small>
          {pessoa && <small> · {pessoa}</small>}
          {edicao}
        </div>
        {finalizada ? <ValorResultado valor={meta.resultado} /> :
          <span className="cp-equipe-prazo">Até {dataBR(meta.prazo)}{avisoPrazo}</span>}
      </div>
      <div className="cp-equipe-acoes">
        <details>
          <summary>Detalhes da meta</summary>
          <div className="space-y-1 pb-2">{detalhes}</div>
        </details>
        {acao}
      </div>
      <div className="cp-equipe-parte">
        <span>{finalizada ? "Minha parte" : "Minha parte estimada"}</span>
        {participacao === null ? <b>Sem acordo</b> : <ValorResultado valor={participacao} />}
      </div>
      {acordo && <small>Acordo de {(acordo.percentual / 100).toLocaleString("pt-BR")}% sobre
        {acordo.base === "sobra" ? " a sobra de " + dinheiro(acordo.sobra) : " o resultado positivo"}. Não representa pagamento recebido.</small>}
    </article>;
  }
  return <article className="grid content-start gap-2 rounded-xl border border-border bg-background/50 p-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h4 className="min-w-0 break-words font-bold">{meta.nome}</h4><span className="text-xs font-bold text-[#d4a017]">
        {meta.lixeiraEm ? "Na lixeira · " : ""}{statusTexto[meta.status]}
      </span>
    </div>
    {detalhes}
    {edicao}
    {acao}
  </article>;
}

function ResumoLinhas({ meta }: { meta: Detalhe }) {
  const totais = meta.linhas.reduce((soma, linha) => {
    for (const [campo] of camposPlanilha) soma[campo] += centavos(linha[campo]);
    return soma;
  }, { deposito: 0, redeposito: 0, saque: 0, bau: 0, resultado: 0 });
  return <div className="overflow-x-auto rounded-xl border border-border">
    <table aria-label="Lançamentos confirmados" className="w-full whitespace-nowrap text-right text-sm tabular-nums">
      <thead><tr><th scope="col" className="p-3">#</th>{camposPlanilha.map(([campo, nome]) => <th scope="col" key={campo} className="p-3">{nome}</th>)}</tr></thead>
      <tbody>{meta.linhas.map(linha => <tr key={linha.numero} className="border-t border-border">
        <td className="p-3">{linha.numero}</td>{[linha.deposito, linha.redeposito, linha.saque, linha.bau, linha.resultado].map((valor, i) =>
          <td key={i} className="p-3">{moeda.format(valor)}</td>)}
      </tr>)}</tbody>
      {meta.linhas.length > 0 && <tfoot className="border-t border-border bg-muted/50 font-bold">
        <tr><th scope="row" className="p-3">Totais</th>{camposPlanilha.map(([campo]) =>
          <td key={campo} className={"p-3" + (campo === "bau" ? " text-[#d4a017]" : "")}>{dinheiro(totais[campo])}</td>)}</tr>
      </tfoot>}
    </table>
    {!meta.linhas.length && <p className="p-3 text-center text-sm text-muted-foreground">Nenhum ciclo salvo.</p>}
  </div>;
}

function PreviaPlanilha({ previa }: { previa: RascunhoOperador }) {
  const linhas = [
    ...(previa.edicao ? [{ titulo: "Editando linha " + previa.edicao.numero, linha: previa.edicao }] : []),
    ...(previa.nova ? [{ titulo: "Preenchendo nova linha", linha: previa.nova }] : []),
  ];
  return <section aria-label="Prévia da digitação" className="space-y-2 rounded-xl border border-[#d4a017]/35 bg-[#d4a017]/5 p-3">
    <h4 className="font-bold text-[#d4a017]">Digitando agora · ainda não salvo</h4>
    <p className="text-xs text-muted-foreground">Esta prévia não entra nos totais até o operador confirmar.</p>
    {linhas.map(({ titulo, linha }) => {
      const [calculada] = calcularLinhasOperador([linha]);
      return <div key={titulo} className="min-w-0 rounded-lg border border-border p-2">
        <p className="mb-1 text-sm font-semibold">{titulo}</p>
        <dl className="grid grid-cols-2 gap-2 sm:grid-cols-5">{camposPlanilha.map(([campo, nome]) => <div key={campo} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{nome}</dt>
          <dd className="break-words text-sm font-bold tabular-nums">{moeda.format(calculada[campo])}</dd>
        </div>)}</dl>
      </div>;
    })}
    {previa.receita !== null && <p className="text-sm">Receita em edição: <b>{dinheiro(previa.receita)}</b></p>}
  </section>;
}

function AcompanharMeta({ id, naLixeira, liberarEdicao, editarAcompanhamento, onFechar }: {
  id: string; naLixeira: boolean; liberarEdicao: Acoes["liberarEdicao"]; editarAcompanhamento: Acoes["editarAcompanhamento"]; onFechar: () => void;
}) {
  const detalhe = trpc.operadores.acompanhar.useQuery({ id }, {
    refetchInterval: query => naLixeira ? false : query.state.data?.status === "finalizada" ? 12000 : 2000,
    refetchOnWindowFocus: "always",
  });
  const { confirm, confirmEl } = useConfirm();
  const [editando, setEditando] = useState(false);
  const meta = detalhe.data;
  if (!meta) return <p role={detalhe.isError ? "alert" : "status"}>{detalhe.isError ? "Não foi possível abrir o relatório." : "Carregando relatório..."}</p>;
  const arquivada = naLixeira || Boolean(meta.lixeiraEm);
  const participacao = calcularParticipacaoOperador(meta.resultado, meta.acordo);

  return <section className={painel + " space-y-3"} aria-label="Relatório do operador">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div className="min-w-0">
        <h3 className="text-lg font-bold break-words">{meta.nome}</h3>
        <p className="text-sm">Receita da operação: {dinheiro(meta.receita)} · Resultado do operador: {dinheiro(meta.resultado)}</p>
        <p className="text-xs text-muted-foreground">{arquivada ? "Histórico na lixeira" :
          detalhe.isError ? "Sem atualização. Exibindo a última versão recebida." :
          meta.status === "andamento" ? "Acompanhamento ativo · atualiza a cada 2 segundos com a tela aberta" : statusTexto[meta.status]}
          {detalhe.dataUpdatedAt > 0 && " · Última consulta: " + new Date(detalhe.dataUpdatedAt).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo" })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {!arquivada && !editando && <button type="button" className={botao} onClick={() => setEditando(true)}>
          {meta.status === "finalizada" ? "Editar acordo" : "Editar meta e acordo"}
        </button>}
        {!editando && <button type="button" className={botao} onClick={onFechar}>Fechar acompanhamento</button>}
      </div>
    </div>
    <p className="rounded-xl border border-[#d4a017]/30 p-3 text-sm">
      Minha participação: <b>{participacao === null ? "Sem acordo" : dinheiro(participacao)}</b>
      {meta.acordo && <span className="ml-2 text-muted-foreground">
        {(meta.acordo.percentual / 100).toLocaleString("pt-BR")}% {meta.acordo.base === "sobra"
          ? "sobre a sobra de " + dinheiro(meta.acordo.sobra) : "sobre o resultado positivo"}
      </span>}
    </p>
    {!arquivada && editando && <EditarAcompanhamento meta={meta} acao={editarAcompanhamento} fechar={() => setEditando(false)} />}
    {!arquivada && !detalhe.isError && meta.previa && <PreviaPlanilha previa={meta.previa} />}
    <ResumoLinhas meta={meta} />
    {meta.historicoGestao?.length > 0 && <details className="rounded-xl border border-border p-3 text-sm">
      <summary className="cursor-pointer font-semibold">Histórico de alterações ({meta.historicoGestao.length})</summary>
      <ol className="mt-2 max-h-56 overflow-y-auto">
        {meta.historicoGestao.map(evento => <li key={evento.em + evento.acao} className="border-t border-border py-2">
          <b>{evento.acao}{evento.campos.length ? ": " + evento.campos.join(", ") : ""}</b>
          <p className="break-words text-xs text-muted-foreground">{evento.autor} · {quando(new Date(evento.em))}</p>
        </li>)}
      </ol>
    </details>}
    {arquivada && <p className="text-sm text-muted-foreground">Este relatório está na lixeira. Restaure a meta para retomar o acompanhamento.</p>}
    {!arquivada && meta.pedidoEdicaoEm && <div className="space-y-2 rounded-xl border border-[#d4a017]/35 p-3">
      <p className="font-semibold">Pedido de edição em {quando(meta.pedidoEdicaoEm)}</p>
      {meta.motivoEdicao && <p className="break-words text-sm text-muted-foreground">{meta.motivoEdicao}</p>}
      <button className={destaque} disabled={liberarEdicao.isPending} onClick={async () => {
        if (!await confirm({ mensagem: "O relatório volta para Em andamento. Os valores são mantidos e o operador poderá corrigi-los e finalizar novamente.", confirmar: "Liberar edição" })) return;
        try { await liberarEdicao.mutateAsync({ id }); toast.success("Edição liberada para o operador."); }
        catch (e) { erro(e); }
      }}>Liberar edição</button>
    </div>}
    {confirmEl}
  </section>;
}

function EditarAcompanhamento({ meta, acao, fechar }: { meta: DetalheGestor; acao: Acoes["editarAcompanhamento"]; fechar: () => void }) {
  const [base] = useState(meta);
  const [tipo, setTipo] = useState<"nenhum" | "lucro" | "sobra">(base.acordo?.base ?? "nenhum");
  const [percentual, setPercentual] = useState(String(base.acordo ? base.acordo.percentual / 100 : 30));
  const [sobra, setSobra] = useState(base.acordo?.base === "sobra" ? String(base.acordo.sobra / 100) : "");
  const acordo = tipo === "nenhum" ? null : {
    base: tipo, percentual: centavos(Number(percentual)),
    ...(tipo === "sobra" ? { sobra: sobra === "" ? undefined : centavos(Number(sobra)) } : {}),
  };
  const previsao = editarAcompanhamentoOperadorInput.shape.acordo.safeParse(acordo);
  const valor = previsao.success ? calcularParticipacaoOperador(meta.resultado, previsao.data) : null;
  const conflito = meta.revisao !== base.revisao;
  const editavel = meta.status !== "finalizada";

  return <form className="space-y-3 rounded-xl border border-[#d4a017]/35 bg-background/70 p-3" onSubmit={async e => {
    e.preventDefault();
    const campos = new FormData(e.currentTarget);
    const nome = String(campos.get("nome") ?? "").trim();
    const prazo = String(campos.get("prazo") ?? "");
    const link = String(campos.get("link") ?? "").trim();
    const alterouMeta = editavel && (nome !== base.nome || prazo !== base.prazo || link !== (base.link ?? ""));
    const entrada = editarAcompanhamentoOperadorInput.safeParse({
      id: base.id, revisao: base.revisao, acordo,
      ...(alterouMeta ? { meta: { nome, prazo, link } } : {}),
    });
    if (!entrada.success) { toast.error("Confira o percentual, a sobra, o prazo e o link antes de salvar."); return; }
    try { await acao.mutateAsync(entrada.data); fechar(); toast.success("Acompanhamento atualizado."); }
    catch (e) { erro(e); }
  }}>
    {editavel && <fieldset disabled={acao.isPending || conflito} className="grid gap-3 sm:grid-cols-2">
      <Campo nome="Editar nome da meta"><input className={campo} name="nome" defaultValue={base.nome} maxLength={150} required /></Campo>
      <Campo nome="Editar prazo"><input className={campo} name="prazo" type="date" defaultValue={base.prazo} required /></Campo>
      <div className="sm:col-span-2"><Campo nome="Editar link da conta-filha">
        <input className={campo} name="link" type="url" maxLength={1000} defaultValue={base.link ?? ""} />
      </Campo></div>
    </fieldset>}
    <fieldset disabled={acao.isPending || conflito} className="grid gap-3 sm:grid-cols-2">
      <legend className="mb-2 text-sm font-bold text-[#d4a017]">Acordo do gestor</legend>
      <Campo nome="Base da participação">
        <select className={campo} value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>
          <option value="nenhum">Sem acordo</option>
          <option value="lucro">Sobre o lucro da operação</option>
          <option value="sobra">Sobre a sobra informada</option>
        </select>
      </Campo>
      {tipo !== "nenhum" && <Campo nome="Percentual (%)"><input className={campo} type="number" min="0.01" max="100" step="0.01" value={percentual} required onChange={e => setPercentual(e.target.value)} /></Campo>}
      {tipo === "sobra" && <Campo nome="Valor da sobra (R$)"><input className={campo} type="number" min="0" max="1000000" step="0.01" value={sobra} required onChange={e => setSobra(e.target.value)} /></Campo>}
    </fieldset>
    {valor !== null && <p className="text-sm" aria-live="polite">Participação calculada: <ValorResultado valor={valor} /></p>}
    {conflito && <p role="alert" className="text-sm text-amber-500">A meta foi atualizada em outra sessão. Feche a edição e abra novamente para usar os dados mais recentes.</p>}
    <div className="flex flex-wrap gap-2">
      <button type="button" className={botao} disabled={acao.isPending} onClick={fechar}>Cancelar edição</button>
      <button className={destaque} disabled={!previsao.success || acao.isPending || conflito}>Salvar acompanhamento</button>
    </div>
  </form>;
}

function PainelOperador() {
  const acoes = useAcoesEquipeOperadores();
  const minhas = trpc.operadores.minhasMetas.useQuery(undefined, { refetchInterval: 12000, retry: false });
  const [selecionada, setSelecionada] = useState("");
  const [alteracoesLocais, setAlteracoesLocais] = useState(false);
  const [filtro, setFiltro] = useState<FiltroMetasOperador>("todas");
  const [busca, setBusca] = useState("");
  const { confirm, confirmEl } = useConfirm();
  if (minhas.isPending) return <CarregandoPrime texto="Carregando suas metas..." />;
  if (minhas.isError && (!minhas.data || minhas.error.data?.code === "FORBIDDEN")) {
    return <p role="alert">{minhas.error.message}</p>;
  }
  const data = minhas.data;
  if (!data) return null;
  const visiveis = filtrarMetasOperador(data.metas, filtro, busca);
  const disponivel = data.metas.some(meta => meta.id === selecionada);

  return <>
    {minhas.isError && <p role="status" className="text-sm text-amber-500">Sem atualização das metas no momento. O rascunho continua aberto.</p>}
    {selecionada ? <div className="space-y-3">
      <button className={botao} onClick={async () => {
        if (!alteracoesLocais || await confirm({ mensagem: "Alterações ainda não salvas nesta planilha serão descartadas.", confirmar: "Voltar para as metas" })) setSelecionada("");
      }}>Voltar para as metas</button>
      {!disponivel && <p role="alert" className="text-sm text-amber-500">Esta meta saiu da sua lista. As alterações não podem ser salvas enquanto ela estiver indisponível.</p>}
      <MinhaMeta key={selecionada} id={selecionada} disponivel={disponivel} salvar={acoes.salvar}
        atualizarPrevia={acoes.atualizarPrevia} pedirEdicao={acoes.pedirEdicao} onAlteracao={setAlteracoesLocais} />
    </div> : <>
      <ResumoResultados resumo={resumirMetasOperador(data.metas)} />
      <section className="space-y-3" aria-label="Lista de metas recebidas">
        <FiltrosMetasOperador metas={data.metas} filtro={filtro} onFiltro={setFiltro} busca={busca} onBusca={setBusca} visiveis={visiveis.length} />
        {!visiveis.length && <p className="text-sm text-muted-foreground">{data.metas.length ? "Nenhuma meta neste filtro." : "Você ainda não recebeu nenhuma meta."}</p>}
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {visiveis.map(meta => <Cartao key={meta.id} meta={meta} acao={
            <button className={destaque} disabled={acoes.iniciar.isPending} onClick={async () => {
              try { if (meta.status === "enviada") await acoes.iniciar.mutateAsync({ id: meta.id }); setSelecionada(meta.id); }
              catch (e) { erro(e); }
            }}>{meta.status === "enviada" ? "Iniciar operação" : meta.status === "finalizada" ? "Ver relatório finalizado" : "Abrir planilha"}</button>
          } />)}
        </div>
      </section>
    </>}
    {confirmEl}
  </>;
}

function MinhaMeta({ id, disponivel, salvar, atualizarPrevia, pedirEdicao, onAlteracao }: {
  id: string; disponivel: boolean; salvar: Acoes["salvar"]; atualizarPrevia: Acoes["atualizarPrevia"];
  pedirEdicao: Acoes["pedirEdicao"]; onAlteracao: (v: boolean) => void;
}) {
  const [reset, setReset] = useState(0);
  const detalhe = trpc.operadores.minhaMeta.useQuery({ id }, {
    refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false,
    refetchInterval: query => query.state.data?.pedidoEdicaoEm ? 12000 : false,
  });
  const meta = detalhe.data;
  if (detalhe.isError && (!meta || detalhe.error.data?.code === "FORBIDDEN")) return <p role="alert">{detalhe.error.message}</p>;
  if (!meta) return <CarregandoPrime texto="Carregando planilha..." />;
  if (meta.status === "andamento") return <EditorMeta key={reset} meta={meta} disponivel={disponivel} salvar={salvar} atualizarPrevia={atualizarPrevia}
    onAlteracao={onAlteracao} recarregar={async () => {
    const consulta = await detalhe.refetch();
    if (consulta.isSuccess) setReset(r => r + 1);
    else toast.error("Não foi possível recarregar. O rascunho foi mantido.");
  }} />;
  return <section className={painel + " space-y-3"}>
    <h3 className="text-lg font-bold break-words">{meta.nome} · {statusTexto[meta.status]}</h3>
    <p>Resultado: {dinheiro(meta.resultado)} · Salário combinado: {dinheiro(meta.salario)}</p>
    <ResumoLinhas meta={meta} />
    {disponivel && meta.status === "finalizada" && (meta.pedidoEdicaoEm
      ? <p role="status" className="text-sm text-amber-500">Edição solicitada. A planilha fica bloqueada até a aprovação.</p>
      : <form className="space-y-2" onSubmit={async e => {
        e.preventDefault();
        const motivo = String(new FormData(e.currentTarget).get("motivo") || "").trim() || undefined;
        try { await pedirEdicao.mutateAsync({ id, motivo }); toast.success("Pedido de edição enviado ao administrador."); }
        catch (e) { erro(e); }
      }}>
        <Campo nome="Motivo da edição (opcional)"><input className={campo} name="motivo" maxLength={300} placeholder="Ex.: corrigir o saque do último ciclo" /></Campo>
        <button className={botao} disabled={pedirEdicao.isPending}>Solicitar edição</button>
      </form>)}
  </section>;
}

function EditorMeta({ meta, disponivel, salvar, atualizarPrevia, recarregar, onAlteracao }: {
  meta: Detalhe; disponivel: boolean; salvar: Acoes["salvar"]; atualizarPrevia: Acoes["atualizarPrevia"];
  recarregar: () => void; onAlteracao: (v: boolean) => void;
}) {
  const [base, setBase] = useState(meta);
  const [linhas, setLinhas] = useState<RelatorioRow[]>(meta.linhas);
  const [receita, setReceita] = useState(meta.receita / 100);
  const [rascunho, setRascunho] = useState(false);
  const [previa, setPrevia] = useState<RascunhoOperador | null>(null);
  const [bau, setBau] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [conflito, setConflito] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const gravando = useRef(false);
  const filaPrevia = useRef(Promise.resolve());
  const ultimaPrevia = useRef<{ revisao: number; chave: string } | null>(null);
  const { confirm, confirmEl } = useConfirm();
  const { mutateAsync } = salvar;
  const enviarPrevia = atualizarPrevia.mutateAsync;
  const alterado = centavos(receita) !== base.receita || linhas.length !== base.linhas.length || linhas.some((linha, i) => {
    const salva = base.linhas[i];
    return linha.deposito !== salva.deposito || linha.redeposito !== salva.redeposito || linha.saque !== salva.saque || linha.bau !== salva.bau;
  });
  useEffect(() => {
    onAlteracao(alterado || rascunho);
    if (!alterado && !rascunho) return;
    const avisar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", avisar);
    return () => {
      onAlteracao(false);
      window.removeEventListener("beforeunload", avisar);
    };
  }, [alterado, onAlteracao, rascunho]);
  const gravar = useCallback(async (finalizar: boolean, automatico = false) => {
    if (!disponivel || gravando.current) return;
    gravando.current = true;
    if (finalizar) setConfirmando(true);
    try {
      if (finalizar && !(await confirm({ mensagem: "O relatório será fechado e ficará disponível para conferência. Você confirmou o baú?", confirmar: "Finalizar relatório" }))) return;
      const confirmada = await mutateAsync({ id: base.id, revisao: base.revisao, linhas, receita: centavos(receita), ...(finalizar ? { bauConfirmado: true } : {}) });
      setBase(confirmada);
      setFalhou(false);
      if (!automatico) toast.success(finalizar ? "Relatório finalizado." : "Planilha salva.");
    } catch (e) {
      setFalhou(true);
      if (e instanceof TRPCClientError && e.data?.code === "CONFLICT") setConflito(true);
      erro(e);
    } finally {
      gravando.current = false;
      if (finalizar) setConfirmando(false);
    }
  }, [base.id, base.revisao, confirm, disponivel, linhas, mutateAsync, receita]);
  useEffect(() => {
    if (!disponivel || !alterado || salvar.isPending || falhou || conflito || confirmando) return;
    const timer = setTimeout(() => void gravar(false, true), 900);
    return () => clearTimeout(timer);
  }, [alterado, confirmando, conflito, disponivel, falhou, gravar, salvar.isPending]);
  useEffect(() => {
    if (!disponivel || alterado || salvar.isPending || conflito || confirmando) return;
    const { id, revisao } = base;
    if (!previa && ultimaPrevia.current?.revisao !== revisao) return;
    const chave = JSON.stringify([revisao, previa]);
    let cancelado = false;
    const timer = setTimeout(() => {
      filaPrevia.current = filaPrevia.current.then(async () => {
        if (cancelado || ultimaPrevia.current?.chave === chave) return;
        ultimaPrevia.current = { revisao, chave };
        try {
          await enviarPrevia({ id, revisao, rascunho: previa });
        } catch {
          // A failed preview must never block saving the confirmed cycles.
          ultimaPrevia.current = null;
        }
      });
    }, previa ? 400 : 0);
    return () => { cancelado = true; clearTimeout(timer); };
  }, [alterado, base, confirmando, conflito, disponivel, enviarPrevia, previa, salvar.isPending]);
  return <section className="operacoes-legiveis min-w-0 space-y-3" aria-label="Planilha do operador">
    <div className={painel + " space-y-2"}>
      <h3 className="font-bold break-words">{meta.nome} · {meta.plataforma}</h3>
      <p className="text-sm">Salário combinado: {dinheiro(meta.salario)}. O campo Receita da operação não altera esse salário.</p>
      <p role="status" className="text-sm text-muted-foreground">{salvar.isPending ? "Salvando linhas confirmadas..." : falhou ? "Alterações não salvas." :
        alterado ? "Aguardando salvamento automático..." : rascunho ? "O gestor pode ver a prévia. Confirme a linha para gravar." : "Planilha sincronizada."}</p>
      <button className={destaque} disabled={!disponivel || salvar.isPending || confirmando || !alterado || conflito} onClick={() => void gravar(false)}>Salvar alterações</button>
      {disponivel && conflito && <button className={botao} onClick={async () => {
        if (await confirm({ mensagem: "Recarregar descarta as alterações locais e abre a última versão salva.", confirmar: "Recarregar planilha" })) recarregar();
      }}>Recarregar planilha</button>}
    </div>
    <fieldset className="min-w-0" disabled={!disponivel || confirmando}>
      <RelatorioSpreadsheet casaNome={meta.nome} agente="Operador" prazo={meta.prazo} linkContaFilha={meta.link ?? undefined}
        meta={meta.quantidade ?? 0} media={meta.quantidade ? (meta.alvo / 100) / meta.quantidade : 0}
        metaRecarga={meta.quantidade == null ? meta.alvo / 100 : null} cooperacao={receita} rotuloCooperacao="Receita da operação"
        onCooperacaoChange={setReceita} rows={linhas} onRascunhoPendente={setRascunho} onPreviaOperador={setPrevia}
        onAddRow={linha => setLinhas(atuais => calcularLinhasOperador([...atuais, linha]))}
        onDeleteRow={numero => setLinhas(atuais => calcularLinhasOperador(atuais.filter(linha => linha.numero !== numero)))}
        onUpdateRow={(numero, atual) => setLinhas(atuais => calcularLinhasOperador(atuais.map(linha => linha.numero === numero ? atual : linha)))}
        onRestoreRows={setLinhas} />
    </fieldset>
    <div className={painel + " flex flex-wrap items-center gap-3"}>
      <label className="flex min-h-11 items-center gap-2 text-sm font-bold"><input type="checkbox" disabled={!disponivel} checked={bau} onChange={e => setBau(e.target.checked)} /> Confirmei o baú</label>
      <button className={destaque} disabled={!disponivel || !bau || rascunho || salvar.isPending || conflito} onClick={() => void gravar(true)}>Finalizar relatório</button>
    </div>
    {confirmEl}
  </section>;
}
