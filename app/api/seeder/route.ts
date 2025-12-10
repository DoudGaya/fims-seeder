import { NextRequest, NextResponse } from 'next/server';
import { loadCSVFile, getUniqueNINs, CSVFarmerRow } from '@/lib/csvParser';
import { seedFarmers, getSeederStatus, clearCheckpoint, SeederStats } from '@/lib/seeder';
import fs from 'fs';
import path from 'path';

// Store for current seeding operation
let isRunning = false;
let currentStats: SeederStats | null = null;
let csvRows: CSVFarmerRow[] = [];

// GET - Get seeder status
export async function GET() {
  try {
    const status = await getSeederStatus();
    
    return NextResponse.json({
      success: true,
      isRunning,
      stats: currentStats || status,
      csvLoaded: csvRows.length > 0,
      csvRowCount: csvRows.length,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}

// POST - Start/control seeding
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { action, csvPath, resume } = body;

    switch (action) {
      case 'load':
        // Load CSV file
        const filePath = csvPath || '../farmers NIN.csv';
        const absolutePath = path.resolve(process.cwd(), filePath);
        
        if (!fs.existsSync(absolutePath)) {
          return NextResponse.json(
            { success: false, error: `CSV file not found: ${absolutePath}` },
            { status: 400 }
          );
        }
        
        csvRows = await loadCSVFile(absolutePath);
        const uniqueNINs = getUniqueNINs(csvRows);
        
        return NextResponse.json({
          success: true,
          message: 'CSV loaded successfully',
          totalRows: csvRows.length,
          uniqueNINs: uniqueNINs.length,
          sampleRows: csvRows.slice(0, 5).map(row => ({
            nin: row.identityNumber,
            name: row.name,
            phone: row.phone,
            lga: row.lga,
            cluster: row.cluster,
          })),
        });

      case 'start':
        if (isRunning) {
          return NextResponse.json(
            { success: false, error: 'Seeder is already running' },
            { status: 400 }
          );
        }
        
        if (csvRows.length === 0) {
          return NextResponse.json(
            { success: false, error: 'Please load CSV file first' },
            { status: 400 }
          );
        }
        
        isRunning = true;
        
        // Run seeder in background (non-blocking)
        seedFarmers(csvRows, {
          startFromCheckpoint: resume === true,
          onProgress: (stats) => {
            currentStats = stats;
          },
        }).then((finalStats) => {
          currentStats = finalStats;
          isRunning = false;
        }).catch((error) => {
          console.error('Seeder error:', error);
          isRunning = false;
        });
        
        return NextResponse.json({
          success: true,
          message: 'Seeder started',
          totalRows: csvRows.length,
          resume: resume === true,
        });

      case 'stop':
        // Note: This is a soft stop - it will complete the current record
        isRunning = false;
        return NextResponse.json({
          success: true,
          message: 'Seeder stop requested',
        });

      case 'clear':
        if (isRunning) {
          return NextResponse.json(
            { success: false, error: 'Cannot clear while seeder is running' },
            { status: 400 }
          );
        }
        
        clearCheckpoint();
        currentStats = null;
        csvRows = [];
        
        return NextResponse.json({
          success: true,
          message: 'Checkpoint and cache cleared',
        });

      default:
        return NextResponse.json(
          { success: false, error: `Unknown action: ${action}` },
          { status: 400 }
        );
    }
  } catch (error: any) {
    console.error('Seeder API error:', error);
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
