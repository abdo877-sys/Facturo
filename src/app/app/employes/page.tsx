import { requireTenant } from "@/lib/server/session.ts";
import { listMembers } from "@/lib/server/services/employees.ts";
import { ROLE_LABELS } from "@/lib/domain/permissions.ts";
import { formatDateFR } from "@/lib/domain/dates.ts";
import { Badge, PageHeader, Panel } from "@/components/ui.tsx";
import { ActionButton } from "@/components/forms.tsx";
import { AddEmployeeForm, MemberEditForm } from "@/components/forms/employee-forms.tsx";
import { removeMemberAction, resetEmployeePasswordAction } from "@/app/actions/employees.ts";

export const metadata = { title: "Employés" };

export default async function EmployeesPage() {
  const { ctx } = await requireTenant("employees.manage");
  const members = await listMembers(ctx);
  const activeCount = members.filter((m) => m.active).length;
  const max = ctx.plan.maxUsers;

  return (
    <>
      <PageHeader
        title="Employés et droits"
        description={`${activeCount} utilisateur(s) actif(s)${max ? ` sur ${max} inclus dans la formule ${ctx.plan.name}` : ""}. Chaque employé se connecte avec son propre compte et ne voit que ce que son rôle autorise.`}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="space-y-4">
          {members.map((m) => (
            <Panel key={m.id}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-port-900">
                    {m.name} {m.isSelf && <span className="text-sm font-normal text-port-600">(vous)</span>}
                  </p>
                  <p className="text-sm text-port-600">{m.email}</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    <Badge tone={m.role === "OWNER" ? "blue" : "neutral"}>{ROLE_LABELS[m.role]}</Badge>
                    {!m.active && <Badge tone="red">Accès suspendu</Badge>}
                    {m.pendingPasswordChange && <Badge tone="amber">Mot de passe temporaire</Badge>}
                  </div>
                  <p className="mt-2 text-xs text-port-600">
                    {m.lastLoginAt ? `Dernière connexion le ${formatDateFR(m.lastLoginAt)}` : "Jamais connecté"}
                  </p>
                </div>
                {m.role !== "OWNER" && !m.isSelf && (
                  <div className="flex flex-wrap gap-2">
                    <ActionButton action={resetEmployeePasswordAction} fields={{ id: m.id }} className="btn-secondary btn-sm" confirm={`Générer un nouveau mot de passe temporaire pour ${m.name} ?`}>
                      Nouveau mot de passe
                    </ActionButton>
                    <ActionButton action={removeMemberAction} fields={{ id: m.id }} className="btn-danger btn-sm" confirm={`Retirer ${m.name} de l'entreprise ? Son compte ne pourra plus accéder à vos données.`}>
                      Retirer
                    </ActionButton>
                  </div>
                )}
              </div>
              {m.role !== "OWNER" && !m.isSelf && (
                <details className="mt-4 border-t border-salt-100 pt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-brand-700">Modifier le rôle et les droits</summary>
                  <div className="mt-4">
                    <MemberEditForm member={{ id: m.id, role: m.role, customPermissions: m.customPermissions, active: m.active }} />
                  </div>
                </details>
              )}
            </Panel>
          ))}
        </div>
        <aside>
          <Panel title="Ajouter un employé">
            <AddEmployeeForm />
            <p className="hint mt-4">
              Un mot de passe temporaire s'affiche une seule fois après l'ajout. Transmettez-le à l'employé : il devra le changer à sa première connexion.
            </p>
          </Panel>
        </aside>
      </div>
    </>
  );
}
