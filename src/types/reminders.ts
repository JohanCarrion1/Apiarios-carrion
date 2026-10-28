
export type ReminderKind =
  | 'inspection'
  | 'harvest'
  | 'treatment'
  | 'task'
  | 'breeding'
  | 'flowering'
  | 'recurring';

export interface Reminder {
  id: string;
  kind: ReminderKind;
  title: string;
  description?: string;
  date: string;
  daysLeft: number;
  label: string;
  dateKey: string;
  apiaryName?: string;
  eventId?: string;
  read?: boolean;
}

export const REMINDER_KIND_LABELS: Record<ReminderKind, string> = {
  inspection: 'Revisión',
  harvest: 'Cosecha',
  treatment: 'Tratamiento',
  task: 'Tarea',
  breeding: 'Cría de reinas',
  flowering: 'Floración',
  recurring: 'Tarea recurrente',
};

export const REMINDER_COLORS: Record<ReminderKind, string> = {
  inspection: '#93cc68',
  harvest: '#ffa90a',
  treatment: '#f4552b',
  task: '#c987c3',
  breeding: '#c987c3',
  flowering: '#4ade80',
  recurring: '#f97316',
};

export const REMINDER_ICONS: Record<ReminderKind, string> = {
  inspection: '🔍',
  harvest: '🍯',
  treatment: '💊',
  task: '📋',
  breeding: '👑',
  flowering: '🌸',
  recurring: '🔁',
};

export type RecurringTaskFrequency = 'custom' | 'weekly' | 'monthly';

export interface RecurringTask {
  id: string;
  title: string;
  description?: string;
  frequency: RecurringTaskFrequency;
  intervalDays: number;
  season?: 'all' | 'winter';
  startDate: string;
  materializeAll: boolean;
  active: boolean;
  createdAt: string;
}

export interface RecurringTaskDraft {
  title: string;
  description?: string;
  frequency: RecurringTaskFrequency;
  intervalDays: number;
  season?: 'all' | 'winter';
  startDate: string;
  materializeAll: boolean;
}

export interface FloweringEntry {
  id: string;
  apiaryId: string;
  apiaryName: string;
  species: string;
  startMonth: number;
  endMonth: number;
  notes?: string;
  color: string;
  active: boolean;
  createdAt: string;
}

export interface FloweringEntryDraft {
  apiaryId: string;
  apiaryName: string;
  species: string;
  startMonth: number;
  endMonth: number;
  notes?: string;
  color: string;
}

export const FLOWERING_PRESETS = [
  { species: 'Eucalipto', startMonth: 2, endMonth: 3, apiaryName: 'Huaraz', color: '#4ade80' },
  { species: 'Romero', startMonth: 5, endMonth: 6, apiaryName: 'Huaraz', color: '#93cc68' },
  { species: 'Laurel', startMonth: 8, endMonth: 9, apiaryName: 'Caraz', color: '#34d399' },
];

export const FLOWERING_COLORS = ['#4ade80', '#93cc68', '#34d399', '#6fa8dc', '#ffa90a', '#c987c3'];