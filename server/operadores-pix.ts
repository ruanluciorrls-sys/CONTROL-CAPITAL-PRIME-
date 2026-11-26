import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { TRPCError } from "@trpc/server";

function chave() {
  const segredo = process.env.OPERADORES_PIX_KEY ?? "";
  if (!/^[a-f0-9]{64}$/i.test(segredo)) {
    throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Cadastro Pix temporariamente indisponível." });
  }
  return Buffer.from(segredo, "hex");
}

export function protegerPix(valor: string, vinculo: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", chave(), iv);
  cipher.setAAD(Buffer.from(vinculo));
  const dados = Buffer.concat([cipher.update(valor, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), dados]).toString("base64url");
}

export function lerPixProtegido(valor: string, vinculo: string) {
  const buffer = Buffer.from(valor, "base64url");
  const decipher = createDecipheriv("aes-256-gcm", chave(), buffer.subarray(0, 12));
  decipher.setAAD(Buffer.from(vinculo));
  decipher.setAuthTag(buffer.subarray(12, 28));
  return Buffer.concat([decipher.update(buffer.subarray(28)), decipher.final()]).toString("utf8");
}
