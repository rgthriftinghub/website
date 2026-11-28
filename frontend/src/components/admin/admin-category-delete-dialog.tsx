"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import { permanentlyDeleteAdminCategory } from "@/lib/api/catalog";
import type { CategoryDetail } from "@/lib/api/types";

/** Typed-confirmation dialog that removes a category and its subcategories from the database. */
export function AdminCategoryDeleteDialog({
  category,
  onDeleted,
}: {
  category: CategoryDetail;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmed = confirmation === "DELETE";

  async function remove() {
    setBusy(true);
    setError("");
    try {
      await permanentlyDeleteAdminCategory(category.id);
      setOpen(false);
      onDeleted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not permanently delete this category.");
    } finally {
      setBusy(false);
    }
  }

  return <>
    <button type="button"
      onClick={() => { setConfirmation(""); setError(""); setOpen(true); }}
      className="text-xs font-semibold uppercase tracking-[0.12em] text-danger hover:underline">
      Delete permanently
    </button>
    {open ? <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation">
      <section role="dialog" aria-modal="true" aria-labelledby="category-delete-title" className="w-full max-w-lg space-y-4 border border-line bg-paper p-6 shadow-xl">
        <div>
          <h2 id="category-delete-title" className="text-xl font-semibold text-danger">Delete category permanently?</h2>
          <p className="mt-2 text-sm text-ink-muted">This cannot be undone. The category and all of its subcategories will be removed from the database. A category that still has products (including archived ones) cannot be deleted: move or delete those products first.</p>
          <p className="mt-2 text-sm">Category: <strong>{category.name}</strong>{category.subcategories.length ? ` · ${category.subcategories.length} subcategories` : ""}</p>
        </div>
        <label className="block text-sm">Type DELETE to continue
          <input autoFocus value={confirmation} onChange={(event) => setConfirmation(event.target.value)} className="mt-1 h-11 w-full border border-line px-3 font-mono" />
        </label>
        {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
        <div className="flex justify-end gap-3">
          <Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>Cancel</Button>
          <Button type="button" disabled={!confirmed || busy} onClick={() => void remove()} className="bg-danger text-white hover:bg-danger/90">
            {busy ? "Deleting…" : "Delete permanently"}
          </Button>
        </div>
      </section>
    </div> : null}
  </>;
}
