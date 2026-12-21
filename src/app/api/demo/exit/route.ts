import { NextResponse } from 'next/server';

export async function POST() {
  const res = NextResponse.json({ ok: true });
  res.cookies.delete('avelonn_demo');
  res.cookies.delete('avelonn_demo_email');
  res.cookies.delete('avelonn_demo_company');
  return res;
}
