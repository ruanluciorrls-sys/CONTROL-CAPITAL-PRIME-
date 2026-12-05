import { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { LockKeyhole, NotebookPen } from "lucide-react";
import { useBlocoNotas } from "@/contexts/BlocoNotasContext";
import { useConfirm } from "@/hooks/useConfirm";
import { LIMITE_BLOCO_NOTAS } from "@shared/bloco-notas";

const dataSalvamento = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo",
});
const botao = "min-h-11 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-muted disabled:opacity-50";

export default function BlocoNotas() {
  const editor = useBlocoNotas();
  const { ativar, consulta, falha, pendente, isPending, revisaoRemota } = editor;
  const { confirm, confirmEl } = useConfirm();
  const id = useId();
  useEffect(() => { ativar(); }, [ativar]);
  const nota = consulta.data;
  const status = falha === "conflito" ? "Há duas versões da nota"
    : isPending ? "Salvando..." : falha ? "Ainda não foi possível salvar"
    : pendente ? "Aguardando salvamento..." : nota?.salvoEm
      ? "Salvo em " + dataSalvamento.format(nota.salvoEm) : "Salvamento automático ativo";

  return <section aria-labelledby={id + "-titulo"}
    className="mx-auto max-w-5xl min-w-0 overflow-hidden rounded-2xl border border-[#d4a017]/25 bg-card">
    <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#d4a017]/20 bg-gradient-to-r from-[#14223d] to-[#0a1224] p-4 text-white sm:p-5">
      <div className="flex items-start gap-3">
        <span className="rounded-xl border border-[#d4a017]/35 bg-[#d4a017]/10 p-2.5 text-[#f3d078]">
          <NotebookPen size={21} aria-hidden="true" />
        </span>
        <div>
          <h2 id={id + "-titulo"} className="prime-page-heading text-xl font-bold">Bloco de notas</h2>
          <p className="mt-1 text-sm text-white/75">Anote lembretes, ideias ou pendências da operação.</p>
        </div>
      </div>
      <span className="inline-flex items-center gap-1.5 rounded-full border border-white/20 px-2.5 py-1 text-xs font-semibold text-white/85">
        <LockKeyhole size={13} aria-hidden="true" /> Privado
      </span>
    </header>
    <div className="space-y-3 p-4 sm:p-5">
      {!nota ? (consulta.isError
        ? <div role="alert" className="space-y-2 text-sm">
          <p>Não foi possível abrir suas anotações.</p>
          <button type="button" className={botao} onClick={() => void consulta.refetch()}>Tentar novamente</button>
        </div>
        : <p role="status" className="text-sm text-muted-foreground">Carregando suas anotações...</p>
      ) : <>
        <label htmlFor={id + "-texto"} className="text-sm font-semibold">Minhas anotações</label>
        <textarea id={id + "-texto"} value={editor.texto} maxLength={LIMITE_BLOCO_NOTAS}
          placeholder="Escreva aqui..."
          onChange={e => editor.alterarTexto(e.target.value)}
          onBlur={() => { if (!falha) void editor.gravar(); }}
          className="block min-h-56 w-full resize-y rounded-xl border border-border bg-background/80 px-3.5 py-3 text-base leading-relaxed focus-visible:outline-2 focus-visible:outline-[#d4a017] sm:min-h-80"
          aria-describedby={id + "-estado"} />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p id={id + "-estado"} role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
            <span aria-hidden="true" className={"h-2 w-2 rounded-full " + (falha || pendente ? "bg-amber-500" : "bg-emerald-500")} />
            {status}
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <span className="text-xs tabular-nums text-muted-foreground">{editor.texto.length.toLocaleString("pt-BR")} / {LIMITE_BLOCO_NOTAS.toLocaleString("pt-BR")}</span>
            {pendente && falha !== "conflito" && <button type="button" className={botao} disabled={isPending}
              onClick={() => void editor.gravar()}>{falha ? "Tentar salvar" : "Salvar agora"}</button>}
          </div>
        </div>
        {falha === "rede" && <p className="text-sm text-amber-500">Seu texto foi mantido nesta aba. Tente salvar novamente quando a conexão voltar.</p>}
        {falha === "conflito" && <div className="space-y-3 rounded-xl border border-amber-500/35 bg-amber-500/5 p-3 text-sm">
          <p>O bloco mudou em outra aba ou aparelho. Seu texto não foi descartado.</p>
          {revisaoRemota === undefined
            ? <button type="button" className={botao} disabled={consulta.isFetching}
              onClick={() => void consulta.refetch()}>{consulta.isFetching ? "Buscando versão salva..." : "Buscar versão salva"}</button>
            : <>
              <details>
                <summary className="cursor-pointer font-semibold">Ver versão salva</summary>
                <pre className="mt-2 max-h-44 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-background p-3 font-sans">
                  {nota.texto || "(Sem texto)"}
                </pre>
              </details>
              <div className="flex flex-wrap gap-2">
                <button type="button" className={botao} disabled={isPending} onClick={async () => {
                  if (await confirm({ mensagem: "Seu rascunho será descartado e o bloco mostrará o texto salvo na conta.", confirmar: "Usar versão salva" })) editor.usarVersaoSalva();
                }}>Usar versão salva</button>
                <button type="button" className={botao} disabled={isPending} onClick={async () => {
                  if (await confirm({ mensagem: "Seu rascunho substituirá a versão salva na conta.", confirmar: "Substituir versão salva", perigo: true })) void editor.gravar(revisaoRemota);
                }}>Salvar meu texto</button>
              </div>
            </>}
        </div>}
      </>}
    </div>
    {confirmEl && createPortal(confirmEl, document.body)}
  </section>;
}
