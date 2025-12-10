import { NextRequest, NextResponse } from 'next/server';
import { validateNIN } from '@/lib/ninValidator';

// POST - Validate a single NIN
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { nin } = body;

    if (!nin) {
      return NextResponse.json(
        { success: false, error: 'NIN is required' },
        { status: 400 }
      );
    }

    const result = await validateNIN(nin);

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('NIN validation error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

// GET - Validate NIN from query params
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const nin = searchParams.get('nin');

    if (!nin) {
      return NextResponse.json(
        { success: false, error: 'NIN is required' },
        { status: 400 }
      );
    }

    const result = await validateNIN(nin);

    return NextResponse.json(result);
  } catch (error: any) {
    console.error('NIN validation error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
