"use client";

import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  permanentlyDeleteAdminCategory,
  permanentlyDeleteAdminSubcategory,
} from "@/lib/api/catalog";

/**
 * Typed-confirmation dialog that removes a category (with its subcategories) or a
 * single subcategory from the database. The server refuses while products still
 * use it, and only admins may call it; the dialog says so up front.
 */
export function AdminCategoryDeleteDialog({
  kind,
  id,
  name,
  productCount,
  subcategoryCount = 0,
  onDeleted,
}: {
  kind: "category" | "subcategory";
  id: string;
  name: string;
  /** Products (active or archived) that still use it; null while loading. */
  productCount: number | null;
  subcategoryCount?: number;
  onDeleted: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [confirmation, setConfirmation] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const confirmed = confirmation === "DELETE";
  const blocked = (productCount ?? 0) > 0;
  const noun = kind === "category" ? "category" : "subcategory";

  async function remove() {
    setBusy(true);
    setError("");
    try {
      if (kind === "category") await permanentlyDeleteAdminCategory(id);
      else await permanentlyDeleteAdminSubcategory(id);
      setOpen(false);
      onDeleted();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : `Could not permanently delete this ${noun}.`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setConfirmation("");
          setError("");
          setOpen(true);
        }}
        className="text-xs font-semibold uppercase tracking-[0.12em] text-danger hover:underline"
      >
        Delete
      </button>
      {open ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-black/50 p-4" role="presentation">
          <section
            role="dialog"
            aria-modal="true"
            aria-labelledby={`delete-${id}-title`}
            className="w-full max-w-lg space-y-4 border border-line bg-paper p-6 shadow-xl"
          >
            <div>
              <h2 id={`delete-${id}-title`} className="text-xl font-semibold text-danger">
                Delete {noun} permanently?
              </h2>
              <p className="mt-2 text-sm">
                {kind === "category" ? "Category" : "Subcategory"}: <strong>{name}</strong>
                {kind === "category" && subcategoryCount
                  ? ` · ${subcategoryCount} subcategories will be deleted with it`
                  : ""}
              </p>
              <p className="mt-2 text-sm">
                Products affected:{" "}
                <strong>{productCount === null ? "checking…" : productCount}</strong>
              </p>
              {blocked ? (
                <p className="mt-3 border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">
                  This {noun} still has {productCount} product{productCount === 1 ? "" : "s"}{" "}
                  (including archived ones), so it cannot be deleted. Move those products to
                  another {noun} first, or use &ldquo;Deactivate&rdquo; to hide it from the store
                  instead.
                </p>
              ) : (
                <p className="mt-2 text-sm text-ink-muted">
                  This cannot be undone. If you only want to hide it from the store, use
                  &ldquo;Deactivate&rdquo; instead.
                </p>
              )}
            </div>
            {!blocked ? (
              <label className="block text-sm">
                Type DELETE to continue
                <input
                  autoFocus
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  className="mt-1 h-11 w-full border border-line px-3 font-mono"
                />
              </label>
            ) : null}
            {error ? (
              <p role="alert" className="text-sm text-danger">
                {error}
              </p>
            ) : null}
            <div className="flex justify-end gap-3">
              <Button type="button" variant="secondary" disabled={busy} onClick={() => setOpen(false)}>
                {blocked ? "Close" : "Cancel"}
              </Button>
              {!blocked ? (
                <Button
                  type="button"
                  disabled={!confirmed || busy || productCount === null}
                  onClick={() => void remove()}
                  className="bg-danger text-white hover:bg-danger/90"
                >
                  {busy ? "Deleting…" : "Delete permanently"}
                </Button>
              ) : null}
            </div>
          </section>
        </div>
      ) : null}
    </>
  );
}
