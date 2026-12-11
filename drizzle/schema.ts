import { integer, pgEnum, pgTable, serial, text, timestamp, varchar, decimal, jsonb, date, boolean } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { index, primaryKey, foreignKey, bigint } from "drizzle-orm/pg-core";
import type { AcordoOperador, EventoGestaoOperador, LinhaOperador, PreviaOperador } from "../shared/operadores";
import type { MetaFaturamento } from "../shared/meta-faturamento";
import type { ComposicaoReceita, OrigemReceita, TipoReceitaManual } from "../shared/receitas-manuais";

// Enums PostgreSQL
export const roleEnum = pgEnum("role", ["user", "admin"]);
export const subscriptionStatusEnum = pgEnum("subscriptionStatus", ["active", "inactive", "trial"]);
export const casaStatusEnum = pgEnum("casa_status", ["ativa", "finalizada", "lixeira"]);
export const relatorioStatusEnum = pgEnum("relatorio_status", ["ativo", "finalizado", "lixeira"]);
export const contaStatusEnum = pgEnum("conta_status", ["sacado", "sacando", "bloqueado"]);

/**
 * Core user table backing auth flow.
 */
export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  /** Legacy OAuth identifier. Kept for compatibility. */
  openId: varchar("openId", { length: 64 }).unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }).unique(),
  passwordHash: text("passwordHash"),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: roleEnum("role").default("user").notNull(),
  /** Subscription status: active = liberado, inactive = bloqueado, trial = período de teste */
  subscriptionStatus: subscriptionStatusEnum("subscriptionStatus").default("trial").notNull(),
  subscriptionExpiresAt: timestamp("subscriptionExpiresAt"),
  isActive: integer("isActive").default(1).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const blocosNotas = pgTable("blocos_notas", {
  userId: integer("user_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  texto: text("texto").notNull(),
  revisao: integer("revisao").notNull(),
  salvoEm: timestamp("salvo_em").notNull(),
});

export const metasFaturamento = pgTable("metas_faturamento", {
  userId: integer("user_id").primaryKey().references(() => users.id),
  meta: jsonb("meta").$type<MetaFaturamento>().notNull(),
  avisoExibido: boolean("aviso_exibido").notNull().default(false),
  avisoDiarioEm: date("aviso_diario_em"),
});

export const preferenciasOperadores = pgTable("preferencias_operadores", {
  gestorId: integer("gestor_id").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  visivel: boolean("visivel").notNull().default(true),
});

export const operadoresVinculos = pgTable("operadores_vinculos", {
  gestorId: integer("gestor_id").notNull().references(() => users.id),
  operadorId: integer("operador_id").notNull().references(() => users.id),
  ativo: boolean("ativo").notNull().default(true),
}, t => [primaryKey({ columns: [t.gestorId, t.operadorId] })]);

export const operadoresMetas = pgTable("operadores_metas", {
  id: varchar("id", { length: 64 }).primaryKey(),
  gestorId: integer("gestor_id").notNull(),
  operadorId: integer("operador_id").notNull(),
  nome: text("nome").notNull(),
  plataforma: text("plataforma").notNull(),
  link: text("link"),
  prazo: date("prazo").notNull(),
  quantidade: integer("quantidade"),
  alvo: integer("alvo").notNull(),
  salario: integer("salario").notNull(),
  receita: integer("receita").notNull().default(0),
  resultado: bigint("resultado", { mode: "number" }).notNull().default(0),
  depositado: bigint("depositado", { mode: "number" }).notNull().default(0),
  depositos: integer("depositos").notNull().default(0),
  status: text("status").$type<"enviada" | "andamento" | "finalizada">().notNull().default("enviada"),
  linhas: jsonb("linhas").$type<LinhaOperador[]>().notNull().default([]),
  previa: jsonb("previa").$type<PreviaOperador>(),
  revisao: integer("revisao").notNull().default(0),
  pedidoEdicaoEm: timestamp("pedido_edicao_em"),
  motivoEdicao: text("motivo_edicao"),
  edicaoLiberadaEm: timestamp("edicao_liberada_em"),
  lixeiraEm: timestamp("lixeira_em"),
  acordo: jsonb("acordo").$type<AcordoOperador>(),
  historicoGestao: jsonb("historico_gestao").$type<EventoGestaoOperador[]>().notNull().default([]),
  atualizadaEm: timestamp("atualizada_em").notNull().defaultNow(),
}, t => [
  foreignKey({ columns: [t.gestorId, t.operadorId], foreignColumns: [operadoresVinculos.gestorId, operadoresVinculos.operadorId] }),
  index("operadores_metas_vinculo").on(t.gestorId, t.operadorId),
]);

// Tabela de casas
export const casas = pgTable("casas", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  nome: text("nome").notNull(),
  login: text("login"),
  senha: text("senha"),
  redeNome: text("redeNome"), // rede do calendário (VOY, EK...) — usada pra lembrar jogos por rede (ALTER automático)
  media: text("media"),
  linkCasa: text("linkCasa"),
  linkContaFina: text("linkContaFina"),
  meta: decimal("meta", { precision: 10, scale: 2 }),
  metaRecarga: decimal("metaRecarga", { precision: 10, scale: 2 }),
  salarioRecarga: decimal("salarioRecarga", { precision: 10, scale: 2 }),
  prazo: text("prazo"),
  dataInicio: date("dataInicio"),
  dataFim: date("dataFim"),
  status: casaStatusEnum("status").default("ativa").notNull(),
  reembolso: text("reembolso"), // null | 'pendente' | 'concluido' (ALTER automático)
  reembolsadoEm: timestamp("reembolsadoEm"),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

export type Casa = typeof casas.$inferSelect;
export type InsertCasa = Omit<typeof casas.$inferInsert, 'id' | 'userId' | 'criadoEm' | 'atualizadoEm'> & {
  id: string;
  userId: number;
};

// Tabela de relatórios
export const relatorios = pgTable("relatorios", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  casaId: varchar("casaId", { length: 64 }).notNull(),
  agente: text("agente").notNull(),
  status: relatorioStatusEnum("status").default("ativo").notNull(),
  prazo: text("prazo"), // coluna criada via ALTER automático (ensureRelatorioPrazo)
  finalizadoEm: timestamp("finalizadoEm"), // quando foi finalizado (ALTER automático)
  etiqueta: text("etiqueta"), // etiquetas (separadas por vírgula) exibidas no card (ALTER automático)
  jogos: text("jogos"), // jogos feitos na cooperação, anotados ao finalizar (ALTER automático)
  valorReembolso: decimal("valorReembolso", { precision: 10, scale: 2 }),
  reembolso: text("reembolso"), // null | 'pendente' | 'concluido' (ALTER automático)
  reembolsadoEm: timestamp("reembolsadoEm"),
  rows: jsonb("rows").$type<Array<Record<string, unknown>>>().notNull(),
  cooperacao: decimal("cooperacao", { precision: 10, scale: 2 }).default("0").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

export type Relatorio = typeof relatorios.$inferSelect;
export type InsertRelatorio = Omit<typeof relatorios.$inferInsert, 'id' | 'userId' | 'criadoEm' | 'atualizadoEm'> & {
  id: string;
  userId: number;
};

// Relações
export const usersRelations = relations(users, ({ many }) => ({
  casas: many(casas),
  relatorios: many(relatorios),
}));

export const casasRelations = relations(casas, ({ one, many }) => ({
  user: one(users, { fields: [casas.userId], references: [users.id] }),
  relatorios: many(relatorios),
}));

export const relatoriosRelations = relations(relatorios, ({ one }) => ({
  user: one(users, { fields: [relatorios.userId], references: [users.id] }),
  casa: one(casas, { fields: [relatorios.casaId], references: [casas.id] }),
}));

// Tabela de contas
export const contas = pgTable("contas", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  usuario: text("usuario").notNull(),
  senha: text("senha"),
  valor: decimal("valor", { precision: 10, scale: 2 }),
  casa: text("casa"),
  maquina: text("maquina"), // onde a conta está (PC 1, PC 2...) — ALTER automático
  status: contaStatusEnum("status").default("sacando").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

export type Conta = typeof contas.$inferSelect;
export type InsertConta = Omit<typeof contas.$inferInsert, 'id' | 'userId' | 'criadoEm' | 'atualizadoEm'> & {
  id: string;
  userId: number;
  casa?: string;
};

export const contasRelations = relations(contas, ({ one }) => ({
  user: one(users, { fields: [contas.userId], references: [users.id] }),
}));

// Tabela de configuracoes do usuario
export const userSettings = pgTable("userSettings", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull().unique(),
  nomeApp: text("nomeApp").default("CAPITAL PRIME CONTROL"),
  corPrimaria: varchar("corPrimaria", { length: 7 }).default("#1a3a8f"),
  fundoUrl: text("fundoUrl"),
  logoUrl: text("logoUrl"),
  tema: text("tema").$type<"light" | "dark">(),
  nomeColorido: text("nomeColorido").default("Capital Prime"),
  coresColorido: jsonb("coresColorido").$type<string[]>().default([]),
  emojisColorido: jsonb("emojisColorido").$type<string[]>().default([]),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

export type UserSettings = typeof userSettings.$inferSelect;
export type InsertUserSettings = typeof userSettings.$inferInsert;

export const ordemRelatorios = pgTable("ordemRelatorios", {
  userId: integer("userId").primaryKey().references(() => users.id, { onDelete: "cascade" }),
  ids: jsonb("ids").$type<string[]>().notNull(),
});

export const userSettingsRelations = relations(userSettings, ({ one }) => ({
  user: one(users, { fields: [userSettings.userId], references: [users.id] }),
}));

// Tabela de gastos com proxy
export const gastosProxy = pgTable("gastosProxy", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  valor: decimal("valor", { precision: 10, scale: 2 }).notNull(),
  descricao: text("descricao"),
  data: date("data").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
});

export type GastoProxy = typeof gastosProxy.$inferSelect;
export type InsertGastoProxy = Omit<typeof gastosProxy.$inferInsert, 'id' | 'userId' | 'criadoEm' | 'atualizadoEm'> & {
  id: string;
  userId: number;
};

export const gastosProxyRelations = relations(gastosProxy, ({ one }) => ({
  user: one(users, { fields: [gastosProxy.userId], references: [users.id] }),
}));

export const usersRelationsFull = relations(users, ({ many }) => ({
  casas: many(casas),
  relatorios: many(relatorios),
  contas: many(contas),
  gastosProxy: many(gastosProxy),
}));

// Tabela de receitas manuais (bônus, ganhos avulsos) — soma no lucro
export const receitas = pgTable("receitas", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  valor: decimal("valor", { precision: 10, scale: 2 }).notNull(),
  descricao: text("descricao"),
  tipoReceita: text("tipo_receita").$type<TipoReceitaManual>(),
  origem: text("origem").$type<OrigemReceita>().notNull().default("manual"),
  blogueiro: text("blogueiro"),
  quantidadeDeps: integer("quantidade_deps"),
  montanteAlvo: decimal("montante_alvo", { precision: 10, scale: 2 }),
  composicao: jsonb("composicao").$type<ComposicaoReceita>(),
  proximaNota: text("proxima_nota"),
  casaId: varchar("casa_id", { length: 64 }),
  plataformaId: text("plataforma_id"),
  casaNome: text("casa_nome"),
  jogos: text("jogos"),
  data: date("data").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

export type Receita = typeof receitas.$inferSelect;
export type InsertReceita = Omit<typeof receitas.$inferInsert, 'id' | 'userId' | 'criadoEm'> & {
  id: string;
  userId: number;
};

// Tabela de slots / jogos adicionados
export const slots = pgTable("slots", {
  id: serial("id").primaryKey(),
  provider: text("provider").notNull(),
  performance: text("performance").notNull(),
  name: text("name").notNull().unique(),
  tag: text("tag").default("").notNull(),
  image: text("image"),
  hidden: boolean("hidden").default(false).notNull(), // oculta um slot (inclusive do catálogo fixo) — ALTER automático
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

export type Slot = typeof slots.$inferSelect;
export type InsertSlot = typeof slots.$inferInsert;

// Tabela de plataformas para regras do calendário
export const plataformas = pgTable("plataformas", {
  id: text("id").primaryKey(),
  nome: text("nome").notNull(),
  diasPrazo: integer("diasPrazo").notNull(),
  dia: text("dia").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

export type PlataformaDb = typeof plataformas.$inferSelect;
export type InsertPlataforma = typeof plataformas.$inferInsert;

export const plataformasPessoais = pgTable("plataformas_pessoais", {
  id: text("id").primaryKey(),
  userId: integer("userId").notNull().references(() => users.id, { onDelete: "cascade" }),
  nome: text("nome").notNull(),
  diasPrazo: integer("diasPrazo").notNull(),
  dia: text("dia").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});

// Tags personalizadas das chaves PIX (por usuário)
export const pixTags = pgTable("pix_tags", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  nome: text("nome").notNull(),
  cor: text("cor").notNull(),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});
export type PixTag = typeof pixTags.$inferSelect;
export type InsertPixTag = typeof pixTags.$inferInsert;

// Chaves PIX salvas (por usuário)
export const chavesPix = pgTable("chaves_pix", {
  id: varchar("id", { length: 64 }).primaryKey(),
  userId: integer("userId").notNull(),
  chave: text("chave").notNull(),
  tipo: text("tipo").notNull(),
  banco: text("banco"),
  tagId: varchar("tagId", { length: 64 }),
  criadoEm: timestamp("criadoEm").defaultNow().notNull(),
});
export type ChavePix = typeof chavesPix.$inferSelect;
export type InsertChavePix = typeof chavesPix.$inferInsert;

// Avisos legados por rede: mantidos para leitura, sem novas escritas.
export const redeNotas = pgTable("rede_notas", {
  rede: varchar("rede", { length: 80 }).primaryKey(),
  texto: text("texto"),
  tom: text("tom").default("neutro").notNull(), // 'bom' | 'ruim' | 'neutro'
  atualizadoPor: text("atualizadoPor"),
  atualizadoEm: timestamp("atualizadoEm").defaultNow().notNull(),
}).enableRLS();
export type RedeNota = typeof redeNotas.$inferSelect;
export type InsertRedeNota = typeof redeNotas.$inferInsert;

export const redeAvisos = pgTable("rede_avisos", {
  id: serial("id").primaryKey(),
  rede: varchar("rede", { length: 80 }).notNull(),
  texto: text("texto").notNull(),
  tom: text("tom", { enum: ["bom", "ruim", "neutro"] }).notNull(),
  autor: text("autor").notNull(),
  criadoEm: timestamp("criadoEm", { withTimezone: true }).defaultNow().notNull(),
}, t => [index("rede_avisos_feed_idx").on(t.rede, t.criadoEm.desc(), t.id.desc())]).enableRLS();

// Apenas publicações explícitas; sem vínculo com o histórico operacional privado.
export const redeJogos = pgTable("rede_jogos", {
  id: serial("id").primaryKey(),
  rede: varchar("rede", { length: 80 }).notNull(),
  jogos: text("jogos").notNull(),
  texto: text("texto"),
  autor: text("autor").notNull(),
  criadoEm: timestamp("criadoEm", { withTimezone: true }).defaultNow().notNull(),
}, t => [index("rede_jogos_feed_idx").on(t.rede, t.criadoEm.desc(), t.id.desc())]).enableRLS();

// Config de push (chaves VAPID) — uma linha global
export const pushConfig = pgTable("push_config", {
  id: integer("id").primaryKey().default(1),
  publicKey: text("public_key").notNull(),
  privateKey: text("private_key").notNull(),
});
export type PushConfig = typeof pushConfig.$inferSelect;

// Inscrições de push por usuário (cada aparelho gera uma)
export const pushSubscriptions = pgTable("push_subscriptions", {
  id: serial("id").primaryKey(),
  userId: integer("user_id").notNull(),
  endpoint: text("endpoint").notNull().unique(),
  subscription: jsonb("subscription").$type<Record<string, unknown>>().notNull(),
  device: text("device"), // 'mobile' | 'desktop' — para a opção "só celular"
  criadoEm: timestamp("criado_em").defaultNow().notNull(),
});
export type PushSubscriptionRow = typeof pushSubscriptions.$inferSelect;
export type InsertPushSubscription = typeof pushSubscriptions.$inferInsert;
