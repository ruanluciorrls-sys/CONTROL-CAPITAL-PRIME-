import { useState } from "react";
import { Copy, ExternalLink, Link2 } from "lucide-react";
import { toast } from "sonner";
import { trpc } from "@/lib/trpc";

const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const dataBR = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
});
const acao =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-lg bg-[#b71632] px-4 text-sm font-bold text-white hover:bg-[#d71d41] disabled:opacity-60";
const painel = "rounded-2xl border border-white/15 bg-[#100e12] p-4 sm:p-6";
const situacoes: Record<string, string> = {
  aprovado: "Aprovado",
  pendente: "Pendente",
  cancelado: "Cancelado",
  reembolsado: "Reembolsado",
  chargeback: "Estornado",
};

function urlCakto(valor: string | null) {
  if (!valor) return null;
  try {
    const url = new URL(valor);
    if (
      url.protocol === "https:" &&
      url.hostname.endsWith(".cakto.com.br") &&
      !url.username &&
      !url.password &&
      !url.port
    )
      return url;
  } catch {
    return null;
  }
  return null;
}

function divulgacao(valor: string | null, convite: URL | null) {
  const url = urlCakto(valor);
  if (!url || url.pathname === "/" || /\/invite(?:\/|$)/i.test(url.pathname))
    return null;
  if (
    convite &&
    url.origin === convite.origin &&
    url.pathname.replace(/\/+$/, "") === convite.pathname.replace(/\/+$/, "")
  )
    return null;
  return valor;
}

export default function Afiliado() {
  const utils = trpc.useUtils();
  const consulta = trpc.afiliados.meu.useQuery(undefined,{staleTime:10_000,refetchInterval:30_000,gcTime:0,retry:false});
  const [rascunho, editar] = useState("");
  const [erro, avisar] = useState("");
  const solicitar = trpc.afiliados.solicitar.useMutation({
    async onSuccess() {
      editar("");
      toast.success("Link enviado para aprovação.");
      await utils.afiliados.meu.invalidate();
    },
  });

  const dados = consulta.data;
  if (consulta.isError || !dados) {
    return (
      <div className={painel + " text-white"} role="status">
        {consulta.isError ? (
          <>
            <p>Não foi possível carregar seu painel de afiliado.</p>
            <button
              className={acao + " mt-3"}
              onClick={() => consulta.refetch()}
            >
              Tentar novamente
            </button>
          </>
        ) : (
          "Carregando painel de afiliado…"
        )}
      </div>
    );
  }

  const convite = urlCakto(dados.convite);
  const aprovado = divulgacao(dados.link, convite);
  const expirou = dados.vence != null && +new Date(dados.vence) <= Date.now();
  const restricao = dados.bloqueado
    ? "A divulgação está bloqueada. Entre em contato com o suporte."
    : !dados.ativo || expirou
      ? "A divulgação está indisponível enquanto seu acesso estiver inativo."
      : null;

  async function copiar(link: string) {
    try {
      await navigator.clipboard.writeText(link);
      toast.success("Link de divulgação copiado.");
    } catch {
      toast.error("Selecione o link e copie manualmente.");
    }
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-5 text-white">
      <header>
        <h1 className="text-2xl font-black tracking-tight sm:text-3xl">
          Painel do afiliado
        </h1>
        <p className="mt-1 text-sm text-white/75">
          Acesso {expirou ? "vencido" : dados.ativo ? "ativo" : "inativo"}
          {dados.inicio && " · Início: " + dataBR.format(dados.inicio)}
          {dados.vence && " · Vencimento: " + dataBR.format(dados.vence)}
        </p>
        <p className="mt-2 max-w-2xl text-sm text-white/65">Use na Cakto o mesmo e-mail desta conta. O painel identifica suas indicações pelo e-mail informado pela plataforma, sem exibir dados dos clientes.</p>
      </header>

      <section
        className={painel + " bg-gradient-to-r from-[#3b0b18] to-transparent"}
      >
        <h2 className="flex items-center gap-2 text-lg font-bold">
          <Link2 aria-hidden size={20} />
          Seu link de divulgação
        </h2>
        {restricao ? (
          <p className="mt-2">{restricao}</p>
        ) : aprovado ? (
          <>
            <p className="mt-2 text-sm">
              Link aprovado. Use este endereço para divulgar o produto.
            </p>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row">
              <input
                aria-label="Link aprovado"
                readOnly
                value={aprovado}
                onFocus={e => e.target.select()}
                className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-black/60 px-3 text-base"
              />
              <button
                type="button"
                className={acao}
                onClick={() => copiar(aprovado)}
              >
                <Copy size={16} />
                Copiar link
              </button>
            </div>
          </>
        ) : (
          <>
            <p className="mt-2 text-sm text-white/80">
              O convite serve apenas para se cadastrar na Cakto. Não o
              compartilhe para vender.
            </p>
            {convite && (
              <a
                className="inline-flex min-h-11 items-center gap-2 font-semibold underline underline-offset-4"
                href={convite.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                Cadastrar na Cakto <ExternalLink size={16} />
              </a>
            )}
            {solicitar.isSuccess || dados.pendente ? (
              <p className="mt-3 font-bold" role="status">
                Link enviado. Aguarde a aprovação antes de divulgar.
              </p>
            ) : (
              <form
                className="mt-4 space-y-2 border-t border-white/15 pt-4"
                onSubmit={e => {
                  e.preventDefault();
                  const link = divulgacao(rascunho.trim(), convite);
                  if (!link) {
                    avisar(
                      "Informe seu link de divulgação oficial da Cakto, não o convite."
                    );
                    return;
                  }
                  solicitar.mutate({ link });
                }}
              >
                <label htmlFor="link-afiliado" className="block font-semibold">
                  Seu link de divulgação gerado pela Cakto
                </label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    id="link-afiliado"
                    type="url"
                    required
                    autoComplete="off"
                    placeholder="https://…"
                    disabled={solicitar.isPending}
                    value={rascunho}
                    onChange={e => {
                      editar(e.target.value);
                      avisar("");
                      if (solicitar.isError) solicitar.reset();
                    }}
                    className="min-h-11 min-w-0 flex-1 rounded-lg border border-white/20 bg-black/60 px-3 text-base"
                  />
                  <button className={acao} disabled={solicitar.isPending}>
                    {solicitar.isPending
                      ? "Enviando…"
                      : "Enviar para aprovação"}
                  </button>
                </div>
                {(erro || solicitar.isError) && (
                  <p className="text-sm text-red-300" role="alert">
                    {erro ||
                      "Não foi possível enviar. Confira o link e tente novamente."}
                  </p>
                )}
                <p className="text-sm text-white/75">
                  O link só aparecerá aqui após a aprovação.
                </p>
              </form>
            )}
          </>
        )}
      </section>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        {[
          ["Vendas", dados.vendas],
          ["Compradores", dados.compradores],
          ["Comissões informadas", moeda.format(dados.comissaoCentavos / 100)],
        ].map(([nome, valor]) => (
          <div
            key={nome}
            className={painel + " last:col-span-2 sm:last:col-span-1"}
          >
            <dt className="text-sm text-white/75">{nome}</dt>
            <dd className="mt-1 text-2xl font-black tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>
      <section className={painel}>
        <h2 className="text-lg font-bold">Meus pedidos</h2>
        <p className="mt-1 text-sm text-white/75">
          O status é do pedido. Os valores de comissão não confirmam pagamento
          ao afiliado.
        </p>
        {!dados.pedidos.length ? (
          <p className="mt-5 text-white/75">Nenhum pedido registrado.</p>
        ) : (
          <ul className="mt-4 divide-y divide-white/10">
            {dados.pedidos.map(p => (
              <li
                key={p.id}
                className="grid grid-cols-2 items-center gap-3 py-4 text-sm tabular-nums sm:grid-cols-4"
              >
                <div>
                  <span className="block text-xs text-white/65">Data</span>
                  {dataBR.format(p.data)}
                </div>
                <div>
                  <span className="block text-xs text-white/65">Pedido</span>
                  {situacoes[p.status] ?? "Não identificado"}
                </div>
                <div>
                  <span className="block text-xs text-white/65">Valor</span>
                  {moeda.format(p.valorCentavos / 100)}
                </div>
                <div>
                  <span className="block text-xs text-white/65">Comissão</span>
                  {p.comissaoCentavos == null
                    ? "Não informada"
                    : moeda.format(p.comissaoCentavos / 100)}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
