import { requireTenant } from "@/lib/server/session.ts";
import { PageHeader } from "@/components/ui.tsx";
import { ClientForm } from "@/components/forms/client-form.tsx";

export const metadata = { title: "Nouveau client" };

export default async function NewClientPage() {
  await requireTenant("clients.manage");
  return (
    <div className="max-w-3xl">
      <PageHeader title="Nouveau client" back={{ href: "/app/clients", label: "Clients" }} />
      <ClientForm />
    </div>
  );
}
