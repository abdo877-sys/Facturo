"use client";

import { useState } from "react";
import { ActionForm, Field, SubmitButton } from "../forms.tsx";
import { addEmployeeAction, updateMemberAction } from "@/app/actions/employees.ts";
import { PERMISSIONS, PERMISSION_LABELS, ROLE_LABELS, ROLE_PERMISSIONS, assignableRoles, type Permission, type Role } from "@/lib/domain/permissions.ts";

const ROLE_HELP: Record<string, string> = {
  ADMIN: "Tout, sauf l'abonnement.",
  ACCOUNTANT: "Factures, paiements, dépenses et tableau de bord.",
  SALES: "Clients, devis et factures.",
  STOCK_KEEPER: "Produits et mouvements de stock.",
  CUSTOM: "Vous choisissez chaque droit.",
};

function RolePicker({ role, onChange, name = "role" }: { role: Role; onChange: (r: Role) => void; name?: string }) {
  return (
    <fieldset>
      <legend className="label">Rôle</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {assignableRoles().map((r) => (
          <label
            key={r}
            className={`flex cursor-pointer flex-col rounded-lg border px-3 py-2 text-sm ${role === r ? "border-brand-500 bg-brand-50" : "border-salt-200 hover:border-salt-300"}`}
          >
            <span className="flex items-center gap-2 font-semibold text-port-900">
              <input type="radio" name={name} value={r} checked={role === r} onChange={() => onChange(r)} className="h-4 w-4 text-brand-600" />
              {ROLE_LABELS[r]}
            </span>
            <span className="ml-6 text-xs text-port-600">{ROLE_HELP[r]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

function PermissionGrid({ role, initial }: { role: Role; initial: string[] }) {
  const fixed = role !== "CUSTOM" ? new Set<string>(ROLE_PERMISSIONS[role as Exclude<Role, "CUSTOM">] ?? []) : null;
  return (
    <fieldset>
      <legend className="label">Droits {fixed ? "inclus dans ce rôle" : "accordés"}</legend>
      <div className="grid gap-1.5 sm:grid-cols-2">
        {PERMISSIONS.map((p: Permission) => (
          <label key={p} className={`flex items-center gap-2 text-sm ${fixed ? "text-port-600" : "cursor-pointer text-port-800"}`}>
            {fixed ? (
              <input type="checkbox" checked={fixed.has(p)} readOnly disabled className="h-4 w-4 rounded border-salt-300" />
            ) : (
              <input type="checkbox" name="permissions" value={p} defaultChecked={initial.includes(p)} className="h-4 w-4 rounded border-salt-300 text-brand-600" />
            )}
            {PERMISSION_LABELS[p]}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function AddEmployeeForm() {
  const [role, setRole] = useState<Role>("SALES");
  return (
    <ActionForm action={addEmployeeAction} className="space-y-4" resetOnSuccess>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="name" label="Nom complet" required autoComplete="off" />
        <Field name="email" label="Adresse e-mail" type="email" required autoComplete="off" />
      </div>
      <RolePicker role={role} onChange={setRole} />
      <PermissionGrid role={role} initial={[]} />
      <SubmitButton className="btn-primary">Ajouter l'employé</SubmitButton>
    </ActionForm>
  );
}

export function MemberEditForm({ member }: { member: { id: string; role: Role; customPermissions: string[]; active: boolean } }) {
  const [role, setRole] = useState<Role>(member.role === "OWNER" ? "ADMIN" : member.role);
  return (
    <ActionForm action={updateMemberAction} className="space-y-4">
      <input type="hidden" name="memberId" value={member.id} />
      <RolePicker role={role} onChange={setRole} name="role" />
      <PermissionGrid role={role} initial={member.customPermissions} />
      <label className="flex items-center gap-2 text-sm text-port-800">
        <input type="checkbox" name="active" defaultChecked={member.active} className="h-4 w-4 rounded border-salt-300 text-brand-600" />
        Accès actif (décochez pour suspendre l'accès sans supprimer le compte)
      </label>
      <SubmitButton className="btn-primary btn-sm">Enregistrer</SubmitButton>
    </ActionForm>
  );
}
