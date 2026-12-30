import { createRoot } from "react-dom/client";
import { httpBatchLink } from "@trpc/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import superjson from "superjson";
import { trpc } from "@/lib/trpc";
import Login from "@/pages/Login";
import "../index.css";
import "../prime-identity.css";
import "./identidade.css";

document.documentElement.dataset.primeTeste = "on";
document.documentElement.classList.add("dark");
const cache = new QueryClient();
const cliente = trpc.createClient({ links: [httpBatchLink({ url: "/api/trpc", transformer: superjson })] });
createRoot(document.getElementById("root")!).render(
  <trpc.Provider client={cliente} queryClient={cache}>
    <QueryClientProvider client={cache}>
      <div className="cp-acesso">Prévia privada · Administrador principal</div>
      <Login />
    </QueryClientProvider>
  </trpc.Provider>
);
