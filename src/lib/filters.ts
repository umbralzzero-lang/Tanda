import { Expense } from '@/types';

export interface ExpenseFilters {
  text: string;
  category: string; // '' = todas
  memberId: string; // '' = todos; filtra por quien pagó o participó
  from: string; // YYYY-MM-DD o ''
  to: string; // YYYY-MM-DD o ''
}

export const EMPTY_FILTERS: ExpenseFilters = { text: '', category: '', memberId: '', from: '', to: '' };

export function filterExpenses(expenses: Expense[], f: ExpenseFilters): Expense[] {
  const term = f.text.trim().toLowerCase();
  return expenses.filter((e) => {
    if (term && !e.title.toLowerCase().includes(term)) return false;
    if (f.category && (e.category || 'general') !== f.category) return false;
    if (f.memberId) {
      const involved =
        e.paid_by_member_id === f.memberId ||
        (e.expense_splits ?? []).some((s) => s.member_id === f.memberId);
      if (!involved) return false;
    }
    if (f.from && e.expense_date < f.from) return false;
    if (f.to && e.expense_date > f.to) return false;
    return true;
  });
}

export function isFiltering(f: ExpenseFilters): boolean {
  return Boolean(f.text.trim() || f.category || f.memberId || f.from || f.to);
}
