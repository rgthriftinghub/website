"use client";

import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { updateAdminCategory, updateAdminSubcategory } from "@/lib/api/catalog";
import type { CategoryDetail, Subcategory } from "@/lib/api/types";

export const slugify = (value: string) =>
  value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

type Target =
  | { kind: "category"; row: CategoryDetail }
  | { kind: "subcategory"; row: Subcategory; parent: CategoryDetail };

/**
 * Inline editor for a parent category or a subcategory: name, slug, display
 * order, active flag and (subcategories only) the parent. Products point at the
 * category's id, so a rename never unlinks them.
 */
export function AdminCategoryEditForm({
  target,
  categories,
  onSaved,
  onCancel,
}: {
  target: Target;
  categories: CategoryDetail[];
  onSaved: (message: string) => void;
  onCancel: () => void;
}) {
  const { row } = target;
  const [name, setName] = useState(row.name);
  const [slug, setSlug] = useState(row.slug);
  const [slugTouched, setSlugTouched] = useState(false);
  const [sortOrder, setSortOrder] = useState(String(row.sort_order));
  const [isActive, setIsActive] = useState(row.is_active);
  const [parentId, setParentId] = useState(
    target.kind === "subcategory" ? target.row.category_id : ""
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Slugs a new value would collide with: other categories, or the other
  // subcategories under the chosen parent.
  const takenSlugs = useMemo(() => {
    if (target.kind === "category") {
      return new Set(categories.filter((c) => c.id !== row.id).map((c) => c.slug));
    }
    const parent = categories.find((c) => c.id === parentId);
    return new Set((parent?.subcategories ?? []).filter((s) => s.id !== row.id).map((s) => s.slug));
  }, [categories, parentId, row.id, target.kind]);

  const slugChanged = slug !== row.slug;
  const parentChanged =
    target.kind === "subcategory" && parentId !== target.row.category_id;
  const slugTaken = takenSlugs.has(slug);
  const slugValid = /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug);
  const oldPath =
    target.kind === "category"
      ? `/categories/${row.slug}`
      : `/shop?category=${target.parent.slug}&subcategory=${row.slug}`;

  function changeName(value: string) {
    setName(value);
    if (!slugTouched) setSlug(slugify(value));
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim() || !slugValid || slugTaken) return;
    const order = Number.parseInt(sortOrder, 10);
    if (Number.isNaN(order)) {
      setError("Display order must be a whole number.");
      return;
    }
    if (
      slugChanged &&
      !window.confirm(
        `Changing the URL slug from "${row.slug}" to "${slug}" means old links and bookmarks to ${oldPath} will stop working. Continue?`
      )
    ) {
      return;
    }
    setBusy(true);
    setError("");
    const changes = {
      name: name.trim(),
      slug,
      sort_order: order,
      is_active: isActive,
    };
    try {
      if (target.kind === "category") {
        await updateAdminCategory(row.id, changes);
      } else {
        await updateAdminSubcategory(row.id, {
          ...changes,
          ...(parentChanged ? { category_id: parentId } : {}),
        });
      }
      onSaved(`“${name.trim()}” saved. The storefront shows the change within 30 seconds.`);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not save the changes.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={save}
      className="mt-3 w-full space-y-3 border border-line bg-paper-alt p-4 text-sm"
      aria-label={`Edit ${row.name}`}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block">
          Name
          <input
            required
            maxLength={120}
            value={name}
            onChange={(event) => changeName(event.target.value)}
            className="mt-1 block h-10 w-full border border-line bg-white px-3"
          />
        </label>
        <label className="block">
          URL slug
          <input
            required
            maxLength={140}
            value={slug}
            onChange={(event) => {
              setSlugTouched(true);
              setSlug(slugify(event.target.value));
            }}
            className="mt-1 block h-10 w-full border border-line bg-white px-3 font-mono"
          />
        </label>
        <label className="block">
          Display order
          <input
            type="number"
            step={1}
            value={sortOrder}
            onChange={(event) => setSortOrder(event.target.value)}
            className="mt-1 block h-10 w-full border border-line bg-white px-3"
          />
          <span className="mt-1 block text-xs text-stone">Lower numbers appear first.</span>
        </label>
        {target.kind === "subcategory" ? (
          <label className="block">
            Parent category
            <select
              value={parentId}
              onChange={(event) => setParentId(event.target.value)}
              className="mt-1 block h-10 w-full border border-line bg-white px-3"
            >
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        ) : null}
      </div>

      <label className="flex items-center gap-2">
        <input
          type="checkbox"
          checked={isActive}
          onChange={(event) => setIsActive(event.target.checked)}
        />
        Active (shown on the storefront)
      </label>

      {!slugValid ? (
        <p className="text-xs text-danger">Use lowercase letters, numbers and hyphens only.</p>
      ) : slugTaken ? (
        <p className="text-xs text-danger">
          The slug “{slug}” is already used{target.kind === "subcategory" ? " under this parent" : ""}.
          Choose another.
        </p>
      ) : slugChanged ? (
        <p className="text-xs text-gold-deep">
          Heads up: changing the slug breaks existing links to {oldPath}. Leave it as “{row.slug}”
          to only rename.
        </p>
      ) : null}
      {parentChanged ? (
        <p className="text-xs text-gold-deep">
          Its products move to the new parent category as well, so they stay consistent.
        </p>
      ) : null}
      {error ? (
        <p role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={busy || !name.trim() || !slugValid || slugTaken}>
          {busy ? "Saving…" : "Save changes"}
        </Button>
        <Button type="button" size="sm" variant="secondary" disabled={busy} onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}
