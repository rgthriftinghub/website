import type { Metadata } from "next";

import { OrderSuccessView } from "@/components/checkout/order-success-view";

export const metadata: Metadata = {
  title: "Order confirmation",
  robots: { index: false },
};

export default async function CheckoutSuccessPage({
  params,
}: {
  params: Promise<{ orderNumber: string }>;
}) {
  const { orderNumber } = await params;
  return <OrderSuccessView orderNumber={orderNumber} />;
}
