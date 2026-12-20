import type { MeterType, TicketStatus } from './constants.ts';

export interface ResidentRow {
  telegram_id: number;
  username: string | null;
  first_name: string | null;
  apartment: string | null;
  phone: string | null;
  created_at: string;
  updated_at: string;
}

export type SessionFlow =
  | 'profile'
  | 'ticket'
  | 'meter'
  | 'admin_poll'
  | 'admin_announcement';

export interface SessionRow {
  telegram_id: number;
  flow: SessionFlow;
  step: string;
  data_json: string;
  expires_at: string;
  updated_at: string;
}

export interface StatusHistoryEntry {
  status: TicketStatus;
  at: string;
  by: number;
}

export interface TicketRow {
  id: number;
  telegram_id: number;
  apartment: string | null;
  category: string;
  description: string;
  photo_file_id: string | null;
  status: TicketStatus;
  status_history_json: string;
  admin_note: string | null;
  created_at: string;
  updated_at: string;
}

export interface MeterReadingRow {
  id: number;
  telegram_id: number;
  apartment: string | null;
  meter_type: MeterType;
  period: string;
  reading_value: number;
  previous_value: number | null;
  delta: number | null;
  created_at: string;
  updated_at: string;
}

export interface PollRow {
  id: number;
  question: string;
  options_json: string;
  is_active: number;
  created_by: number;
  created_at: string;
  closed_at: string | null;
}

export interface PollOptionCount {
  option_index: number;
  votes: number;
}

export interface AnnouncementRow {
  id: number;
  title: string;
  body: string;
  is_pinned: number;
  created_by: number;
  created_at: string;
}

export interface MeterValidationResult {
  ok: boolean;
  value?: number;
  delta?: number | null;
  warning?: string;
  error?: string;
}
