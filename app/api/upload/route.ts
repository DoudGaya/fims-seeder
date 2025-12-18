// File Upload API - Handle CSV uploads to S3
import { NextRequest, NextResponse } from 'next/server';
import { uploadToS3 } from '@/lib/s3Client';
import { parseCSVFromS3, getUniqueNINs } from '@/lib/csvParserS3';
import prisma from '@/lib/prisma';

export const config = {
  api: {
    bodyParser: false, // Disable default body parser for file uploads
  },
};

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json(
        { success: false, error: 'No file provided' },
        { status: 400 }
      );
    }

    // Validate file type
    if (!file.name.endsWith('.csv')) {
      return NextResponse.json(
        { success: false, error: 'Only CSV files are allowed' },
        { status: 400 }
      );
    }

    // Convert file to buffer
    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // Upload to S3
    const uploadResult = await uploadToS3(buffer, file.name, file.type);

    // Parse CSV to get stats
    const rows = await parseCSVFromS3(uploadResult.key);
    const uniqueNINs = getUniqueNINs(rows);

    // Create seeder job in database
    const job = await prisma.seederJob.create({
      data: {
        fileName: file.name,
        fileUrl: uploadResult.url,
        fileSize: buffer.length,
        totalRows: rows.length,
        uniqueNINs: uniqueNINs.length,
        status: 'pending',
      },
    });

    return NextResponse.json({
      success: true,
      message: 'File uploaded successfully',
      job: {
        id: job.id,
        fileName: job.fileName,
        fileUrl: job.fileUrl,
        totalRows: job.totalRows,
        uniqueNINs: job.uniqueNINs,
        status: job.status,
      },
      sampleRows: rows.slice(0, 5).map(row => ({
        nin: row.identityNumber,
        name: row.name,
        phone: row.phone,
        lga: row.lga,
        cluster: row.cluster,
      })),
    });
  } catch (error: any) {
    console.error('Upload error:', error);
    return NextResponse.json(
      { success: false, error: error.message || 'Upload failed' },
      { status: 500 }
    );
  }
}

// GET - List all seeder jobs
export async function GET() {
  try {
    const jobs = await prisma.seederJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 20,
    });

    return NextResponse.json({
      success: true,
      jobs,
    });
  } catch (error: any) {
    return NextResponse.json(
      { success: false, error: error.message },
      { status: 500 }
    );
  }
}
