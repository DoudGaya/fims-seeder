import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET() {
  try {
    // Get database stats
    const [farmerCount, farmCount, clusterCount] = await Promise.all([
      prisma.farmer.count(),
      prisma.farm.count(),
      prisma.cluster.count(),
    ]);

    // Get recent farmers
    const recentFarmers = await prisma.farmer.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
      select: {
        id: true,
        nin: true,
        firstName: true,
        lastName: true,
        state: true,
        lga: true,
        createdAt: true,
      },
    });

    return NextResponse.json({
      success: true,
      stats: {
        farmers: farmerCount,
        farms: farmCount,
        clusters: clusterCount,
      },
      recentFarmers,
    });
  } catch (error: any) {
    console.error('Database stats error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
