import type { DocType, PlaybookType } from './recover/default-templates';

export type Locale = 'fr' | 'en';
export type CountryCode = 'FR' | 'EU' | 'US';
export type AutomationMode = 'MANUAL' | 'COPILOT' | 'AUTO';
export type ReceivableStatus =
  | 'PENDING'
  | 'OVERDUE'
  | 'DISPUTED'
  | 'REPLIED'
  | 'WON'
  | 'PAID'
  | 'CONVERTED'
  | 'LOST'
  | 'SNOOZED'
  | 'STOPPED_MAX_ATTEMPTS'
  | 'ARCHIVED';

export type ReminderLogStatus =
  | 'DRAFT_REVIEW'
  | 'QUEUED'
  | 'SENT'
  | 'DELIVERED'
  | 'OPENED'
  | 'BOUNCED'
  | 'COMPLAINED'
  | 'FAILED'
  | 'SKIPPED'
  | 'CANCELLED';

export interface WorkspaceRow {
  id: string;
  owner_id: string;
  company_name: string;
  sender_name: string | null;
  country_code: CountryCode;
  default_locale: Locale;
  reporting_currency: string;
  reply_to_email: string;
  bcc_owner_email: string | null;
  signature_text: string | null;
  payment_instructions: string | null;
  legal_late_notice_fr: string | null;
  legal_late_notice_en: string | null;
  reminder_timezone: string;
  reminder_send_hour: number;
  reminder_weekdays_only: boolean;
  reminders_global_enabled: boolean;
  plan_tier: 'TRIAL' | 'SOLO' | 'PRO';
  stripe_customer_id: string | null;
  stripe_subscription_status: string | null;
  created_at: string;
  updated_at: string;
}

export interface PlaybookRow {
  id: string;
  workspace_id: string;
  name: string;
  playbook_type: PlaybookType;
  automation_mode: AutomationMode;
  is_enabled: boolean;
  daily_send_cap: number;
  max_attempts: number;
  escalate_to_manual_task: boolean;
  require_unsubscribe_footer: boolean;
  created_at: string;
  updated_at: string;
}

export interface ContactRow {
  id: string;
  workspace_id: string;
  display_name: string;
  first_name: string | null;
  email_primary: string;
  email_cc: string[];
  email_bounced: boolean;
  locale: Locale;
  country_code: CountryCode;
  reminders_enabled: boolean;
  unsubscribed_marketing: boolean;
  unsubscribed_at: string | null;
  is_vip_manual_only: boolean;
  external_provider: string | null;
  external_id: string | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReceivableRow {
  id: string;
  workspace_id: string;
  contact_id: string;
  playbook_id: string | null;
  doc_type: DocType;
  doc_number: string;
  issue_date: string | null;
  due_date: string;
  currency: string;
  total_cents: number;
  amount_paid_cents: number;
  balance_due_cents: number;
  fx_rate_micro: number;
  status: ReceivableStatus;
  automation_mode_override: AutomationMode | null;
  reminders_paused: boolean;
  recovered_by_avelonn: boolean;
  paid_at: string | null;
  last_contacted_at: string | null;
  next_action_at: string | null;
  next_action_type: 'EMAIL' | 'CALL' | 'DM' | 'MANUAL' | null;
  snoozed_until: string | null;
  context_note: string | null;
  pdf_storage_path: string | null;
  public_token_hash: string | null;
  external_payment_url: string | null;
  external_provider: string | null;
  external_id: string | null;
  source_software_hint: string | null;
  internal_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface ReminderRuleRow {
  id: string;
  workspace_id: string;
  playbook_id: string | null;
  doc_type: DocType;
  name: string;
  cycle_key: string;
  offset_days: number;
  tone: 'FRIENDLY' | 'NEUTRAL' | 'FIRM' | 'FINAL';
  format_mode: 'PLAIN' | 'STYLED';
  sender_name_override: string | null;
  reply_to_override: string | null;
  cc_emails: string[];
  bcc_emails: string[];
  include_payment_instructions: boolean;
  include_late_notice: boolean;
  include_unsubscribe_link: boolean;
  fallback_greeting_fr: string;
  fallback_greeting_en: string;
  subject_fr: string;
  body_fr: string;
  subject_en: string;
  body_en: string;
  is_active: boolean;
  sort_order: number;
}

export interface ReminderLogRow {
  id: string;
  workspace_id: string;
  receivable_id: string | null;
  rule_id: string | null;
  cycle_key: string;
  trigger_type: 'AUTO' | 'MANUAL' | 'TEST';
  recipient_email: string;
  cc_emails: string[];
  bcc_emails: string[];
  subject_rendered: string;
  body_rendered: string | null;
  scheduled_for: string | null;
  resend_message_id: string | null;
  status: ReminderLogStatus;
  skip_reason: string | null;
  error_message: string | null;
  approved_at: string | null;
  approved_by: string | null;
  sent_at: string | null;
  delivered_at: string | null;
  opened_at: string | null;
  bounced_at: string | null;
  created_at: string;
}

export interface IntegrationRow {
  id: string;
  workspace_id: string;
  provider: 'INBOUND_EMAIL' | 'WEBHOOK' | 'CSV_PROFILE' | 'TIIME' | 'PENNYLANE' | 'STRIPE' | 'QUICKBOOKS';
  display_name: string;
  status: 'ACTIVE' | 'PENDING_PARTNERSHIP' | 'ERROR' | 'INACTIVE';
  inbound_alias_email: string | null;
  config_json: Record<string, unknown>;
  last_synced_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface QuickDocumentLine {
  label: string;
  quantity: number;
  unit_price_cents: number;
}

export interface QuickDocumentRow {
  id: string;
  workspace_id: string;
  contact_id: string | null;
  doc_kind: 'QUOTE' | 'QUICK_INVOICE';
  temp_reference: string | null;
  issue_date: string;
  due_date: string | null;
  currency: string;
  lines_json: QuickDocumentLine[];
  total_cents: number;
  notes: string | null;
  status: 'DRAFT' | 'SENT' | 'TRANSFERRED_TO_RECOVER';
  linked_receivable_id: string | null;
  created_at: string;
  updated_at: string;
}
