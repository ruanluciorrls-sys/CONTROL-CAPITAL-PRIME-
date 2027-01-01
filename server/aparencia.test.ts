import { beforeEach, describe, expect, it, vi } from "vitest";

const db = vi.hoisted(() => ({ getPrimaryAdminId: vi.fn(), getUserSettings: vi.fn() }));
vi.mock("./db", () => db);
import { aparencia, enviarFundo, esquecerAparencia, separarFundo } from "./aparencia";

const png = Buffer.from("imagem de teste");
const dataUrl = `data:image/png;base64,${png.toString("base64")}`;
const pedir = async (v?: string) => {
  const r = { codigo: 200, cabecalhos: {} as Record<string, string>, corpo: undefined as unknown };
  const res = {
    status(c: number) { r.codigo = c; return res; },
    set(a: string | Record<string, string>, b?: string) { Object.assign(r.cabecalhos, typeof a === "string" ? { [a]: b } : a); return res; },
    end(c?: unknown) { r.corpo = c; return res; },
  };
  await enviarFundo(() => "")({ query: { v } } as never, res as never, vi.fn());
  return r;
};

describe("papel de parede fora das consultas", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    esquecerAparencia();
    db.getPrimaryAdminId.mockResolvedValue(1);
    db.getUserSettings.mockResolvedValue({ fundoUrl: dataUrl });
  });

  it("troca a imagem embutida por um endereço curto e preserva os demais", () => {
    expect(separarFundo(dataUrl).fundo).toMatch(/^\/api\/fundo\?v=[0-9a-f]{32}$/);
    expect(separarFundo("/fundo.png")).toEqual({ fundo: "/fundo.png", imagem: null });
    expect(separarFundo("data:image/svg+xml;base64,AAAA").imagem).toBeNull();
  });

  it("consulta o banco uma vez e lê de novo depois de uma mudança", async () => {
    await Promise.all([aparencia(""), aparencia("")]);
    expect(db.getUserSettings).toHaveBeenCalledTimes(1);
    esquecerAparencia();
    await aparencia("");
    expect(db.getUserSettings).toHaveBeenCalledTimes(2);
  });

  it("não guarda uma falha do banco", async () => {
    db.getUserSettings.mockRejectedValueOnce(new Error("fora"));
    await expect(aparencia("")).rejects.toThrow("fora");
    await expect(aparencia("")).resolves.toMatchObject({ imagem: { tipo: "image/png" } });
  });

  it("envia a imagem só com a versão certa", async () => {
    const versao = separarFundo(dataUrl).imagem!.versao;
    const certa = await pedir(versao);
    expect(certa.corpo).toEqual(png);
    expect(certa.cabecalhos["Cache-Control"]).toContain("immutable");
    expect(await pedir("outra")).toMatchObject({ codigo: 404, corpo: undefined });
    expect((await pedir()).codigo).toBe(404);
  });
});
