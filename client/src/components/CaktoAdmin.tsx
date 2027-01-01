import OfertaPrime from "./OfertaPrime";
import { produtoPrime } from "@shared/cakto-produto";
import { useRef, useState } from "react";
import { RefreshCw, Link2, Activity } from "lucide-react";
import { useCaktoAdmin } from "@/contexts/AppContext";

type Evento = NonNullable<
  ReturnType<typeof useCaktoAdmin>["consulta"]["data"]
>["eventos"][number];

const situacoes = {
  aprovado: "Aprovado",
  pendente: "Pendente",
  cancelado: "Cancelado",
  reembolsado: "Reembolsado",
  chargeback: "Chargeback",
  atrasado: "Em atraso",
};
const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const reais = (centavos: number) => moeda.format(centavos / 100);
const dataHora = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeStyle: "short",
  timeZone: "America/Sao_Paulo",
});
const botao =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-4 font-semibold text-white hover:bg-white/10 disabled:opacity-50";
const campo =
  "min-h-11 min-w-0 w-full rounded-xl border border-white/15 bg-black px-3 text-base text-white";

function ultimosPedidos(eventos: Evento[]) {
  const pedidos = new Map<string, Evento>();
  for (const e of [...eventos].sort(
    (a, b) => +new Date(b.ocorridoEm) - +new Date(a.ocorridoEm)
  )) {
    if (!pedidos.has(e.pedidoId)) pedidos.set(e.pedidoId, e);
  }
  return [...pedidos.values()];
}

function resumo(pedidos: Evento[]) {
  const aprovados = pedidos.filter(p => p.status === "aprovado");
  const comissoes = aprovados.filter(
    p => p.afiliado != null || p.comissaoCentavos != null
  );
  return {
    quantidade: aprovados.length,
    bruto: aprovados.reduce((s, p) => s + p.valorCentavos, 0),
    comissao:
      !comissoes.length || comissoes.some(p => p.comissaoCentavos == null)
        ? "Não informada"
        : reais(comissoes.reduce((s, p) => s + (p.comissaoCentavos ?? 0), 0)),
  };
}

export default function CaktoAdmin() {
  const [aberto, abrir] = useState(false);
  return (
    <section className="min-w-0 rounded-2xl border border-white/10 bg-black/90 text-sm text-white [overflow-wrap:anywhere]">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => abrir(!aberto)}
        className="flex w-full items-center gap-3 p-4 text-left"
      >
        <Activity className="shrink-0 text-red-400" size={20} />
        <span className="grow font-bold">Cakto · Vendas e afiliados</span>
        <span className="text-xs text-white/70">
          {aberto ? "Fechar" : "Monitorar"}
        </span>
      </button>
      {aberto && <Monitor />}
    </section>
  );
}

type Painel = NonNullable<ReturnType<typeof useCaktoAdmin>["consulta"]["data"]>;

function Configuracao({
  data,
  configurar,
  bloqueado,
}: {
  data: Painel;
  configurar: ReturnType<typeof useCaktoAdmin>["configurar"];
  bloqueado: boolean;
}) {
  const [aviso, avisar] = useState("");
  const senha = useRef<HTMLInputElement>(null);
  async function salvar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (bloqueado || !data.podeConfigurar) return;
    const form = e.currentTarget;
    const campos = new FormData(form);
    const ler = (nome: string) => String(campos.get(nome) ?? "").trim();
    const produtoId = ler("produtoId");
    const diasPlano = Number(ler("diasPlano"));
    const checkout = ler("checkout") || null;
    const convite = data.convite ?? null;
    const segredo = ler("segredo");
    if (
      !produtoId ||
      !Number.isInteger(diasPlano) ||
      diasPlano < 1 ||
      diasPlano > 3660
    )
      return avisar("Informe o ID do produto e uma duração de 1 a 3660 dias.");
    if ((!data.temSegredo || segredo) && segredo.length < 20)
      return avisar("O segredo precisa ter pelo menos 20 caracteres.");
    for (const endereco of [checkout, convite]) {
      if (!endereco) continue;
      let url: URL;
      try {
        url = new URL(endereco);
      } catch {
        return avisar("Endereço inválido.");
      }
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.port ||
        (endereco === checkout
          ? url.hostname !== "pay.cakto.com.br"
          : !url.hostname.endsWith(".cakto.com.br"))
      )
        return avisar(
          "Confira os endereços HTTPS do checkout e do convite da Cakto."
        );
    }
    avisar("");
    if (senha.current) senha.current.value = "";
    try {
      await configurar.mutateAsync({
        produtoId,
        diasPlano,
        checkout,
        convite,
        ...(segredo ? { segredo } : {}),
      });
      avisar("Configuração salva.");
    } catch {
      avisar(
        "Não foi possível salvar a configuração. Confira os campos e tente novamente."
      );
    } finally {
      configurar.reset?.();
    }
  }
  return (
    <details
      className="rounded-xl border border-white/10 px-3"
      onToggle={e => {
        if (!e.currentTarget.open) {
          if (senha.current) senha.current.value = "";
          avisar("");
        }
      }}
    >
      <summary className="cursor-pointer py-3 font-semibold text-white">
        Configurar Cakto
      </summary>
      <form className="space-y-3 pb-4" autoComplete="off" onSubmit={salvar}>
        <p>
          Cadastre esta URL de webhook na Cakto:{" "}
          <code className="select-all">
            {data.urlWebhook || "Não informada"}
          </code>
        </p>
        <p>
          Salvar aqui não ativa a venda na tela de login nem define a comissão
          dos afiliados.
        </p>
        {!data.podeConfigurar && (
          <p role="alert" className="text-amber-300">
            Falta a chave de proteção no servidor. A configuração está
            bloqueada.
          </p>
        )}
        <fieldset
          disabled={bloqueado || !data.podeConfigurar}
          className="grid min-w-0 gap-3 sm:grid-cols-2"
        >
          <label>
            ID do produto
            <input
              className={campo}
              name="produtoId"
              required
              defaultValue={data.produtoId ?? produtoPrime.produtoId}
            />
          </label>
          <label>
            Prazo de reserva se a Cakto não enviar o vencimento
            <input
              className={campo}
              name="diasPlano" list="mesesCakto"
              type="number"
              min={1}
              max={3660}
              required
              defaultValue={data.diasPlano || (data.produtoId ? "" : 30)}
            />
              <datalist id="mesesCakto"><option value="30">Mensal</option><option value="60">Bimestral</option><option value="90">Trimestral</option></datalist>
              <span className="block pt-1 text-xs text-white/65">30, 60 ou 90 representam 1, 2 ou 3 meses de calendário. Outros prazos são em dias. A próxima cobrança da Cakto tem preferência.</span>
          </label>
          <label>
            Checkout (opcional)
            <input
              className={campo}
              name="checkout"
              type="url"
              placeholder="https://pay.cakto.com.br/..."
              defaultValue={
                data.checkout ?? ""
              }
            />
          </label>
          <p className="self-center text-xs text-white/70">Gerencie o convite em Afiliados, no painel de administração.</p>
          <label className="sm:col-span-2">
            Novo segredo Cakto (mínimo de 20 caracteres)
            <input
              className={campo}
              ref={senha}
              name="segredo"
              type="password"
              autoComplete="new-password"
              minLength={20}
              required={!data.temSegredo}
            />
          </label>
          {data.temSegredo && (
            <p className="sm:col-span-2">
              Deixe em branco para manter o segredo atual.
            </p>
          )}
          <button type="submit" className={botao}>
            {configurar.isPending ? "Salvando…" : "Salvar configuração"}
          </button>
        </fieldset>
        <p role="status">{aviso}</p>
      </form>
    </details>
  );
}

function Monitor() {
  const { consulta, vincular, configurar } = useCaktoAdmin();
  const { data, isFetching, isError } = consulta;
  const [afiliado, filtrar] = useState("");
  const [status, situacao] = useState("");
  const [ocupado, processar] = useState<string | null>(null);
  const [aviso, avisar] = useState("");

  const [acesso, mostrar] = useState<{
    pedidoId: string;
    link: string;
    enviado: boolean;
  } | null>(null);

  async function vincularPedido(pedidoId: string) {
    processar(pedidoId);
    avisar("");
    mostrar(null);
    try {
      const { usuarioId, link, enviado } = await vincular.mutateAsync({
        pedidoId,
      });
      if (usuarioId != null) {
        avisar(
          "Conta existente #" +
            usuarioId +
            " vinculada ao pedido " +
            pedidoId +
            ". Confira o vencimento do acesso."
        );
      } else if (link) {
        mostrar({ pedidoId, link, enviado });
      } else if (enviado) {
        avisar(
          "Link enviado automaticamente pelo servidor ao e-mail da compra do pedido " +
            pedidoId +
            "."
        );
      } else {
        avisar("Vínculo não confirmado. Confira o e-mail da compra.");
      }
      void consulta.refetch();
    } catch {
      avisar(
        "Não foi possível confirmar o vínculo. Atualize antes de tentar novamente."
      );
    } finally {
      vincular.reset?.();
      processar(null);
    }
  }

  const pedidos = ultimosPedidos(data?.eventos ?? []);
  const grupos = new Map<string | null, Evento[]>();
  for (const p of pedidos) {
    const grupo = grupos.get(p.afiliado) ?? [];
    grupo.push(p);
    grupos.set(p.afiliado, grupo);
  }
  const lista = pedidos.filter(
    p =>
      (!afiliado || JSON.stringify(p.afiliado) === afiliado) &&
      (!status || p.status === status)
  );
  const total = resumo(lista);
  const bloqueado =
    !!configurar?.isPending || isFetching || ocupado !== null || isError;

  return (
    <div className="space-y-4 border-t border-white/10 p-4 text-white/75">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {data && (
          <strong
            className={data.configurado ? "text-green-400" : "text-red-400"}
          >
            {data.configurado
              ? "Configuração salva"
              : "Aguardando configuração do webhook"}
          </strong>
        )}
        <button
          type="button"
          className={botao}
          disabled={isFetching || ocupado !== null || configurar?.isPending}
          onClick={() => {
            mostrar(null);
            avisar("");
            void consulta.refetch();
          }}
        >
          <RefreshCw
            size={15}
            className={isFetching ? "motion-safe:animate-spin" : ""}
          />
          {isFetching ? "Consultando…" : "Atualizar"}
        </button>
      </div>
      {(!data?.produtoId || data.produtoId === produtoPrime.produtoId) && (
        <OfertaPrime />
      )}
      {isError && (
        <p role="alert" className="text-red-400">
          Falha na consulta. O monitor de vendas está indisponível.
          {data && " Os dados exibidos podem estar desatualizados."}
        </p>
      )}
      {data && (
        <>
          {data.configurado && !pedidos.length && (
            <p className="text-sm text-white/75">
              Nenhum pedido registrado pelo webhook. Confira as entregas na
              Cakto antes de divulgar os links.
            </p>
          )}
          <Configuracao
            data={data}
            configurar={configurar}
            bloqueado={bloqueado}
          />
          {acesso &&
            pedidos.some(
              p =>
                p.pedidoId === acesso.pedidoId &&
                p.status === "aprovado" &&
                p.usuarioId == null
            ) && (
              <div className="space-y-2 rounded-xl border border-amber-400/40 p-3">
                <strong>
                  Pedido {acesso.pedidoId} · Link de uso único válido por 24h
                </strong>
                {acesso.enviado && (
                  <p>
                    O servidor já enviou o link automaticamente ao e-mail da
                    compra.
                  </p>
                )}
                <p className="text-amber-300">
                  Entregue somente ao e-mail da compra. Gerar outro invalida
                  este link.
                </p>
                <code className="block select-all">{acesso.link}</code>
                <button
                  type="button"
                  className={botao}
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(acesso.link);
                      avisar("Link copiado.");
                    } catch {
                      avisar("Selecione o link e copie manualmente.");
                    }
                  }}
                >
                  Copiar link
                </button>
                <button
                  type="button"
                  className={botao}
                  onClick={() => {
                    mostrar(null);
                    avisar("");
                  }}
                >
                  Ocultar link
                </button>
              </div>
            )}
          <p role="status">{aviso}</p>
          {!pedidos.length ? (
            <p>Nenhum evento recebido.</p>
          ) : (
            <>
              <p className="text-xs">
                Último evento recebido por pedido nesta consulta. Valores e
                comissões consideram apenas aprovações, sem confirmar repasses.
              </p>
              <h3 className="font-bold text-white">
                Resumo por afiliado · todos os pedidos
              </h3>
              <ul className="divide-y divide-white/10">
                {Array.from(grupos, ([nome, grupo]) => {
                  const r = resumo(grupo);
                  return (
                    <li
                      key={JSON.stringify(nome)}
                      className="flex flex-wrap justify-between gap-2 py-2"
                    >
                      <strong className="text-white">
                        {nome ?? "Sem afiliado informado"}
                      </strong>
                      <span>
                        {r.quantidade} de {grupo.length} aprovados ·{" "}
                        {reais(r.bruto)} · Comissão: {r.comissao}
                      </span>
                    </li>
                  );
                })}
              </ul>
              <h3 className="font-bold text-white">Últimas vendas</h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <label>
                  Afiliado
                  <select
                    className={campo}
                    value={afiliado}
                    onChange={e => filtrar(e.target.value)}
                  >
                    <option value="">Todos</option>
                    {Array.from(grupos.keys(), nome => (
                      <option
                        key={JSON.stringify(nome)}
                        value={JSON.stringify(nome)}
                      >
                        {nome ?? "Sem afiliado informado"}
                      </option>
                    ))}
                    {afiliado && !grupos.has(JSON.parse(afiliado)) && (
                      <option value={afiliado}>Indisponível</option>
                    )}
                  </select>
                </label>
                <label>
                  Situação
                  <select
                    className={campo}
                    value={status}
                    onChange={e => situacao(e.target.value)}
                  >
                    <option value="">Todas</option>
                    {Object.entries(situacoes).map(([id, nome]) => (
                      <option key={id} value={id}>
                        {nome}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid gap-2 sm:grid-cols-3">
                {Object.entries({
                  "Aprovados / pedidos":
                    total.quantidade + " / " + lista.length,
                  "Bruto aprovado": reais(total.bruto),
                  Comissão: total.comissao,
                }).map(([nome, valor]) => (
                  <div key={nome} className="rounded-xl bg-white/5 p-3 text-xs">
                    {nome}
                    <strong className="block text-lg tabular-nums text-white">
                      {valor}
                    </strong>
                  </div>
                ))}
              </div>

              {!lista.length && <p>Nenhum pedido com estes filtros.</p>}
              {lista.map(p => (
                <article
                  key={p.pedidoId}
                  className="space-y-2 border-t border-white/10 pt-4"
                >
                  <div className="flex flex-wrap justify-between gap-2 font-bold">
                    <span className="text-white">
                      {p.email || "E-mail não informado"}
                    </span>
                    <span
                      className={
                        p.status === "aprovado"
                          ? "text-green-400"
                          : p.status === "pendente"
                            ? "text-white"
                            : "text-red-400"
                      }
                    >
                      {situacoes[p.status]} · {reais(p.valorCentavos)}
                    </span>
                  </div>
                  <p>
                    Pedido {p.pedidoId} ·{" "}
                    {dataHora.format(new Date(p.ocorridoEm))} (Brasília) ·{" "}
                    {p.evento}
                  </p>
                  <p>
                    Afiliado: {p.afiliado ?? "Não informado"} · Comissão:{" "}
                    {p.comissaoCentavos == null
                      ? "Não informada"
                      : reais(p.comissaoCentavos)}
                  </p>
                  <p>
                    Produto: {p.produtoId}{" "}
                    {p.assinaturaId && "· Assinatura: " + p.assinaturaId}
                  </p>
                  <p>
                    {p.usuarioId == null
                      ? "Sem vínculo"
                      : "Conta #" + p.usuarioId}{" "}
                    · Vencimento:{" "}
                    {p.vencimento
                      ? dataHora.format(new Date(p.vencimento))
                      : "Não informado"}
                  </p>
                  {p.status === "aprovado" &&
                    p.usuarioId == null &&
                    p.email && (
                      <>
                        <p className="text-amber-300">
                          Confira o e-mail da compra. Se já houver uma conta
                          avulsa com esse e-mail, ela será vinculada sem gerar
                          link.
                        </p>
                        <button
                          type="button"
                          className={botao}
                          disabled={bloqueado}
                          onClick={() => vincularPedido(p.pedidoId)}
                        >
                          <Link2 size={16} />
                          {ocupado === p.pedidoId
                            ? "Verificando…"
                            : "Vincular por e-mail"}
                        </button>
                      </>
                    )}
                </article>
              ))}
            </>
          )}
        </>
      )}
    </div>
  );
}
