import { DatabaseSync } from "node:sqlite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new DatabaseSync(":memory:");
// 模拟旧版运行时创建的表和用户数据。
db.exec(
  "CREATE TABLE products (id INTEGER PRIMARY KEY, name TEXT NOT NULL, categoryId INTEGER NOT NULL, price REAL NOT NULL, stock INTEGER NOT NULL); INSERT INTO products VALUES (42, '原有商品', 1, 100, 3)",
);
for (const file of [
  "migrations/0001_initial.sql",
  "migrations/0002_product_brand.sql",
])
  db.exec(readFileSync(file, "utf8"));
assert.equal(
  db.prepare("SELECT name FROM products WHERE id = 42").get().name,
  "原有商品",
);
assert.equal(
  db.prepare("SELECT brand FROM products WHERE id = 42").get().brand,
  null,
);
assert.equal(
  db.prepare("SELECT COUNT(*) AS count FROM products").get().count,
  4,
);
db.prepare("INSERT INTO cart VALUES (?, 42, 2)").run("legacy");
db.exec(readFileSync("migrations/0003_shopping_assistant.sql", "utf8"));
assert.equal(
  db.prepare("SELECT quantity FROM cart WHERE visitor = 'legacy'").get()
    .quantity,
  2,
);
assert.equal(
  db.prepare("SELECT name FROM products WHERE id = 42").get().name,
  "原有商品",
);
assert.equal(
  db.prepare("SELECT count(*) AS total FROM product_details").get().total,
  16,
);
db.close();
console.log("迁移保留了原有商品及购物车，并加入导购所需的数据表");
