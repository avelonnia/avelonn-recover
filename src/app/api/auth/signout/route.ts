import { NextResponse } from 'next/server';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';

export async function POST() {
  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      await supabase.auth.signOut();
    } catch {
      // Ignore upstream sign-out failure and still clear app cookies
    }
  }

  const res = NextResponse.json({ ok: true });
  res.cookies.delete('avelonn_pending_plan');
  res.cookies.delete('avelonn_auth_origin');
  res.cookies.delete('avelonn_reauth');
  res.cookies.delete('avelonn_demo');
  res.cookies.delete('avelonn_demo_email');
  res.cookies.delete('avelonn_demo_company');
  return res;
}
