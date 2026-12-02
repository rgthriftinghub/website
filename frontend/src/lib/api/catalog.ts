/**
 * Catalogue API functions.
 *
 * Every backend call the storefront and admin area make is defined here, so
 * pages never construct URLs themselves.
 */

import { apiRequest, buildQueryString, type QueryValue } from "@/lib/api/client";
import { compressImage } from "@/lib/image-upload";
import type {
  Brand,
  Category,
  CategoryDetail,
  FilterOptions,
  Page,
  ProductAdmin,
  ProductDetail,
  ProductListItem,
  ProductQuery,
  User,
} from "@/lib/api/types";

// Catalogue reads are cached briefly: content changes rarely, and this keeps
// listing pages fast without serving obviously stale stock numbers.
const CATALOG_REVALIDATE_SECONDS = 30;

function toQueryRecord(query: ProductQuery): Record<string, QueryValue> {
  return { ...query } as Record<string, QueryValue>;
}

export function listProducts(query: ProductQuery = {}): Promise<Page<ProductListItem>> {
  return apiRequest<Page<ProductListItem>>(`/products${buildQueryString(toQueryRecord(query))}`, {
    revalidate: CATALOG_REVALIDATE_SECONDS,
  });
}

export function getProduct(slug: string): Promise<ProductDetail> {
  return apiRequest<ProductDetail>(`/products/${encodeURIComponent(slug)}`, {
    revalidate: CATALOG_REVALIDATE_SECONDS,
  });
}

export function getProductsByIds(ids: string[]): Promise<ProductListItem[]> {
  const params = new URLSearchParams();
  ids.slice(0, 50).forEach((id) => params.append("ids", id));
  return apiRequest<ProductListItem[]>(`/products/by-ids?${params.toString()}`);
}

export function getFilterOptions(): Promise<FilterOptions> {
  return apiRequest<FilterOptions>("/products/filter-options", {
    revalidate: CATALOG_REVALIDATE_SECONDS,
  });
}

export function listCategories(): Promise<Category[]> {
  return apiRequest<Category[]>("/categories", { revalidate: CATALOG_REVALIDATE_SECONDS });
}

export function getCategory(slug: string): Promise<CategoryDetail> {
  return apiRequest<CategoryDetail>(`/categories/${encodeURIComponent(slug)}`, {
    revalidate: CATALOG_REVALIDATE_SECONDS,
  });
}

export function listBrands(): Promise<Brand[]> {
  return apiRequest<Brand[]>("/brands", { revalidate: CATALOG_REVALIDATE_SECONDS });
}

export function getBrand(slug: string): Promise<Brand> {
  return apiRequest<Brand>(`/brands/${encodeURIComponent(slug)}`, {
    revalidate: CATALOG_REVALIDATE_SECONDS,
  });
}

// ------------------------------------------------------------------------ auth
export function register(payload: {
  email: string;
  password: string;
  first_name: string;
  last_name: string;
  phone?: string;
}): Promise<User> {
  return apiRequest<User>("/auth/register", { method: "POST", body: payload });
}

export function login(payload: { email: string; password: string }): Promise<User> {
  return apiRequest<User>("/auth/login", { method: "POST", body: payload });
}

export function logout(): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>("/auth/logout", { method: "POST" });
}

export function getCurrentUser(): Promise<User> {
  return apiRequest<User>("/auth/me");
}

// ----------------------------------------------------------------------- admin
export function listAdminProducts(
  query: ProductQuery & { include_inactive?: boolean } = {}
): Promise<Page<ProductAdmin>> {
  return apiRequest<Page<ProductAdmin>>(
    `/admin/products${buildQueryString(query as Record<string, QueryValue>)}`
  );
}

export function getAdminProduct(id: string): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>(`/admin/products/${encodeURIComponent(id)}`);
}

export function createAdminProduct(payload: Record<string, unknown>): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>("/admin/products", { method: "POST", body: payload });
}

export function updateAdminProduct(id: string, payload: Record<string, unknown>): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>(`/admin/products/${encodeURIComponent(id)}`, { method: "PUT", body: payload });
}

export function archiveAdminProduct(id: string): Promise<ProductAdmin> {
  return apiRequest<ProductAdmin>(`/admin/products/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function permanentlyDeleteAdminProduct(id: string): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>(`/admin/products/${encodeURIComponent(id)}/permanent`, { method: "DELETE" });
}

/**
 * Upload one product (or homepage) photo. The photo is resized and compressed in
 * the browser first; `onProgress` receives 0–100 while the bytes are sent.
 */
export async function uploadAdminProductImage(
  file: File,
  onProgress?: (percent: number) => void
): Promise<{ image_url: string }> {
  const base = process.env.NEXT_PUBLIC_API_BASE_URL!.replace(/\/+$/, "");
  const prepared = await compressImage(file);
  const form = new FormData();
  form.append("file", prepared);
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", `${base}/admin/products/images`);
    request.withCredentials = true;
    request.setRequestHeader("Accept", "application/json");
    request.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.round((event.loaded / event.total) * 100));
    };
    request.onerror = () => reject(new Error("Image upload failed. Check your connection and try again."));
    request.onload = () => {
      let body: { detail?: unknown; image_url?: string } | null = null;
      try { body = JSON.parse(request.responseText) as { detail?: unknown; image_url?: string }; } catch { /* non-JSON error page */ }
      if (request.status >= 200 && request.status < 300 && body?.image_url) {
        onProgress?.(100);
        resolve({ image_url: body.image_url });
        return;
      }
      reject(new Error(typeof body?.detail === "string" ? body.detail : `Image upload failed (${request.status}).`));
    };
    request.send(form);
  });
}

export function listAdminCategories(): Promise<CategoryDetail[]> {
  return apiRequest<CategoryDetail[]>("/admin/categories");
}

export function createAdminCategory(payload: {
  name: string; slug: string; description?: string; image_url?: string; is_active?: boolean; sort_order?: number;
}): Promise<CategoryDetail> {
  return apiRequest<CategoryDetail>("/admin/categories", { method: "POST", body: payload });
}

export function permanentlyDeleteAdminCategory(id: string): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>(`/admin/categories/${encodeURIComponent(id)}/permanent`, { method: "DELETE" });
}

export interface CategoryChanges {
  name?: string;
  slug?: string;
  description?: string | null;
  image_url?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export function updateAdminCategory(id: string, changes: CategoryChanges): Promise<CategoryDetail> {
  return apiRequest<CategoryDetail>(`/admin/categories/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: changes,
  });
}

export function updateAdminSubcategory(
  id: string,
  changes: CategoryChanges & { category_id?: string }
): Promise<CategoryDetail["subcategories"][number]> {
  return apiRequest<CategoryDetail["subcategories"][number]>(
    `/admin/subcategories/${encodeURIComponent(id)}`,
    { method: "PUT", body: changes }
  );
}

export function permanentlyDeleteAdminSubcategory(id: string): Promise<{ detail: string }> {
  return apiRequest<{ detail: string }>(
    `/admin/subcategories/${encodeURIComponent(id)}/permanent`,
    { method: "DELETE" }
  );
}

export interface TaxonomyProductCounts {
  categories: Record<string, number>;
  subcategories: Record<string, number>;
}

export function getTaxonomyProductCounts(): Promise<TaxonomyProductCounts> {
  return apiRequest<TaxonomyProductCounts>("/admin/categories/product-counts");
}

export function createAdminSubcategory(payload: {
  category_id: string; name: string; slug: string; description?: string; sort_order?: number;
}): Promise<CategoryDetail["subcategories"][number]> {
  return apiRequest<CategoryDetail["subcategories"][number]>("/admin/subcategories", { method: "POST", body: payload });
}

export function listAdminBrands(): Promise<Brand[]> {
  return apiRequest<Brand[]>("/admin/brands");
}
