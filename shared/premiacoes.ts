import { z } from "zod";

/** Faixas em reais. As imagens são o modelo 3D da placa, sem o nome da pessoa. */
export const PLACAS = [
  { nivel: 10_000, titulo: "Bronze", faixa: "10 mil", imagem: "/placas/10-mil.webp" },
  { nivel: 20_000, titulo: "Prata", faixa: "20 mil", imagem: "/placas/20-mil.webp" },
  { nivel: 30_000, titulo: "Ouro", faixa: "30 mil", imagem: "/placas/30-mil.webp" },
  { nivel: 40_000, titulo: "Safira", faixa: "40 mil", imagem: "/placas/40-mil.webp" },
  { nivel: 50_000, titulo: "Esmeralda", faixa: "50 mil", imagem: "/placas/50-mil.webp" },
  { nivel: 100_000, titulo: "Diamante", faixa: "100 mil", imagem: "/placas/100-mil.webp" },
  { nivel: 500_000, titulo: "Black", faixa: "500 mil", imagem: "/placas/500-mil.webp" },
  { nivel: 1_000_000, titulo: "Rubi", faixa: "1 milhão", imagem: "/placas/1-milhao.webp" },
] as const;

export type Placa = (typeof PLACAS)[number];
export const placaDoNivel = (nivel: number) => PLACAS.find(p => p.nivel === nivel);
export const nomeDaPlaca = (p: Placa) => `R$ ${p.faixa}`;

export const SITUACOES_PLACA = ["analise", "aguardando_pagamento", "producao", "enviada", "recusada"] as const;
export type SituacaoPlaca = (typeof SITUACOES_PLACA)[number];

const nivel = z.number().int().refine(n => !!placaDoNivel(n), "Faixa inválida.");
const texto = (min: number, max: number, aviso: string) => z.string().trim().min(min, aviso).max(max, aviso);
const soDigitos = (valor: string) => valor.replace(/\D/g, "");

export const entregaInput = z.object({
  destinatario: texto(3, 80, "Informe quem vai receber."),
  telefone: z.string().transform(soDigitos).refine(v => /^\d{10,11}$/.test(v), "Informe o telefone com DDD."),
  cep: z.string().transform(soDigitos).refine(v => /^\d{8}$/.test(v), "Informe um CEP com 8 números."),
  rua: texto(3, 120, "Informe a rua."),
  numero: texto(1, 15, "Informe o número, ou S/N."),
  complemento: z.string().trim().max(80),
  bairro: texto(2, 80, "Informe o bairro."),
  cidade: texto(2, 80, "Informe a cidade."),
  uf: z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Informe o estado com 2 letras."),
}).strict();
export type EntregaPlaca = z.infer<typeof entregaInput>;

export const solicitarPlacaInput = z.object({
  nivel,
  nomePlaca: texto(2, 28, "O nome na placa precisa ter de 2 a 28 caracteres."),
  entrega: entregaInput,
}).strict();

const pagamentoCakto = z.string().trim().max(500).refine(valor => {
  try {
    const u = new URL(valor);
    return u.protocol === "https:" && u.hostname === "pay.cakto.com.br" && u.pathname.length > 1 && !u.username && !u.password && !u.port;
  } catch { return false; }
}, "Use o link de pagamento da Cakto, que começa com https://pay.cakto.com.br/.");

/** taxaCentavos nulo fecha os pedidos da faixa. */
export const taxaPlacaInput = z.object({
  nivel,
  taxaCentavos: z.number().int().min(100).max(1_000_000).nullable(),
  link: pagamentoCakto.nullable(),
}).strict().refine(t => (t.taxaCentavos === null) === (t.link === null), "Informe a taxa e o link de pagamento juntos.");

const pedido = z.number().int().positive();
export const gerirPlacaInput = z.discriminatedUnion("acao", [
  z.object({ id: pedido, acao: z.literal("aprovar") }).strict(),
  z.object({ id: pedido, acao: z.literal("recusar"), motivo: texto(3, 200, "Explique o motivo da recusa.") }).strict(),
  z.object({ id: pedido, acao: z.literal("pago") }).strict(),
  z.object({ id: pedido, acao: z.literal("enviar"), rastreio: texto(5, 60, "Informe o código de rastreio.") }).strict(),
]);
