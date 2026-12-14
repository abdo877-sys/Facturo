import { requireTenant } from "@/lib/server/session.ts";
import { getProduct } from "@/lib/server/services/products.ts";
import { getCompanySettings } from "@/lib/server/services/settings.ts";
import { orNotFound } from "@/lib/server/page-utils.ts";
import { PageHeader } from "@/components/ui.tsx";
import { ProductForm } from "@/components/forms/product-form.tsx";

export const metadata = { title: "Modifier l'article" };

export default async function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("products.manage");
  const { id } = await params;
  const [product, settings] = await Promise.all([orNotFound(getProduct(ctx, id)), getCompanySettings(ctx)]);
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Modifier ${product.name}`} back={{ href: "/app/produits", label: "Produits et services" }} />
      <ProductForm product={product} currency={ctx.currency} defaultTaxRate={settings.defaultTaxRate} stockModule={ctx.plan.stockModule} />
    </div>
  );
}
