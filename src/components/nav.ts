import { HeartPulse, KanbanSquare, Landmark, LayoutDashboard, Salad, Target, Wallet, type LucideIcon } from "lucide-react";

export interface NavItem { to: string; label: string; icon: LucideIcon; group: "Plan" | "Track"; addLabel?: string; hint: string; hue: number }

export const NAV: NavItem[] = [
  { to: "/", label: "Overview", hue: 225, icon: LayoutDashboard, group: "Plan", hint: "Today at a glance" },
  { to: "/goals", label: "Goals", hue: 250, icon: Target, group: "Plan", addLabel: "Goal", hint: "Yearly, monthly and weekly goals" },
  { to: "/expenses", label: "Expenses", hue: 160, icon: Wallet, group: "Track", addLabel: "Transaction", hint: "Daily spending and budgets" },
  { to: "/tasks", label: "Tasks", hue: 285, icon: KanbanSquare, group: "Track", addLabel: "Task", hint: "Kanban board" },
  { to: "/debt", label: "Debt", hue: 350, icon: Landmark, group: "Track", addLabel: "Loan", hint: "Loans, repayments and payoff plan" },
  { to: "/diet", label: "Diet", hue: 95, icon: Salad, group: "Track", addLabel: "Meal", hint: "Meals, macros and water" },
  { to: "/health", label: "Health", hue: 330, icon: HeartPulse, group: "Track", addLabel: "Health check-in", hint: "Weight, sleep, steps, workouts" },
];
