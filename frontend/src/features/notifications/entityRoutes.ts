import type { Notification } from "@/types/notifications";

/**
 * Maps a notification's own `entity.type` (the exact strings
 * apps.notifications.signals sets -- SALES_ORDER, PURCHASE_ORDER,
 * GOODS_RECEIPT, SALES_RETURN, EXPENSE, PAYMENT_TRANSACTION,
 * INVENTORY_BALANCE, USER) to a real frontend route. `null` means this
 * app has no dedicated detail page to send the user to yet (a payment
 * TRANSACTION doesn't have its own route, only the parent Payment does;
 * a USER security alert has no settings page built) -- "open related
 * record" (spec section 36) never guesses a URL that doesn't exist.
 */
export function entityRoute(entity: Notification["entity"]): string | null {
  if (!entity) return null;
  switch (entity.type) {
    case "SALES_ORDER":
      return `/app/sales/${entity.id}`;
    case "PURCHASE_ORDER":
      return `/app/purchases/${entity.id}`;
    case "GOODS_RECEIPT":
      return `/app/purchases/receipts/${entity.id}`;
    case "SALES_RETURN":
      return `/app/sales/returns/${entity.id}`;
    case "EXPENSE":
      return `/app/expenses/${entity.id}`;
    case "INVENTORY_BALANCE":
      return "/app/inventory";
    default:
      return null;
  }
}
