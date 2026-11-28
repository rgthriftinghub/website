"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { MediaImage as Image } from "@/components/ui/media-image";
import { ApiClientError } from "@/lib/api/client";
import { createAdminCategory, listAdminCategories, uploadAdminProductImage } from "@/lib/api/catalog";

type Field = "name" | "slug" | "description" | "image_url" | "is_active";

const FIELD_LABELS: Record<Field, string> = {
  name: "Category name",
  slug: "URL slug",
  description: "Description",
  image_url: "Image",
  is_active: "Visible on storefront",
};

const slugify = (value: string) => value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/** Turn a FastAPI error into a readable message plus per-field messages. */
function readApiError(cause: unknown): { message: string; fields: Partial<Record<Field, string>> } {
  const fields: Partial<Record<Field, string>> = {};
  if (cause instanceof ApiClientError) {
    if (Array.isArray(cause.detail)) {
      const messages: string[] = [];
      for (const entry of cause.detail) {
        const issue = entry as { msg?: string; loc?: unknown[] };
        if (!issue?.msg) continue;
        const field = Array.isArray(issue.loc) ? issue.loc.find((part): part is Field => typeof part === "string" && part in FIELD_LABELS) : undefined;
        if (field) {
          fields[field] = issue.msg;
          messages.push(`${FIELD_LABELS[field]} (${field}): ${issue.msg}`);
        } else {
          messages.push(issue.msg);
        }
      }
      if (messages.length) return { message: messages.join("; "), fields };
    }
    if (typeof cause.detail === "string" && /slug/i.test(cause.detail)) {
      fields.slug = cause.detail;
      return { message: `${FIELD_LABELS.slug} (slug): ${cause.detail}`, fields };
    }
    return { message: cause.message, fields };
  }
  return { message: cause instanceof Error ? cause.message : "Could not add category.", fields };
}

export function AdminNewCategory() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [slugEdited, setSlugEdited] = useState(false);
  const [description, setDescription] = useState("");
  const [imageUrl, setImageUrl] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [sortOrder, setSortOrder] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Partial<Record<Field, string>>>({});

  useEffect(() => {
    // New categories go to the end of the list, matching the quick-add form.
    listAdminCategories().then((rows) => setSortOrder(rows.length)).catch(() => undefined);
  }, []);

  async function uploadImage(file: File | undefined) {
    if (!file) return;
    setBusy(true); setError(""); setFieldErrors((current) => ({ ...current, image_url: undefined }));
    try {
      if (!file.type.startsWith("image/")) throw new Error("Choose an image file.");
      const uploaded = await uploadAdminProductImage(file);
      setImageUrl(uploaded.image_url);
    } catch (cause) {
      const message = cause instanceof Error ? cause.message : "Could not upload the image.";
      setFieldErrors((current) => ({ ...current, image_url: message }));
      setError(`${FIELD_LABELS.image_url} (image_url): ${message}`);
    } finally { setBusy(false); }
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true); setError(""); setFieldErrors({});
    try {
      const created = await createAdminCategory({
        name: name.trim(),
        slug: slug.trim(),
        description: description.trim() || undefined,
        image_url: imageUrl || undefined,
        is_active: isActive,
        sort_order: sortOrder,
      });
      sessionStorage.setItem("createdCategory", created.name);
      router.push("/admin/categories");
    } catch (cause) {
      const parsed = readApiError(cause);
      setError(parsed.message);
      setFieldErrors(parsed.fields);
      setBusy(false);
    }
  }

  const fieldError = (field: Field) => fieldErrors[field] ? <span role="alert" className="mt-1 block text-xs text-danger">{fieldErrors[field]}</span> : null;

  return <div className="max-w-3xl space-y-7">
    <Link href="/admin/categories" className="text-sm text-ink-muted hover:text-ink">← Back to categories</Link>
    <header><p className="eyebrow">Catalogue</p><h1 className="mt-2 text-3xl">Add new category</h1>
      <p className="mt-2 text-sm text-ink-muted">Create a category such as Men, Women or Kids. You can add subcategories to it from the Categories page.</p></header>
    <form onSubmit={save} className="space-y-5 border border-line bg-paper p-5">
      <label className="block text-sm">Category name<input required maxLength={120} value={name} onChange={(e) => { setName(e.target.value); if (!slugEdited) setSlug(slugify(e.target.value)); }} placeholder="e.g. Men" className="mt-1 block h-11 w-full border border-line px-3" />{fieldError("name")}</label>
      <label className="block text-sm">URL slug<input required maxLength={140} value={slug} onChange={(e) => { setSlug(e.target.value); setSlugEdited(true); }} placeholder="e.g. men" className="mt-1 block h-11 w-full border border-line px-3 font-mono" />
        <span className="mt-1 block text-xs text-ink-muted">Filled in from the name. Lowercase letters, numbers and hyphens only. Shop link: /categories/{slug || "…"}</span>{fieldError("slug")}</label>
      <label className="block text-sm">Description (optional)<textarea rows={3} value={description} onChange={(e) => setDescription(e.target.value)} className="mt-1 block w-full border border-line px-3 py-2" />{fieldError("description")}</label>
      <div className="space-y-3 text-sm">
        <p>Image (optional)</p>
        {imageUrl ? <div className="flex items-end gap-4">
          <div className="relative h-24 w-32 shrink-0 overflow-hidden border border-line bg-paper-alt"><Image src={imageUrl} alt="" fill sizes="128px" className="object-cover" /></div>
          <button type="button" className="text-xs text-danger underline" onClick={() => setImageUrl("")}>Remove</button>
        </div> : null}
        <label className="inline-flex cursor-pointer items-center border border-line-strong px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:border-ink">{imageUrl ? "Replace image" : "Upload image"}<input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(event) => { void uploadImage(event.target.files?.[0]); event.currentTarget.value = ""; }} /></label>
        {fieldError("image_url")}
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={isActive} onChange={(e) => setIsActive(e.target.checked)} /> Active (visible on the storefront)</label>
      {fieldError("is_active")}
      {error ? <p role="alert" className="text-sm text-danger">{error}</p> : null}
      <Button disabled={busy || !name.trim() || !slug.trim()}>{busy ? "Saving…" : "Save category"}</Button>
    </form>
  </div>;
}
