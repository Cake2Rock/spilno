import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
export const records = sqliteTable(
  "records",
  {
    key: text("key").primaryKey(),
    kind: text("kind").notNull(),
    id: text("id").notNull(),
    data: text("data").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [index("records_kind").on(t.kind), uniqueIndex("records_kind_id").on(t.kind, t.id)],
);
export const meta = sqliteTable("meta", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
});
export const accounts = sqliteTable("accounts", {
  id: text("id").primaryKey(),
  login: text("login").notNull().unique(),
  hash: text("hash").notNull(),
  salt: text("salt").notNull(),
  ownerId: text("owner_id"),
});
export const sessions = sqliteTable("sessions", {
  tokenHash: text("token_hash").primaryKey(),
  role: text("role").notNull(),
  expires: integer("expires").notNull(),
});
export const attempts = sqliteTable("attempts", {
  key: text("key").primaryKey(),
  count: integer("count").notNull(),
  reset: integer("reset").notNull(),
});
export const backups = sqliteTable("backups", {
  id: text("id").primaryKey(),
  createdAt: text("created_at").notNull(),
  kind: text("kind").notNull(),
  size: integer("size").notNull(),
  objectKey: text("object_key").notNull(),
  mirrorStatus: text("mirror_status").notNull(),
});
