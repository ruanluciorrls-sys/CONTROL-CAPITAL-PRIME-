import { useCallback, useEffect, useRef, useState } from "react";
import type { FormEvent, ReactNode } from "react";
import type { inferRouterOutputs } from "@trpc/server";
import { TRPCClientError } from "@trpc/client";
import type { AppRouter } from "../../../server/routers";
import { ClipboardCheck, KeyRound, Users } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";
import { useAcoesEquipeOperadores } from "@/contexts/AppContext";
import { useConfirm } from "@/hooks/useConfirm";
import { navigateToTab } from "@/lib/navigate";
import RelatorioSpreadsheet from "@/components/RelatorioSpreadsheet";
import type { RelatorioRow } from "@/lib/types";
import { calcularLinhasOperador, centavos, metaOperadorInput, pixOperadorInput } from "@shared/operadores";

type Saidas = inferRouterOutputs<AppRouter>["operadores"];
type Meta = Saidas["equipe"]["metas"][number];
type Detalhe = Saidas["minhaMeta"];
type Acoes = ReturnType<typeof useAcoesEquipeOperadores>;
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const dinheiro = (cent: number) => moeda.format(cent / 100);
const dataBR = (data: string) => data.split("-").reverse().join("/");
const diaBrasil = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "America/Sao_Paulo" }).format();
const statusTexto = { enviada: "Não iniciada", andamento: "Em andamento", finalizada: "Finalizada" };
const quando = (data: Date) => new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
}).format(data);
const painel = "rounded-2xl border border-border bg-card p-4 sm:p-5 min-w-0";
const campo = "min-h-11 w-full rounded-xl border border-border bg-background px-3 py-2 text-base";
const botao = "inline-flex min-h-11 items-center justify-center rounded-xl border border-border px-4 py-2 text-sm font-bold hover:bg-muted disabled:cursor-not-allowed disabled:opacity-50";
const destaque = botao + " border-[#d4a017] bg-[#d4a017] text-[#050b18] hover:bg-[#eab632]";

function Campo({ nome, children }: { nome: string; children: ReactNode }) {
  return <label className="grid min-w-0 gap-1.5 text-sm font-semibold">{nome}{children}</label>;
}

function erro(e: unknown) {
  toast.error(e instanceof Error ? e.message : "Não foi possível concluir. Tente novamente.");
}

export default function Operadores({ gestor }: { gestor: boolean }) {
  return (
    <div className="mx-auto w-full max-w-7xl space-y-5">
      <header className={painel + " border-[#d4a017]/30"}>
        <div className="flex items-center gap-3">
          {gestor ? <Users className="text-[#d4a017]" /> : <ClipboardCheck className="text-[#d4a017]" />}
          <h2 className="text-2xl font-black">{gestor ? "Operadores" : "Metas recebidas"}</h2>
          <span className="rounded-full border border-[#d4a017]/40 px-2 py-1 text-xs font-bold text-[#d4a017]">Piloto</span>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {gestor ? "Atribua metas, acompanhe os resultados salvos e confira solicitações de pagamento." : "Acesse as metas atribuídas a você, registre os ciclos e solicite o pagamento combinado."}
        </p>
      </header>
      {gestor ? <PainelGestor /> : <PainelOperador />}
    </div>
  );
}

function PainelGestor() {
  const acoes = useAcoesEquipeOperadores();
  const equipe = trpc.operadores.equipe.useQuery(undefined, { refetchInterval: 12000 });
  const [selecionada, setSelecionada] = useState("");
  const [filtro, setFiltro] = useState<"todas" | "andamento" | "finalizada" | "pagamento">("todas");
  const relatorioRef = useRef<HTMLDivElement>(null);
  const { confirm, confirmEl } = useConfirm();
  const pessoas = equipe.data?.pessoas ?? [];
  const metas = equipe.data?.metas ?? [];
  const visiveis = metas.filter(meta => filtro === "todas" || (filtro === "pagamento" ? meta.solicitadaEm && !meta.pagaEm : meta.status === filtro));
  const ativas = pessoas.filter(pessoa => pessoa.ativo);
  const metaAtual = metas.find(meta => meta.id === selecionada);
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

  return <>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className={painel + " space-y-3"}>
        <h3 className="font-bold">Cadastrar operador</h3>
        <p className="text-sm text-muted-foreground">Use o e-mail de uma conta comum já criada no Painel Admin. O acesso aparece no próximo login ou atualização da página.</p>
        <button className={botao} onClick={() => navigateToTab("admin")}>Abrir Painel Admin</button>
        <form className="grid gap-3" onSubmit={cadastrar}>
          <Campo nome="E-mail do operador"><input className={campo} type="email" autoComplete="off" name="email" required /></Campo>
          <button disabled={acoes.cadastrar.isPending} className={destaque}>Vincular operador</button>
        </form>
        {pessoas.map(pessoa => (
          <div key={pessoa.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2">
            <div className="min-w-0 break-all text-sm"><b>{pessoa.nome || pessoa.email}</b><p className="text-muted-foreground">{pessoa.email} · {pessoa.ativo ? "Ativo" : "Desativado"}</p></div>
            {pessoa.ativo && <button className={botao} disabled={acoes.desativar.isPending} onClick={async () => {
              if (!(await confirm({ mensagem: "O operador perde acesso às metas e precisa cadastrar a chave novamente se for reativado. Seu histórico e os pedidos pendentes serão mantidos.", confirmar: "Desativar", perigo: true }))) return;
              try {
                await acoes.desativar.mutateAsync({ operadorId: pessoa.id });
                toast.success("Acesso à equipe desativado.");
              } catch (e) { erro(e); }
            }}>Desativar</button>}
          </div>
        ))}
      </section>
      <EnviarMeta pessoas={ativas} acao={acoes.enviar} />
    </div>
    <section className={painel + " space-y-3"}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div><h3 className="font-bold">Acompanhamento</h3><p className="text-xs text-muted-foreground">Atualiza a cada 12 segundos com a tela aberta.</p></div>
        <select aria-label="Filtrar metas" className={campo + " sm:w-auto"} value={filtro} onChange={e => setFiltro(e.target.value as typeof filtro)}>
          <option value="todas">Todas as metas</option><option value="andamento">Em andamento</option>
          <option value="finalizada">Finalizadas</option><option value="pagamento">Pagamentos pendentes</option>
        </select>
      </div>
      {equipe.isPending && <p role="status">Carregando equipe...</p>}
      {equipe.isError && <p role="alert">Não foi possível atualizar a equipe. <button className={botao} onClick={() => void equipe.refetch()}>Tentar novamente</button></p>}
      {equipe.isSuccess && !visiveis.length && <p className="text-sm text-muted-foreground">Nenhuma meta neste filtro.</p>}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {visiveis.map(meta => <Cartao key={meta.id} meta={meta} pessoa={pessoas.find(p => p.id === meta.operadorId)?.nome}
          acao={<button className={botao} aria-expanded={meta.id === selecionada}
            onClick={() => setSelecionada(meta.id === selecionada ? "" : meta.id)}>Acompanhar relatório</button>} />)}
      </div>
    </section>
    {metaAtual && <div ref={relatorioRef}><AcompanharMeta key={metaAtual.id} id={metaAtual.id} /></div>}
    {confirmEl}
  </>;
}

function EnviarMeta({ pessoas, acao }: { pessoas: Saidas["equipe"]["pessoas"]; acao: Acoes["enviar"] }) {
  const [tipo, setTipo] = useState<"cpa" | "recarga">("cpa");
  async function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const dados = new FormData(form);
    const entrada = metaOperadorInput.safeParse({
      operadorId: Number(dados.get("operador")), nome: dados.get("nome"), plataforma: dados.get("plataforma"),
      link: dados.get("link"), prazo: dados.get("prazo"), quantidade: tipo === "cpa" ? Number(dados.get("quantidade")) : null,
      alvo: centavos(Number(dados.get("alvo"))), salario: centavos(Number(dados.get("salario"))),
    });
    if (!entrada.success) { toast.error("Confira a data, os valores e o link antes de enviar."); return; }
    try {
      await acao.mutateAsync(entrada.data);
      form.reset();
      setTipo("cpa");
      toast.success("Meta enviada à conta do operador.");
    } catch (e) { erro(e); }
  }

  return <form className={painel + " space-y-3"} onSubmit={enviar}>
    <h3 className="font-bold">Enviar meta</h3>
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-2" disabled={!pessoas.length || acao.isPending}>
      <Campo nome="Operador"><select className={campo} name="operador" required defaultValue=""><option value="">Selecione</option>
        {pessoas.map(p => <option value={p.id} key={p.id}>{p.nome || p.email}</option>)}</select></Campo>
      <Campo nome="Tipo"><select className={campo} value={tipo} onChange={e => setTipo(e.target.value as typeof tipo)}>
        <option value="cpa">CPA</option><option value="recarga">Recarga</option></select></Campo>
      <Campo nome="Nome da casa"><input className={campo} name="nome" maxLength={150} required /></Campo>
      <Campo nome="Plataforma"><input className={campo} name="plataforma" maxLength={100} required /></Campo>
      <Campo nome="Prazo"><input className={campo} name="prazo" type="date" required /></Campo>
      <Campo nome="Salário combinado (R$)"><input className={campo} name="salario" type="number" min="0" max="1000000" step="0.01" required /></Campo>
      {tipo === "cpa" && <Campo nome="Quantidade de depósitos"><input className={campo} name="quantidade" type="number" min="1" max="100000" required /></Campo>}
      <Campo nome="Montante a atingir (R$)"><input className={campo} name="alvo" type="number" min="0.01" max="1000000" step="0.01" required /></Campo>
      <div className="sm:col-span-2"><Campo nome="Link da conta-filha (opcional)"><input className={campo} name="link" type="url" maxLength={1000} placeholder="https://..." /></Campo></div>
    </fieldset>
    <button disabled={!pessoas.length || acao.isPending} className={destaque}>{acao.isPending ? "Enviando..." : "Enviar meta"}</button>
  </form>;
}

function Cartao({ meta, pessoa, acao }: { meta: Meta; pessoa?: string | null; acao: ReactNode }) {
  const dias = (Date.parse(meta.prazo) - Date.parse(diaBrasil())) / 86400000;
  const avisoPrazo = meta.status === "finalizada" ? "" :
    dias < 0 ? " · Atrasada" : dias === 0 ? " · Vence hoje" : dias <= 2 ? " · Vence em " + dias + (dias === 1 ? " dia" : " dias") : "";
  return <article className="grid content-start gap-2 rounded-xl border border-border bg-background/50 p-3">
    <div className="flex flex-wrap items-baseline justify-between gap-2">
      <h4 className="min-w-0 break-words font-bold">{meta.nome}</h4><span className="text-xs font-bold text-[#d4a017]">{statusTexto[meta.status]}</span>
    </div>
    <p className="break-words text-sm text-muted-foreground">{meta.plataforma}{pessoa ? " · " + pessoa : ""} · {meta.quantidade == null ? "Recarga" : "CPA"}</p>
    <p className={"text-sm " + (avisoPrazo ? "font-bold text-amber-500" : "")}>Prazo: {dataBR(meta.prazo)}{avisoPrazo}</p>
    <p className="text-sm">Alvo: <b>{dinheiro(meta.alvo)}</b>{meta.quantidade !== null && " · " + meta.quantidade + " depósitos"}</p>
    <p className="text-sm">Depositado: <b>{dinheiro(meta.depositado)}</b>{meta.quantidade !== null && " · " + meta.depositos + " de " + meta.quantidade}</p>
    <p className="text-sm">Resultado: <b className={meta.resultado >= 0 ? "text-green-500" : "text-red-400"}>{dinheiro(meta.resultado)}</b></p>
    <p className="text-sm">Salário: <b>{dinheiro(meta.salario)}</b>{meta.pagaEm ? " · Pago" : meta.solicitadaEm ? " · Solicitado" : ""}</p>
    <p className="text-xs text-muted-foreground">Última atividade: {quando(meta.atualizadaEm)}</p>
    {acao}
  </article>;
}

function ResumoLinhas({ meta }: { meta: Detalhe }) {
  return <div className="overflow-x-auto rounded-xl border border-border">
    <table className="w-full whitespace-nowrap text-right text-sm tabular-nums">
      <thead><tr>{["#", "Depósito", "Redepósito", "Saque", "Baú", "Resultado"].map(nome => <th key={nome} className="p-3">{nome}</th>)}</tr></thead>
      <tbody>{meta.linhas.map(linha => <tr key={linha.numero} className="border-t border-border">
        <td className="p-3">{linha.numero}</td>{[linha.deposito, linha.redeposito, linha.saque, linha.bau, linha.resultado].map((valor, i) =>
          <td key={i} className="p-3">{moeda.format(valor)}</td>)}
      </tr>)}</tbody>
    </table>
    {!meta.linhas.length && <p className="p-3 text-center text-sm text-muted-foreground">Nenhum ciclo salvo.</p>}
  </div>;
}

function AcompanharMeta({ id }: { id: string }) {
  const { verPix, pagar } = useAcoesEquipeOperadores();
  const { confirm, confirmEl } = useConfirm();
  const detalhe = trpc.operadores.acompanhar.useQuery({ id }, { refetchInterval: 12000 });
  const meta = detalhe.data;
  if (!meta) return <p role={detalhe.isError ? "alert" : "status"}>{detalhe.isError ? "Não foi possível abrir o relatório." : "Carregando relatório..."}</p>;

  return <section className={painel + " space-y-3"} aria-label="Relatório do operador">
    <h3 className="text-lg font-bold break-words">{meta.nome}</h3>
    <p className="text-sm">Receita da operação: {dinheiro(meta.receita)} · Resultado salvo: {dinheiro(meta.resultado)}</p>
    <ResumoLinhas meta={meta} />
    {meta.pagaEm && <p className="text-sm">Pagamento registrado em {quando(meta.pagaEm)}.</p>}
    {meta.solicitadaEm && !meta.pagaEm && <div className="space-y-3 rounded-xl border border-[#d4a017]/35 p-3">
      <h4 className="font-bold">Pagamento solicitado · {dinheiro(meta.salario)}</h4>
      <p className="text-sm text-muted-foreground">Confira o titular no seu banco. Só marque como pago depois da transferência fora do painel.</p>
      {verPix.data ? <div className="flex flex-wrap items-center gap-2">
        <code className="break-all rounded bg-muted px-2 py-1">{verPix.data.pix}</code>
        <button className={botao} onClick={async () => {
          try { await navigator.clipboard.writeText(verPix.data.pix); toast.success("Chave copiada."); }
          catch { toast.error("Não foi possível copiar. Selecione a chave e copie manualmente."); }
        }}>Copiar chave</button>
        <button className={botao} onClick={() => verPix.reset()}>Ocultar chave</button>
      </div> : <button className={botao} disabled={verPix.isPending} onClick={() => verPix.mutate({ id }, { onError: erro })}>Ver chave Pix</button>}
      <button className={destaque} disabled={pagar.isPending} onClick={async () => {
        if (!(await confirm({ mensagem: "Você já pagou " + dinheiro(meta.salario) + " fora do painel? Esta ação só registra o pagamento, não envia Pix.", confirmar: "Registrar como pago" }))) return;
        try { await pagar.mutateAsync({ id }); verPix.reset(); await detalhe.refetch(); toast.success("Pagamento registrado."); }
        catch (e) { erro(e); }
      }}>Marcar como pago</button>
    </div>}
    {confirmEl}
  </section>;
}

function PainelOperador() {
  const acoes = useAcoesEquipeOperadores();
  const minhas = trpc.operadores.minhasMetas.useQuery(undefined, { refetchInterval: 12000, retry: false });
  const [selecionada, setSelecionada] = useState("");
  const [alteracoesLocais, setAlteracoesLocais] = useState(false);
  const { confirm, confirmEl } = useConfirm();
  if (minhas.isPending) return <p role="status">Carregando suas metas...</p>;
  if (minhas.isError && (!minhas.data || minhas.error.data?.code === "FORBIDDEN")) {
    return <p role="alert">{minhas.error.message}</p>;
  }
  const data = minhas.data;
  if (!data) return null;

  async function salvarPix(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = e.currentTarget;
    const entrada = pixOperadorInput.safeParse(new FormData(form).get("pix"));
    if (!entrada.success) { toast.error(entrada.error.issues[0].message); return; }
    try {
      await acoes.salvarPix.mutateAsync({ pix: entrada.data });
      form.reset();
      toast.success("Chave Pix cadastrada.");
    } catch (e) { erro(e); }
    finally { acoes.salvarPix.reset(); }
  }

  return <>
    {minhas.isError && <p role="status" className="text-sm text-amber-500">Sem atualização das metas no momento. O rascunho continua aberto.</p>}
    <form className={painel + " space-y-2"} onSubmit={salvarPix}>
      <h3 className="flex items-center gap-2 font-bold"><KeyRound size={18} className="text-[#d4a017]" /> Minha chave Pix</h3>
      <p className="text-sm text-muted-foreground">
        {data.temPix ? "Você já tem uma chave cadastrada. Salvar outra chave só afeta pedidos novos." : "Cadastre uma chave da sua titularidade para poder solicitar o pagamento."}
      </p>
      <div className="grid items-end gap-2 sm:grid-cols-[1fr_auto]">
        <Campo nome={data.temPix ? "Nova chave Pix" : "Chave Pix"}><input type="password" className={campo} autoComplete="off" name="pix" maxLength={320} required /></Campo>
        <button className={destaque} disabled={acoes.salvarPix.isPending}>Salvar chave</button>
      </div>
    </form>
    {selecionada ? <div className="space-y-3">
      <button className={botao} onClick={async () => {
        if (!alteracoesLocais || await confirm({ mensagem: "Alterações ainda não salvas nesta planilha serão descartadas.", confirmar: "Voltar para as metas" })) setSelecionada("");
      }}>Voltar para as metas</button>
      <MinhaMeta key={selecionada} id={selecionada} temPix={data.temPix} acoes={acoes} onAlteracao={setAlteracoesLocais} />
    </div> : <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {!data.metas.length && <p className="text-sm text-muted-foreground">Você ainda não recebeu nenhuma meta.</p>}
      {data.metas.map(meta => <Cartao key={meta.id} meta={meta} acao={
        <button className={destaque} disabled={acoes.iniciar.isPending} onClick={async () => {
          try { if (meta.status === "enviada") await acoes.iniciar.mutateAsync({ id: meta.id }); setSelecionada(meta.id); }
          catch (e) { erro(e); }
        }}>{meta.status === "enviada" ? "Iniciar operação CPA" : meta.status === "finalizada" ? "Ver relatório e pagamento" : "Abrir planilha"}</button>
      } />)}
    </section>}
    {confirmEl}
  </>;
}

function MinhaMeta({ id, temPix, acoes, onAlteracao }: { id: string; temPix: boolean; acoes: Acoes; onAlteracao: (v: boolean) => void }) {
  const [reset, setReset] = useState(0);
  const detalhe = trpc.operadores.minhaMeta.useQuery({ id }, {
    refetchOnWindowFocus: false, refetchOnReconnect: false, retry: false,
    refetchInterval: query => query.state.data?.status === "finalizada" && !query.state.data.pagaEm ? 12000 : false,
  });
  const { confirm, confirmEl } = useConfirm();
  const meta = detalhe.data;
  if (detalhe.isError && (!meta || detalhe.error.data?.code === "FORBIDDEN")) return <p role="alert">{detalhe.error.message}</p>;
  if (!meta) return <p role="status">Carregando planilha...</p>;
  if (meta.status === "andamento") return <EditorMeta key={reset} meta={meta} salvar={acoes.salvar} onAlteracao={onAlteracao} recarregar={async () => {
    const consulta = await detalhe.refetch();
    if (consulta.isSuccess) setReset(r => r + 1);
    else toast.error("Não foi possível recarregar. O rascunho foi mantido.");
  }} />;
  return <section className={painel + " space-y-3"}>
    <h3 className="text-lg font-bold break-words">{meta.nome} · {statusTexto[meta.status]}</h3>
    <p>Resultado: {dinheiro(meta.resultado)} · Salário combinado: {dinheiro(meta.salario)}</p>
    <ResumoLinhas meta={meta} />
    {meta.pagaEm ? <p>Pagamento registrado em {quando(meta.pagaEm)}.</p>
      : meta.solicitadaEm ? <p role="status">Pagamento solicitado. Aguarde a conferência do administrador.</p>
      : meta.status === "finalizada" && meta.salario > 0 && <>
        {!temPix && <p className="text-sm text-muted-foreground">Cadastre sua chave Pix acima para poder solicitar.</p>}
        <button className={destaque} disabled={!temPix || acoes.solicitar.isPending} onClick={async () => {
          if (!(await confirm({ mensagem: "Solicitar " + dinheiro(meta.salario) + " com a chave Pix cadastrada?", confirmar: "Solicitar pagamento" }))) return;
          try { await acoes.solicitar.mutateAsync({ id }); toast.success("Solicitação enviada ao administrador."); }
          catch (e) { erro(e); }
        }}>Solicitar pagamento</button>
      </>}
    {confirmEl}
  </section>;
}

function EditorMeta({ meta, salvar, recarregar, onAlteracao }: {
  meta: Detalhe; salvar: Acoes["salvar"]; recarregar: () => void; onAlteracao: (v: boolean) => void;
}) {
  const [base, setBase] = useState(meta);
  const [linhas, setLinhas] = useState<RelatorioRow[]>(meta.linhas);
  const [receita, setReceita] = useState(meta.receita / 100);
  const [rascunho, setRascunho] = useState(false);
  const [bau, setBau] = useState(false);
  const [confirmando, setConfirmando] = useState(false);
  const [conflito, setConflito] = useState(false);
  const [falhou, setFalhou] = useState(false);
  const gravando = useRef(false);
  const { confirm, confirmEl } = useConfirm();
  const { mutateAsync } = salvar;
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
    if (gravando.current) return;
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
  }, [base.id, base.revisao, confirm, linhas, mutateAsync, receita]);
  useEffect(() => {
    if (!alterado || rascunho || salvar.isPending || falhou || conflito || confirmando) return;
    const timer = setTimeout(() => void gravar(false, true), 900);
    return () => clearTimeout(timer);
  }, [alterado, confirmando, conflito, falhou, gravar, rascunho, salvar.isPending]);
  return <section className="operacoes-legiveis min-w-0 space-y-3" aria-label="Planilha do operador">
    <div className={painel + " space-y-2"}>
      <h3 className="font-bold break-words">{meta.nome} · {meta.plataforma}</h3>
      <p className="text-sm">Salário combinado: {dinheiro(meta.salario)}. O campo Receita da operação não altera esse salário.</p>
      <p role="status" className="text-sm text-muted-foreground">{salvar.isPending ? "Salvando..." : falhou ? "Alterações não salvas." :
        rascunho ? "Confirme a linha para sincronizar." : alterado ? "Aguardando salvamento automático..." : "Planilha sincronizada."}</p>
      <button className={destaque} disabled={salvar.isPending || rascunho || !alterado || conflito} onClick={() => void gravar(false)}>Salvar alterações</button>
      {conflito && <button className={botao} onClick={async () => {
        if (await confirm({ mensagem: "Recarregar descarta as alterações locais e abre a última versão salva.", confirmar: "Recarregar planilha" })) recarregar();
      }}>Recarregar planilha</button>}
    </div>
    <fieldset className="min-w-0" disabled={salvar.isPending}>
      <RelatorioSpreadsheet casaNome={meta.nome} agente="Operador" prazo={meta.prazo} linkContaFilha={meta.link ?? undefined}
        meta={meta.quantidade ?? 0} media={meta.quantidade ? (meta.alvo / 100) / meta.quantidade : 0}
        metaRecarga={meta.quantidade == null ? meta.alvo / 100 : null} cooperacao={receita} rotuloCooperacao="Receita da operação"
        onCooperacaoChange={setReceita} rows={linhas} onRascunhoPendente={setRascunho}
        onAddRow={linha => setLinhas(atuais => calcularLinhasOperador([...atuais, linha]))}
        onDeleteRow={numero => setLinhas(atuais => calcularLinhasOperador(atuais.filter(linha => linha.numero !== numero)))}
        onUpdateRow={(numero, atual) => setLinhas(atuais => calcularLinhasOperador(atuais.map(linha => linha.numero === numero ? atual : linha)))}
        onRestoreRows={setLinhas} />
    </fieldset>
    <div className={painel + " flex flex-wrap items-center gap-3"}>
      <label className="flex min-h-11 items-center gap-2 text-sm font-bold"><input type="checkbox" checked={bau} onChange={e => setBau(e.target.checked)} /> Confirmei o baú</label>
      <button className={destaque} disabled={!bau || rascunho || salvar.isPending || conflito} onClick={() => void gravar(true)}>Finalizar relatório</button>
    </div>
    {confirmEl}
  </section>;
}
