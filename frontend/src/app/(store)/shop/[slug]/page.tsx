import type { Metadata } from "next";
import Link from "next/link";
import { TrackViewContent } from "@/components/analytics/track-view-content";
import { DeliveryNote } from "@/components/catalog/delivery-note";
import { ProductGallery } from "@/components/catalog/product-gallery";
import { ProductReviews } from "@/components/catalog/product-reviews";
import { VariantPicker } from "@/components/catalog/variant-picker";
import { Badge } from "@/components/ui/badge";
import { ProductDescription } from "@/components/product-description";
import { getProduct } from "@/lib/api/catalog";
import { getCheckoutConfig } from "@/lib/api/commerce";
import { conditionLabel, formatPrice } from "@/lib/format";

type Props = { params: Promise<{ slug: string }> };
async function load(slug: string) {
  return getProduct(slug);
}
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const product = await load(slug);
  const description = product.meta_description || product.short_description || product.description || `${product.name} at RG Thrifting Hub.`;
  return { title: product.seo_title || product.name, description, openGraph: { title: product.seo_title || product.name, description, images: product.images[0] ? [product.images[0].image_url] : undefined } };
}
export default async function ProductPage({ params }: Props) {
  const { slug } = await params;
  const [product, config] = await Promise.all([load(slug), getCheckoutConfig(60).catch(() => null)]);
  return <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
    <TrackViewContent productId={product.id} price={product.effective_price} />
    <Link href="/shop" className="text-xs font-semibold uppercase tracking-wider text-ink-muted hover:text-ink">← Shop</Link>
    <div className="mt-6 grid gap-8 lg:grid-cols-2 lg:gap-12">
      <ProductGallery images={product.images} productName={product.name} discountPercent={product.discount_percent} isNewArrival={product.is_new_arrival} />
      <section className="lg:py-4">
        <p className="eyebrow">{product.brand?.name ?? product.category.name}</p>
        <h1 className="mt-2 font-product-title text-2xl font-medium sm:text-3xl">{product.name}</h1>
        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="text-xl font-semibold">{formatPrice(product.effective_price)}</p>
          <Badge tone="outline">{conditionLabel(product.condition)}</Badge>
          {product.review_count ? <p className="text-sm text-ink-muted">★ {product.average_rating.toFixed(1)} · {product.review_count} reviews</p> : null}
        </div>
        <div className="mt-5">
          <VariantPicker variants={product.variants} productPrice={product.effective_price} productId={product.id} productName={product.name} />
        </div>
        <DeliveryNote config={config} className="mt-4" />
        <div className="mt-6 border-t border-line pt-5">
          <h2 className="text-[11px] font-semibold uppercase tracking-[0.14em] text-ink">Details</h2>
          {product.short_description ? <ProductDescription text={product.short_description} className="mt-3 text-sm leading-6 text-ink-muted" /> : null}
          {product.description && product.description !== product.short_description ? <ProductDescription text={product.description} className="mt-4 text-sm leading-7 text-ink-muted" /> : null}
          {product.color || product.fabric ? <p className="mt-3 text-xs text-stone">{[product.color, product.fabric].filter(Boolean).join(" · ")}</p> : null}
          <p className="mt-5 border-l-2 border-gold pl-3 text-xs leading-5 text-stone">
            {product.brand?.name
              ? `This pre-owned item is independently resold. RG Thrifting Hub is not affiliated with or endorsed by ${product.brand.name} or its brand owner.`
              : "RG Thrifting Hub is an independent reseller and is not affiliated with or endorsed by the original brand owners."}
          </p>
        </div>
      </section>
    </div>
    <ProductReviews slug={slug} average={product.average_rating} count={product.review_count} />
  </main>;
}
