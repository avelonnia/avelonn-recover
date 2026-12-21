import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft, Zap } from 'lucide-react';
import { DemoLeadForm } from '@/components/marketing/DemoLeadForm';

export const dynamic = 'force-dynamic';

export default async function DemoPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string; email?: string }>;
}) {
  const params = await searchParams;
  const cookieStore = await cookies();
  const initialEmail = params.email || cookieStore.get('avelonn_demo_email')?.value || '';
  const nextPath =
    params.next && params.next.startsWith('/') && !params.next.startsWith('//')
      ? params.next
      : '/dashboard';

  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-avelonn-violet p-4">
      <div className="mb-5 flex w-full max-w-md items-center justify-between text-white">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" />
          Retour à l’accueil
        </Link>
        <div className="inline-flex items-center gap-1.5 text-sm font-bold">
          <Zap className="h-4 w-4" />
          Avelonn Recover
        </div>
      </div>

      <div className="w-full max-w-md">
        <DemoLeadForm source="demo_page" nextPath={nextPath} initialEmail={initialEmail} />
      </div>
    </div>
  );
}
