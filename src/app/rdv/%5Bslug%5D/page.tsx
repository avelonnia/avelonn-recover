import { PublicBookingClient } from '@/components/booking/PublicBookingClient';

export const dynamic = 'force-dynamic';

export default async function PublicBookingPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  return <PublicBookingClient slug={slug} />;
}
