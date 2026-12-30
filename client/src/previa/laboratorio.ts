import type { TRPCLink } from "@trpc/client";
import { TRPCClientError } from "@trpc/client";
import { observable } from "@trpc/server/observable";
import superjson from "superjson";
import type { AppRouter } from "../../../server/routers";
import type { Plataforma } from "@/lib/plataformas";
import type { ReceitaManual, DadosReceitaManual } from "@/pages/FaturamentoReceitas";
import { calcularComposicaoReceita } from "@shared/receitas-manuais";
import { normalizarBuscaRelatorio } from "@/lib/visaoRelatorios";

type Rascunho = { receitas: ReceitaManual[]; plataformas: Plataforma[]; removidas: string[] };
const vazio = (): Rascunho => ({ receitas: [], plataformas: [], removidas: [] });
const prefixo = "prime:previa-149:";
const testeId = () => "teste:" + crypto.randomUUID();

export function simular(rota: string, dados: unknown, copia: Rascunho, catalogo: Plataforma[], userId: number) {
  if (rota === "plataformas.update" || rota === "plataformas.delete") {
    const { id, nome, diasPrazo, dia } = dados as Plataforma;
    let pos = copia.plataformas.findIndex(p => p.id === id);
    if (pos === -1 && rota === "plataformas.update") {
      const original = catalogo.find(p => p.id === id);
      if (original) pos = copia.plataformas.push({ ...original }) - 1;
    }
    if (pos === -1 || (rota === "plataformas.delete" && !id.startsWith("teste:"))) throw Error("Edite apenas as casas criadas nesta aba de teste.");
    if (rota === "plataformas.delete") {
      if (copia.receitas.some(item => item.plataformaId === id)) throw Error("A plataforma ainda tem lançamentos de teste vinculados.");
      copia.plataformas.splice(pos, 1);
    } else {
      if (!nome.trim() || !dia || !Number.isInteger(diasPrazo) || diasPrazo < 0) throw Error("Confira os dados da plataforma.");
      if ([...copia.plataformas, ...catalogo].some(p => p.id !== id && normalizarBuscaRelatorio(p.nome) === normalizarBuscaRelatorio(nome))) throw Error("Esta plataforma já existe.");
      copia.plataformas[pos] = { ...copia.plataformas[pos], nome: nome.trim().toUpperCase(), dia, diasPrazo };
    }
    return { success: true };
  }
  if (rota === "plataformas.create") {
    const { nome, dia, diasPrazo } = dados as Plataforma;
    if (!nome.trim() || !dia || !Number.isInteger(diasPrazo) || diasPrazo < 0) throw Error("Confira os dados da plataforma.");
    const existente = [...copia.plataformas, ...catalogo].find(c => normalizarBuscaRelatorio(c.nome) === normalizarBuscaRelatorio(nome));
    if (existente) return existente;
    const nova = { nome, dia, diasPrazo, id: testeId(), pessoal: true };
    copia.plataformas.unshift(nova);
    return nova;
  }
  const { id, casa, ...campos } = dados as DadosReceitaManual & { id?: string };
  if (rota === "receitas.delete" && id) {
    copia.receitas = copia.receitas.filter(r => r.id !== id);
    if (!id.startsWith("teste:") && !copia.removidas.includes(id)) copia.removidas.push(id);
    return { success: true };
  }
  if (rota === "receitas.create" || rota === "receitas.update") {
    const anterior = id ? copia.receitas.find(r => r.id === id) : null;
    const valor = campos.composicao ? calcularComposicaoReceita(campos.composicao).valor : campos.valor;
    if (!valor || !Number.isFinite(Number(valor))) throw Error("Confira o valor.");
    const plat = casa?.tipo === "plataforma" ? [...copia.plataformas, ...catalogo].find(p => p.id === casa.id) : null;
    if (casa?.tipo === "plataforma" && !plat) throw Error("Selecione novamente a casa no calendário.");
    const receita = {
      ...anterior, ...campos, valor, id: id || testeId(), userId, criadoEm: anterior?.criadoEm ?? new Date(),
      origem: anterior?.origem ?? campos.origem ?? "manual",
      ...(casa !== undefined && { plataformaId: plat?.id ?? null, casaId: casa?.tipo === "existente" ? casa.id : null,
        casaNome: plat?.nome ?? (casa?.tipo === "manual" ? casa.nome : null) }),
    };
    copia.receitas = [receita as ReceitaManual, ...copia.receitas.filter(r => r.id !== receita.id)];
    return id ? { success: true, receita } : receita;
  }
  throw Error("Ação disponível apenas no painel normal. A prévia não grava em produção.");
}

// A API da prévia também bloqueia mutações no servidor. Este link mantém os
// lançamentos de teste fora dos dados reais e do catálogo compartilhado.
export const laboratorio: TRPCLink<AppRouter> = () => {
  let conta = 0;
  let catalogo: Plataforma[] = [];
  let originais: ReceitaManual[] = [];
  const ler = (): Rascunho => {
    const dados = conta && sessionStorage.getItem(prefixo + conta);
    return dados ? superjson.parse(dados) : vazio();
  };
  return ({ op, next }) => observable(observer => {
    if (op.type === "mutation" && op.path !== "auth.logout") {
      try {
        if (!conta) throw Error("Abra a prévia com o administrador principal.");
        const copia = ler();
        if (op.path === "receitas.update") {
          const { id } = op.input as { id: string };
          const antiga = originais.find(item => item.id === id);
          if (antiga && !copia.receitas.some(r => r.id === id)) copia.receitas.push(antiga);
        }
        const data = simular(op.path, op.input, copia, catalogo, conta);
        sessionStorage.setItem(prefixo + conta, superjson.stringify(copia));
        observer.next({ result: { data } });
        observer.complete();
      } catch (e) { observer.error(TRPCClientError.from(e as Error)); }
      return;
    }
    const sub = next(op).subscribe({
      next(msg) {
        if (!("data" in msg.result)) return observer.next(msg);
        const data = msg.result.data;
        if (op.path === "auth.me") {
          const perfil = data as { id?: number; isPrimaryAdmin?: boolean } | null;
          conta = perfil?.isPrimaryAdmin === true ? perfil.id ?? 0 : 0;
        }
        if (op.path === "auth.logout") {
          if (conta) sessionStorage.removeItem(prefixo + conta);
          conta = 0;
        }
        if (op.path === "plataformas.list" && Array.isArray(data)) {
          catalogo = data;
          const locais = ler().plataformas;
          const ids = new Set(locais.map(p => p.id));
          msg = { ...msg, result: { data: [...locais, ...catalogo.filter(p => !ids.has(p.id))] } };
        }
        if (op.path === "receitas.list" && Array.isArray(data)) {
          originais = data;
          const copia = ler();
          const ocultas = new Set([...copia.removidas, ...copia.receitas.map(r => r.id)]);
          msg = { ...msg, result: { data: [...copia.receitas, ...originais.filter(r => !ocultas.has(r.id))] } };
        }
        observer.next(msg);
      },
      error: err => observer.error(err),
      complete: () => observer.complete(),
    });
    return () => sub.unsubscribe();
  });
};
