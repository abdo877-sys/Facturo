import { requireTenant } from "@/lib/server/session.ts";
import { getCompanySettings } from "@/lib/server/services/settings.ts";
import { PageHeader } from "@/components/ui.tsx";
import { ProductForm } from "@/components/forms/product-form.tsx";

export const metadata = { title: "Nouvel article" };

export default async function NewProductPage() {
  const { ctx } = await requireTenant("products.manage");
  const settings = await getCompanySettings(ctx);
  return (
    <div className="max-w-3xl">
      <PageHeader title="Nouvel article" back={{ href: "/app/produits", label: "Produits et services" }} />
      <ProductForm currency={ctx.currency} defaultTaxRate={settings.defaultTaxRate} stockModule={ctx.plan.stockModule} />
    </div>
  );
}
