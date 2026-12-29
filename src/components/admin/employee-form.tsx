"use client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { addEmployee, updateEmployee } from "@/actions/employees";
import { Button } from "@/components/ui/button";
import { Field, Input, Select, Switch } from "@/components/ui/form";
import { ROLE_LABEL, type Role } from "@/domain/roles";
import { useAct } from "@/lib/use-act";
import { type EmployeeInput, employeeSchema } from "@/lib/validation";

const num = (v: unknown) => (v === "" || v == null ? null : Number(v));

export function EmployeeForm({ id, initial, teams, roles, salary, isSuper, defaultLeave, onDone }: { id?: string; initial: EmployeeInput; teams: { id: string; name: string }[]; roles: Role[]; salary: boolean; isSuper: boolean; defaultLeave: number; onDone: () => void }) {
  const router = useRouter();
  const { act, busy } = useAct();
  const { register, handleSubmit, control, setValue, formState: { errors: e } } = useForm<EmployeeInput, unknown, z.output<typeof employeeSchema>>({ resolver: zodResolver(employeeSchema), defaultValues: initial });
  const [role, canManageSalary] = useWatch({ control, name: ["role", "canManageSalary"] });
  return (
    <form className="space-y-4" onSubmit={handleSubmit((v) => act<unknown>(async () => (id ? updateEmployee({ id, ...v }) : addEmployee(v)), { success: id ? "Details saved" : `Invite sent to ${v.email}`, onOk: () => { onDone(); router.refresh(); } }))}>
      <Field label="Full name" error={e.name?.message}>{(p) => <Input {...p} autoComplete="off" {...register("name")} />}</Field>
      <Field label="Work email" error={e.email?.message} hint={id ? undefined : "The invite with a link to set a password goes here."}>{(p) => <Input {...p} type="email" autoComplete="off" {...register("email")} />}</Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Role" error={e.role?.message}>{(p) => <Select {...p} {...register("role")}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}</Select>}</Field>
        <Field label="Team" error={e.teamId?.message}>{(p) => <Select {...p} {...register("teamId", { setValueAs: (v) => v || null })}><option value="">No team</option>{teams.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select>}</Field>
        <Field label="Job title" error={e.designation?.message}>{(p) => <Input {...p} {...register("designation")} />}</Field>
        <Field label="Phone" error={e.phone?.message}>{(p) => <Input {...p} type="tel" {...register("phone")} />}</Field>
        <Field label="Joining date" error={e.joiningDate?.message}>{(p) => <Input {...p} type="date" {...register("joiningDate")} />}</Field>
        <Field label="Employee code" error={e.employeeCode?.message}>{(p) => <Input {...p} {...register("employeeCode")} />}</Field>
        <Field label="Paid leave" hint={`Empty uses ${defaultLeave}`} error={e.leaveAllowance?.message}>{(p) => <Input {...p} type="number" step="0.5" min={0} inputMode="decimal" {...register("leaveAllowance", { setValueAs: num })} />}</Field>
        {!id && salary && <Field label="Monthly salary (₹)" error={e.monthlySalary?.message}>{(p) => <Input {...p} type="number" min={0} inputMode="numeric" {...register("monthlySalary", { setValueAs: num })} />}</Field>}
        {id && <Field label="Last working date" error={e.lastWorkingDate?.message}>{(p) => <Input {...p} type="date" {...register("lastWorkingDate", { setValueAs: (v) => v || null })} />}</Field>}
      </div>
      {isSuper && role === "admin" && <Switch label="Can manage salary and payroll" checked={!!canManageSalary} onChange={(v) => setValue("canManageSalary", v)} />}
      <Button type="submit" size="lg" block busy={busy}>{id ? "Save details" : "Add and send invite"}</Button>
    </form>
  );
}
