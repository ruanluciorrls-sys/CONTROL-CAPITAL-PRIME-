import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { planoPlaca } from "@shared/mensalidade";
import { CalendarClock, MessageCircle } from "lucide-react";
function Recuperacao() {
  const q = trpc.assinatura.painel.useQuery(undefined, {
    refetchInterval: 60000,
    retry: false,
    gcTime: 0,
  });
  const [filtro, filtrar] = useState("todos");
  if (!q.data)
    return (
      <p role="status" className="p-4">
        {q.isError
          ? "Não foi possível consultar os vencimentos."
          : "Consultando assinaturas…"}
      </p>
    );
  const { checkout, email, contatos } = q.data;
  const vencidos = contatos.filter(p => +p.vence <= Date.now()).length;
  return (
    <div className="space-y-4 px-4 pb-4">
      <div className="flex flex-wrap gap-2 text-xs font-bold">
        <span className="rounded-lg bg-white/10 p-2">
          {checkout
            ? "Checkout mensal configurado"
            : "Venda suspensa · validar oferta na Cakto"}
        </span>
        <span className="rounded-lg bg-white/10 p-2">
          {email ? "E-mail habilitado" : "E-mail desativado"}
        </span>
      </div>
      <p className="text-xs leading-relaxed text-white/70">
        Avisos por e-mail: 3 dias e 1 dia antes, e após o vencimento se não
        houver renovação. O WhatsApp é manual e só aparece com autorização do
        cliente.
      </p>
      <div className="flex flex-wrap gap-2">
        {[
          ["todos", "Todos", contatos.length],
          ["vence", "Vencem em até 72h", contatos.length - vencidos],
          ["venceu", "Vencidos há até 7 dias", vencidos],
        ].map(([id, t, n]) => (
          <button
            key={id}
            aria-pressed={filtro === id}
            className={
              "rounded-lg border border-white/15 px-3 py-2 text-xs font-bold " +
              (filtro === id ? "bg-red-700" : "bg-white/5")
            }
            onClick={() => filtrar(String(id))}
          >
            {t} · {n}
          </button>
        ))}
      </div>
      <ul className="divide-y divide-white/10">
        {contatos
          .filter(
            p =>
              filtro === "todos" ||
              (filtro === "venceu") === +p.vence <= Date.now()
          )
          .map(p => (
            <li
              key={p.id}
              className="flex flex-wrap items-center justify-between gap-3 py-3"
            >
              <div className="min-w-0 break-all">
                <b>{p.nome}</b>
                <p className="text-xs text-white/70">{p.email}</p>
              </div>
              <div className="text-xs">
                <span
                  className={
                    +p.vence <= Date.now() ? "text-red-300" : "text-white"
                  }
                >
                  {+p.vence <= Date.now() ? "Venceu" : "Vence"} em{" "}
                  {p.vence.toLocaleString("pt-BR", {
                    timeZone: "America/Sao_Paulo",
                    dateStyle: "short",
                    timeStyle: "short",
                  })}
                </span>
                <p className="text-white/60">
                  {p.aviso
                    ? "Último envio aceito: " +
                      p.aviso.toLocaleDateString("pt-BR", {
                        timeZone: "America/Sao_Paulo",
                      })
                    : "Sem envio confirmado"}
                </p>
              </div>
              {p.whatsapp ? (
                <a
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-2 rounded-lg bg-green-400/10 p-2 text-green-300"
                  href={
                    "https://wa.me/" +
                    p.whatsapp +
                    "?text=" +
                    encodeURIComponent(
                      "Olá! Aqui é o suporte do Capital Prime. Posso te ajudar com a renovação da assinatura?"
                    )
                  }
                >
                  <MessageCircle size={16} />
                  WhatsApp
                </a>
              ) : (
                <span className="text-xs text-white/55">
                  Sem WhatsApp autorizado
                </span>
              )}
            </li>
          ))}
      </ul>
      {!contatos.length && (
        <p className="text-sm text-white/60">
          Não há assinaturas nessa janela de cobrança.
        </p>
      )}
      <details>
        <summary className="cursor-pointer py-2 text-sm font-bold">
          {planoPlaca.nome} · Rascunho
        </summary>
        <p className="text-sm leading-relaxed text-white/70">
          Proposta: definir o faturamento que conta para cada faixa, fechar o
          mês, descontar estornos e validar o resultado antes de emitir a placa.
          Faixas, custos de produção, frete e entrega ainda não definidos. Sem
          cobrança.
        </p>
      </details>
    </div>
  );
}
export default function PainelMensal() {
  const [aberto, abrir] = useState(false);
  return (
    <section className="rounded-2xl border border-white/15 bg-[#100e12] text-sm text-white">
      <button
        type="button"
        className="flex w-full flex-wrap items-center gap-3 p-4 text-left"
        aria-expanded={aberto}
        onClick={() => abrir(!aberto)}
      >
        <CalendarClock className="text-red-400" size={19} />
        <span className="grow font-bold">
          Mensalidades · Vencimentos e recuperação
        </span>
        <span>{aberto ? "Fechar" : "R$ 30/mês"}</span>
      </button>
      {aberto && <Recuperacao />}
    </section>
  );
}
