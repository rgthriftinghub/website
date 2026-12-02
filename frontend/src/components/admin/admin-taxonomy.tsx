"use client";

import { Plus } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";

import { AdminCategoryDeleteDialog } from "@/components/admin/admin-category-delete-dialog";
import { AdminCategoryEditForm } from "@/components/admin/admin-category-edit-form";
import { AdminCategoryPicture } from "@/components/admin/admin-category-picture";
import { Badge } from "@/components/ui/badge";
import { ButtonLink } from "@/components/ui/button";
import { MediaImage as Image } from "@/components/ui/media-image";
import { getAdminAccess, type AdminAccess } from "@/lib/api/admin";
import {
  createAdminCategory,
  createAdminSubcategory,
  getTaxonomyProductCounts,
  listAdminBrands,
  listAdminCategories,
  updateAdminCategory,
  updateAdminSubcategory,
  type TaxonomyProductCounts,
} from "@/lib/api/catalog";
import type { Brand, CategoryDetail } from "@/lib/api/types";

type View = "categories" | "brands";

const COPY: Record<View, { title: string; blurb: string; endpoint: string }> = {
  categories: {
    title: "Categories",
    blurb:
      "Categories and their subcategories. Subcategory slugs are unique within a parent, so “men/jeans” and “women/jeans” can coexist.",
    endpoint: "/api/v1/admin/categories",
  },
  brands: {
    title: "Brands",
    blurb: "Brands available to products. Deactivating one hides it from the storefront without unlinking its products.",
    endpoint: "/api/v1/admin/brands",
  },
};

export function AdminTaxonomy({ view }: { view: View }) {
  const [categories, setCategories] = useState<CategoryDetail[] | null>(null);
  const [brands, setBrands] = useState<Brand[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [categoryName, setCategoryName] = useState("");
  const [categoryDescription, setCategoryDescription] = useState("");
  const [subcategoryParent, setSubcategoryParent] = useState("");
  const [subcategoryName, setSubcategoryName] = useState("");
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [access, setAccess] = useState<AdminAccess | null>(null);
  const [counts, setCounts] = useState<TaxonomyProductCounts | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const copy = COPY[view];
  const isAdmin = access?.role === "ADMIN";
  const canEdit = isAdmin || (access?.permissions.includes("PRODUCT_UPDATE") ?? false);
  const canCreate = isAdmin || (access?.permissions.includes("PRODUCT_CREATE") ?? false);
  const canManageHomepage = isAdmin || (access?.permissions.includes("SETTINGS_MANAGE") ?? false);

  useEffect(() => {
    getAdminAccess().then(setAccess).catch(() => setAccess(null));
  }, []);

  useEffect(() => {
    if (view !== "categories") return;
    getTaxonomyProductCounts().then(setCounts).catch(() => setCounts(null));
  }, [view]);

  async function reloadCategories() {
    const [rows, freshCounts] = await Promise.all([
      listAdminCategories(),
      getTaxonomyProductCounts().catch(() => null),
    ]);
    setCategories(rows);
    if (freshCounts) setCounts(freshCounts);
  }

  async function toggleActive(
    kind: "category" | "subcategory",
    id: string,
    name: string,
    next: boolean
  ) {
    setSaving(true);
    setError(null);
    setNotice("");
    try {
      if (kind === "category") await updateAdminCategory(id, { is_active: next });
      else await updateAdminSubcategory(id, { is_active: next });
      setNotice(`“${name}” ${next ? "activated" : "deactivated"}.`);
      await reloadCategories();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not change the status.");
    } finally {
      setSaving(false);
    }
  }

  function startAddSubcategory(categoryId: string) {
    setSubcategoryParent(categoryId);
    const input = document.getElementById("new-subcategory-name");
    input?.scrollIntoView({ behavior: "smooth", block: "center" });
    input?.focus();
  }

  const actionClass =
    "text-xs font-semibold uppercase tracking-[0.12em] text-gold-deep hover:text-ink disabled:opacity-50";

  useEffect(() => {
    const load = view === "categories" ? listAdminCategories() : listAdminBrands();
    load
      .then((result) => {
        if (view === "categories") setCategories(result as CategoryDetail[]);
        else setBrands(result as Brand[]);
      })
      .catch(() => setError(`Could not load ${view}.`));
  }, [view]);

  useEffect(() => {
    if (view !== "categories") return;
    const createdName = sessionStorage.getItem("createdCategory");
    if (createdName) {
      const timer = window.setTimeout(() => {
        setNotice(`Category “${createdName}” added.`);
        sessionStorage.removeItem("createdCategory");
      }, 0);
      return () => window.clearTimeout(timer);
    }
  }, [view]);

  const loading = view === "categories" ? categories === null : brands === null;

  const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  async function addCategory(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(null); setNotice("");
    try {
      await createAdminCategory({ name: categoryName.trim(), slug: slugify(categoryName), description: categoryDescription.trim() || undefined, sort_order: categories?.length ?? 0 });
      setCategoryName(""); setCategoryDescription(""); setNotice("Category added.");
      setCategories(await listAdminCategories());
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add category."); }
    finally { setSaving(false); }
  }
  async function addSubcategory(event: React.FormEvent) {
    event.preventDefault(); setSaving(true); setError(null); setNotice("");
    try {
      await createAdminSubcategory({ category_id: subcategoryParent, name: subcategoryName.trim(), slug: slugify(subcategoryName) });
      setSubcategoryName(""); setNotice("Subcategory added."); await reloadCategories();
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not add subcategory."); }
    finally { setSaving(false); }
  }
  async function addCommonCategories() {
    setSaving(true); setError(null); setNotice("");
    const starter = [
      ["Men", ["Shirts", "T-shirts", "Jeans", "Trousers", "Jackets", "Hoodies", "Footwear", "Accessories"]],
      ["Women", ["Tops", "Dresses", "Jeans", "Trousers", "Abayas", "Skirts", "Footwear", "Accessories"]],
      ["Kids", ["Tops", "Bottoms", "Dresses", "Footwear"]],
      ["Unisex", ["T-shirts", "Hoodies", "Jackets", "Accessories"]],
      ["Accessories", ["Bags", "Belts", "Hats", "Jewellery"]],
    ] as const;
    try {
      let rows = await listAdminCategories();
      for (const [name, subcategoryNames] of starter) {
        let category = rows.find((row) => row.slug === slugify(name));
        if (!category) {
          await createAdminCategory({ name, slug: slugify(name), sort_order: rows.length });
          rows = await listAdminCategories();
          category = rows.find((row) => row.slug === slugify(name));
        }
        if (!category) continue;
        for (const subName of subcategoryNames) {
          if (category.subcategories.some((sub) => sub.slug === slugify(subName))) continue;
          await createAdminSubcategory({ category_id: category.id, name: subName, slug: slugify(subName) });
        }
        rows = await listAdminCategories();
      }
      setCategories(rows); setNotice("Common Men, Women, Kids, Unisex and Accessories categories are ready.");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create the common categories."); }
    finally { setSaving(false); }
  }

  return (
    <>
      <header>
        <p className="eyebrow">Catalogue</p>
        <h1 className="mt-2 text-3xl">{copy.title}</h1>
        <p className="mt-2.5 max-w-2xl text-sm text-ink-muted">{copy.blurb}</p>
        {view === "categories" ? <p className="mt-2 text-xs text-stone">Add a category here, then choose it while adding a product.</p> : null}
        {view === "categories" && canCreate ? (
          <ButtonLink href="/admin/categories/new" size="sm" className="mt-4">
            <Plus className="size-3.5" aria-hidden />
            Add new category
          </ButtonLink>
        ) : null}
      </header>

      {error ? <p className="mt-6 text-sm text-danger">{error}</p> : null}
      {loading && !error ? (
        <p className="mt-6 text-sm text-stone" role="status">
          Loading…
        </p>
      ) : null}

      {view === "categories" && canCreate ? <div className="mt-7 grid gap-5 lg:grid-cols-2">
        <section className="flex flex-col items-start justify-center gap-3 border border-line bg-gold-wash p-5 lg:col-span-2 sm:flex-row sm:items-center sm:justify-between">
          <div><h2 className="font-display text-xl">Set up common clothing categories</h2><p className="mt-1 text-sm text-ink-muted">Creates Men, Women, Kids, Unisex and Accessories with useful clothing subcategories. Existing categories are kept.</p></div>
          <button type="button" disabled={saving} onClick={() => void addCommonCategories()} className="shrink-0 bg-ink px-5 py-3 text-xs font-semibold uppercase tracking-wider text-paper disabled:opacity-50">{saving ? "Setting up…" : "Add common categories"}</button>
        </section>
        <form onSubmit={addCategory} className="space-y-3 border border-line bg-paper p-5">
          <h2 className="font-display text-xl">Add a category</h2>
          <p className="text-xs text-ink-muted">Examples: Men, Women, Kids, Accessories. The URL slug is generated from the name.</p>
          <label className="block text-sm">Category name<input required maxLength={120} value={categoryName} onChange={(e) => setCategoryName(e.target.value)} placeholder="e.g. Men" className="mt-1 block h-11 w-full border border-line px-3" /></label>
          <label className="block text-sm">Description (optional)<input maxLength={500} value={categoryDescription} onChange={(e) => setCategoryDescription(e.target.value)} className="mt-1 block h-11 w-full border border-line px-3" /></label>
          <button disabled={saving} className="bg-ink px-5 py-3 text-xs font-semibold uppercase tracking-wider text-paper disabled:opacity-50">{saving ? "Saving…" : "Add category"}</button>
        </form>
        <form onSubmit={addSubcategory} className="space-y-3 border border-line bg-paper p-5">
          <h2 className="font-display text-xl">Add a subcategory</h2>
          <p className="text-xs text-ink-muted">Examples: Shirts, Jeans, Dresses, Shoes. Choose the parent category first.</p>
          <label className="block text-sm">Parent category<select required value={subcategoryParent} onChange={(e) => setSubcategoryParent(e.target.value)} className="mt-1 block h-11 w-full border border-line bg-white px-3"><option value="">Choose category</option>{(categories ?? []).map((category) => <option key={category.id} value={category.id}>{category.name}</option>)}</select></label>
          <label className="block text-sm">Subcategory name<input id="new-subcategory-name" required maxLength={120} value={subcategoryName} onChange={(e) => setSubcategoryName(e.target.value)} placeholder="e.g. Jeans" className="mt-1 block h-11 w-full border border-line px-3" /></label>
          <button disabled={saving || !subcategoryParent} className="bg-ink px-5 py-3 text-xs font-semibold uppercase tracking-wider text-paper disabled:opacity-50">{saving ? "Saving…" : "Add subcategory"}</button>
        </form>
      </div> : null}
      {notice ? <p role="status" className="mt-4 text-sm text-green-800">{notice}</p> : null}

      {view === "categories" && categories ? (
        <div className="mt-7 space-y-4">
          {categories.map((category) => (
            <section key={category.id} className="border border-line bg-paper">
              <div className="flex flex-wrap items-center gap-4 border-b border-line p-5">
                {category.image_url ? (
                  <div className="relative h-14 w-20 shrink-0 overflow-hidden bg-paper-alt">
                    <Image
                      src={category.image_url}
                      alt=""
                      fill
                      sizes="80px"
                      className="object-cover"
                    />
                  </div>
                ) : null}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2.5">
                    <h2 className="font-display text-xl">{category.name}</h2>
                    {category.is_active ? (
                      <Badge tone="outline">Active</Badge>
                    ) : (
                      <Badge tone="soldout">Inactive</Badge>
                    )}
                  </div>
                  <p className="mt-0.5 font-mono text-[11px] text-stone">/{category.slug}</p>
                  {category.description ? (
                    <p className="mt-1.5 text-sm text-ink-muted">{category.description}</p>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-4">
                  <span className="text-xs text-stone">
                    Order {category.sort_order} ·{" "}
                    {counts ? `${counts.categories[category.id] ?? 0} products` : "…"}
                  </span>
                  <Link href={`/categories/${category.slug}`} className={actionClass}>
                    View
                  </Link>
                  {canEdit ? (
                    <>
                      <button
                        type="button"
                        className={actionClass}
                        onClick={() => setEditingId(editingId === category.id ? null : category.id)}
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        disabled={saving}
                        className={actionClass}
                        onClick={() =>
                          void toggleActive("category", category.id, category.name, !category.is_active)
                        }
                      >
                        {category.is_active ? "Deactivate" : "Activate"}
                      </button>
                      <AdminCategoryPicture
                        category={category}
                        canManageHomepage={canManageHomepage}
                        className={actionClass}
                        onChanged={(message) => {
                          setError(null);
                          setNotice(message);
                          void reloadCategories();
                        }}
                        onError={(message) => {
                          setNotice("");
                          setError(message);
                        }}
                      />
                    </>
                  ) : null}
                  {canCreate ? (
                    <button
                      type="button"
                      className={actionClass}
                      onClick={() => startAddSubcategory(category.id)}
                    >
                      + Subcategory
                    </button>
                  ) : null}
                  {isAdmin ? (
                    <AdminCategoryDeleteDialog
                      kind="category"
                      id={category.id}
                      name={category.name}
                      productCount={counts ? counts.categories[category.id] ?? 0 : null}
                      subcategoryCount={category.subcategories.length}
                      onDeleted={() => {
                        setNotice(`Category “${category.name}” permanently deleted.`);
                        setCategories((rows) => (rows ?? []).filter((row) => row.id !== category.id));
                      }}
                    />
                  ) : null}
                </div>
                {editingId === category.id ? (
                  <AdminCategoryEditForm
                    target={{ kind: "category", row: category }}
                    categories={categories}
                    onCancel={() => setEditingId(null)}
                    onSaved={(message) => {
                      setEditingId(null);
                      setNotice(message);
                      void reloadCategories();
                    }}
                  />
                ) : null}
              </div>

              {category.subcategories.length > 0 ? (
                <ul className="divide-y divide-line">
                  {category.subcategories.map((sub) => (
                    <li key={sub.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 px-5 py-3">
                      <div className="min-w-0">
                        <p className="text-sm text-ink">{sub.name}</p>
                        <p className="font-mono text-[11px] text-stone">/{sub.slug}</p>
                      </div>
                      <div className="flex flex-wrap items-center gap-4">
                        <span className="text-xs text-stone">
                          Order {sub.sort_order} ·{" "}
                          {counts ? `${counts.subcategories[sub.id] ?? 0} products` : "…"}
                        </span>
                        {sub.is_active ? null : <Badge tone="soldout">Inactive</Badge>}
                        {canEdit ? (
                          <>
                            <button
                              type="button"
                              className={actionClass}
                              onClick={() => setEditingId(editingId === sub.id ? null : sub.id)}
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              disabled={saving}
                              className={actionClass}
                              onClick={() =>
                                void toggleActive("subcategory", sub.id, sub.name, !sub.is_active)
                              }
                            >
                              {sub.is_active ? "Deactivate" : "Activate"}
                            </button>
                          </>
                        ) : null}
                        {isAdmin ? (
                          <AdminCategoryDeleteDialog
                            kind="subcategory"
                            id={sub.id}
                            name={sub.name}
                            productCount={counts ? counts.subcategories[sub.id] ?? 0 : null}
                            onDeleted={() => {
                              setNotice(`Subcategory “${sub.name}” permanently deleted.`);
                              void reloadCategories();
                            }}
                          />
                        ) : null}
                      </div>
                      {editingId === sub.id ? (
                        <AdminCategoryEditForm
                          target={{ kind: "subcategory", row: sub, parent: category }}
                          categories={categories}
                          onCancel={() => setEditingId(null)}
                          onSaved={(message) => {
                            setEditingId(null);
                            setNotice(message);
                            void reloadCategories();
                          }}
                        />
                      ) : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="px-5 py-3.5 text-sm text-stone">No subcategories yet.</p>
              )}
            </section>
          ))}
        </div>
      ) : null}

      {view === "brands" && brands ? (
        <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {brands.map((brand) => (
            <section key={brand.id} className="border border-line bg-paper p-5">
              <div className="flex items-start gap-4">
                {brand.logo_url ? (
                  <div className="relative size-14 shrink-0 border border-line">
                    <Image
                      src={brand.logo_url}
                      alt=""
                      fill
                      sizes="56px"
                      className="object-contain p-1"
                    />
                  </div>
                ) : null}
                <div className="min-w-0">
                  <h2 className="font-display text-lg">{brand.name}</h2>
                  <p className="font-mono text-[11px] text-stone">/{brand.slug}</p>
                </div>
              </div>
              {brand.description ? (
                <p className="mt-3 text-sm text-ink-muted">{brand.description}</p>
              ) : null}
              <div className="mt-4 flex items-center justify-between">
                {brand.is_active ? (
                  <Badge tone="outline">Active</Badge>
                ) : (
                  <Badge tone="soldout">Inactive</Badge>
                )}
                <Link
                  href={`/brands/${brand.slug}`}
                  className="text-xs font-semibold uppercase tracking-[0.12em] text-gold-deep hover:text-ink"
                >
                  View
                </Link>
              </div>
            </section>
          ))}
        </div>
      ) : null}
    </>
  );
}
