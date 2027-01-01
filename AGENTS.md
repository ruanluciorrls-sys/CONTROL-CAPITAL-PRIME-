# AGENTS.md — Guia para IAs · Capital Prime Control

> **Leia este arquivo inteiro antes de mexer no código.** Ele existe para que qualquer IA (Claude, GPT, Gemini, etc.) consiga continuar o trabalho sem quebrar nada e sem precisar redescobrir tudo. Mantenha-o atualizado quando fizer mudanças estruturais.

Última atualização: **2027-01-01** · Versão do app: **1.55.0** (ver [`CHANGELOG.md`](CHANGELOG.md)).

O layout comum mantém a rolagem nativa e a transição de rota em `PageFade`. As cenas GSAP ficam restritas às páginas carregadas sob demanda e respeitam movimento reduzido. Não esconda conteúdo aguardando animação nem condicione ações ou salvamento a ela.

`PrimeNavigation` compartilha ícones e grupos entre desktop e mobile, depois da filtragem de acesso em `App`. `PrimeAtmosphere` mantém o papel de parede do servidor e anima as estrelas acima dele. `usePrimeAmbient` segue a preferência de movimento do sistema por padrão e só permite ativação explícita do fundo neste navegador; não muda dados da conta nem reativa as outras animações.

---

**Marca oficial:** [Capital Prime 05A](MARCA.md). Usar o P de fita vermelha com coroa dourada de `client/public/icon.svg` em futuras telas, apresentações e materiais. Não recuperar a coroa isolada nem substituir por outra proposta sem pedido do titular.

## 1. Quem é o usuário (importante)

- **Ruan** — operador CPA (afiliado de casas de apostas). **Não é programador.**
- Fala **português do Brasil**. Descreve bugs por foto/print e em linguagem leiga.
- Quer resultado prático e visual, não explicação técnica longa. Vá direto ao ponto.
- **Sempre responda em português.** Todo texto de UI é em português.
- Ele opera no **PC** e quer ser avisado no **celular** em tempo real (daí a importância do push).

## 2. O que é o app

Painel full-stack que um operador CPA usa para controlar a operação:
- **Metas / Casas**: cada "casa" (plataforma de aposta) com login, link da conta-filha, meta, prazo.
- **Relatórios (Operação CPA)**: planilha onde se lançam os **ciclos** de cada meta.
- **Faturamento, Gastos/Despesas, Contas a sacar, Chaves PIX, Slots, Calendário de plataformas**.
- **Painel Admin** (só admin): cria usuários, controla assinatura (active/inactive/trial), reseta senha.
- **Operadores (piloto)**: exclusivamente o admin principal pode vincular contas comuns existentes e distribuir metas CPA/recarga. O operador usa a área Metas recebidas sem misturar com as operações pessoais.
- **PWA com Web Push**: instalável no celular, recebe notificações com o app fechado.

- **Premiações**: placas por faixa de faturamento (`shared/premiacoes.ts`, `server/premiacoes.ts`). Os valores são digitados pelo usuário, por isso o pedido passa pela análise do admin principal antes do pagamento.

### Conceitos do domínio (decore isto)
- **Casa / Meta**: a plataforma onde se opera. Tem `prazo` (data limite), `meta` (valor alvo), `media`.
- **Recarga**: quando `casa.metaRecarga` tem valor, o montante é esse valor em reais e não há meta de quantidade de DEPs. O campo Salário recebido usa `relatorio.cooperacao` e mantém a mesma fórmula de lucro.
- **Relatório**: vinculado a uma casa (`casaId`) + um `agente`. Contém `rows` (os ciclos) e `cooperacao`.
- **Ciclo** = **uma linha** da planilha do relatório. **Resultado do ciclo = `saque − depósito − redepósito + baú`** (no código: `calc = (d,r,s,b) => s - d - r + b`).
- **Lucro total do relatório** = soma dos `resultado` de todos os ciclos **+ `cooperacao`**.
- **Cooperação**: valor extra somado ao resultado final (acordo/bônus).
- **Reembolso**: o valor recebido fica separado de cooperação e dos ciclos. Só entra no resultado depois de concluído; a conclusão atualiza o relatório e a meta vinculada numa transação da conta.
- **Status de relatório**: `ativo` → `finalizado` → (pode `reutilizar` p/ voltar a `ativo`) · `lixeira`.
- **Status de casa**: `ativa` → `finalizada` · `lixeira`.

## 3. Stack & arquitetura

- **Frontend**: React 19 + Vite + TypeScript + TailwindCSS 4 + Radix UI. Estado de servidor via **tRPC v11 + React Query**.
- **Backend**: Express + **tRPC** (`server/routers.ts`) + **Drizzle ORM** sobre **PostgreSQL (Supabase)**.
- **Auth**: sessão por cookie JWT (`jose`), senha com `bcryptjs`. Procedures: `publicProcedure`, `protectedProcedure`, `adminProcedure`.
- **Push**: `web-push` (VAPID) + Service Worker (`client/public/sw.js`).
- **Deploy**: Docker / **Fly.io** (`fly.toml`) e/ou **Vercel** (`vercel.json`). Build: `vite build` + `esbuild` do servidor.

### Mapa de pastas
```
client/src/
  pages/         → telas (Dashboard, Relatorios, MinhasOperacoes, Faturamento, AdminPanel, etc.)
  components/    → RelatorioSpreadsheet (a planilha), NotificationCenter (o sino), MobileNav, etc.
  contexts/      → AppContext (estado global: casas, relatorios, settings + mutations tRPC)
  lib/           → trpc, push (assinatura push no navegador), types, navigate
  hooks/         → useAuth, usePageTransition, useAutoSave, etc.
server/
  routers.ts     → TODAS as rotas tRPC (a fonte de verdade da API)
  db.ts          → queries Drizzle
  push.ts        → envio de push + agendador de avisos de prazo
  _core/         → infra (trpc, context, sdk, cookies, vite) — NÃO mexer sem necessidade
drizzle/schema.ts → modelo do banco (Postgres)
shared/          → constantes compartilhadas client/server
CHANGELOG.md     → histórico de versões (mantenha!)
todo.md          → histórico de tarefas (legado, quase tudo concluído)
```

### Fluxo de dados (padrão a seguir)
1. UI chama um método do **`AppContext`** (`addRelatorio`, `updateRelatorio`, `finalizarRelatorio`...).
2. O context chama a **mutation tRPC** correspondente e reconcilia os dados. A finalização atualiza o cache com a confirmação do servidor sem baixar a lista inteira; se fechar a meta junto, ambas são gravadas na mesma transação.
3. O servidor (`routers.ts`) valida com **Zod**, chama o **`db.ts`**, retorna.
4. Dados financeiros são **privados por usuário** (`ctx.user.id`). O calendário combina as plataformas compartilhadas do administrador principal com as plataformas privadas de cada usuário. Slots e aparência são compartilhados.
5. A ordem dos cartões de relatórios ativos é uma preferência privada da conta (tabela `ordemRelatorios`), não parte da aparência compartilhada.
6. O feed por plataforma só expõe publicações conscientes dos operadores: avisos, jogos, observação, nome público e data. Não consulta relatórios de outras contas no cliente nem republica histórico privado.
7. O piloto de Operadores usa tabelas próprias (`operadores_vinculos`, `operadores_metas`) com RLS e filtro no servidor por gestor e operador. Não autorize outros administradores só pela UI. As gravações usam revisão para proteger contra sobrescrita entre abas. Salário não compõe o resultado da planilha.
8. O salário combinado do operador é informativo. A área não cadastra chaves Pix nem solicita ou registra pagamentos.
9. Relatório finalizado de Operadores é somente leitura. Um pedido não altera status ou valores; só o gestor principal pode aprovar e reabrir, avançando a revisão. Os resultados da equipe não são lançados automaticamente no Faturamento.
10. A Meta Global de Faturamento é privada por conta (`metas_faturamento`) e usa o saldo confirmado, após prejuízos e despesas, na própria vigência em dias de Brasília. O filtro de Visão Geral não muda a vigência da meta.
11. O resumo de Operadores soma resultados positivos e negativos somente de metas finalizadas. Filtros não alteram os totais. O Dashboard do admin principal consulta o agregado sem baixar as planilhas e o exibe separado do lucro pessoal.
12. Receitas manuais mantêm uma cópia do nome da casa para o Histórico; uma casa vinculada precisa ser da mesma conta. Descrição e jogos da receita são privados e não vão para o feed de plataformas. A comemoração da Meta Global tem um registro único para a configuração atual da conta.
13. O formulário de receita oferece o catálogo da aba Plataformas, preservando os vínculos antigos com casas e a entrada manual. Montante e DEP classificam a receita sem mudar seu valor. Os atalhos de jogos são derivados das receitas salvas da própria conta.
14. No piloto, somente o gestor arquiva, restaura e altera dados de acompanhamento. A lixeira preserva situação e ciclos, bloqueia acesso e edição pelo operador e retira a meta dos resumos. O acordo e o histórico de gestão nunca saem nas rotas do operador. A participação usa o percentual sobre o resultado positivo ou o valor da sobra informado pelo gestor, sem alterar planilhas, pagamentos ou Faturamento.
15. O Bloco de notas em Minhas Operações tem um texto privado por conta (`blocos_notas`, com RLS). O rascunho permanece em memória enquanto o painel está aberto, e a revisão no servidor evita sobrescrever alterações feitas em outra aba ou aparelho.
16. Blogueiros / Bônus mostra todo o histórico da mesma tabela de receitas manuais da conta, com filtro de origem. Somente os registros dessa origem admitem valores negativos e anotações do diário; novos lançamentos usam a data atual de Brasília. Cada linha entra uma vez nos totais; quantidade de DEPs e montante de referência não alteram valores.
17. A meta diária reutiliza o alvo e considera apenas o dia corrente de Brasília. Sua comemoração é registrada por dia sem alterar as vigências dos outros tipos.
18. A preferência privada de visibilidade de Operadores do gestor principal afeta apenas seu menu e o resumo no Dashboard, nunca os vínculos, o histórico ou o acesso da equipe.
19. A prévia de Operadores é separada das linhas confirmadas, pertence à meta e à revisão corrente e expira em um minuto. Só o operador responsável com vínculo ativo pode publicar, e só o gestor principal pode ler. Nunca use a prévia em cálculos de saldo, participação, fechamento ou Faturamento. Salvar ou arquivar a meta limpa a prévia.
20. `shared/faturamento-diario.ts` é a apuração em centavos usada por Dashboard, Faturamento e Meta Global: resultados de relatórios finalizados na data de fechamento em Brasília, mais as receitas manuais da conta, incluindo bônus e prejuízos do diário de blogueiros na data gravada. A meta usa o saldo após despesas, separado do lucro antes delas. Os filtros de Hoje/Ontem do histórico também seguem Brasília.
21. `finalizadoEm` é a data original do relatório e não se apaga na reabertura. A correção atualiza `atualizadoEm` e, ao fechar de novo, altera o saldo do dia original sem gerar um novo lançamento ou novo aviso de fechamento. Não deduza uma data original já perdida a partir da data da revisão.
22. A composição opcional de Blogueiros / Bônus guarda depósito, saque e pagamento recebido. O servidor grava apenas `saque + pagamento - depósito` como valor da linha, inclusive quando for zero. Valores manuais antigos continuam válidos, mas não podem sobrescrever o valor de uma operação calculada sem enviar a composição.
23. Em Recarga, `casa.salarioRecarga` é o valor sugerido para um novo relatório; `relatorio.cooperacao` continua sendo o valor usado na planilha. A ação de iniciar uma meta exclui casas não ativas, em reembolso ou com relatório fora da lixeira. A transação bloqueia a casa ao abrir a meta; importação e duplicação explícita continuam com seus fluxos próprios.
24. O Ranking é uma exceção de leitura agregada exclusiva do administrador principal, verificada na API. O saldo de usuários usa relatórios finalizados, receitas e despesas pessoais em dias de Brasília; a visão de plataformas usa só relatórios, agrupados pela plataforma vinculada. A API nunca retorna credenciais, e-mails ou ciclos.

## 4. Convenções (siga para manter consistência)

- **Idioma**: tudo em PT-BR (UI, toasts, nomes de variáveis de domínio como `casa`, `relatorio`, `prazo`).
- **Paleta navy + gold**: fundo `#070e20` / `#0f1e45`, dourado `#d4a017` / `#f59e0b`. Verde `#4ade80` (lucro), vermelho `#f87171` (prejuízo). Mantenha esse tema em qualquer tela nova.
- **Toasts** via `sonner` (canto inferior direito) — nunca `alert()`.
- **Mobile-first**: alvos de toque ≥ 44px; inputs com fonte ≥16px (evita zoom do iPhone); cuidado com overflow horizontal e flexbox encolhendo botões (use `shrink-0` em barras de abas roláveis).
- **Listas roláveis de abas**: `flex overflow-x-auto` + `shrink-0` nos itens (senão o texto trunca).
- **Popovers/menus**: renderize em **portal** (`createPortal`) com posição calculada por `getBoundingClientRect`, e **limite a altura ao espaço disponível** para nunca cortar fora da tela (ver `NotificationCenter.tsx`).
- **Push de eventos de operação é SERVER-SIDE** (em `server/routers.ts`, dentro das mutations `relatorios.create` e `relatorios.update`), **não no cliente**. Motivo: o PWA do celular guarda versão antiga em cache, e a lógica no cliente só rodaria a partir do aparelho que fez a ação. No servidor (Fly.io) sempre roda a versão nova e dispara para todos os aparelhos do usuário via `sendPushToUser`. Use **tag única** por evento. Helpers: `fmtBRL`, `nomeDaMeta` em `server/push.ts`.
  - **Meta iniciada** → em `relatorios.create`. A busca pelo nome e o envio do push acontecem após a gravação, sem bloquear a confirmação.
  - **Ciclo (lucro/prejuízo)** → em `relatorios.update`, quando uma linha passa a ter **saque** preenchido (o saque é o que gera o resultado). Dispara ao pôr o saque e **de novo se o resultado mudar** numa edição posterior (ex.: adicionou o baú depois). Não exige depósito. Não dispara em exclusão (renumera linhas).
  - **Meta finalizada** (lucro total) → em `relatorios.update` quando `status` vira `finalizado`. A entrega do push é iniciada após a gravação e não bloqueia a confirmação.
  - `trpc.push.notify`/`push.test` existem para testes manuais; o fluxo automático não depende deles.

## 5. Como rodar / construir

```bash
npm run dev      # desenvolvimento (tsx watch no servidor + vite)
npm run build    # vite build + esbuild do servidor → dist/
npm run start    # produção (node dist/index.js)
npm run check    # type-check (tsc) — ⚠ atualmente falha, ver Bugs conhecidos
npm test         # vitest — ⚠ alguns testes falham por env/setup
```
Variáveis de ambiente (Fly secrets / `.env`): `DATABASE_URL`/Supabase, `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`. Há fallback embutido para as chaves VAPID.

Produção precisa de `JWT_SECRET` aleatório com pelo menos 32 caracteres para iniciar sessões. Trocar esse segredo exige novo login de todos.

**Deploy (AUTOMÁTICO no `git push origin main`)**: não precisa deploy manual.
- **Frontend (Vercel)**: build automático a cada push.
- **Backend (Fly.io)**: GitHub Actions `.github/workflows/fly-deploy.yml` roda `flyctl deploy` a cada push. Depende do secret de repositório **`FLY_API_TOKEN`** (em GitHub → Settings → Secrets and variables → Actions).
- Se o deploy do Fly começar a falhar com exit code 1 no passo `flyctl deploy` (e o build local passa), o motivo mais provável é o **`FLY_API_TOKEN` expirado/ausente**. Correção: gerar novo token com `fly tokens create deploy -a cpa-report-2026` e atualizar o secret no GitHub.
- O app é **PWA com Service Worker** — após deploy do frontend, o usuário pode precisar **fechar e reabrir** o app no celular para pegar a versão nova (cache).
- O código é o mesmo para todos os usuários — qualquer melhoria chega a 100% deles no deploy.

---

## 6. 🐞 Bugs conhecidos / dívida técnica (auditoria 2026-06-18)

Ordenado por impacto. Itens marcados **[Quick]** são correções rápidas e seguras.

1. ~~**[Quick] `tsconfig.json` sem `target`**~~ ✅ **RESOLVIDO na v1.8.0** — adicionado `"target": "ES2020"` + exclusão de `*.test.tsx`. `npm run check` está verde.
2. **Prazo de relatório só em `localStorage`** (a coluna `prazo` foi removida do schema — ver `drizzle/schema.ts:67` e comentários em `server/routers.ts:196`). **Risco**: trocar de dispositivo ou limpar o cache **perde os prazos dos relatórios**. **Correção definitiva**: rodar `ALTER TABLE relatorios ADD COLUMN IF NOT EXISTS prazo text;`, reativar no schema/rotas e migrar os dados do localStorage.
3. **Testes quebrados**:
   - `MobileButton.test.tsx` / `MobileNav.test.tsx`: `@testing-library/react` não exporta `screen`/`fireEvent` no setup atual (provável incompatibilidade de versão/config do vitest).
   - `supabase.test.ts`: exige env vars (`SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`) — falha fora de produção. Deveria ser `skip` quando não houver env.
4. **Push vai para TODOS os aparelhos do usuário**, inclusive o desktop que disparou a ação (pode duplicar notificação na própria tela). Aceitável hoje. Melhoria: permitir excluir o endpoint de origem ou marcar preferência "só celular".
5. **`localStorage` como fonte de verdade** para vários estados (`relatorio-prazos-v1`, `relatorios-finalizados-em-v1`, `notificacoes-lidas-v1`). Não sincroniza entre dispositivos. Considerar migrar para o banco.
6. **`EditableCell` usa `new Function`** para avaliar expressões matemáticas digitadas (`server`/cliente). Funciona e é uso interno, mas é eval — validar a entrada antes de avaliar.
7. **`@ts-ignore` em `server/push.ts`** (web-push sem tipos). Menor — considerar `@types/web-push`.
8. **Sino: lista interna ainda não mostra "meta iniciada"/"ciclo"** (eventos transitórios vão só pro push). Se quiser histórico no sino, persistir esses eventos.

## 7. 🗺 Roadmap de melhorias futuras (priorizado)

> O operador pediu que outra IA possa pegar este roadmap e implementar. Cada item é independente.

### Prioridade ALTA (saúde do projeto)
- [x] ~~Corrigir `tsconfig` (target ES2020)~~ ✅ feito na v1.8.0.
- [x] ~~Persistir prazo de relatório no banco~~ ✅ v1.11.0 (coluna via ALTER automático + migração do localStorage).
- [ ] **Estabilizar a suíte de testes** (corrigir imports do testing-library; `skip` dos testes que dependem de env).

### Prioridade MÉDIA (valor pro operador)
- [ ] **Exportação em PDF de relatórios** (já estava no `todo.md` como desejado).
- [x] ~~Comparação entre períodos no Faturamento~~ ✅ v1.11.0 (mês vs mês anterior + tendência). _Falta projeção/mais métricas._
- [x] ~~Ordenação e paginação~~ ✅ v1.9.0 (Contas). _Falta aplicar em Relatórios Finalizados se necessário._
- [x] ~~Preferência "somente celular"~~ ✅ v1.9.0 (toggle no sino + filtro por device no servidor).
- [x] ~~Resumo diário no push~~ ✅ v1.9.0 (push_daily + envio ~20h Brasil).

### Prioridade BAIXA (refino)
- [x] ~~Histórico dos eventos de push no sino~~ ✅ v1.9.0 (ciclos via `push_log`).
- [x] ~~Bulk actions (finalizar vários relatórios)~~ ✅ v1.9.0.
- [~] Tema claro revisado — v1.9.0 melhorou o contraste; redesign completo do modo claro segue pendente (app é dark-first).

## 8. Regras para a IA que for editar

1. **Responda em PT-BR**, direto, com o que mudou e por quê. Sem aula de código.
2. **Não quebre o tema navy+gold** nem o idioma português da UI.
3. **Dados financeiros são privados por usuário**. Filtre por `ctx.user.id` no servidor. O administrador principal, identificado por `OWNER_OPEN_ID` ou pelo admin de menor ID, controla o catálogo compartilhado, a aparência e o Painel Admin. As plataformas privadas são editáveis pelo próprio usuário.
4. **Toda rota nova entra no `server/routers.ts`** com validação Zod; toda query no `db.ts`.
5. **Toda mudança de estado passa pelo `AppContext`** (não chame mutations soltas na UI sem necessidade).
6. **Atualize o `CHANGELOG.md`** (nova versão semântica) e, se mexer em arquitetura/conceito, **atualize este `AGENTS.md`**.
7. **Teste mentalmente o mobile** (375px) e o desktop. Cuidado com overflow e flexbox.
8. **Commit/push e deploy** só quando o usuário pedir. Mensagens de commit em PT-BR, no padrão `tipo: descrição` (ex.: `fix:`, `feat:`, `chore:`).
9. Em caso de dúvida sobre regra de negócio (o que é ciclo, como calcula lucro, prazo), **este arquivo é a referência**.
