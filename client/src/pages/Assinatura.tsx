import { useState } from "react";
import { useAuth } from "@/_core/hooks/useAuth";
import { trpc } from "@/lib/trpc";
import OfertaPrime from "@/components/OfertaPrime";
import { toast } from "sonner";
export default function Assinatura() {
  const { user } = useAuth();
  const consulta = trpc.assinatura.minha.useQuery(undefined, {
    retry: false,
    refetchInterval: false,
    gcTime: 0,
  });
  const [telefone, editar] = useState(""),
    [autoriza, aceitar] = useState(false);
  const gravar = trpc.assinatura.contato.useMutation({
    onSuccess: d => {
      editar("");
      aceitar(false);
      toast.success(d.final ? "WhatsApp autorizado." : "WhatsApp removido.");
      void consulta.refetch();
    },
    onError: e => toast.error(e.message),
  });
  const vence = user?.subscriptionExpiresAt;
  return (
    <section className="mx-auto max-w-2xl space-y-5 text-white">
      <h1 className="text-2xl font-black">Minha assinatura</h1>
      <div className="rounded-xl border border-white/10 bg-black/60 p-5">
        <h2 className="font-bold">Seu acesso</h2>
        <p className="mt-1">
          Vencimento:{" "}
          {vence
            ? new Date(vence).toLocaleString("pt-BR", {
                timeZone: "America/Sao_Paulo",
              })
            : "Sem prazo informado"}
        </p>
        <p className="mt-1 text-sm text-white/65">
          Confira pagamentos e renovação automática na área de compras da Cakto.
          A oferta abaixo é para novas assinaturas e não altera seu contrato
          atual.
        </p>
      </div>
      <OfertaPrime />
      <form
        className="space-y-3 rounded-xl border border-white/10 bg-black/60 p-5"
        onSubmit={e => {
          e.preventDefault();
          gravar.mutate({ telefone, autoriza });
        }}
      >
        <h2 className="font-bold">WhatsApp de recuperação · opcional</h2>
        {consulta.data?.final && (
          <p>Contato autorizado · final {consulta.data.final}</p>
        )}
        <label className="block">
          Celular com DDD
          <input
            type="tel"
            autoComplete="tel"
            maxLength={32}
            value={telefone}
            onChange={e => editar(e.target.value)}
            placeholder="(11) 99999-9999"
            className="mt-1 block w-full rounded-lg border border-white/20 bg-black p-3"
          />
        </label>
        <label className="flex gap-2 text-sm">
          <input
            type="checkbox"
            checked={autoriza}
            onChange={e => aceitar(e.target.checked)}
          />
          Autorizo o suporte do Capital Prime a me contatar por WhatsApp apenas
          sobre vencimento e renovação. Posso remover meu número aqui.
        </label>
        <button
          className="rounded-lg bg-red-700 px-4 py-3 font-bold disabled:opacity-50"
          disabled={!autoriza || !telefone.trim() || gravar.isPending}
        >
          Salvar WhatsApp
        </button>
        {consulta.data?.final && (
          <button
            type="button"
            className="ml-3 underline"
            disabled={gravar.isPending}
            onClick={() => gravar.mutate({ autoriza: false, telefone: "" })}
          >
            Remover e retirar autorização
          </button>
        )}
        {consulta.isError && (
          <p role="alert">Não foi possível consultar seu contato.</p>
        )}
      </form>
    </section>
  );
}
