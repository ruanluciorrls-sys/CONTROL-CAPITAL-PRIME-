// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";

const db = vi.hoisted(() => ({ createCasa: vi.fn(), updateCasa: vi.fn(), createRelatorio: vi.fn() }));
const push = vi.hoisted(() => ({ nomeDaMeta: vi.fn(), sendPushToUser: vi.fn() }));
vi.mock("./db", async importOriginal => ({ ...await importOriginal<typeof import("./db")>(), ...db }));
vi.mock("./push", async importOriginal => ({ ...await importOriginal<typeof import("./push")>(), ...push }));
vi.mock("./storage", () => ({ supabaseUploadJSON: vi.fn() }));

import { appRouter } from "./routers";

const now = new Date();
const caller = appRouter.createCaller({
  req: {} as TrpcContext["req"],
  res: {} as TrpcContext["res"],
  user: {
    id: 7, role: "user", name: "Teste", openId: "teste", email: null, passwordHash: null,
    loginMethod: null, subscriptionStatus: "active", subscriptionExpiresAt: null, isActive: 1,
    createdAt: now, updatedAt: now, lastSignedIn: now,
  },
});

describe("Meta de recarga", () => {
  it("grava o valor separado na conta ativa e aceita o CPA anterior", async () => {
    db.createCasa.mockImplementation(async input => input);
    await expect(caller.casas.create({ nome: "Recarga", metaRecarga: "8000.50", salarioRecarga: "300.50" }))
      .resolves.toMatchObject({ userId: 7, metaRecarga: "8000.50", salarioRecarga: "300.50" });
    await expect(caller.casas.create({ nome: "CPA", meta: "40", media: "50" })).resolves.toMatchObject({ userId: 7, meta: "40", media: "50" });
  });

  it("permite voltar ao CPA e rejeita valores fora do formato monetario", async () => {
    for (const metaRecarga of ["0", "-10", "10.001", "100000000", "NaN"]) {
      await expect(caller.casas.update({ id: "casa", metaRecarga })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    for (const salarioRecarga of ["-10", "10.001", "100000000", "NaN"]) {
      await expect(caller.casas.update({ id: "casa", salarioRecarga })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    }
    expect(db.updateCasa).not.toHaveBeenCalled();
    await caller.casas.update({ id: "casa", metaRecarga: null });
    expect(db.updateCasa).toHaveBeenCalledWith("casa", 7, { metaRecarga: null });
  });
});

describe("Criação de relatório", () => {
  const entrada = { casaId: "casa", prazo: "2026-12-15", iniciarMeta: true, cooperacao: "225", rows: [] };

  it.each(["nomeDaMeta", "sendPushToUser"] as const)(
    "só confirma a gravação e não espera por %s ao iniciar a meta",
    async espera => {
      let salvar!: () => void;
      let liberarAviso!: (valor: string) => void;
      const gravacao = new Promise<void>(resolve => { salvar = resolve; });
      const aviso = new Promise<string>(resolve => { liberarAviso = resolve; });
      db.createRelatorio.mockReset().mockImplementationOnce(async dados => { await gravacao; return { ...dados, id: "rel-criado" }; });
      push.nomeDaMeta.mockReset().mockResolvedValue("Casa");
      push.sendPushToUser.mockReset().mockResolvedValue(undefined);
      push[espera].mockReturnValueOnce(aviso);
      const confirmado = vi.fn();
      const criando = caller.relatorios.create(entrada).then(confirmado);
      try {
        await vi.waitFor(() => expect(db.createRelatorio).toHaveBeenCalledWith(expect.objectContaining({ userId: 7, cooperacao: "225" }), true));
        expect(confirmado).not.toHaveBeenCalled();
        expect(push.nomeDaMeta).not.toHaveBeenCalled();
        salvar();

        await vi.waitFor(() => expect(confirmado).toHaveBeenCalledWith(expect.objectContaining({
          id: "rel-criado", status: "ativo", prazoInput: entrada.prazo, cooperacao: "225",
        })));
        expect(push[espera]).toHaveBeenCalled();
        liberarAviso("Casa");
        await vi.waitFor(() => expect(push.sendPushToUser).toHaveBeenCalledWith(7, expect.objectContaining({
          tag: "meta-iniciada-rel-criado", body: "Casa começou agora.",
        })));
        expect(push.sendPushToUser).toHaveBeenCalledTimes(1);
      } finally {
        salvar();
        liberarAviso("Casa");
        await criando;
      }
    },
  );

  it("não envia aviso se o banco rejeitar a criação", async () => {
    push.nomeDaMeta.mockClear();
    push.sendPushToUser.mockClear();
    db.createRelatorio.mockRejectedValueOnce(new Error("Falha ao gravar"));
    await expect(caller.relatorios.create(entrada)).rejects.toThrow("Falha ao gravar");
    expect(push.nomeDaMeta).not.toHaveBeenCalled();
    expect(push.sendPushToUser).not.toHaveBeenCalled();
  });
});
