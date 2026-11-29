import { notFound } from "next/navigation";

import {
  CustomerAnalyticsView,
  InventoryAnalyticsView,
  OrderAnalyticsView,
  ProductAnalyticsView,
  SalesAnalyticsView,
} from "@/components/admin/admin-analytics";

const VIEWS = {
  sales: SalesAnalyticsView,
  products: ProductAnalyticsView,
  inventory: InventoryAnalyticsView,
  customers: CustomerAnalyticsView,
  orders: OrderAnalyticsView,
} as const;

export default async function AdminAnalyticsPage({
  params,
}: {
  params: Promise<{ view: string }>;
}) {
  const { view } = await params;
  const View = VIEWS[view as keyof typeof VIEWS];
  if (!View) notFound();
  return <View />;
}
