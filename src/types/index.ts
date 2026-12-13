export type Currency = 'UYU' | 'USD' | 'ARS' | 'EUR';
export type SplitType = 'equal' | 'exact' | 'percentage' | 'shares';
export type RecurrenceFrequency = 'semanal' | 'mensual';

export interface Group {
  id: string;
  name: string;
  description: string | null;
  emoji: string;
  default_currency: Currency;
  invite_code: string;
  created_by: string;
  created_at: string;
}

export interface GroupMember {
  id: string;
  group_id: string;
  user_id: string | null;
  display_name: string;
  email: string | null;
  is_guest: boolean;
}

export interface ExpenseSplit {
  id?: string;
  expense_id?: string;
  member_id: string;
  amount_owed: number;
  percentage?: number | null;
  shares?: number | null;
}

export interface Expense {
  id: string;
  group_id: string;
  title: string;
  amount: number;
  currency: Currency;
  /** null si el gasto se pagó desde el fondo común */
  paid_by_member_id: string | null;
  paid_from_fund: boolean;
  split_type: SplitType;
  category: string;
  expense_date: string;
  created_at: string;
  recurring_id?: string | null;
  /** Miembro que cargó el gasto. null en gastos anteriores a este dato. */
  created_by_member_id?: string | null;
  expense_splits?: ExpenseSplit[];
}

export interface FundContribution {
  id: string;
  group_id: string;
  member_id: string;
  amount: number;
  currency: Currency;
  contributed_at: string;
}

export interface Payment {
  id: string;
  group_id: string;
  from_member_id: string;
  to_member_id: string;
  amount: number;
  currency: Currency;
  note: string | null;
  paid_at: string;
  created_at: string;
}

export interface ExpenseComment {
  id: string;
  expense_id: string;
  group_id: string;
  user_id: string;
  author_name: string;
  body: string;
  created_at: string;
}

export interface ActivityEntry {
  id: string;
  group_id: string;
  actor_name: string;
  action: string;
  detail: string;
  created_at: string;
}

/** Plantilla de gasto recurrente. `splits` guarda los montos fijos por miembro. */
export interface RecurringExpense {
  id: string;
  group_id: string;
  title: string;
  amount: number;
  currency: Currency;
  paid_by_member_id: string;
  category: string;
  split_type: SplitType;
  splits: { member_id: string; amount_owed: number; percentage?: number | null; shares?: number | null }[];
  frequency: RecurrenceFrequency;
  next_run: string;
  active: boolean;
  created_at: string;
}

export interface Settlement {
  from: GroupMember;
  to: GroupMember;
  amount: number;
  currency: Currency;
}
