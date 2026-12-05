import { NextResponse } from 'next/server';
import { getAuthenticatedUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET() {
  const result = await getAuthenticatedUser();
  if (result.status === 'authenticated') {
    return NextResponse.json(
      { authenticated: true, user: result.user },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  }
  if (result.status === 'forbidden') {
    return NextResponse.json(
      { authenticated: false, reason: 'forbidden', email: result.email },
      { status: 403, headers: { 'Cache-Control': 'no-store' } }
    );
  }
  return NextResponse.json(
    { authenticated: false, reason: 'unauthenticated' },
    { status: 401, headers: { 'Cache-Control': 'no-store' } }
  );
}
