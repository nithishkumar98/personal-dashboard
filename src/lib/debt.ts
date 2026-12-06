import { addMonths, format } from "date-fns";
import type { Loan, LoanTxn } from "./types";

export interface LoanSummary {
  loan: Loan;
  borrowed: number;   // principal + top-ups
  paid: number;
  balance: number;
  pct: number;        // % repaid
  lastPayment: string | null;
  txnCount: number;
}

export function summarise(loan: Loan, txns: LoanTxn[]): LoanSummary {
  const mine = txns.filter((t) => t.loan_id === loan.id);
  const topups = mine.filter((t) => t.kind === "topup").reduce((s, t) => s + t.amount, 0);
  const paid = mine.filter((t) => t.kind === "payment").reduce((s, t) => s + t.amount, 0);
  const borrowed = loan.principal + topups;
  const balance = Math.max(0, borrowed - paid);
  const last = mine.filter((t) => t.kind === "payment").map((t) => t.txn_date).sort().pop() ?? null;
  return { loan, borrowed, paid, balance, pct: borrowed ? (paid / borrowed) * 100 : 0, lastPayment: last, txnCount: mine.length };
}

/** Months to clear `balance` paying `pmt` monthly at `annualRate`%. Infinity if the payment never covers interest. */
export function monthsToPayoff(balance: number, annualRate: number, pmt: number) {
  if (balance <= 0) return 0;
  if (pmt <= 0) return Infinity;
  const r = annualRate / 1200;
  if (r === 0) return Math.ceil(balance / pmt);
  if (pmt <= balance * r) return Infinity;
  return Math.ceil(-Math.log(1 - (r * balance) / pmt) / Math.log(1 + r));
}

/** Monthly payment needed to clear `balance` in `months` at `annualRate`%. */
export function requiredPayment(balance: number, annualRate: number, months: number) {
  if (balance <= 0) return 0;
  if (months <= 0) return balance;
  const r = annualRate / 1200;
  if (r === 0) return balance / months;
  return (balance * r) / (1 - Math.pow(1 + r, -months));
}

export type Strategy = "avalanche" | "snowball" | "minimum";
export interface PlanLoan { id: string; name: string; balance: number; rate: number; minimum: number }
export interface PlanResult {
  months: number;               // Infinity if never
  totalInterest: number;
  totalPaid: number;
  payoff: Record<string, { month: number; date: string; interest: number }>;
  timeline: Array<Record<string, number | string>>; // { label, total, [loanId]: balance }
  order: string[];
  feasible: boolean;
}

/**
 * Simulates month-by-month repayment.
 * Every loan gets its minimum (EMI); whatever is left of `budget` goes to the
 * priority loan (highest rate = avalanche, smallest balance = snowball).
 * Freed-up minimums roll over to the next loan.
 */
export function simulate(loans: PlanLoan[], budget: number, strategy: Strategy, start = new Date()): PlanResult {
  const bal: Record<string, number> = Object.fromEntries(loans.map((l) => [l.id, l.balance]));
  const interestByLoan: Record<string, number> = Object.fromEntries(loans.map((l) => [l.id, 0]));
  const payoff: PlanResult["payoff"] = {};
  const timeline: PlanResult["timeline"] = [];
  const snap = (m: number) => {
    const row: Record<string, number | string> = { label: format(addMonths(start, m), "MMM ''yy"), total: 0 };
    for (const l of loans) { row[l.id] = Math.round(bal[l.id]); (row.total as number) += bal[l.id]; }
    row.total = Math.round(row.total as number);
    timeline.push(row);
  };
  snap(0);
  let totalInterest = 0, totalPaid = 0, m = 0;
  const minSum = loans.reduce((s, l) => s + l.minimum, 0);
  const effBudget = strategy === "minimum" ? minSum : Math.max(budget, minSum);
  const order = () =>
    loans.filter((l) => bal[l.id] > 0.5).sort((a, b) =>
      strategy === "snowball" ? bal[a.id] - bal[b.id] : b.rate - a.rate || bal[a.id] - bal[b.id]
    );
  const initialOrder = order().map((l) => l.id);

  while (loans.some((l) => bal[l.id] > 0.5) && m < 600) {
    m++;
    for (const l of loans) {
      if (bal[l.id] <= 0.5) continue;
      const i = (bal[l.id] * l.rate) / 1200;
      bal[l.id] += i; interestByLoan[l.id] += i; totalInterest += i;
    }
    let pool = effBudget;
    for (const l of loans) {
      if (bal[l.id] <= 0.5) continue;
      const p = Math.min(l.minimum, bal[l.id], pool);
      bal[l.id] -= p; pool -= p; totalPaid += p;
    }
    if (strategy !== "minimum") {
      for (const l of order()) {
        if (pool <= 0) break;
        const p = Math.min(pool, bal[l.id]);
        bal[l.id] -= p; pool -= p; totalPaid += p;
      }
    }
    for (const l of loans) {
      if (bal[l.id] <= 0.5 && !payoff[l.id]) {
        bal[l.id] = 0;
        payoff[l.id] = { month: m, date: format(addMonths(start, m), "MMM yyyy"), interest: interestByLoan[l.id] };
      }
    }
    snap(m);
    // Stop early if debt is growing (budget can't cover interest)
    if (m > 24 && (timeline[m].total as number) >= (timeline[m - 12].total as number)) break;
  }
  const feasible = loans.every((l) => payoff[l.id] || l.balance <= 0.5);
  return { months: feasible ? m : Infinity, totalInterest, totalPaid, payoff, timeline, order: initialOrder, feasible };
}

export const fmtMonths = (m: number) => {
  if (!isFinite(m)) return "Never (payment ≤ interest)";
  const y = Math.floor(m / 12), r = m % 12;
  return [y ? `${y} yr` : "", r ? `${r} mo` : ""].filter(Boolean).join(" ") || "0 mo";
};
