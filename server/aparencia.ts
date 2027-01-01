import { createHash } from "node:crypto";
import type { RequestHandler } from "express";
import { getPrimaryAdminId, getUserSettings } from "./db";

/** O papel de parede fica no banco como data URL (1,4 MB). Ele sai por um
 * endereço próprio, que o navegador guarda, em vez de ir junto em toda consulta. */
export const ROTA_FUNDO = "/api/fundo";
const VALIDADE = 60_000;
type Config = NonNullable<Awaited<ReturnType<typeof getUserSettings>>>;
type Aparencia = { config: Config | null; fundo: string; imagem: { tipo: string; dados: Buffer; versao: string } | null };

let guardada: { ate: number; valor: Promise<Aparencia> } | null = null;
export const esquecerAparencia = () => { guardada = null; };

export function separarFundo(fundo: string): Pick<Aparencia, "fundo" | "imagem"> {
  const partes = /^data:(image\/(?:png|jpeg|webp|gif|avif));base64,/.exec(fundo);
  if (!partes) return { fundo, imagem: null };
  const dados = Buffer.from(fundo.slice(partes[0].length), "base64");
  const versao = createHash("sha256").update(dados).digest("hex").slice(0, 32);
  return { fundo: `${ROTA_FUNDO}?v=${versao}`, imagem: { tipo: partes[1], dados, versao } };
}

async function ler(padrao: string): Promise<Aparencia> {
  const admin = await getPrimaryAdminId();
  const config = admin === undefined ? null : await getUserSettings(admin);
  return { config, ...separarFundo(config?.fundoUrl || padrao) };
}

export function aparencia(padrao: string): Promise<Aparencia> {
  if (guardada && guardada.ate > Date.now()) return guardada.valor;
  const atual = { ate: Date.now() + VALIDADE, valor: ler(padrao) };
  guardada = atual;
  atual.valor.catch(() => { if (guardada === atual) guardada = null; });
  return atual.valor;
}

/** Só responde a quem já recebeu o endereço com a versão exata da imagem. */
export const enviarFundo = (padrao: () => string): RequestHandler => async (req, res) => {
  try {
    const { imagem } = await aparencia(padrao());
    if (!imagem || req.query.v !== imagem.versao) return void res.status(404).set("Cache-Control", "no-store").end();
    res.set({ "Content-Type": imagem.tipo, "Cache-Control": "private, max-age=31536000, immutable", "X-Content-Type-Options": "nosniff" }).end(imagem.dados);
  } catch {
    res.status(503).set("Cache-Control", "no-store").end();
  }
};
