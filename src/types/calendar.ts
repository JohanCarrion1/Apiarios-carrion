export type EventType = 'inspection' | 'harvest' | 'treatment' | 'task' | 'reminder' | 'custom';

export type EventPriority = 'low' | 'medium' | 'high' | 'urgent';

export type RecurrenceType = 'none' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'custom';

export type ReminderType = '1day' | '3days' | '1week';

export type CalendarViewType = 'month' | 'week' | 'day';

export interface CalendarEvent {
  id: string;
  type: EventType;
  title: string;
  description?: string;
  date: string;
  time?: string;
  hiveId?: string;
  priority: EventPriority;
  completed: boolean;
  createdAt: string;
  color?: string;
  recurrence?: {
    type: RecurrenceType;
    interval?: number;
    endDate?: string;
  };
  reminders?: ReminderType[];
  isRecurrentInstance?: boolean;
  parentEventId?: string;
  recurringTaskId?: string;
}

export interface EventTemplate {
  id: string;
  name: string;
  type: EventType;
  title: string;
  description?: string;
  color?: string;
}

export type NotificationType = 'inspection_reminder' | 'treatment' | 'alert' | 'harvest' | 'queen_alert' | 'stock_alert' | 'ia_alert';

export interface Notification {
  id: string;
  type: NotificationType;
  title: string;
  description: string;
  hiveId?: string;
  eventId?: string;
  severity?: 'alta' | 'media';
  read: boolean;
  createdAt: string;
}

export interface NotificationSettings {
  inspectionReminders: boolean;
  treatments: boolean;
  alerts: boolean;
  harvests: boolean;
  frequency: 'immediate' | 'daily' | 'weekly';
  soundEnabled: boolean;
}

export const EVENT_COLORS: Record<EventType, string> = {
  inspection: '#93cc68',
  harvest: '#ffa90a',
  treatment: '#f4552b',
  task: '#c987c3',
  reminder: '#6fa8dc',
  custom: '#ffa90a',
};

export const RECURRING_EVENT_COLOR = '#f97316';

export const EVENT_LABELS: Record<EventType, string> = {
  inspection: 'Inspección',
  harvest: 'Cosecha',
  treatment: 'Tratamiento',
  task: 'Tarea',
  reminder: 'Recordatorio',
  custom: 'Personalizado',
};

export const PRIORITY_LABELS: Record<EventPriority, string> = {
  low: 'Baja',
  medium: 'Media',
  high: 'Alta',
  urgent: 'Urgente',
};

export const PRIORITY_COLORS: Record<EventPriority, string> = {
  low: '#b19a68',
  medium: '#ffa90a',
  high: '#f4552b',
  urgent: '#dc2626',
};
