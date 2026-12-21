import { NextResponse } from 'next/server';
import { z } from 'zod';
import { createClient } from '@/lib/supabase/server';

const settingsSchema = z.object({
  company_name: z.string().trim().min(2).max(140).optional(),
  sender_name: z.string().trim().max(140).nullable().optional(),
  country_code: z.enum(['FR', 'EU', 'US']).optional(),
  default_locale: z.enum(['fr', 'en']).optional(),
  reporting_currency: z.enum(['EUR', 'USD', 'GBP', 'CHF']).optional(),
  reply_to_email: z.string().trim().email().optional(),
  bcc_owner_email: z.string().trim().email().nullable().optional(),
  signature_text: z.string().max(1500).nullable().optional(),
  payment_instructions: z.string().max(2000).nullable().optional(),
  legal_late_notice_fr: z.string().max(1500).nullable().optional(),
  legal_late_notice_en: z.string().max(1500).nullable().optional(),
  reminder_timezone: z.string().trim().min(3).max(80).optional(),
  reminder_weekdays_only: z.boolean().optional(),
  reminders_global_enabled: z.boolean().optional(),
});

export async function PATCH(request: Request) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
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

  const { data, error } = await supabase
    .from('workspaces')
    .update(parsed.data)
    .eq('owner_id', user.id)
    .select('*')
    .single();

  if (error || !data) {
    return NextResponse.json({ error: 'UPDATE_FAILED' }, { status: 500 });
  }

  return NextResponse.json({ ok: true, workspace: data });
}
