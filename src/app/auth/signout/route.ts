import { NextResponse } from 'next/server';
import { createClient } from '@/lib/supabase/server';

export async function POST(request: Request) {
  const supabase = await createClient();
  await supabase.auth.signOut();
  const locale = new URL(request.url).searchParams.get('locale') === 'en' ? 'en' : 'fr';
  return NextResponse.redirect(new URL(`/${locale}`, request.url), { status: 303 });
}
