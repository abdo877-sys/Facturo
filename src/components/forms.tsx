"use client";

import { createContext, useActionState, useContext, useEffect, useId, useRef } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/lib/server/action-utils.ts";

type Action = (prev: ActionState, fd: FormData) => Promise<ActionState>;

const ErrorsContext = createContext<Record<string, string> | undefined>(undefined);

export function useFieldError(name: string): string | undefined {
  return useContext(ErrorsContext)?.[name];
}

function cx(...parts: (string | false | null | undefined)[]) {
  return parts.filter(Boolean).join(" ");
}

/**
 * Formulaire relié à une action serveur : affiche le message global et les erreurs par champ.
 * La validation est refaite côté serveur ; les attributs HTML (required, min…) ne servent qu'au confort.
 */
export function ActionForm({
  action,
  children,
  className,
  resetOnSuccess,
  showSuccess = true,
  encType,
}: {
  action: Action;
  children: React.ReactNode;
  className?: string;
  resetOnSuccess?: boolean;
  showSuccess?: boolean;
  encType?: "multipart/form-data";
}) {
  const [state, formAction] = useActionState(action, null);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (state?.ok && resetOnSuccess) ref.current?.reset();
  }, [state, resetOnSuccess]);
  return (
    <form ref={ref} action={formAction} className={className} encType={encType} noValidate>
      <ErrorsContext.Provider value={state?.errors}>
        <FormMessage state={state} showSuccess={showSuccess} />
        {children}
      </ErrorsContext.Provider>
    </form>
  );
}

export function FormMessage({ state, showSuccess = true }: { state: ActionState; showSuccess?: boolean }) {
  if (!state?.message) return null;
  if (state.ok && !showSuccess) return null;
  return (
    <div
      role={state.ok ? "status" : "alert"}
      className={cx(
        "mb-4 rounded-lg border px-4 py-3 text-sm",
        state.ok ? "border-lagoon-100 bg-lagoon-50 text-lagoon-700" : "border-coral-100 bg-coral-50 text-coral-700",
      )}
    >
      <p>{state.message}</p>
      {state.secret && (
        <p className="mt-2">
          <code className="select-all rounded bg-white px-2 py-1 font-mono text-base font-bold text-port-950">{state.secret}</code>
        </p>
      )}
    </div>
  );
}

export function SubmitButton({
  children,
  pendingText = "Enregistrement…",
  className = "btn-primary",
  name,
  value,
}: {
  children: React.ReactNode;
  pendingText?: string;
  className?: string;
  name?: string;
  value?: string;
}) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} name={name} value={value} aria-busy={pending}>
      {pending ? pendingText : children}
    </button>
  );
}

type BaseFieldProps = { name: string; label: string; hint?: string; className?: string };

export function Field({
  name,
  label,
  hint,
  className,
  ...rest
}: BaseFieldProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name">) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <input
        id={id}
        name={name}
        className={cx("input", error && "input-error")}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${id}-err` : undefined}
        {...rest}
      />
      {error ? (
        <p id={`${id}-err`} className="field-error">
          {error}
        </p>
      ) : hint ? (
        <p className="hint">{hint}</p>
      ) : null}
    </div>
  );
}

export function TextArea({
  name,
  label,
  hint,
  className,
  ...rest
}: BaseFieldProps & Omit<React.TextareaHTMLAttributes<HTMLTextAreaElement>, "name">) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <textarea id={id} name={name} rows={3} className={cx("input", error && "input-error")} aria-invalid={Boolean(error)} {...rest} />
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function SelectField({
  name,
  label,
  hint,
  className,
  options,
  placeholder,
  ...rest
}: BaseFieldProps & {
  options: { value: string; label: string }[];
  placeholder?: string;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "name">) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className={className}>
      <label htmlFor={id} className="label">
        {label}
      </label>
      <select id={id} name={name} className={cx("input", error && "input-error")} aria-invalid={Boolean(error)} {...rest}>
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      {error ? <p className="field-error">{error}</p> : hint ? <p className="hint">{hint}</p> : null}
    </div>
  );
}

export function CheckboxField({
  name,
  label,
  hint,
  className,
  ...rest
}: BaseFieldProps & Omit<React.InputHTMLAttributes<HTMLInputElement>, "name" | "type">) {
  const id = useId();
  const error = useFieldError(name);
  return (
    <div className={className}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5 text-sm text-port-800">
        <input id={id} type="checkbox" name={name} className="mt-0.5 h-4 w-4 rounded border-salt-300 text-brand-600" {...rest} />
        <span>
          <span className="font-medium">{label}</span>
          {hint && <span className="block text-xs text-port-600">{hint}</span>}
        </span>
      </label>
      {error && <p className="field-error">{error}</p>}
    </div>
  );
}

/**
 * Bouton d'action unique (supprimer, émettre, archiver…), avec confirmation facultative.
 * Les identifiants passent dans des champs cachés ; le serveur vérifie toujours l'appartenance à l'entreprise.
 */
export function ActionButton({
  action,
  fields,
  children,
  confirm,
  className = "btn-secondary",
  pendingText = "Patientez…",
  block,
}: {
  block?: boolean;
  action: Action;
  fields: Record<string, string>;
  children: React.ReactNode;
  confirm?: string;
  className?: string;
  pendingText?: string;
}) {
  const [state, formAction] = useActionState(action, null);
  return (
    <form
      action={formAction}
      className={block ? "flex w-full flex-col" : "inline-flex flex-col items-start"}
      onSubmit={(e) => {
        if (confirm && !window.confirm(confirm)) e.preventDefault();
      }}
    >
      {Object.entries(fields).map(([k, v]) => (
        <input key={k} type="hidden" name={k} value={v} />
      ))}
      <SubmitButton className={className} pendingText={pendingText}>
        {children}
      </SubmitButton>
      {state?.message && (
        <span role={state.ok ? "status" : "alert"} className={cx("mt-1.5 max-w-xs text-xs", state.ok ? "text-lagoon-700" : "text-coral-600")}>
          {state.message}
          {state.secret && <code className="ml-1 select-all rounded bg-salt-100 px-1.5 py-0.5 font-mono font-bold text-port-950">{state.secret}</code>}
        </span>
      )}
    </form>
  );
}
