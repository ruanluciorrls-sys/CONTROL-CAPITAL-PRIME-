import { useState } from "react";
import { Copy, ExternalLink } from "lucide-react";
import { produtoPrime } from "@shared/cakto-produto";

export default function OfertaPrime() {
  const [retorno, mostrar] = useState("");
  async function copiar(link: string, rotulo: string) {
    try {
      await navigator.clipboard.writeText(link);
      mostrar("Link copiado: " + rotulo + ".");
    } catch {
      mostrar("Abra o checkout e copie o endereço no navegador.");
    }
  }
  return (
    <section className="overflow-hidden rounded-xl border border-white/15 bg-[#100e12]">
      <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 bg-gradient-to-r from-[#3b0b18] to-transparent p-4">
        <div>
          <h3 className="text-lg font-bold text-white">
            Capital Prime Control
          </h3>
          <p className="text-sm text-white/80">
            Assinatura mensal · acesso individual
          </p>
        </div>
        <strong className="text-2xl tabular-nums text-white">
          R$ 50,00<span className="text-sm">/mês</span>
        </strong>
      </header>
      <div className="grid gap-2 p-3 sm:grid-cols-3">
        {produtoPrime.opcoes.map(({ nome, valor, url }) => (
          <div
            key={nome}
            className="flex min-w-0 flex-col rounded-lg border border-white/10 bg-white/[.035] p-3"
          >
            <span className="text-sm font-bold text-white">{nome}</span>
            <strong className="mt-2 text-xl font-black text-green-400">
              R$ {valor}
            </strong>
            <small className="mb-3 text-white/75">Primeira mensalidade</small>
            <div className="mt-auto flex flex-wrap gap-1">
              <button
                type="button"
                onClick={() => copiar(url, nome)}
                className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-lg bg-[#b71632] px-2 font-semibold text-white hover:bg-[#d71d41]"
              >
                <Copy size={16} />
                Copiar link
              </button>
              <a
                href={url}
                target="_blank"
                rel="noopener noreferrer"
                className="grid size-11 place-items-center rounded-lg border border-white/20 text-white"
                aria-label={"Abrir checkout: " + nome}
              >
                <ExternalLink size={17} />
              </a>
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-2 px-4 pb-4 text-xs leading-relaxed text-white/75">
        <p>
          Descontos só na primeira cobrança. Renovação de R$ 50,00. Valores
          antes da taxa de serviço da Cakto.
        </p>
        <p>
          O cupom antigo capital20 também desconta nas renovações. Use prime20
          para descontar só na entrada.
        </p>
        <p>
          Comissões: o painel exibe o que a Cakto informa. A regra de 50%
          somente na primeira cobrança ainda precisa ser confirmada na
          plataforma.
        </p>
        {retorno && (
          <p role="status" className="font-bold text-white">
            {retorno}
          </p>
        )}
      </div>
    </section>
  );
}
