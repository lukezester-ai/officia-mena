import { NextRequest, NextResponse } from 'next/server';
import { requireTenant } from '@/lib/auth';

export async function GET(request: NextRequest) {
  try {
    const tenant = await requireTenant();
    return NextResponse.json({ success: true, data: [] });
  } catch (error: unknown) {
    return NextResponse.json({ success: false, error: String(error) }, { status: 500 });
  }
}
