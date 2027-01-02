import Link from "next/link";

import type { CheckoutConfig } from "@/lib/api/types";
import { formatPrice } from "@/lib/format";

/**
 * Delivery cost, delivery time, payment and exchange terms in two short lines.
 *
 * Amounts come from the checkout settings, so they always match what is charged.
 * Without them the amounts are left out rather than guessed.
 */
export function DeliveryNote({
  config,
  className = "",
}: {
  config: CheckoutConfig | null;
  className?: string;
}) {
  return (
    <div className={`text-sm leading-6 text-ink-muted ${className}`}>
      <p>
        {config ? (
          <>
            <span className="font-semibold text-ink">
              Delivery {formatPrice(config.standard_delivery_charge)}
              {config.free_delivery_threshold
                ? `, free from ${formatPrice(config.free_delivery_threshold)}`
                : ""}
            </span>{" "}
            ·{" "}
          </>
        ) : null}
        3–5 working days
      </p>
      <p>
        Cash on delivery ·{" "}
        <Link href="/pages/returns" className="underline hover:text-ink">
          Exchange only, no returns
        </Link>
      </p>
    </div>
  );
}
