export const ROLES = ["super_admin", "admin", "team_lead", "employee"] as const;
export type Role = (typeof ROLES)[number];
export const ROLE_LABEL: Record<Role, string> = { super_admin: "Super admin", admin: "Admin", team_lead: "Team lead", employee: "Employee" };

export interface Actor {
  id: string;
  role: Role;
  teamId: string | null;
  canManageSalary: boolean;
}

export const isAdminRole = (r: string) => r === "super_admin" || r === "admin";

export const can = {
  admin: (a: Actor) => isAdminRole(a.role),
  super: (a: Actor) => a.role === "super_admin",
  salary: (a: Actor) => a.role === "super_admin" || (a.role === "admin" && a.canManageSalary),
  /** Read someone's attendance and reports. */
  view: (a: Actor, target: { id: string; teamId: string | null }) =>
    a.id === target.id || isAdminRole(a.role) || (a.role === "team_lead" && !!a.teamId && a.teamId === target.teamId),
  /** Decide leave and regularisation. Leads decide for their own team, never for themselves. */
  approve: (a: Actor, target: { id: string; teamId: string | null }) =>
    isAdminRole(a.role) || (a.role === "team_lead" && a.id !== target.id && !!a.teamId && a.teamId === target.teamId),
  /** Admins manage employees and leads. Only the super admin touches admin accounts. */
  manageUser: (a: Actor, target: { id: string; role: string }) =>
    a.role === "super_admin" || (a.role === "admin" && !isAdminRole(target.role)),
};
