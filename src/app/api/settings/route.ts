import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';
import { normalizeBic, normalizeIban, validateBic, validateIbanMod97 } from '@/lib/billing/sepa';
import { isValidISODate } from '@/lib/billing/dates';

const settingsSchema = z.object({
  company_name: z.string().trim().min(2).max(140).optional(),
  sender_name: z.string().trim().max(140).nullable().optional(),
  country_code: z.enum(['FR', 'EU', 'US']).optional(),
  default_locale: z.enum(['fr', 'en']).optional(),
  reporting_currency: z.enum(['EUR', 'USD', 'GBP', 'CHF']).optional(),
  reply_to_email: z.string().trim().email().optional(),
  response_notification_email: z.string().trim().email().nullable().optional(),
  bcc_owner_email: z.string().trim().email().nullable().optional(),
  signature_text: z.string().max(1500).nullable().optional(),
  payment_instructions: z.string().max(2000).nullable().optional(),
  bank_account_holder: z.string().trim().max(140).nullable().optional(),
  bank_iban: z.string().trim().max(64).nullable().optional(),
  bank_bic: z.string().trim().max(32).nullable().optional(),
  show_sepa_qr_on_pdf: z.boolean().optional(),
  legal_form: z.string().trim().max(80).nullable().optional(),
  address_line1: z.string().trim().max(200).nullable().optional(),
  address_line2: z.string().trim().max(200).nullable().optional(),
  postal_code: z.string().trim().max(24).nullable().optional(),
  city: z.string().trim().max(100).nullable().optional(),
  siren_siret: z.string().trim().max(40).nullable().optional(),
  rcs_city: z.string().trim().max(100).nullable().optional(),
  vat_number: z.string().trim().max(40).nullable().optional(),
  vat_exempt_293b: z.boolean().optional(),
  share_capital: z.string().trim().max(60).nullable().optional(),
  legal_late_notice_fr: z.string().max(1500).nullable().optional(),
  legal_late_notice_en: z.string().max(1500).nullable().optional(),
  late_penalty_rate_text: z.string().trim().max(120).nullable().optional(),
  reminder_timezone: z.string().trim().min(3).max(80).optional(),
  reminder_weekdays_only: z.boolean().optional(),
  exclude_french_holidays: z.boolean().optional(),
  holiday_pause_start: z.string().nullable().optional(),
  holiday_pause_end: z.string().nullable().optional(),
  reminders_global_enabled: z.boolean().optional(),
  require_otp_new_device: z.boolean().optional(),
  onboarding_checklist_dismissed: z.boolean().optional(),
  brand_primary_color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .optional(),
  brand_secondary_color: z
    .string()
    .trim()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .nullable()
    .optional(),
  brand_surface_style: z.enum(['ARCHITECTURAL', 'PURE_WHITE', 'MINERAL']).nullable().optional(),
  theme_mode: z.enum(['light', 'dark']).optional(),
  document_branding: z
    .object({
      template: z.enum(['moderne', 'corporate', 'signature']).default('moderne'),
      accent_color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/).default('#0F1E3A'),
      corner_style: z.enum(['sharp', 'rounded']).default('rounded'),
      box_style: z.enum(['bordered', 'tinted']).default('bordered'),
      logo_path: z.string().nullable().optional(),
      logo_size: z.enum(['sm', 'md', 'lg']).default('md'),
      logo_align: z.enum(['left', 'center', 'right']).default('left'),
      signature_path: z.string().nullable().optional(),
      footer_text: z.string().max(300).nullable().optional(),
    })
    .optional(),
});

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'INVALID_JSON' }, { status: 400 });
  }

  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'VALIDATION_ERROR', details: parsed.error.flatten() }, { status: 400 });
  }

  const payload = { ...parsed.data };

  if (payload.bank_iban !== undefined) {
    const cleanIban = payload.bank_iban ? normalizeIban(payload.bank_iban) : null;
    if (cleanIban && !validateIbanMod97(cleanIban)) {
      return NextResponse.json({ error: 'INVALID_IBAN' }, { status: 400 });
    }
    payload.bank_iban = cleanIban;
  }

  if (payload.bank_bic !== undefined) {
    const cleanBic = payload.bank_bic ? normalizeBic(payload.bank_bic) : null;
    if (cleanBic && !validateBic(cleanBic)) {
      return NextResponse.json({ error: 'INVALID_BIC' }, { status: 400 });
    }
    payload.bank_bic = cleanBic;
  }

  const { fetchUserWorkspace } = await import('@/lib/supabase/workspace-resolver');
  const { getBestDbClient } = await import('@/lib/supabase/admin');
  const currentWs = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!currentWs) {
    return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  }
  const db = getBestDbClient(supabase);

  // Enforce recent re-authentication when modifying IBAN/BIC
  if (payload.bank_iban !== undefined || payload.bank_bic !== undefined) {
    const ibanChanged =
      payload.bank_iban !== undefined && (payload.bank_iban ?? null) !== (currentWs.bank_iban ?? null);
    const bicChanged =
      payload.bank_bic !== undefined && (payload.bank_bic ?? null) !== (currentWs.bank_bic ?? null);

    if (ibanChanged || bicChanged) {
      const { hasRecentReauthCookie } = await import('@/lib/security/reauth');
      const reauthed = await hasRecentReauthCookie(user.id);
      if (!reauthed) {
        return NextResponse.json(
          { error: 'REAUTH_REQUIRED', message: 'Veuillez confirmer votre identité avant de modifier vos coordonnées bancaires.' },
          { status: 403 }
        );
      }
    }
  }

  if (payload.show_sepa_qr_on_pdf) {
    const ibanToCheck = payload.bank_iban;
    const bicToCheck = payload.bank_bic;
    if (
      (ibanToCheck !== undefined && (!ibanToCheck || !validateIbanMod97(ibanToCheck))) ||
      (bicToCheck !== undefined && (!bicToCheck || !validateBic(bicToCheck)))
    ) {
      return NextResponse.json({ error: 'SEPA_QR_REQUIRES_VALID_IBAN_BIC' }, { status: 400 });
    }
  }

  if (payload.holiday_pause_start && !isValidISODate(payload.holiday_pause_start)) {
    return NextResponse.json({ error: 'INVALID_DATE' }, { status: 400 });
  }
  if (payload.holiday_pause_end && !isValidISODate(payload.holiday_pause_end)) {
    return NextResponse.json({ error: 'INVALID_DATE' }, { status: 400 });
  }

  const { data, error } = await db
    .from('workspaces')
    .update(payload)
    .eq('id', currentWs.id)
    .select('*')
    .maybeSingle();

  if (error || !data) {
    // Fallback removing newer optional columns that might be absent in legacy remote schemas
    const corePayload = { ...payload };
    delete corePayload.brand_primary_color;
    delete corePayload.brand_secondary_color;
    delete corePayload.brand_surface_style;
    delete corePayload.theme_mode;
    delete corePayload.require_otp_new_device;
    delete corePayload.onboarding_checklist_dismissed;
    delete corePayload.holiday_pause_start;
    delete corePayload.holiday_pause_end;

    const retry = await db
      .from('workspaces')
      .update(corePayload)
      .eq('id', currentWs.id)
      .select('*')
      .maybeSingle();

    if (retry.error || !retry.data) {
      console.error('[api/settings] update failed:', error?.message, retry.error?.message);
      return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
    }
    return NextResponse.json({ ok: true, workspace: retry.data });
  }

  return NextResponse.json({ ok: true, workspace: data });
}
