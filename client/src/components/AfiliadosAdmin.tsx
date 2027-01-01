import { produtoPrime } from "@shared/cakto-produto";
import { trpc } from "@/lib/trpc";
import { Copy, Users } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";

type Usuario = Awaited<ReturnType<typeof import("../../../server/afiliados").painelAfiliados>>["usuarios"][number];

const botao =
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-white/15 px-3 font-semibold hover:bg-white/10 disabled:opacity-50";
const destaque = botao + " bg-[#f3d078] text-[#070e20] hover:bg-amber-200";
const campo =
  "min-h-11 w-full min-w-0 rounded-xl border border-white/15 bg-black/40 px-3 text-base text-white";
const moeda = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
const data = new Intl.DateTimeFormat("pt-BR", {
  timeZone: "America/Sao_Paulo",
});

function LinkCopiavel({ titulo, url }: { titulo: string; url: string }) {
  async function copiar() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(titulo + " copiado.");
    } catch {
      toast.error(
        "Não foi possível copiar. Selecione o endereço e copie manualmente."
      );
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="min-w-0 flex-1 basis-44">
        <p className="font-semibold">{titulo}</p>
        <p className="select-all text-white/75" dir="ltr">
          {url}
        </p>
      </div>
      <button
        type="button"
        className={botao}
        onClick={copiar}
        aria-label={"Copiar " + titulo.toLowerCase()}
      >
        <Copy size={16} /> Copiar
      </button>
    </div>
  );
}

function EditorLink({
  convite = false,
  atual,
  salvar,
}: {
  convite?: boolean;
  atual: string | null;
  salvar: (url: string) => Promise<unknown>;
}) {
  const [rascunho, editar] = useState<string | null>(null);
  const titulo = convite ? "Convite de afiliação" : "Link pessoal de venda";
  if (rascunho === null) {
    return (
      <div className="space-y-2">
        {atual && <LinkCopiavel titulo={titulo} url={atual} />}
        <button
          type="button"
          className={botao}
          onClick={() => editar(atual ?? (convite ? produtoPrime.convite : ""))}
        >
          {convite
            ? atual
              ? "Alterar convite"
              : "Cadastrar convite"
            : atual
              ? "Substituir link"
              : "Associar link pessoal"}
        </button>
      </div>
    );
  }

  async function enviar(url: string) {
    try {
      await salvar(url);
      editar(null);
    } catch {
      // A mutation exibe o erro e mantém o rascunho para correção.
    }
  }

  return (
    <form
      className="space-y-2"
      onSubmit={e => {
        e.preventDefault();
        void enviar((rascunho ?? "").trim());
      }}
    >
      <label className="block space-y-1">
        <span className="font-semibold">{titulo} da Cakto</span>
        <input
          className={campo}
          type={convite ? "url" : "text"}
          required
          pattern={convite ? "https://.+" : undefined}
          placeholder={convite ? "https://app.cakto.com.br/affiliate/invite/…" : "Código do afiliado ou checkout com ?affiliate=…"}
          value={rascunho}
          onChange={e => editar(e.target.value)}
        />
      </label>
      <div className="flex flex-wrap gap-2">
        <button
          type="submit"
          className={destaque}
          disabled={!rascunho.trim() || atual === rascunho.trim()}
        >
          {convite ? "Salvar convite" : "Associar link"}
        </button>
        <button type="button" className={botao} onClick={() => editar(null)}>
          Cancelar
        </button>
        {convite && atual && (
          <button
            type="button"
            className={botao + " text-red-300"}
            onClick={() => void enviar("")}
          >
            Remover convite
          </button>
        )}
      </div>
    </form>
  );
}

function Cartao({ usuario: u }: { usuario: Usuario }) {
  const utils = trpc.useUtils();
  const gerir = trpc.afiliados.gerir.useMutation({
    onSuccess: async () => {
      toast.success("Cadastro de afiliado atualizado.");
      await utils.afiliados.admin.invalidate();
    },
    onError: erro =>
      toast.error(erro.message || "Não foi possível atualizar o afiliado."),
  });
  const proposta = u.pendente;
  function aplicar(acao: "bloquear" | "liberar" | "aprovar" | "recusar") {
    if (acao === "aprovar") {
      if (proposta) gerir.mutate({ usuarioId: u.id, acao, link: proposta });
    } else {
      gerir.mutate({ usuarioId: u.id, acao });
    }
  }

  return (
    <fieldset
      disabled={gerir.isPending}
      className="min-w-0 space-y-3 rounded-xl border border-white/10 bg-black/20 p-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h4 className="font-bold">{u.nome}</h4>
          <p className="text-white/70">{u.email}</p>
        </div>
        <button
          type="button"
          className={botao + (u.bloqueado ? "" : " text-red-300")}
          onClick={() => aplicar(u.bloqueado ? "liberar" : "bloquear")}
        >
          {u.bloqueado ? "Liberar" : "Bloquear"}
        </button>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-white/75">
        <strong
          className={
            u.bloqueado
              ? "text-red-300"
              : u.ativo
                ? "text-green-400"
                : "text-white/70"
          }
        >
          {u.bloqueado ? "Bloqueado" : u.ativo ? "Ativo" : "Inativo"}
        </strong>
        {u.inicio && <span>Início: {data.format(new Date(u.inicio))}</span>}
        {u.vence && <span>Vencimento: {data.format(new Date(u.vence))}</span>}
      </div>
      <dl className="flex flex-wrap gap-x-6 gap-y-2 border-y border-white/10 py-2 tabular-nums">
        <div>
          <dt className="text-xs text-white/70">Vendas</dt>
          <dd>{u.vendas}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/70">Compradores</dt>
          <dd>{u.compradores}</dd>
        </div>
        <div>
          <dt className="text-xs text-white/70">Comissão</dt>
          <dd className="font-bold text-[#f3d078]">
            {moeda.format(u.comissaoCentavos / 100)}
          </dd>
        </div>
      </dl>
      {u.pendente && (
        <div className="space-y-2 rounded-xl bg-amber-400/10 p-3 text-amber-100">
          <p className="font-bold">Proposta pendente</p>
          <p className="select-all" dir="ltr">
            {u.pendente}
          </p>
          {u.link && <p>A aprovação substitui o link atual.</p>}
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              className={destaque}
              onClick={() => aplicar("aprovar")}
            >
              Aprovar
            </button>
            <button
              type="button"
              className={botao}
              onClick={() => aplicar("recusar")}
            >
              Recusar
            </button>
          </div>
        </div>
      )}
      <EditorLink
        key={u.link}
        atual={u.link}
        salvar={url =>
          gerir.mutateAsync({ usuarioId: u.id, acao: "definir", link: url })
        }
      />
    </fieldset>
  );
}

function Gestao() {
  const consulta = trpc.afiliados.admin.useQuery(undefined, {staleTime:15_000, refetchInterval:60_000, gcTime:0, retry:false});
  const convite = trpc.afiliados.convite.useMutation({
    onError: erro =>
      toast.error(erro.message || "Não foi possível salvar o convite."),
  });
  const [busca, buscar] = useState("");
  const [pendentes, filtrar] = useState(false);
  const painel = consulta.data;
  if (consulta.isError)
    return (
      <div role="alert" className="p-4">
        Não foi possível atualizar os afiliados.{" "}
        <button
          type="button"
          className={botao}
          onClick={() => void consulta.refetch()}
        >
          Tentar novamente
        </button>
      </div>
    );
  if (!painel)
    return (
      <p role="status" className="p-4">
        Carregando afiliados...
      </p>
    );

  const termo = busca.trim().toLowerCase();
  const propostas = painel.usuarios.filter(u => u.pendente);
  const lista = (
    pendentes
      ? propostas
      : [...propostas, ...painel.usuarios.filter(u => !u.pendente)]
  ).filter(u => (u.nome + " " + u.email).toLowerCase().includes(termo));

  return (
    <div className="space-y-4 px-4 pb-4">
      <fieldset
        disabled={convite.isPending}
        className="min-w-0 space-y-2 rounded-xl bg-white/5 p-3"
      >
        <h3 className="font-bold">Convite para o programa</h3>
        <p className="text-white/70">
          Confirme na Cakto que a afiliação está ativa e a regra de comissão está correta antes de liberar o convite. Ele não é um link de venda.
        </p>
        <EditorLink
          key={painel.convite}
          convite
          atual={painel.convite}
          salvar={async url => {
            await convite.mutateAsync({ url: url || null });
            toast.success(url ? "Convite salvo." : "Convite removido.");
            await consulta.refetch();
          }}
        />
      </fieldset>
      <div>
        <h3 className="font-bold">Links pessoais de venda</h3>
        <p className="text-white/70">
          O assinante pode enviar o link dele. Para gerar o link aqui, informe o código oficial de afiliado da Cakto ou cole o checkout pessoal com ?affiliate=.</p>
        <p className="mt-1 text-white/70">
          Confira o código e o e-mail do afiliado na Cakto antes de aprovar. O bloqueio retira o acesso no painel, não cancela links já distribuídos. A Cakto define e paga as comissões.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          className={campo + " flex-1 basis-56"}
          aria-label="Buscar por nome ou e-mail"
          placeholder="Buscar por nome ou e-mail"
          value={busca}
          onChange={e => buscar(e.target.value)}
        />
        <button
          type="button"
          aria-pressed={pendentes}
          className={pendentes ? destaque : botao}
          onClick={() => filtrar(!pendentes)}
        >
          Só pendentes ({propostas.length})
        </button>
      </div>
      {lista.length === 0 && <p role="status">Nenhum usuário encontrado.</p>}
      <div className="grid gap-3 lg:grid-cols-2">
        {lista.map(u => (
          <Cartao key={u.id} usuario={u} />
        ))}
      </div>
    </div>
  );
}

export default function AfiliadosAdmin() {
  const [aberto, abrir] = useState(false);
  return (
    <section className="min-w-0 rounded-2xl border border-[#d4a017]/25 bg-[#0c1524] text-sm text-white [overflow-wrap:anywhere]">
      <button
        type="button"
        aria-expanded={aberto}
        onClick={() => abrir(!aberto)}
        className="flex w-full items-center gap-3 p-4 text-left"
      >
        <Users className="shrink-0 text-[#f3d078]" size={20} />
        <span className="grow font-bold">Cakto · Afiliados</span>
        <span className="text-xs text-white/70">
          {aberto ? "Fechar" : "Gerenciar"}
        </span>
      </button>
      {aberto && <Gestao />}
    </section>
  );
}
