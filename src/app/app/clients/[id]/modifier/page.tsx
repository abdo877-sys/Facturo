import { notFound } from "next/navigation";
import { requireTenant } from "@/lib/server/session.ts";
import { getClient } from "@/lib/server/services/clients.ts";
import { isAppError } from "@/lib/server/errors.ts";
import { PageHeader } from "@/components/ui.tsx";
import { ClientForm } from "@/components/forms/client-form.tsx";

export const metadata = { title: "Modifier le client" };

export default async function EditClientPage({ params }: { params: Promise<{ id: string }> }) {
  const { ctx } = await requireTenant("clients.manage");
  const { id } = await params;
  const data = await getClient(ctx, id).catch((e) => {
    if (isAppError(e) && e.code === "NOT_FOUND") notFound();
    throw e;
  });
  const c = data.client;
  return (
    <div className="max-w-3xl">
      <PageHeader title={`Modifier ${c.name}`} back={{ href: `/app/clients/${c.id}`, label: c.name }} />
      <ClientForm client={{ id: c.id, type: c.type, name: c.name, contactName: c.contactName, email: c.email, phone: c.phone, address: c.address, city: c.city, taxId: c.taxId, notes: c.notes }} />
    </div>
  );
}
