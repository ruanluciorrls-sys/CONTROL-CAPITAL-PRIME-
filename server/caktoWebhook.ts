import type { RequestHandler } from "express";
import {
  assinaturaValida,
  abrirCakto,
  enviarAcessoCakto,
  podeConfigurarCakto,
} from "./cakto";
import { normalizarEventoCakto } from "./caktoEvento";
import { configCakto, registrarEventoCakto } from "./db";

// Este endpoint precisa receber o Buffer original, antes do express.json.
export const receberWebhookCakto: RequestHandler = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  if (!Buffer.isBuffer(req.body)) {
    res.sendStatus(415);
    return;
  }
  const instante = req.get("x-cakto-timestamp") ?? "";
  const assinatura = req.get("x-cakto-signature") ?? "";
  if (!instante || !assinatura) {
    res.sendStatus(401);
    return;
  }
  try {
    const cfg = await configCakto();
    if (!cfg || !podeConfigurarCakto()) {
      res.sendStatus(503);
      return;
    }
    if (
      !assinaturaValida(req.body, instante, assinatura, abrirCakto(cfg.segredo))
    ) {
      res.sendStatus(401);
      return;
    }
    let body;
    try {
      body = JSON.parse(req.body.toString("utf8"));
    } catch {
      res.sendStatus(400);
      return;
    }
    if (!body || typeof body.event !== "string") {
      res.sendStatus(400);
      return;
    }
    if (
      body.test === true ||
      body.data?.test === true ||
      body.data?.is_test === true ||
      body.data?.isTest === true ||
      String(body.data?.product?.id) !== cfg.produtoId
    ) {
      res.sendStatus(204);
      return;
    }
    const evento = normalizarEventoCakto(body);
    if (!evento) {
      res.sendStatus(422);
      return;
    }
    if (
      evento.status === "aprovado" &&
      (body.data.status !== "paid" ||
        evento.valorCentavos < 1 ||
        !body.data.paidAt)
    ) {
      res.sendStatus(422);
      return;
    }
    const convite = await registrarEventoCakto(evento, cfg);
    if (convite) await enviarAcessoCakto(evento.email, convite);
    res.sendStatus(204);
  } catch {
    // Não registrar corpo, identificadores, tokens ou erros com parâmetros do banco.
    res.sendStatus(503);
  }
};
