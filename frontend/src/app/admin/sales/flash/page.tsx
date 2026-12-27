import type { Metadata } from "next";

import { AdminGate } from "@/components/admin/admin-gate";
import { AdminFlashSaleForm } from "@/components/admin/admin-sale-form";

export const metadata: Metadata = {
  title: "New flash sale | RG Thrifting Hub Admin",
  robots: { index: false, follow: false },
};

export default function Page() {
  return (
    <AdminGate>
      <header className="mb-8">
        <p className="text-xs uppercase tracking-[0.16em] text-stone">Merchandising</p>
        <h1 className="mt-1 font-serif text-2xl text-ink">New flash sale</h1>
      </header>
      <AdminFlashSaleForm />
    </AdminGate>
  );
}
