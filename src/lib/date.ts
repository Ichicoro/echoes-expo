import { format, parseISO } from 'date-fns';

export function formatExpenseDate(dateStr: string): string {
  return format(parseISO(dateStr), 'EEE, MMM d, yyyy');
}

export function formatDateForApi(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}

export function formatDateTime(dateStr: string): string {
  return format(parseISO(dateStr), 'MMM d, yyyy HH:mm');
}
