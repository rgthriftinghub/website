import type { Metadata } from "next";

import { OrderDetailView } from "@/components/orders/order-detail-view";
import { RequireAuth } from "@/components/providers/require-auth";

export const metadata: Metadata = {
  title: "Order details",
  robots: { index: false },
};

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  return (
    <RequireAuth title="Sign in to view this order">
      <OrderDetailView orderNumber={orderNumber} />
    </RequireAuth>
  );
}
