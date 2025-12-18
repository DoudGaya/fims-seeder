import { NextRequest, NextResponse } from 'next/server';
import { seedFarmersFromJob, getJobStatus } from '@/lib/seederCloud';
import prisma from '@/lib/prisma';

// Store for current seeding operation
let isRunning = false;
let currentJobId: string | null = null;

// GET - Get seeder status
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const jobId = searchParams.get('jobId');

    if (jobId) {
      // Get specific job status
      const status = await getJobStatus(jobId);
      return NextResponse.json({
        success: true,
        ...status,
      });
    }

    // Get current running job or latest jobs
    const jobs = await prisma.seederJob.findMany({
      orderBy: { createdAt: 'desc' },
      take: 10,
    });

    return NextResponse.json({
      success: true,
      isRunning,
      currentJobId,
      jobs,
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
    const { action, jobId, resume } = body;

    switch (action) {
      case 'start':
        if (isRunning) {
          return NextResponse.json(
            { success: false, error: 'A seeding job is already running' },
            { status: 400 }
          );
        }

        if (!jobId) {
          return NextResponse.json(
            { success: false, error: 'Job ID is required' },
            { status: 400 }
          );
        }

        // Check if job exists
        const job = await prisma.seederJob.findUnique({
          where: { id: jobId },
        });

        if (!job) {
          return NextResponse.json(
            { success: false, error: 'Job not found' },
            { status: 404 }
          );
        }

        if (job.status === 'completed') {
          return NextResponse.json(
            { success: false, error: 'Job is already completed' },
            { status: 400 }
          );
        }

        isRunning = true;
        currentJobId = jobId;

        // Update job status
        await prisma.seederJob.update({
          where: { id: jobId },
          data: { 
            status: 'processing',
            startedAt: job.startedAt || new Date(),
          },
        });

        // Run seeder in background (non-blocking)
        seedFarmersFromJob(jobId, {
          startFromCheckpoint: resume === true || job.status === 'paused',
        }).then(async (success) => {
          isRunning = false;
          currentJobId = null;
          
          if (success) {
            await prisma.seederJob.update({
              where: { id: jobId },
              data: { 
                status: 'completed',
                completedAt: new Date(),
              },
            });
          }
        }).catch(async (error) => {
          console.error('Seeder error:', error);
          isRunning = false;
          currentJobId = null;
          
          await prisma.seederJob.update({
            where: { id: jobId },
            data: { 
              status: 'failed',
              errorMessage: error.message,
            },
          });
        });

        return NextResponse.json({
          success: true,
          message: 'Seeder started',
          jobId,
          resume: resume === true,
        });

      case 'pause':
        if (!isRunning || !currentJobId) {
          return NextResponse.json(
            { success: false, error: 'No seeding job is running' },
            { status: 400 }
          );
        }

        // Update job status to paused
        await prisma.seederJob.update({
          where: { id: currentJobId },
          data: { status: 'paused' },
        });

        isRunning = false;
        const pausedJobId = currentJobId;
        currentJobId = null;

        return NextResponse.json({
          success: true,
          message: 'Seeder paused',
          jobId: pausedJobId,
        });

      case 'delete':
        if (!jobId) {
          return NextResponse.json(
            { success: false, error: 'Job ID is required' },
            { status: 400 }
          );
        }

        if (isRunning && currentJobId === jobId) {
          return NextResponse.json(
            { success: false, error: 'Cannot delete a running job' },
            { status: 400 }
          );
        }

        // Delete job and all related records (cascade)
        await prisma.seederJob.delete({
          where: { id: jobId },
        });

        return NextResponse.json({
          success: true,
          message: 'Job deleted successfully',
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
