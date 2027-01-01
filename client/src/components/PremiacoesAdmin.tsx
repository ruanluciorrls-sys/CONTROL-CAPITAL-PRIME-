import { useState, type FormEvent } from "react";
import { Trophy } from "lucide-react";
import { toast } from "sonner";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { nomeDaPlaca, placaDoNivel, taxaPlacaInput, type SituacaoPlaca } from "@shared/premiacoes";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const reais = (centavos: number) => moeda.format(centavos / 100);
const data = new Intl.DateTimeFormat("pt-BR", { timeZone: "America/Sao_Paulo" });
const botao = "inline-flex min-h-11 shrink-0 items-center justify-center whitespace-nowrap rounded-xl border border-white/15 px-4 font-semibold text-white hover:bg-white/10 disabled:opacity-50";
const campo = "min-h-11 min-w-0 w-full rounded-xl border border-white/15 bg-black px-3 text-base text-white";
const situacoes: Record<SituacaoPlaca, string> = {
  analise: "Para analisar", aguardando_pagamento: "Aguardando pagamento", producao: "Em produção", enviada: "Enviada", recusada: "Recusada",
};
type Painel = inferRouterOutputs<AppRouter>["premiacoes"]["admin"];
const nomeNivel = (nivel: number) => nomeDaPlaca(placaDoNivel(nivel)!);
const mensagem = (e: { message: string; data?: { code?: string } | null }) =>
  e.data?.code && e.data.code !== "INTERNAL_SERVER_ERROR" ? e.message : "Não foi possível salvar. Tente novamente.";

export default function PremiacoesAdmin() {
  const [aberto, abrir] = useState(false);
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-black/90 text-sm text-white [overflow-wrap:anywhere]">
      <button type="button" aria-expanded={aberto} onClick={() => abrir(!aberto)} className="flex w-full items-center gap-3 p-4 text-left">
        <Trophy aria-hidden className="shrink-0 text-red-400" size={20} />
        <span className="grow font-bold">Premiações · Pedidos de placas</span>
        <span className="text-xs text-white/70">{aberto ? "Fechar" : "Abrir"}</span>
      </button>
      {aberto && <Conteudo />}
    </section>
  );
}

function Conteudo() {
  const consulta = trpc.premiacoes.admin.useQuery(undefined, { staleTime: 15_000, refetchInterval: 60_000, gcTime: 0, retry: false });
  const dados = consulta.data;
  if (!dados) return <div className="border-t border-white/10 p-4" role="status">
    {consulta.isError ? <><p>Não foi possível carregar os pedidos.</p><button className={botao + " mt-3"} onClick={() => consulta.refetch()}>Tentar novamente</button></> : "Carregando…"}
  </div>;
  return (
    <div className="space-y-6 border-t border-white/10 p-4">
      <div>
        <h3 className="text-base font-bold">Pedidos</h3>
        {!dados.pedidos.length ? <p className="mt-2 text-white/70">Nenhum pedido ainda.</p>
          : <ul className="mt-3 space-y-3">{dados.pedidos.map(p => <Pedido key={p.id} p={p} />)}</ul>}
      </div>
      <div>
        <h3 className="text-base font-bold">Taxa de cada placa</h3>
        <p className="mt-1 text-white/70">Crie na Cakto um produto separado da assinatura e cole aqui o link de pagamento. Sem taxa, a placa aparece como “abre em breve”. Mudanças valem só para pedidos novos.</p>
        <ul className="mt-3 space-y-3">{dados.taxas.map(t => <Taxa key={t.nivel + "-" + t.taxaCentavos + "-" + t.link} t={t} />)}</ul>
      </div>
    </div>
  );
}

function Taxa({ t }: { t: Painel["taxas"][number] }) {
  const utils = trpc.useUtils();
  const salvar = trpc.premiacoes.taxa.useMutation({
    async onSuccess() { toast.success("Taxa salva."); await utils.premiacoes.admin.invalidate(); },
    onError: e => { toast.error(mensagem(e)); },
  });
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    const valor = String(form.get("taxa") ?? "").trim(), link = String(form.get("link") ?? "").trim();
    const numero = Number(valor.replace(/\./g, "").replace(",", "."));
    const dados = taxaPlacaInput.safeParse({ nivel: t.nivel, taxaCentavos: valor ? Math.round(numero * 100) : null, link: link || null });
    if (!dados.success) {
      const i = dados.error.issues[0];
      toast.error(i.path[0] === "taxaCentavos" ? "Informe a taxa em reais, entre R$ 1 e R$ 10.000." : i.message);
      return;
    }
    salvar.mutate(dados.data);
  }
  const nome = nomeNivel(t.nivel);
  return (
    <li><form onSubmit={enviar} className="grid items-end gap-2 sm:grid-cols-[7rem_8rem_1fr_auto]">
      <strong className="self-center">{nome}</strong>
      <label className="text-xs">Taxa (R$)
        <input name="taxa" aria-label={"Taxa da placa de " + nome} inputMode="decimal" placeholder="0,00" className={campo}
          defaultValue={t.taxaCentavos === null ? "" : (t.taxaCentavos / 100).toFixed(2).replace(".", ",")} />
      </label>
      <label className="text-xs">Link de pagamento
        <input name="link" aria-label={"Link de pagamento da placa de " + nome} type="text" inputMode="url" placeholder="https://pay.cakto.com.br/…" className={campo} defaultValue={t.link ?? ""} />
      </label>
      <button className={botao} disabled={salvar.isPending}>Salvar</button>
    </form></li>
  );
}

function Pedido({ p }: { p: Painel["pedidos"][number] }) {
  const utils = trpc.useUtils();
  const [texto, escrever] = useState("");
  const gerir = trpc.premiacoes.gerir.useMutation({
    onSuccess() { escrever(""); toast.success("Pedido atualizado."); },
    onError: e => { toast.error(mensagem(e)); },
    onSettled: () => utils.premiacoes.admin.invalidate(),
  });
  const nome = nomeNivel(p.nivel), e = p.entrega;
  const podeRecusar = p.situacao === "analise" || p.situacao === "aguardando_pagamento";
  const podeEnviar = p.situacao === "producao" || p.situacao === "enviada";
  function recusar() {
    if (texto.trim().length < 3) return void toast.error("Escreva o motivo da recusa.");
    if (p.situacao === "aguardando_pagamento" && !window.confirm("Confira na Cakto se a pessoa já pagou. Recusar não devolve o dinheiro. Recusar mesmo assim?")) return;
    gerir.mutate({ id: p.id, acao: "recusar", motivo: texto });
  }
  return (
    <li className="rounded-xl border border-white/15 p-4">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <strong className="text-base">{nome} · {p.nome}</strong>
        <span className="rounded-full border border-white/20 px-3 py-1 text-xs font-semibold">{situacoes[p.situacao]}</span>
      </div>
      <p className="text-white/70">{p.email} · Pedido em {data.format(new Date(p.criadoEm))}{p.taxaCentavos != null && " · Taxa " + reais(p.taxaCentavos)}</p>
      <dl className="mt-3 grid gap-2 sm:grid-cols-2">
        <div><dt className="text-xs text-white/65">Nome na placa</dt><dd className="font-semibold">{p.nomePlaca}</dd></div>
        <div><dt className="text-xs text-white/65">Faturamento no pedido</dt><dd className="font-semibold">{reais(p.totalCentavos)}</dd>
          <dd className="text-xs text-white/70">{reais(p.operacoesCentavos)} de {p.metas} {p.metas === 1 ? "meta finalizada" : "metas finalizadas"} e {reais(p.totalCentavos - p.operacoesCentavos)} de receitas lançadas à mão</dd></div>
        <div className="sm:col-span-2"><dt className="text-xs text-white/65">Entrega</dt>
          <dd>{e ? `${e.destinatario}, tel. ${e.telefone}. ${e.rua}, ${e.numero}${e.complemento ? ", " + e.complemento : ""}, ${e.bairro}, ${e.cidade}/${e.uf}, CEP ${e.cep}` : "Endereço indisponível"}</dd></div>
        {p.motivo && <div className="sm:col-span-2"><dt className="text-xs text-white/65">Motivo da recusa</dt><dd>{p.motivo}</dd></div>}
        {p.rastreio && <div className="sm:col-span-2"><dt className="text-xs text-white/65">Rastreio</dt><dd>{p.rastreio}</dd></div>}
      </dl>
      {p.situacao === "analise" && <p className="mt-3 text-white/70">Os valores são digitados pela própria pessoa. Peça comprovantes antes de aprovar.</p>}
      {(podeRecusar || podeEnviar) && <div className="mt-3 flex flex-col gap-2 sm:flex-row">
        {p.situacao === "analise" && <button className={botao + " bg-[#b71632]"} disabled={gerir.isPending} onClick={() => gerir.mutate({ id: p.id, acao: "aprovar" })}>Aprovar</button>}
        {p.situacao === "aguardando_pagamento" && <button className={botao + " bg-[#b71632]"} disabled={gerir.isPending} onClick={() => gerir.mutate({ id: p.id, acao: "pago" })}>Confirmar pagamento</button>}
        <input className={campo} maxLength={podeEnviar ? 60 : 200} value={texto} onChange={ev => escrever(ev.target.value)}
          aria-label={podeEnviar ? "Código de rastreio" : "Motivo da recusa"} placeholder={podeEnviar ? "Código de rastreio" : "Motivo, se for recusar"} />
        {podeRecusar ? <button className={botao} disabled={gerir.isPending} onClick={recusar}>Recusar</button>
          : <button className={botao + " whitespace-nowrap"} disabled={gerir.isPending || texto.trim().length < 5} onClick={() => gerir.mutate({ id: p.id, acao: "enviar", rastreio: texto })}>
            {p.situacao === "enviada" ? "Corrigir rastreio" : "Marcar como enviada"}</button>}
      </div>}
    </li>
  );
}
