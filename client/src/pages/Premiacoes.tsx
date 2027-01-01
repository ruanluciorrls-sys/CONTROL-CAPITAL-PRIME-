import { CarregandoPrime } from "@/components/PrimeAtmosphere";
import { useState, type FormEvent } from "react";
import { Check, ExternalLink, Lock } from "lucide-react";
import { toast } from "sonner";
import PlacaPrime from "@/components/PlacaPrime";
import type { inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { nomeDaPlaca, placaDoNivel, solicitarPlacaInput, type SituacaoPlaca } from "@shared/premiacoes";

const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const reais = (centavos: number) => moeda.format(centavos / 100);
const acao = "inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#b71632] px-4 text-sm font-bold text-white hover:bg-[#d71d41] disabled:opacity-60";
const painel = "rounded-2xl border border-white/15 bg-[#100e12] p-4 sm:p-6";
const campo = "min-h-11 w-full min-w-0 rounded-lg border border-white/20 bg-black/60 px-3 text-base text-white";
const situacoes: Record<SituacaoPlaca, string> = {
  analise: "Pedido em análise",
  aguardando_pagamento: "Aprovada. Falta pagar a taxa",
  producao: "Em produção",
  enviada: "Enviada",
  recusada: "Pedido não aprovado",
};

type Item = inferRouterOutputs<AppRouter>["premiacoes"]["minhas"]["placas"][number];

const CAMPOS = [
  ["destinatario", "Quem vai receber", "name", "sm:col-span-6"],
  ["telefone", "Telefone com DDD", "tel-national", "sm:col-span-3"],
  ["cep", "CEP", "postal-code", "sm:col-span-3"],
  ["rua", "Rua", "address-line1", "sm:col-span-4"],
  ["numero", "Número", "off", "sm:col-span-2"],
  ["complemento", "Complemento (opcional)", "address-line2", "sm:col-span-3"],
  ["bairro", "Bairro", "address-level3", "sm:col-span-3"],
  ["cidade", "Cidade", "address-level2", "sm:col-span-4"],
  ["uf", "Estado (UF)", "address-level1", "sm:col-span-2"],
] as const;

function Pedido({ item, fechar }: { item: Item; fechar: () => void }) {
  const placa = placaDoNivel(item.nivel)!;
  const utils = trpc.useUtils();
  const [nome, mudarNome] = useState("");
  const [erro, avisar] = useState("");
  const solicitar = trpc.premiacoes.solicitar.useMutation({
    async onSuccess() {
      toast.success("Pedido enviado para análise.");
      await utils.premiacoes.minhas.invalidate();
      fechar();
    },
    onError: e => avisar(e.data?.code && e.data.code !== "INTERNAL_SERVER_ERROR" ? e.message : "Não foi possível enviar o pedido. Tente novamente."),
  });
  function enviar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (solicitar.isPending) return;
    const form = new FormData(e.currentTarget);
    const dados = solicitarPlacaInput.safeParse({
      nivel: item.nivel,
      nomePlaca: nome,
      entrega: Object.fromEntries(CAMPOS.map(([id]) => [id, String(form.get(id) ?? "")])),
    });
    if (!dados.success) return avisar(dados.error.issues[0].message);
    avisar("");
    solicitar.mutate(dados.data);
  }
  return (
    <section className={painel + " grid gap-6 lg:grid-cols-[minmax(0,300px)_1fr]"} aria-label={"Pedido da placa de " + nomeDaPlaca(placa)}>
      <div className="mx-auto w-full max-w-[260px] lg:max-w-none"><PlacaPrime placa={placa} nome={nome.trim() || "Seu nome"} /></div>
      <form onSubmit={enviar} noValidate>
        <h2 className="text-lg font-bold">Pedir a placa de {nomeDaPlaca(placa)}</h2>
        <p className="mt-1 text-sm text-white/75">
          Taxa: <strong className="text-white">{reais(item.taxaCentavos!)}</strong>. Você só paga depois que o pedido for aprovado.
        </p>
        <label className="mt-4 block text-sm font-semibold">Nome que vai na placa
          <input className={campo + " mt-1"} maxLength={28} value={nome} onChange={e => mudarNome(e.target.value)} autoComplete="off"
            placeholder="Escreva como você quer" aria-describedby="ajuda-nome-placa" />
        </label>
        <p id="ajuda-nome-placa" className="mt-1 text-xs text-white/65">Pode ser seu nome, apelido ou marca, com até 28 caracteres. Vai na placa exatamente do jeito que você escrever.</p>
        <fieldset className="mt-5" disabled={solicitar.isPending}>
          <legend className="text-sm font-bold">Entrega</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-6">
            {CAMPOS.map(([id, rotulo, auto, largura]) => (
              <label key={id} className={"block text-sm " + largura}>{rotulo}
                <input name={id} autoComplete={auto} inputMode={id === "cep" || id === "telefone" ? "numeric" : undefined}
                  maxLength={id === "uf" ? 2 : 120} className={campo + " mt-1" + (id === "uf" ? " uppercase" : "")} />
              </label>
            ))}
          </div>
        </fieldset>
        <p className="mt-3 text-xs text-white/65">O endereço é usado só para enviar a placa e fica visível apenas para a administração.</p>
        {erro && <p className="mt-3 text-sm text-red-300" role="alert">{erro}</p>}
        <div className="mt-4 flex flex-col gap-2 sm:flex-row">
          <button className={acao} disabled={solicitar.isPending}>{solicitar.isPending ? "Enviando…" : "Enviar pedido"}</button>
          <button type="button" className="min-h-11 rounded-lg border border-white/20 px-4 text-sm font-semibold" onClick={fechar}>Cancelar</button>
        </div>
      </form>
    </section>
  );
}

function Cartao({ item, total, pedir }: { item: Item; total: number; pedir: () => void }) {
  const placa = placaDoNivel(item.nivel)!;
  const p = item.pedido;
  const podePedir = item.liberada && (!p || p.situacao === "recusada");
  const liberada = item.liberada || !!p;
  return (
    <li className={painel + " flex flex-col gap-4"}>
      <div className={"mx-auto w-full max-w-[230px]" + (liberada ? "" : " opacity-45 grayscale")}>
        <PlacaPrime placa={placa} nome={p?.nomePlaca ?? "Seu nome"} />
      </div>
      <div className="flex grow flex-col gap-2">
        <h2 className="flex items-center gap-2 font-bold">
          {liberada ? <Check aria-hidden size={18} className="text-emerald-400" /> : <Lock aria-hidden size={16} className="text-white/60" />}
          {placa.titulo} · {nomeDaPlaca(placa)}
        </h2>
        <p className="text-sm text-white/75" role={p ? "status" : undefined}>
          {p ? situacoes[p.situacao] : item.liberada ? "Liberada para você." : `Faltam ${reais(item.nivel * 100 - total)}.`}
        </p>
        {p?.situacao === "recusada" && p.motivo && <p className="text-sm text-red-300">Motivo: {p.motivo}</p>}
        {p?.situacao === "enviada" && <p className="text-sm [overflow-wrap:anywhere]">Rastreio: <strong className="select-all">{p.rastreio}</strong></p>}
        {p?.link && <>
          <a className={acao + " mt-auto"} href={p.link} target="_blank" rel="noopener noreferrer">
            Pagar {item.taxaCentavos != null && reais(item.taxaCentavos)} <ExternalLink aria-hidden size={16} />
          </a>
          <p className="text-xs text-white/65">Já pagou? A confirmação aparece aqui depois da conferência.</p>
        </>}
        {podePedir && (item.taxaCentavos != null
          ? <button type="button" className={acao + " mt-auto"} onClick={pedir}>{p ? "Pedir novamente" : "Pedir minha placa"}</button>
          : <p className="mt-auto text-sm font-semibold text-[#e5b94d]">Os pedidos desta placa abrem em breve.</p>)}
      </div>
    </li>
  );
}

export default function Premiacoes() {
  const consulta = trpc.premiacoes.minhas.useQuery(undefined, { staleTime: 10_000, gcTime: 0, retry: false });
  const [pedindo, pedir] = useState<number | null>(null);
  const dados = consulta.data;
  if (!dados && !consulta.isError) return <CarregandoPrime texto="Carregando premiações…" />;
  if (!dados) return (
    <div className={painel + " text-white"} role="status">
      <p>Não foi possível carregar suas premiações.</p>
      <button className={acao + " mt-3 sm:w-auto"} onClick={() => consulta.refetch()}>Tentar novamente</button>
    </div>
  );
  const proxima = dados.placas.find(p => !p.liberada);
  const avanco = proxima ? Math.max(0, Math.min(100, dados.totalCentavos / proxima.nivel)) : 100;
  const aberto = dados.placas.find(p => p.nivel === pedindo);
  return (
    <div className="mx-auto w-full max-w-6xl space-y-5 text-white">
      <header>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">Premiações</h1>
        <p className="mt-1 max-w-2xl text-sm text-white/75">Bata cada faixa de faturamento e libere a sua placa Capital Prime.</p>
        {dados.placas.every(p => p.taxaCentavos == null) && <p className="mt-3 inline-block rounded-full border border-[#e5b94d]/50 bg-black/60 px-4 py-1.5 text-sm font-bold text-[#e5b94d]">Pedidos em breve</p>}
      </header>
      <section className={painel + " bg-gradient-to-r from-[#3b0b18] to-transparent"}>
        <p className="text-sm text-white/75">Seu faturamento acumulado</p>
        <p className="mt-1 text-3xl font-black tabular-nums">{reais(dados.totalCentavos)}</p>
        <div className="mt-4 h-3 overflow-hidden rounded-full bg-white/15" role="progressbar" aria-label="Progresso até a próxima placa"
          aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.floor(avanco)}>
          <div className="h-full rounded-full bg-gradient-to-r from-[#b71632] to-[#e5b94d]" style={{ width: avanco + "%" }} />
        </div>
        <p className="mt-2 text-sm">
          {proxima ? <>Faltam <strong>{reais(proxima.nivel * 100 - dados.totalCentavos)}</strong> para a placa de {nomeDaPlaca(placaDoNivel(proxima.nivel)!)}.</> : "Você liberou todas as placas!"}
        </p>
        <p className="mt-2 text-xs text-white/65">Conta o resultado das metas finalizadas e as receitas da página Faturamento, antes das despesas. Os valores são conferidos antes da produção.</p>
      </section>
      {aberto && <Pedido key={aberto.nivel} item={aberto} fechar={() => pedir(null)} />}
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {dados.placas.map(item => <Cartao key={item.nivel} item={item} total={dados.totalCentavos} pedir={() => {
          pedir(item.nivel);
          requestAnimationFrame(() => document.querySelector("[aria-label^='Pedido da placa']")?.scrollIntoView?.({ block: "start", behavior: "smooth" }));
        }} />)}
      </ul>
    </div>
  );
}
