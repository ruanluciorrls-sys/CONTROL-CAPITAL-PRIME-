import { iniciarCobrancas } from "../mensalidade";
import { receberWebhookCakto } from "../caktoWebhook";
import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter, fundoPadrao } from "../routers";
import { enviarFundo, ROTA_FUNDO } from "../aparencia";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { iniciarAgendadorPush, executarTickAgendador } from "../push";
import { ensurePushTable, ensureReceitasTable, ensureRelatorioPrazo, ensureChavesPixTables, ensureOperadoresSchema } from "../db";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  const app = express();
  const server = createServer(app);
  // Um endereço só: com www a sessão seria outra e a pessoa apareceria deslogada.
  app.use((req, res, next) => {
    if (req.headers.host?.toLowerCase() !== "www.capitalprime.site") return next();
    res.redirect(308, `https://capitalprime.site${req.originalUrl}`);
  });
  app.post("/api/cakto/webhook", express.raw({ type:"application/json", limit:"256kb", inflate:false }), receberWebhookCakto);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  // Cron externo: dispara o agendador de notificações (acorda o servidor nos horários)
  app.get("/api/cron", async (_req, res) => {
    if (process.env.PRIME_AGENDADORES === "0") return void res.json({ ok: true, pausado: true });
    try {
      await executarTickAgendador();
      res.json({ ok: true, ts: new Date().toISOString() });
    } catch (e) {
      res.status(500).json({ ok: false, error: String(e) });
    }
  });
  app.get(ROTA_FUNDO, enviarFundo(fundoPadrao));
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
  });

  // A cópia de teste usa o mesmo banco: sem isto, avisos e cobranças sairiam em dobro.
  const agendar = process.env.PRIME_AGENDADORES !== "0";
  if (process.env.DATABASE_URL) {
    if (agendar) iniciarCobrancas();
    void ensureOperadoresSchema().catch(() => console.error("[Operadores] Não foi possível preparar as tabelas."));
  }

  // Push: cria a tabela automaticamente e inicia o agendador de avisos de prazo
  try {
    await ensurePushTable();
    await ensureReceitasTable();
    await ensureRelatorioPrazo();
    await ensureChavesPixTables();
    if (agendar) iniciarAgendadorPush();
  } catch (e) { console.error("[Push] Falha ao iniciar push:", e); }
}

startServer().catch(console.error);
