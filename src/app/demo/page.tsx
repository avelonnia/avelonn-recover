import Link from 'next/link';
import { cookies } from 'next/headers';
import { ArrowLeft } from 'lucide-react';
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
    <div className="flex min-h-screen flex-col items-center justify-center bg-[#F7F6F2] p-4">
      <div className="mb-5 flex w-full max-w-md items-center justify-between text-[#0B1320]">
        <Link href="/" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#526071] hover:text-[#0B1320] hover:underline">
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          Retour à l’accueil
        </Link>
        <div className="inline-flex items-center gap-2 text-sm font-bold">
          <div className="flex h-6 w-6 items-center justify-center rounded-[5px] bg-[#0B1320] text-[10px] font-bold text-white">
            AR
          </div>
          Avelonn Recover
        </div>
      </div>

      <div className="w-full max-w-md">
        <DemoLeadForm source="demo_page" nextPath={nextPath} initialEmail={initialEmail} />
      </div>
    </div>
  );
}
