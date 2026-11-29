import { AdminOrderDetail } from "@/components/admin/admin-order-detail";

/**
 * Order detail inside the admin shell. The orders list, the payments page,
 * stock history and the new-order email all link here by order id.
 */
export default async function AdminOrderDetailPage({
  params,
}: {
  params: Promise<{ orderId: string }>;
}) {
  const { orderId } = await params;
  return <AdminOrderDetail orderId={orderId} />;
}
