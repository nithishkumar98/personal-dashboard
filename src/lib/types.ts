export type Period = "year" | "month" | "week";
export type Domain = "expense" | "task" | "debt" | "diet" | "health" | "custom";

export interface Goal {
  id: string;
  title: string;
  domain: Domain;
  period: Period;
  period_start: string;
  metric: string;
  direction: "at_least" | "at_most";
  target: number;
  current_manual: number | null;
  category: string | null;
  unit: string | null;
  notes: string | null;
  created_at?: string;
}

export interface Expense {
  id: string;
  spent_on: string;
  amount: number;
  category: string;
  payment_method: string | null;
  payment_method_id?: string | null;
  payment_type?: string | null;
  spent_time?: string | null;
  note: string | null;
}

export type PaymentKind = "credit_card" | "debit_card" | "bank_account" | "upi" | "net_banking" | "wallet" | "cash" | "other";
export interface PaymentMethod {
  id: string;
  kind: PaymentKind;
  alias: string;
  bank_name: string | null;
  card_name: string | null;
  last4: string | null;
  is_active: boolean;
  color?: string | null;
  balance?: number | null;
  balance_as_of?: string | null;
  credit_limit?: number | null;
  /** Bank account a UPI id / debit card / wallet draws from. */
  linked_id?: string | null;
}
export const PAYMENT_KINDS: { value: PaymentKind; label: string }[] = [
  { value: "credit_card", label: "Credit card" }, { value: "debit_card", label: "Debit card" },
  { value: "bank_account", label: "Bank account" }, { value: "upi", label: "UPI" }, { value: "net_banking", label: "Net banking" },
  { value: "wallet", label: "Wallet" }, { value: "cash", label: "Cash" }, { value: "other", label: "Other" },
];
export const PAY_TYPES = ["UPI", "Credit card", "Debit card", "Net banking", "Wallet", "Cash", "Other"] as const;
export const KIND_TO_TYPE: Record<PaymentKind, string | null> = {
  credit_card: "Credit card", debit_card: "Debit card", upi: "UPI", net_banking: "Net banking", wallet: "Wallet", cash: "Cash", other: "Other", bank_account: null,
};
/** Normalises legacy labels such as "Credit Card" to the current type names. */
export const normType = (t: string | null | undefined) => PAY_TYPES.find((x) => x.toLowerCase() === (t ?? "").toLowerCase()) ?? (t ? "Other" : "Other");
export interface Topup { id: string; method_id: string; amount: number; added_on: string; note: string | null }
export interface Transfer { id: string; from_id: string; to_id: string; amount: number; transfer_date: string; note: string | null }
/** Display name: the alias if there is one, otherwise "Bank ••1234" (never stored). */
export const pmName = (m: { alias?: string | null; kind: PaymentKind; bank_name?: string | null; last4?: string | null }) =>
  m.alias?.trim() ||
  [m.bank_name?.trim() || PAYMENT_KINDS.find((k) => k.value === m.kind)?.label, m.last4 ? `••${m.last4}` : null].filter(Boolean).join(" ");
export const CARD_KINDS: PaymentKind[] = ["credit_card", "debit_card"];
export const ACCOUNT_KINDS: PaymentKind[] = ["bank_account", "wallet", "upi", "net_banking", "cash", "other"];
export const isCard = (m: { kind: PaymentKind }) => CARD_KINDS.includes(m.kind);
export interface ExpenseCategory { id: string; name: string; color: string | null; position: number }
export interface Autopay {
  id: string; name: string; amount: number; day_of_month: number; method_id: string | null;
  category: string | null; start_date: string; is_active: boolean;
}
export interface AutopayRun { id: string; autopay_id: string; due_date: string; status: "confirmed" | "skipped"; expense_id: string | null }
/** Pale palette used for card and account colours. */
export const PALE_COLORS = ["#fbcfe8", "#fecaca", "#fed7aa", "#fde68a", "#d9f99d", "#a7f3d0", "#a5f3fc", "#bfdbfe", "#c7d2fe", "#e9d5ff"];
/** "HDFC Regalia ••4821" style detail line. */
export const pmDetail = (m: PaymentMethod) =>
  [m.bank_name, m.card_name, m.last4 ? `••${m.last4}` : null].filter(Boolean).join(" · ");


export type TaskStatus = "backlog" | "todo" | "in_progress" | "review" | "done";
export type Priority = "low" | "medium" | "high" | "urgent";
export interface Task {
  id: string;
  title: string;
  description: string | null;
  status: TaskStatus;
  priority: Priority;
  due_date: string | null;
  tags: string[];
  goal_id: string | null;
  position: number;
  completed_at: string | null;
  created_at?: string;
}

export interface Loan {
  id: string;
  direction: "borrowed" | "lent";
  party: string;
  principal: number;
  interest_rate: number;
  start_date: string;
  due_date: string | null;
  emi: number | null;
  status: "active" | "closed";
  notes: string | null;
}

export interface LoanTxn {
  id: string;
  loan_id: string;
  txn_date: string;
  amount: number;
  kind: "payment" | "topup";
  note: string | null;
}

export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export interface Meal {
  id: string;
  eaten_on: string;
  meal_type: MealType;
  food: string;
  quantity: string | null;
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
}

export interface HealthLog {
  id: string;
  log_date: string;
  weight: number | null;
  sleep_hours: number | null;
  steps: number | null;
  workout_minutes: number | null;
  water_liters: number | null;
  resting_hr: number | null;
  bp_sys: number | null;
  bp_dia: number | null;
  mood: number | null;
  notes: string | null;
}

export const EXPENSE_CATEGORIES = [
  "Food & Dining", "Groceries", "Rent", "Bills & Utilities", "Transport", "Fuel", "Shopping",
  "Health", "Education", "Entertainment", "Travel", "EMI / Loan", "Family", "Investments", "Other",
];
export const PAYMENT_METHODS = ["UPI", "Cash", "Credit Card", "Debit Card", "Net Banking", "Other"];

export type PlanSlot = "breakfast" | "mid_morning" | "lunch" | "evening" | "dinner";
export interface MealPlanItem { id: string; day: number; slot: PlanSlot; title: string; kcal: number; protein: number; image: string | null }
export interface PlanCheck { id: string; check_date: string; key: string }
export interface WeeklyReview {
  id: string; week_start: string; weight: number | null; waist: number | null; walking_min: number | null;
  status: "on_track" | "partial" | "missed" | null; notes: string | null;
}
export interface PlanSettings { id: string; goals: string[] }

/** Name plus "••1234", without repeating the digits when the name already ends with them. */
export const pmLabel = (m: Parameters<typeof pmName>[0]) => {
  const n = pmName(m);
  return m.last4 && !n.includes(`••${m.last4}`) ? `${n} ••${m.last4}` : n;
};
