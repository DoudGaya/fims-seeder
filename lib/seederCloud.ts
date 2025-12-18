// Cloud-based Seeder Service with S3 and Database tracking
// Main logic for seeding farmers from S3 uploaded files

import prisma from './prisma';
import { validateNIN, NINValidationResult } from './ninValidator';
import { parseCSVFromS3, getUniqueNINs } from './csvParserS3';
import { transformCSVRow, ParsedFarmer, CSVFarmerRow } from './csvParser';

export interface SeederOptions {
  startFromCheckpoint?: boolean;
  batchSize?: number;
}

const DEFAULT_BATCH_SIZE = 50;

/**
 * Main seeder function - processes a job from S3
 */
export async function seedFarmersFromJob(
  jobId: string,
  options: SeederOptions = {}
): Promise<boolean> {
  const { startFromCheckpoint = false, batchSize = DEFAULT_BATCH_SIZE } = options;

  try {
    // Get job details
    const job = await prisma.seederJob.findUnique({
      where: { id: jobId },
      include: {
        validatedNINs: true,
        processedRecords: true,
      },
    });

    if (!job) {
      throw new Error('Job not found');
    }

    console.log(`\n=== Starting Seeder Job: ${job.fileName} ===`);
    console.log(`Total rows: ${job.totalRows}, Unique NINs: ${job.uniqueNINs}`);

    // Load CSV from S3
    console.log('Loading CSV from S3...');
    const csvRows = await parseCSVFromS3(job.fileUrl);
    console.log(`Loaded ${csvRows.length} rows from S3`);

    // Build validated cache from database
    const validatedCache = new Map<string, NINValidationResult>();
    job.validatedNINs.forEach(record => {
      validatedCache.set(record.nin, {
        nin: record.nin,
        success: record.valid,
        data: {
          firstName: record.firstName || undefined,
          middleName: record.middleName || undefined,
          lastName: record.lastName || undefined,
          dateOfBirth: record.dateOfBirth || undefined,
          gender: record.gender || undefined,
          photoUrl: record.photoUrl || undefined,
          state: record.state || undefined,
          lga: record.lga || undefined,
        },
        error: record.validationError || undefined,
      });
    });

    // Determine starting point
    let startIndex = 0;
    if (startFromCheckpoint) {
      startIndex = job.lastProcessedRow;
      console.log(`Resuming from row ${startIndex}`);
    }

    // Process in batches
    const totalBatches = Math.ceil((csvRows.length - startIndex) / batchSize);
    let currentBatch = 0;

    for (let i = startIndex; i < csvRows.length; i += batchSize) {
      // Check if job should pause
      const currentJob = await prisma.seederJob.findUnique({
        where: { id: jobId },
        select: { status: true },
      });

      if (currentJob?.status === 'paused') {
        console.log('Job paused by user');
        return false;
      }

      currentBatch++;
      const batch = csvRows.slice(i, i + batchSize);
      
      console.log(`\nProcessing batch ${currentBatch}/${totalBatches} (rows ${i + 1}-${Math.min(i + batchSize, csvRows.length)})`);

      await processBatch(batch, jobId, validatedCache, i);

      // Update job progress
      await prisma.seederJob.update({
        where: { id: jobId },
        data: {
          lastProcessedRow: Math.min(i + batchSize, csvRows.length),
        },
      });
    }

    // Update final stats
    const stats = await calculateJobStats(jobId);
    await prisma.seederJob.update({
      where: { id: jobId },
      data: {
        ...stats,
        status: 'completed',
        completedAt: new Date(),
      },
    });

    console.log('\n=== Seeding Completed Successfully ===');
    console.log(`Total processed: ${stats.processedCount}`);
    console.log(`Validated: ${stats.validatedCount}`);
    console.log(`Seeded: ${stats.seededCount}`);
    console.log(`Duplicates: ${stats.duplicateCount}`);
    console.log(`Errors: ${stats.errorCount}`);

    return true;
  } catch (error) {
    console.error('Seeder error:', error);
    throw error;
  }
}

/**
 * Process a batch of CSV rows
 */
async function processBatch(
  batch: CSVFarmerRow[],
  jobId: string,
  validatedCache: Map<string, NINValidationResult>,
  startRowNumber: number
) {
  for (let i = 0; i < batch.length; i++) {
    const row = batch[i];
    const rowNumber = startRowNumber + i + 1;

    try {
      await processRow(row, jobId, validatedCache, rowNumber);
    } catch (error: any) {
      console.error(`Error processing row ${rowNumber}:`, error.message);
      
      // Record error
      await prisma.processedRecord.create({
        data: {
          jobId,
          nin: row.identityNumber,
          rowNumber,
          status: 'error',
          result: { error: error.message },
        },
      });
    }
  }
}

/**
 * Process a single CSV row
 */
async function processRow(
  row: CSVFarmerRow,
  jobId: string,
  validatedCache: Map<string, NINValidationResult>,
  rowNumber: number
) {
  const nin = row.identityNumber;

  // Check if already processed
  const existing = await prisma.processedRecord.findUnique({
    where: {
      jobId_nin: { jobId, nin },
    },
  });

  if (existing) {
    console.log(`Row ${rowNumber}: NIN ${nin} already processed - ${existing.status}`);
    return;
  }

  // Transform CSV row to ParsedFarmer
  const parsedFarmer = transformCSVRow(row);

  // Check if cluster exists
  if (!parsedFarmer.clusterName) {
    await prisma.processedRecord.create({
      data: {
        jobId,
        nin,
        rowNumber,
        status: 'no_cluster',
        result: { error: 'No cluster specified' },
      },
    });
    return;
  }

  // Validate NIN (use cache if available)
  let validationResult: NINValidationResult;
  
  if (validatedCache.has(nin)) {
    validationResult = validatedCache.get(nin)!;
  } else {
    validationResult = await validateNIN(nin);
    validatedCache.set(nin, validationResult);
    
    // Save to database cache
    await prisma.validatedNINCache.create({
      data: {
        jobId,
        nin: validationResult.nin,
        valid: validationResult.success,
        firstName: validationResult.data?.firstName,
        middleName: validationResult.data?.middleName,
        lastName: validationResult.data?.lastName,
        dateOfBirth: validationResult.data?.dateOfBirth,
        gender: validationResult.data?.gender,
        photoUrl: validationResult.data?.photoUrl,
        state: validationResult.data?.state,
        lga: validationResult.data?.lga,
        validationError: validationResult.error,
      },
    });
  }

  if (!validationResult.success) {
    await prisma.processedRecord.create({
      data: {
        jobId,
        nin,
        rowNumber,
        status: 'failed',
        result: { validationError: validationResult.error },
      },
    });
    return;
  }

  // Check for duplicates in database
  const existingFarmer = await prisma.farmer.findUnique({
    where: { nin },
  });

  if (existingFarmer) {
    await prisma.processedRecord.create({
      data: {
        jobId,
        nin,
        rowNumber,
        status: 'duplicate',
        result: { farmerId: existingFarmer.id },
      },
    });
    return;
  }

  // Find or create cluster
  const cluster = await prisma.cluster.findFirst({
    where: { title: parsedFarmer.clusterName },
  });

  if (!cluster) {
    await prisma.processedRecord.create({
      data: {
        jobId,
        nin,
        rowNumber,
        status: 'no_cluster',
        result: { error: `Cluster not found: ${parsedFarmer.clusterName}` },
      },
    });
    return;
  }

  // Seed farmer and farm
  const farmer = await prisma.farmer.create({
    data: {
      nin: parsedFarmer.nin,
      firstName: parsedFarmer.firstName || validationResult.data?.firstName || 'Unknown',
      middleName: parsedFarmer.middleName || validationResult.data?.middleName,
      lastName: parsedFarmer.lastName || validationResult.data?.lastName || 'Unknown',
      dateOfBirth: parsedFarmer.estimatedDateOfBirth,
      gender: parsedFarmer.gender || validationResult.data?.gender,
      phone: parsedFarmer.phone,
      state: parsedFarmer.state,
      lga: parsedFarmer.lga,
      ward: parsedFarmer.ward,
      clusterId: cluster.id,
      status: 'Enrolled',
    },
  });

  // Create farm if farm data exists
  if (parsedFarmer.farm.farmSize > 0) {
    await prisma.farm.create({
      data: {
        farmerId: farmer.id,
        farmSize: parsedFarmer.farm.farmSize,
        primaryCrop: parsedFarmer.farm.primaryCrop,
        secondaryCrop: [],
        farmState: parsedFarmer.state,
        farmLocalGovernment: parsedFarmer.farm.lga,
        farmWard: parsedFarmer.farm.ward,
        farmLatitude: parsedFarmer.farm.latitude,
        farmLongitude: parsedFarmer.farm.longitude,
        farmElevation: parsedFarmer.farm.elevation,
        landforms: parsedFarmer.farm.landforms,
        cropVariety: parsedFarmer.farm.cropVariety,
      },
    });
  }

  // Update cluster stats
  await prisma.cluster.update({
    where: { id: cluster.id },
    data: {
      totalFarmers: { increment: 1 },
      totalFarms: { increment: parsedFarmer.farm.farmSize > 0 ? 1 : 0 },
      totalFarmSize: { increment: parsedFarmer.farm.farmSize },
    },
  });

  // Record success
  await prisma.processedRecord.create({
    data: {
      jobId,
      nin,
      rowNumber,
      status: 'seeded',
      result: { farmerId: farmer.id },
    },
  });

  console.log(`Row ${rowNumber}: ✓ Seeded ${nin} - ${parsedFarmer.firstName} ${parsedFarmer.lastName}`);
}

/**
 * Calculate job statistics
 */
async function calculateJobStats(jobId: string) {
  const records = await prisma.processedRecord.groupBy({
    by: ['status'],
    where: { jobId },
    _count: true,
  });

  const stats = {
    processedCount: 0,
    validatedCount: 0,
    failedCount: 0,
    seededCount: 0,
    duplicateCount: 0,
    noClusterCount: 0,
    errorCount: 0,
  };

  records.forEach(record => {
    stats.processedCount += record._count;
    
    switch (record.status) {
      case 'validated':
        stats.validatedCount += record._count;
        break;
      case 'failed':
        stats.failedCount += record._count;
        break;
      case 'seeded':
        stats.seededCount += record._count;
        stats.validatedCount += record._count;
        break;
      case 'duplicate':
        stats.duplicateCount += record._count;
        break;
      case 'no_cluster':
        stats.noClusterCount += record._count;
        break;
      case 'error':
        stats.errorCount += record._count;
        break;
    }
  });

  return stats;
}

/**
 * Get job status with detailed statistics
 */
export async function getJobStatus(jobId: string) {
  const job = await prisma.seederJob.findUnique({
    where: { id: jobId },
    include: {
      _count: {
        select: {
          processedRecords: true,
          validatedNINs: true,
        },
      },
    },
  });

  if (!job) {
    throw new Error('Job not found');
  }

  const stats = await calculateJobStats(jobId);

  return {
    job: {
      id: job.id,
      fileName: job.fileName,
      fileUrl: job.fileUrl,
      status: job.status,
      totalRows: job.totalRows,
      uniqueNINs: job.uniqueNINs,
      lastProcessedRow: job.lastProcessedRow,
      startedAt: job.startedAt,
      completedAt: job.completedAt,
      errorMessage: job.errorMessage,
      createdAt: job.createdAt,
    },
    stats,
    progress: {
      percentage: (job.lastProcessedRow / job.totalRows) * 100,
      current: job.lastProcessedRow,
      total: job.totalRows,
    },
  };
}
