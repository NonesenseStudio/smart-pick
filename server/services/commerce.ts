import type { D1Database } from "@cloudflare/workers-types";
import type {
  Order,
  Preferences,
  ProductDetail,
  PurchaseItem,
} from "../../shared/types";
import { commerceDatabase } from "../commerce-db";

export const cents = (price: number) => Math.round(price * 100);

export async function productDetails(
  db: D1Database,
  ids?: number[],
): Promise<ProductDetail[]> {
  if (ids?.length === 0) return [];
  await commerceDatabase(db);
  const result = await db
    .prepare(
      `SELECT p.id, p.name, p.categoryId, p.price, p.stock, d.brand, d.specs
       FROM products p LEFT JOIN product_details d ON d.productId = p.id
       ${ids ? "WHERE p.id IN (SELECT value FROM json_each(?))" : ""}
       ORDER BY p.id`,
    )
    .bind(...(ids ? [JSON.stringify(ids)] : []))
    .all<
      Omit<ProductDetail, "specs" | "brand"> & {
        brand: string | null;
        specs: string | null;
      }
    >();
  return result.results.map(({ specs, brand, ...product }) => ({
    ...product,
    ...(brand ? { brand } : {}),
    specs: specs ? JSON.parse(specs) : {},
  }));
}

export async function getPreferences(db: D1Database, visitor: string) {
  await commerceDatabase(db);
  const row = await db
    .prepare("SELECT data FROM shopping_preferences WHERE visitor = ?")
    .bind(visitor)
    .first<string>("data");
  return (row ? JSON.parse(row) : {}) as Preferences;
}

export async function updatePreferences(
  db: D1Database,
  visitor: string,
  patch: Preferences,
) {
  await commerceDatabase(db);
  const row = await db
    .prepare(
      `INSERT INTO shopping_preferences (visitor, data) VALUES (?, json_patch('{}', ?))
       ON CONFLICT (visitor) DO UPDATE SET data = json_patch(data, ?)
       RETURNING data`,
    )
    .bind(visitor, JSON.stringify(patch), JSON.stringify(patch))
    .first<string>("data");
  return JSON.parse(row ?? "{}") as Preferences;
}

export async function addCartItems(
  db: D1Database,
  visitor: string,
  id: string,
  items: PurchaseItem[],
) {
  await commerceDatabase(db);
  const payload = JSON.stringify(
    [...items].sort((a, b) => a.productId - b.productId),
  );
  const [insert, existing] = await db.batch<{ items: string }>([
    db
      .prepare(
        `INSERT INTO cart_additions (visitor, id, items)
       SELECT ?, ?, ?
       WHERE NOT EXISTS (
         SELECT 1 FROM json_each(?) request
         LEFT JOIN products p ON p.id = json_extract(request.value, '$.productId')
         LEFT JOIN cart c ON c.productId = p.id AND c.visitor = ?
         WHERE p.id IS NULL OR p.stock < COALESCE(c.quantity, 0) + json_extract(request.value, '$.quantity')
       )
       ON CONFLICT (visitor, id) DO NOTHING
       RETURNING items`,
      )
      .bind(visitor, id, payload, payload, visitor),
    db
      .prepare("SELECT items FROM cart_additions WHERE visitor = ? AND id = ?")
      .bind(visitor, id),
  ]);
  if (insert.results[0]?.items === payload) return "added" as const;
  if (existing.results[0]?.items === payload) return "replayed" as const;
  return "conflict" as const;
}

type CheckoutItem = PurchaseItem & { price: number };
type OrderRow = Omit<Order, "items"> & { items: string };

const toOrder = (row: OrderRow): Order => ({
  ...row,
  total: row.total / 100,
  items: JSON.parse(row.items),
});

export async function listOrders(db: D1Database, visitor: string) {
  await commerceDatabase(db);
  const { results } = await db
    .prepare(
      "SELECT id, items, total, createdAt FROM demo_orders WHERE visitor = ? ORDER BY createdAt DESC, rowid DESC LIMIT 20",
    )
    .bind(visitor)
    .all<OrderRow>();
  return results.map(toOrder);
}

export async function checkout(
  db: D1Database,
  visitor: string,
  id: string,
  items: CheckoutItem[],
) {
  await commerceDatabase(db);
  const payload = JSON.stringify(items);
  const [created, existing] = await db.batch<OrderRow>([
    db
      .prepare(
        `WITH requested AS (
        SELECT json_extract(value, '$.productId') AS productId,
               json_extract(value, '$.quantity') AS quantity,
               json_extract(value, '$.price') AS price
        FROM json_each(?)
      ), matched AS (
        SELECT p.id, p.name, c.quantity, p.price
        FROM requested r
        JOIN cart c ON c.visitor = ? AND c.productId = r.productId AND c.quantity = r.quantity
        JOIN products p ON p.id = c.productId AND p.price = r.price AND p.stock >= c.quantity
      )
      INSERT INTO demo_orders (visitor, id, items, total)
      SELECT ?, ?, json_group_array(json_object(
        'productId', id, 'name', name, 'quantity', quantity, 'price', price
      ) ORDER BY id), SUM(CAST(ROUND(price * 100) AS INTEGER) * quantity)
      FROM matched
      HAVING count(*) = json_array_length(?) AND count(*) = (SELECT count(*) FROM cart WHERE visitor = ?)
      ON CONFLICT (visitor, id) DO NOTHING
      RETURNING id, items, total, createdAt`,
      )
      .bind(payload, visitor, visitor, id, payload, visitor),
    db
      .prepare(
        "SELECT id, items, total, createdAt FROM demo_orders WHERE visitor = ? AND id = ?",
      )
      .bind(visitor, id),
  ]);
  const row = created.results[0] ?? existing.results[0];
  if (!row) return;
  const order = toOrder(row);
  if (
    order.items.length === items.length &&
    items.every((item) =>
      order.items.some(
        (p) =>
          p.productId === item.productId &&
          p.quantity === item.quantity &&
          p.price === item.price,
      ),
    )
  )
    return order;
}

export async function resetDemo(db: D1Database, visitor: string) {
  await commerceDatabase(db);
  await db.batch([
    db.prepare("DELETE FROM cart WHERE visitor = ?").bind(visitor),
    db.prepare("DELETE FROM demo_orders WHERE visitor = ?").bind(visitor),
    db
      .prepare("DELETE FROM shopping_preferences WHERE visitor = ?")
      .bind(visitor),
  ]);
}
