import { HeartPulse, KanbanSquare, Landmark, LayoutDashboard, Salad, Target, Wallet, type LucideIcon } from "lucide-react";

export interface NavItem { to: string; label: string; icon: LucideIcon; group: "Plan" | "Track"; addLabel?: string; hint: string }

export const NAV: NavItem[] = [
  { to: "/", label: "Overview", icon: LayoutDashboard, group: "Plan", hint: "Today at a glance" },
  { to: "/goals", label: "Goals", icon: Target, group: "Plan", addLabel: "Goal", hint: "Yearly, monthly and weekly goals" },
  { to: "/expenses", label: "Expenses", icon: Wallet, group: "Track", addLabel: "Expense", hint: "Daily spending and budgets" },
  { to: "/tasks", label: "Tasks", icon: KanbanSquare, group: "Track", addLabel: "Task", hint: "Kanban board" },
  { to: "/debt", label: "Debt", icon: Landmark, group: "Track", addLabel: "Loan", hint: "Loans, repayments and payoff plan" },
  { to: "/diet", label: "Diet", icon: Salad, group: "Track", addLabel: "Meal", hint: "Meals, macros and water" },
  { to: "/health", label: "Health", icon: HeartPulse, group: "Track", addLabel: "Health check-in", hint: "Weight, sleep, steps, workouts" },
];
