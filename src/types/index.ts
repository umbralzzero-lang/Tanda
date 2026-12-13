export type Currency = 'UYU' | 'USD' | 'ARS' | 'EUR';
export type SplitType = 'equal' | 'exact' | 'percentage';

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

export interface Settlement {
  from: GroupMember;
  to: GroupMember;
  amount: number;
  currency: Currency;
}
