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
  response_notification_email?: string | null;
  bcc_owner_email: string | null;
  signature_text: string | null;
  payment_instructions: string | null;
  bank_account_holder?: string | null;
  bank_iban?: string | null;
  bank_bic?: string | null;
  show_sepa_qr_on_pdf?: boolean;
  legal_form?: string | null;
  address_line1?: string | null;
  address_line2?: string | null;
  postal_code?: string | null;
  city?: string | null;
  siren_siret?: string | null;
  rcs_city?: string | null;
  vat_number?: string | null;
  vat_exempt_293b?: boolean;
  share_capital?: string | null;
  legal_late_notice_fr: string | null;
  legal_late_notice_en: string | null;
  late_penalty_rate_text?: string | null;
  reminder_timezone: string;
  reminder_send_hour: number;
  reminder_weekdays_only: boolean;
  exclude_french_holidays?: boolean;
  holiday_pause_start?: string | null;
  holiday_pause_end?: string | null;
  reminders_global_enabled: boolean;
  inbound_webhook_secret?: string | null;
  plan_tier: 'TRIAL' | 'SOLO' | 'PRO';
  stripe_customer_id: string | null;
  stripe_subscription_id?: string | null;
  stripe_price_id?: string | null;
  stripe_subscription_status: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  trial_used_at?: string | null;
  current_period_end?: string | null;
  require_otp_new_device?: boolean;
  onboarding_checklist_dismissed?: boolean;
  brand_primary_color?: string | null;
  brand_secondary_color?: string | null;
  brand_surface_style?: string | null;
  theme_mode?: 'light' | 'dark' | null;
  onboarding_completed?: boolean;
  onboarding_step?: number;
  document_branding?: DocumentBranding | null;
  created_at: string;
  updated_at: string;
}

export interface DocumentBranding {
  template: 'moderne' | 'corporate' | 'signature';
  accent_color: string;
  corner_style: 'sharp' | 'rounded';
  box_style: 'bordered' | 'tinted';
  logo_path: string | null;
  logo_size: 'sm' | 'md' | 'lg';
  logo_align: 'left' | 'center' | 'right';
  signature_path: string | null;
  footer_text: string | null;
}

export interface NotificationRow {
  id: string;
  workspace_id: string;
  type:
    | 'client_reply'
    | 'email_bounce'
    | 'followup_due'
    | 'call_reminder'
    | 'booking_created'
    | 'note_reminder'
    | 'trial_status';
  title: string;
  body: string | null;
  href: string | null;
  dedupe_key: string | null;
  read_at: string | null;
  scheduled_for: string;
  created_at: string;
}

export interface ScheduledCallRow {
  id: string;
  workspace_id: string;
  contact_id: string | null;
  receivable_id: string | null;
  note_id: string | null;
  phone: string | null;
  subject: string;
  starts_at: string;
  ends_at: string;
  duration_min: number;
  reminder_offset_min: number;
  status: 'scheduled' | 'completed' | 'no_answer' | 'cancelled';
  outcome: string | null;
  created_at: string;
}

export interface BookingSettingsRow {
  id: string;
  workspace_id: string;
  enabled: boolean;
  mode: 'native' | 'external';
  slug: string | null;
  external_url: string | null;
  timezone: string;
  weekly_hours: Record<string, Array<{ start: string; end: string }>>;
  slot_durations: number[];
  default_duration_min: number;
  min_notice_hours: number;
  buffer_min: number;
  max_per_day: number;
  blocked_dates: string[];
  confirmation_message: string | null;
}

export interface BookingRow {
  id: string;
  workspace_id: string;
  guest_name: string;
  guest_email: string;
  guest_phone: string | null;
  reason: string | null;
  starts_at: string;
  ends_at: string;
  status: 'confirmed' | 'cancelled' | 'completed';
  created_at: string;
}

export type EmailChannelType =
  | 'PLATFORM'
  | 'SMTP'
  | 'CUSTOM_DOMAIN'
  | 'GOOGLE_OAUTH'
  | 'MICROSOFT_OAUTH';

export type EmailMailboxProvider =
  | 'PLATFORM'
  | 'GMAIL_OAUTH'
  | 'MICROSOFT_OAUTH'
  | 'GMAIL_SMTP'
  | 'OUTLOOK_SMTP'
  | 'OVH'
  | 'IONOS'
  | 'HOSTINGER'
  | 'ZOHO'
  | 'INFOMANIAK'
  | 'ICLOUD'
  | 'CUSTOM_SMTP'
  | 'CUSTOM_DOMAIN';

export type EmailMailboxStatus = 'CONNECTED' | 'TEST_REQUIRED' | 'UNCONFIGURED' | 'ERROR';

export interface DnsRecordSpec {
  type: 'TXT' | 'CNAME' | 'MX';
  host: string;
  value: string;
  purpose: 'SPF' | 'DKIM' | 'DMARC';
  verified?: boolean;
}

export interface EmailConnectionPublicRow {
  id?: string;
  workspace_id: string;
  label?: string | null;
  provider?: EmailMailboxProvider | string | null;
  channel_type: EmailChannelType;
  sender_email: string | null;
  sender_name: string | null;
  reply_to_email: string | null;
  is_default?: boolean;
  status?: EmailMailboxStatus;
  smtp_host: string | null;
  smtp_port: number | null;
  smtp_secure: boolean;
  smtp_user: string | null;
  has_smtp_password: boolean;
  has_oauth_tokens: boolean;
  imap_sync_enabled?: boolean;
  imap_host?: string | null;
  imap_port?: number | null;
  imap_secure?: boolean;
  custom_domain: string | null;
  domain_status: 'PENDING' | 'VERIFIED' | 'ERROR';
  dns_records_json: DnsRecordSpec[];
  is_active: boolean;
  last_tested_at: string | null;
  last_error: string | null;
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
  cadence_days?: number[];
  escalate_to_manual_task: boolean;
  require_unsubscribe_footer: boolean;
  email_connection_id?: string | null;
  created_at: string;
  updated_at: string;
}

export type ContactRelationTone = 'WARM_VOUS' | 'FORMAL_VOUS' | 'TU';

export interface ContactRow {
  id: string;
  workspace_id: string;
  display_name: string;
  first_name: string | null;
  preferred_name?: string | null;
  email_primary: string;
  email_cc: string[];
  email_bounced: boolean;
  locale: Locale;
  country_code: CountryCode;
  relation_tone?: ContactRelationTone;
  relationship_context?: string | null;
  tags?: string[];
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
  email_connection_id?: string | null;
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
  email_connection_id?: string | null;
  delivery_method?: string | null;
  cycle_key: string;
  trigger_type: 'AUTO' | 'MANUAL' | 'TEST' | 'EXTERNAL_MANUAL';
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
  unit?: string;
  unit_price_cents: number;
  discount_pct?: number;
  vat_rate_bps?: number; // e.g. 2000 = 20%, 1000 = 10%, 550 = 5.5%, 0 = 0%
}

export interface VatBreakdownEntry {
  rate_bps: number;
  base_ht_cents: number;
  vat_cents: number;
}

export type PaymentMethodType = 'VIREMENT' | 'CARTE' | 'CHEQUE' | 'ESPECES' | 'AUTRE';

export interface ManualPaymentEntry {
  date: string;
  amount_cents: number;
  method: PaymentMethodType;
  note?: string;
}

export type QuickDocKind = 'QUOTE' | 'INVOICE' | 'CREDIT_NOTE' | 'QUICK_INVOICE';

export type QuickDocStatus =
  | 'DRAFT'
  | 'SENT'
  | 'TRANSFERRED_TO_RECOVER'
  | 'ISSUED'
  | 'ACCEPTED'
  | 'DECLINED'
  | 'EXPIRED'
  | 'CONVERTED'
  | 'PARTIALLY_PAID'
  | 'PAID'
  | 'OVERDUE'
  | 'CREDITED';

export interface QuickDocumentRow {
  id: string;
  workspace_id: string;
  contact_id: string | null;
  doc_kind: QuickDocKind;
  doc_number?: string | null;
  temp_reference: string | null;
  issue_date: string;
  due_date: string | null;
  currency: string;
  lines_json: QuickDocumentLine[];
  subtotal_ht_cents?: number;
  vat_total_cents?: number;
  vat_breakdown_json?: VatBreakdownEntry[];
  total_cents: number;
  amount_paid_cents?: number;
  payments_json?: ManualPaymentEntry[];
  client_name?: string | null;
  client_first_name?: string | null;
  client_email?: string | null;
  client_address?: string | null;
  client_siren?: string | null;
  client_vat?: string | null;
  purchase_order_ref?: string | null;
  payment_terms_text?: string | null;
  notes: string | null;
  status: QuickDocStatus;
  is_locked?: boolean;
  source_quote_id?: string | null;
  credited_invoice_id?: string | null;
  linked_receivable_id: string | null;
  created_at: string;
  updated_at: string;
}

export type MeetingType = 'CALL' | 'VIDEO' | 'IN_PERSON' | 'EVENT';

export interface MeetingNoteRow {
  id: string;
  workspace_id: string;
  contact_id: string | null;
  receivable_id: string | null;
  quick_document_id: string | null;
  meeting_type: MeetingType;
  meeting_date: string;
  raw_notes: string;
  ai_summary_json: string[];
  ai_objections_json: string[];
  ai_next_action: string | null;
  ai_suggested_due_date: string | null;
  ai_relationship_cues: string | null;
  ai_followup_subject: string | null;
  ai_followup_body: string | null;
  sent_to_approval: boolean;
  created_at: string;
  updated_at: string;
}

export interface AiChatThreadRow {
  id: string;
  workspace_id: string;
  title: string;
  created_at: string;
  updated_at: string;
}

export interface AiChatMessageRow {
  id: string;
  thread_id: string;
  workspace_id: string;
  role: 'user' | 'assistant';
  content: string;
  created_at: string;
}
