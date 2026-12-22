import type { D1Database } from "@cloudflare/workers-types";
import { drizzle } from "drizzle-orm/d1";
import {
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
} from "drizzle-orm/sqlite-core";

export const categories = [
  "手机",
  "笔记本电脑",
  "平板电脑",
  "耳机",
  "智能手表",
  "显示器",
  "无线鼠标",
].map((name, i) => ({ id: i + 1, name }));

export const products = sqliteTable("products", {
  id: integer().primaryKey(),
  name: text().notNull(),
  categoryId: integer().notNull(),
  price: real().notNull(),
  stock: integer().notNull(),
});

export const cart = sqliteTable(
  "cart",
  {
    visitor: text().notNull(),
    productId: integer()
      .notNull()
      .references(() => products.id),
    quantity: integer().notNull(),
  },
  (table) => [primaryKey({ columns: [table.visitor, table.productId] })],
);

// 教学环境首次请求时初始化，每个 Worker 实例只执行一次。
const ready = new WeakMap<D1Database, Promise<unknown>>();
export async function database(db: D1Database) {
  if (!import.meta.env.DEV) return drizzle(db);
  let initialization = ready.get(db);
  if (!initialization) {
    initialization = db
      .batch([
        db.prepare(
          "CREATE TABLE IF NOT EXISTS products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, categoryId INTEGER NOT NULL, price REAL NOT NULL, stock INTEGER NOT NULL)",
        ),
        db.prepare(
          "INSERT OR IGNORE INTO products (id, name, categoryId, price, stock) VALUES (1001,'MacBook Air',2,5999,12),(1002,'小米 15',1,3999,20),(1003,'iPad Air',3,4299,8)",
        ),
        db.prepare(
          "CREATE TABLE IF NOT EXISTS cart (visitor TEXT NOT NULL, productId INTEGER NOT NULL REFERENCES products(id), quantity INTEGER NOT NULL, PRIMARY KEY(visitor, productId))",
        ),
      ])
      .catch((error) => {
        ready.delete(db);
        throw error;
      });
    ready.set(db, initialization);
  }
  await initialization;
  return drizzle(db);
}
