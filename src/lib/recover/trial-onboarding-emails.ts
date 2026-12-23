import 'server-only';
import type { SupabaseClient } from '@supabase/supabase-js';
import { getAppUrl } from '@/lib/app-url';
import { PLAN_LIMITS, getTrialDaysRemaining, formatTrialEndDateFR } from '@/lib/plans';
import { sendViaResend } from '@/lib/recover/resend-sender';

export async function processTrialOnboardingEmails(
  admin: SupabaseClient,
  ws: {
    id: string;
    company_name: string;
    reply_to_email: string;
    plan_tier: string;
    trial_started_at?: string | null;
    trial_ends_at?: string | null;
    created_at: string;
  }
): Promise<number> {
  if (ws.plan_tier !== 'TRIAL') return 0;

  const startStr = ws.trial_started_at ?? ws.created_at;
  const startMs = new Date(startStr).getTime();
  if (!Number.isFinite(startMs)) return 0;

  const daysElapsed = Math.floor((Date.now() - startMs) / 86_400_000);
  const [day1, day5, day7] = PLAN_LIMITS.TRIAL.onboardingEmailDays ?? [1, 5, 7];

  let stepKey: 'DAY_1' | 'DAY_5' | 'DAY_7' | null = null;
  if (daysElapsed >= day7) {
    stepKey = 'DAY_7';
  } else if (daysElapsed >= day5) {
    stepKey = 'DAY_5';
  } else if (daysElapsed >= day1) {
    stepKey = 'DAY_1';
  }
  if (!stepKey) return 0;

  const { data: alreadySent } = await admin
    .from('trial_onboarding_logs')
    .select('step_key')
    .eq('workspace_id', ws.id)
    .eq('step_key', stepKey)
    .maybeSingle();

  if (alreadySent) return 0;

  const appUrl = getAppUrl();
  const daysLeft = getTrialDaysRemaining(ws.trial_ends_at, ws.trial_started_at);
  const endDateFR = formatTrialEndDateFR(ws.trial_ends_at, ws.trial_started_at);

  const { count: activeDocsCount } = await admin
    .from('receivables')
    .select('id', { count: 'exact', head: true })
    .eq('workspace_id', ws.id);

  let subject = '';
  let body = '';

  if (stepKey === 'DAY_1') {
    subject = 'Démarrez avec votre premier PDF ou votre email d’envoi — Avelonn Recover';
    body = [
      `Bonjour,`,
      ``,
      `Votre espace ${ws.company_name} est actif pour ${PLAN_LIMITS.TRIAL.durationDays} jours (jusqu’au ${endDateFR}).`,
      `Pour récupérer vos premiers règlements dès cette semaine :`,
      `- Importez une facture ou un devis PDF via IA Vision : ${appUrl}/import`,
      `- Ou connectez votre propre adresse SMTP / domaine dans Paramètres : ${appUrl}/settings`,
      ``,
      `L’équipe Avelonn Recover`,
    ].join('\n');
  } else if (stepKey === 'DAY_5') {
    subject = `Plus que ${daysLeft} jour${daysLeft > 1 ? 's' : ''} sur votre essai Avelonn Recover`;
    body = [
      `Bonjour,`,
      ``,
      `Votre essai gratuit de ${PLAN_LIMITS.TRIAL.durationDays} jours se termine le ${endDateFR}.`,
      `Activité actuelle sur votre espace ${ws.company_name} : ${activeDocsCount ?? 0} dossier(s) suivi(s).`,
      ``,
      `Si l’outil vous fait gagner du temps, choisissez Standard (${PLAN_LIMITS.SOLO.monthlyHtEur} € HT/mois) ou Pro (${PLAN_LIMITS.PRO.monthlyHtEur} € HT/mois) sans coupure :`,
      `${appUrl}/checkout?plan=SOLO`,
      ``,
      `Aucune reconduction automatique pendant l’essai.`,
    ].join('\n');
  } else {
    subject = 'Fin de votre essai gratuit Avelonn Recover — conservez vos dossiers';
    body = [
      `Bonjour,`,
      ``,
      `Votre période d’essai gratuite de ${PLAN_LIMITS.TRIAL.durationDays} jours arrive à terme aujourd’hui (${endDateFR}).`,
      `Vos dossiers et votre historique restent accessibles en lecture seule et exportables à tout moment.`,
      ``,
      `Pour réactiver les relances et l’import IA Vision :`,
      `- Standard (${PLAN_LIMITS.SOLO.monthlyHtEur} € HT/mois) : ${appUrl}/checkout?plan=SOLO`,
      `- Pro (${PLAN_LIMITS.PRO.monthlyHtEur} € HT/mois) : ${appUrl}/checkout?plan=PRO`,
      ``,
      `Sans engagement et sans carte pré-enregistrée pendant l’essai.`,
    ].join('\n');
  }

  const sent = await sendViaResend({
    senderLabel: 'Avelonn Recover',
    replyTo: ws.reply_to_email,
    to: [ws.reply_to_email],
    subject,
    text: body,
    html: `<div style="font-family:sans-serif;font-size:14px;color:#111318;line-height:1.6;">${body
      .split('\n\n')
      .map((p) => `<p>${p.replace(/\n/g, '<br/>')}</p>`)
      .join('')}</div>`,
    idempotencyKey: `trial-onboarding-${ws.id}-${stepKey}`,
  });

  if (!sent.ok) return 0;

  await admin
    .from('trial_onboarding_logs')
    .insert({ workspace_id: ws.id, step_key: stepKey });

  return 1;
}
