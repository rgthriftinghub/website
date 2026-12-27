import type { Metadata } from "next";

import { AdminGate } from "@/components/admin/admin-gate";
import { AdminSaleForm } from "@/components/admin/admin-sale-form";

export const metadata: Metadata = {
  title: "Edit campaign | RG Thrifting Hub Admin",
  robots: { index: false, follow: false },
};

export default async function Page({ params }: { params: Promise<{ saleId: string }> }) {
  const { saleId } = await params;
  return (
    <AdminGate>
      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.16em] text-stone">Merchandising</p>
        <h1 className="mt-1 font-serif text-2xl text-ink">Edit campaign</h1>
      </header>
      <AdminSaleForm saleId={saleId} />
    </AdminGate>
  );
}
