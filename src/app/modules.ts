/*
 * Module registry: the single source of truth for every navigable module.
 * Sidebar, top bar and the city start page all read from here.
 * Future custom/imported modules will be appended to this list at runtime.
 */
import type { LucideIcon } from "lucide-react";
import {
  Gauge,
  Wallet,
  CalendarDays,
  ListChecks,
  Smile,
  Boxes,
  House,
  Settings,
  CircleUser,
} from "@/components/icons";
import { homeName } from "@/flat/devices";

export type ModuleId =
  | "uebersicht"
  | "finanzen"
  | "kalender"
  | "wuensche"
  | "mood"
  | "wohnung"
  | "custom"
  | "einstellungen"
  | "profil";

export type ModuleDef = {
  id: ModuleId;
  path: string;
  /** German UI label */
  label: string;
  /** Short secondary line shown in the expanded sidebar; Sidebar.tsx replaces some with live values */
  meta?: string;
  icon: LucideIcon;
  /** Placement in the sidebar */
  slot: "main" | "foot";
};

export const modules: ModuleDef[] = [
  { id: "uebersicht", path: "/uebersicht", label: "Übersicht", meta: "Dashboard", icon: Gauge, slot: "main" },
  { id: "finanzen", path: "/finanzen", label: "Finanzen", meta: "Haushalt", icon: Wallet, slot: "main" },
  { id: "kalender", path: "/kalender", label: "Kalender", meta: "Termine", icon: CalendarDays, slot: "main" },
  { id: "wuensche", path: "/wuensche", label: "Wunschlisten", meta: "Wünsche", icon: ListChecks, slot: "main" },
  { id: "mood", path: "/mood", label: "Mood-Tracker", meta: "Stimmung", icon: Smile, slot: "main" },
  { id: "wohnung", path: "/wohnung", label: homeName, meta: "Smart Home", icon: House, slot: "main" },
  { id: "custom", path: "/custom", label: "Custom-Module", meta: "keine", icon: Boxes, slot: "main" },
  { id: "einstellungen", path: "/einstellungen", label: "Einstellungen", icon: Settings, slot: "foot" },
  { id: "profil", path: "/profil", label: "Profil", icon: CircleUser, slot: "foot" },
];

/** The start page (3D city). Not a module; reached through the logo. */
export const home = { path: "/", label: "Stadt" } as const;

export const moduleById = Object.fromEntries(modules.map((m) => [m.id, m])) as Record<ModuleId, ModuleDef>;

export function isModuleId(v: unknown): v is ModuleId {
  return typeof v === "string" && v in moduleById;
}

/** German page title for a pathname (used by the top bar breadcrumb). */
export function titleForPath(pathname: string): string {
  if (pathname === home.path) return home.label;
  return modules.find((m) => m.path === pathname)?.label ?? home.label;
}
