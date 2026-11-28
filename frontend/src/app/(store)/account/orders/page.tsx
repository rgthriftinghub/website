import type { Metadata } from "next";

import { OrderHistoryView } from "@/components/orders/order-history-view";
import { RequireAuth } from "@/components/providers/require-auth";

export const metadata: Metadata = {
  title: "Your orders",
  robots: { index: false },
};

export default function OrdersPage() {
  return (
    <RequireAuth
      title="Sign in to see your orders"
      description="Orders placed while signed in appear here. Ordered as a guest? Use Track order with your order number."
    >
      <OrderHistoryView />
    </RequireAuth>
  );
}
