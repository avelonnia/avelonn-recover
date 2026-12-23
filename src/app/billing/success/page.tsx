import Link from 'next/link';
import { CheckCircle2, ArrowRight, Sparkles } from 'lucide-react';
import { BrandLockup } from '@/components/ui/BrandLogo';
import { BillingSuccessEffect } from '@/components/billing/BillingSuccessEffect';
import { createClient, isSupabaseConfigured } from '@/lib/supabase/server';
import { ensureWorkspaceBootstrapped } from '@/lib/supabase/bootstrap';

import type Stripe from 'stripe';
import { createSupabaseAdmin, isSupabaseAdminConfigured } from '@/lib/supabase/admin';
import { getStripeClient } from '@/lib/stripe';
import { normalizePlanTier } from '@/lib/plans';
import { isOwnerAdminEmail } from '@/lib/auth/owner';

export const dynamic = 'force-dynamic';

export default async function BillingSuccessPage({
  searchParams,
}: {
  searchParams: Promise<{ session_id?: string }>;
}) {
  const params = await searchParams;
  const sessionId = params.session_id?.trim() || '';
  let shouldRunOnboarding = false;

  if (isSupabaseConfigured()) {
    try {
      const supabase = await createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user) {
        const isOwner = isOwnerAdminEmail(user.email);
        const { data: existingWs } = await supabase
          .from('workspaces')
          .select('id, onboarding_completed, company_name')
          .eq('owner_id', user.id)
          .maybeSingle();

        let hasExistingData = false;
        if (existingWs?.id) {
          const [{ count: recCount }, { count: contactCount }, { count: docCount }] =
            await Promise.all([
              supabase
                .from('receivables')
                .select('id', { count: 'exact', head: true })
                .eq('workspace_id', existingWs.id),
              supabase
                .from('contacts')
                .select('id', { count: 'exact', head: true })
                .eq('workspace_id', existingWs.id),
              supabase
                .from('quick_documents')
                .select('id', { count: 'exact', head: true })
                .eq('workspace_id', existingWs.id),
            ]);
          hasExistingData = (recCount ?? 0) > 0 || (contactCount ?? 0) > 0 || (docCount ?? 0) > 0;
        }

        const alreadyAccessedApp =
          Boolean(existingWs?.onboarding_completed) || isOwner || hasExistingData;
        shouldRunOnboarding = !alreadyAccessedApp;

        const wsId = await ensureWorkspaceBootstrapped({
          userId: user.id,
          userEmail: user.email,
          companyName:
            existingWs?.company_name ||
            (user.user_metadata?.company_name as string | undefined) ||
            (user.user_metadata?.full_name as string | undefined) ||
            user.email?.split('@')[0] ||
            'Mon Entreprise',
          replyToEmail: user.email ?? 'contact@entreprise.fr',
          markOnboardingCompleted: alreadyAccessedApp,
          client: supabase,
        });

        const stripe = sessionId.startsWith('cs_') ? getStripeClient() : null;
        if (wsId && stripe) {
          try {
            const session = await stripe.checkout.sessions.retrieve(sessionId, {
              expand: ['subscription'],
            });
            const matchesOwner =
              session.metadata?.user_id === user.id ||
              session.metadata?.workspace_id === wsId ||
              session.client_reference_id === wsId ||
              session.client_reference_id === user.id ||
              Boolean(
                session.customer_details?.email &&
                  user.email &&
                  session.customer_details.email.toLowerCase() === user.email.toLowerCase()
              );

            if (matchesOwner && (session.payment_status === 'paid' || session.status === 'complete')) {
              const subObj =
                session.subscription && typeof session.subscription === 'object'
                  ? (session.subscription as Stripe.Subscription)
                  : null;
              const subId =
                typeof session.subscription === 'string'
                  ? session.subscription
                  : subObj?.id ?? null;
              const customerId =
                typeof session.customer === 'string'
                  ? session.customer
                  : session.customer?.id ?? null;
              const rawTier =
                session.metadata?.plan_tier ||
                session.metadata?.plan_label ||
                subObj?.metadata?.plan_tier ||
                subObj?.metadata?.plan_label;
              const unitAmount = subObj?.items.data[0]?.price?.unit_amount ?? 0;
              const normalized = rawTier ? normalizePlanTier(rawTier) : null;
              const planTier: 'SOLO' | 'PRO' =
                normalized === 'PRO'
                  ? 'PRO'
                  : normalized === 'SOLO'
                  ? 'SOLO'
                  : unitAmount >= 9000
                  ? 'PRO'
                  : 'SOLO';

              const writer = isSupabaseAdminConfigured() ? createSupabaseAdmin() : supabase;
              await writer
                .from('workspaces')
                .update({
                  plan_tier: planTier,
                  stripe_customer_id: customerId,
                  stripe_subscription_id: subId,
                  stripe_subscription_status: subObj?.status ?? 'active',
                  onboarding_completed: alreadyAccessedApp,
                })
                .eq('id', wsId);
            }
          } catch (syncErr) {
            console.warn(
              '[billing/success] immediate Stripe session sync skipped:',
              syncErr instanceof Error ? syncErr.message : 'unknown'
            );
          }
        }
      }
    } catch {
      // Non-blocking bootstrap on billing success
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--bg-canvas)] p-4">
      <BillingSuccessEffect />
      <div className="w-full max-w-md rounded-[8px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] p-8 text-center">
        <div className="mx-auto flex justify-center">
          <BrandLockup className="h-9 w-auto" />
        </div>

        <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full border border-[#1F7A54]/30 bg-[#ECF6F1] text-[#1F5E42]">
          <CheckCircle2 className="h-6 w-6" strokeWidth={1.75} />
        </div>

        <h1 className="mt-4 text-2xl font-bold tracking-tight text-[var(--ink-primary)]">
          Abonnement activé&nbsp;!
        </h1>
        <p className="mt-2 text-sm text-[var(--ink-secondary)]">
          Votre espace vierge Avelonn Recover est prêt. Un guide de démarrage vous accompagne dès votre arrivée pour saisir vos informations et importer vos premiers documents.
        </p>

        <div className="mt-6 space-y-2.5">
          {shouldRunOnboarding ? (
            <>
              <Link
                href="/onboarding"
                className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-accent-hover)]"
              >
                <Sparkles className="h-4 w-4" strokeWidth={1.5} />
                Configurer mon entreprise (30&nbsp;s)
                <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
              </Link>
              <Link
                href="/dashboard"
                className="flex w-full items-center justify-center rounded-[6px] border border-[var(--border-hairline)] bg-[var(--bg-surface)] px-5 py-2.5 text-xs font-semibold text-[var(--ink-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--ink-primary)]"
              >
                Passer et accéder directement à mon espace vierge
              </Link>
            </>
          ) : (
            <Link
              href="/dashboard"
              className="flex w-full items-center justify-center gap-2 rounded-[6px] bg-[var(--brand-accent)] px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-[var(--brand-accent-hover)]"
            >
              <Sparkles className="h-4 w-4" strokeWidth={1.5} />
              Accéder à mon espace
              <ArrowRight className="h-4 w-4" strokeWidth={1.5} />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
