/**
 * Browser events for the Meta Pixel loaded by `MetaPixel`.
 *
 * Purchase is also sent by the backend (backend/app/services/meta_capi.py) with
 * the order id as its event id, so Meta counts the pair once.
 */

type Fbq = (command: "track", event: string, data: object, options?: { eventID: string }) => void;
type EventName = "ViewContent" | "AddToCart" | "InitiateCheckout" | "Purchase";

const CURRENCY = "PKR";
const RETRY_MS = 250;
const MAX_RETRIES = 40;

/**
 * Page effects can run before the pixel's inline script has defined `fbq`,
 * notably ViewContent when an ad opens a product page directly. Wait briefly
 * instead of losing that event.
 */
function send(event: EventName, data: object, eventID?: string, retries = MAX_RETRIES): void {
  const fbq = (window as Window & { fbq?: Fbq }).fbq;
  if (fbq) {
    fbq("track", event, data, eventID ? { eventID } : undefined);
  } else if (retries > 0) {
    setTimeout(() => send(event, data, eventID, retries - 1), RETRY_MS);
  }
}

export function trackProducts(
  event: EventName,
  productIds: (string | null)[],
  value: number,
  eventID?: string
): void {
  const ids = [...new Set(productIds.filter((id): id is string => id !== null))];
  send(event, { content_ids: ids, content_type: "product", value, currency: CURRENCY }, eventID);
}

const PURCHASE_KEY = "rgthriftinghub-tracked-purchase:";
// Meta only pairs browser and server copies that arrive within 48 hours, so an
// old confirmation link opened on another device must not send a new Purchase.
const PURCHASE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/** Send Purchase once per order, surviving refreshes and new tabs. */
export function trackPurchase(order: {
  id: string;
  created_at: string;
  total_amount: string;
  items: { product_id: string | null }[];
}): void {
  if (Date.now() - new Date(order.created_at).getTime() > PURCHASE_MAX_AGE_MS) return;
  try {
    if (localStorage.getItem(PURCHASE_KEY + order.id)) return;
    localStorage.setItem(PURCHASE_KEY + order.id, "1");
  } catch {
    // Storage unavailable: a repeat within 48 hours is still dropped by Meta.
  }
  trackProducts(
    "Purchase",
    order.items.map((item) => item.product_id),
    Number(order.total_amount),
    order.id
  );
}
