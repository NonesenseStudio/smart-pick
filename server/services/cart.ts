import type { D1Database } from "@cloudflare/workers-types";
import type { CartItem } from "../../shared/types";
export async function getCart(db: D1Database, visitor: string) {
  const rows = await db
    .prepare(
      "SELECT p.*, quantity FROM cart JOIN products p ON productId=p.id WHERE visitor=?",
    )
    .bind(visitor)
    .all<CartItem>();
  return rows.results;
}
export async function updateCart(
  db: D1Database,
  visitor: string,
  productId: number,
  quantity: number,
) {
  if (!quantity) {
    await db
      .prepare("DELETE FROM cart WHERE visitor=? AND productId=?")
      .bind(visitor, productId)
      .run();
    return true;
  }
  const result = await db
    .prepare(
      "INSERT INTO cart SELECT ?, id, ? FROM products WHERE id=? AND stock>=? ON CONFLICT(visitor, productId) DO UPDATE SET quantity=excluded.quantity",
    )
    .bind(visitor, quantity, productId, quantity)
    .run();
  return !!result.meta.changes;
}
