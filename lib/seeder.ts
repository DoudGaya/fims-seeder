// Seeder Service
// Main logic for seeding farmers to the database

import prisma from './prisma';
import { validateNIN, NINValidationResult } from './ninValidator';
import { CSVFarmerRow, transformCSVRow, ParsedFarmer } from './csvParser';
import fs from 'fs';
import path from 'path';

export interface SeederStats {
  totalProcessed: number;
  validated: number;
  validationFailed: number;
  seeded: number;
  skippedDuplicate: number;
  skippedNoCluster: number;
  errors: number;
  startTime: Date;
  endTime?: Date;
  currentBatch: number;
  totalBatches: number;
}

export interface SeederConfig {
  batchSize: number;
  checkpointFile: string;
  validatedCacheFile: string;
  failedNINsFile: string;
  logFile: string;
}

const DEFAULT_CONFIG: SeederConfig = {
  batchSize: parseInt(process.env.BATCH_SIZE || '50'),
  checkpointFile: './data/checkpoint.json',
  validatedCacheFile: './data/validated_nins.json',
  failedNINsFile: './data/failed_nins.json',
  logFile: './data/seeder.log',
};

// Logger
function log(message: string, config: SeederConfig = DEFAULT_CONFIG) {
  const timestamp = new Date().toISOString();
  const logMessage = `[${timestamp}] ${message}`;
  console.log(logMessage);
  
  try {
    fs.appendFileSync(config.logFile, logMessage + '\n');
  } catch (e) {
    // Ignore file write errors
  }
}

// Load checkpoint
function loadCheckpoint(config: SeederConfig): { lastProcessedIndex: number; stats: SeederStats } | null {
  try {
    if (fs.existsSync(config.checkpointFile)) {
      const data = fs.readFileSync(config.checkpointFile, 'utf-8');
      return JSON.parse(data);
    }
  } catch (e) {
    console.error('Error loading checkpoint:', e);
  }
  return null;
}

// Save checkpoint
function saveCheckpoint(index: number, stats: SeederStats, config: SeederConfig) {
  try {
    const dir = path.dirname(config.checkpointFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(config.checkpointFile, JSON.stringify({ lastProcessedIndex: index, stats }, null, 2));
  } catch (e) {
    console.error('Error saving checkpoint:', e);
  }
}

// Load validated NINs cache
function loadValidatedCache(config: SeederConfig): Map<string, NINValidationResult> {
  try {
    if (fs.existsSync(config.validatedCacheFile)) {
      const data = fs.readFileSync(config.validatedCacheFile, 'utf-8');
      const arr = JSON.parse(data);
      return new Map(arr.map((item: NINValidationResult) => [item.nin, item]));
    }
  } catch (e) {
    console.error('Error loading validated cache:', e);
  }
  return new Map();
}

// Save validated NINs cache
function saveValidatedCache(cache: Map<string, NINValidationResult>, config: SeederConfig) {
  try {
    const dir = path.dirname(config.validatedCacheFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    const arr = Array.from(cache.values());
    fs.writeFileSync(config.validatedCacheFile, JSON.stringify(arr, null, 2));
  } catch (e) {
    console.error('Error saving validated cache:', e);
  }
}

// Save failed NINs
function saveFailedNINs(failures: NINValidationResult[], config: SeederConfig) {
  try {
    const dir = path.dirname(config.failedNINsFile);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(config.failedNINsFile, JSON.stringify(failures, null, 2));
  } catch (e) {
    console.error('Error saving failed NINs:', e);
  }
}

// Get or create cluster by name
async function getOrCreateCluster(clusterName: string, subClusterName?: string): Promise<string | null> {
  try {
    // Try to find existing cluster (case-insensitive)
    const existing = await prisma.cluster.findFirst({
      where: {
        title: {
          mode: 'insensitive',
          equals: clusterName,
        },
      },
      select: { id: true },
    });
    
    if (existing) {
      // Update subCluster if provided and different
      if (subClusterName) {
        await prisma.cluster.update({
          where: { id: existing.id },
          data: { subCluster: subClusterName }
        });
      }
      return existing.id;
    }
    
    // Create new cluster with minimal required data
    const newCluster = await prisma.cluster.create({
      data: {
        title: clusterName, // Use provided casing
        subCluster: subClusterName,
        description: `Auto-created cluster from CSV import`,
        clusterLeadFirstName: 'TBD',
        clusterLeadLastName: 'TBD',
        clusterLeadEmail: `${clusterName.toLowerCase().replace(/\s+/g, '_')}@placeholder.com`,
        clusterLeadPhone: '00000000000',
        isActive: true,
      },
      select: { id: true },
    });
    
    log(`Created new cluster: ${clusterName} (${newCluster.id})`);
    return newCluster.id;
  } catch (error: any) {
    // If cluster creation fails due to duplicate, try to find it again
    if (error.code === 'P2002') {
      const existing = await prisma.cluster.findFirst({
        where: {
          title: {
            mode: 'insensitive',
            equals: clusterName,
          },
        },
        select: { id: true },
      });
      if (existing) {
        if (subClusterName) {
          await prisma.cluster.update({
            where: { id: existing.id },
            data: { subCluster: subClusterName }
          });
        }
        return existing.id;
      }
    }
    console.error(`Error getting/creating cluster ${clusterName}:`, error);
    return null;
  }
}

// Check if farmer already exists
async function farmerExists(nin: string, phone: string): Promise<{ exists: boolean; reason?: string }> {
  const existing = await prisma.farmer.findFirst({
    where: {
      OR: [
        { nin },
        { phone },
      ],
    },
    select: { id: true, nin: true, phone: true },
  });
  
  if (existing) {
    if (existing.nin === nin) {
      return { exists: true, reason: 'NIN already exists' };
    }
    if (existing.phone === phone) {
      return { exists: true, reason: 'Phone already exists' };
    }
  }
  
  return { exists: false };
}

// Create a farmer with their farm
async function createFarmerWithFarm(
  csvRow: CSVFarmerRow,
  nimcData: NINValidationResult,
  clusterId: string
): Promise<{ success: boolean; farmerId?: string; error?: string }> {
  const parsed = transformCSVRow(csvRow);
  
  try {
    // Use NIMC data for personal info, CSV data for location/farm
    const farmer = await prisma.farmer.create({
      data: {
        nin: nimcData.nin,
        firstName: nimcData.data?.firstName || parsed.firstName,
        middleName: nimcData.data?.middleName || parsed.middleName,
        lastName: nimcData.data?.lastName || parsed.lastName,
        dateOfBirth: nimcData.data?.dateOfBirth ? new Date(nimcData.data.dateOfBirth) : parsed.estimatedDateOfBirth,
        gender: nimcData.data?.gender || parsed.gender,
        photoUrl: nimcData.data?.photoUrl,
        
        // Location from CSV (not NIMC - to avoid *** values)
        state: parsed.state,
        lga: parsed.lga,
        ward: parsed.ward,
        
        // Contact info from CSV
        phone: parsed.phone,
        
        // Employment
        maritalStatus: nimcData.data?.maritalStatus,
        employmentStatus: nimcData.data?.employmentStatus || 'Farmer',
        
        // Coordinates from farm
        latitude: parsed.farm.latitude,
        longitude: parsed.farm.longitude,
        
        // Cluster
        clusterId,
        
        // Status
        status: 'Enrolled',
        registrationDate: new Date(),
      },
    });
    
    // Create associated farm
    await prisma.farm.create({
      data: {
        farmerId: farmer.id,
        farmSize: parsed.farm.farmSize,
        primaryCrop: parsed.farm.primaryCrop,
        cropVariety: parsed.farm.cropVariety,
        landforms: parsed.farm.landforms,
        farmLatitude: parsed.farm.latitude,
        farmLongitude: parsed.farm.longitude,
        farmElevation: parsed.farm.elevation,
        farmWard: parsed.farm.ward,
        farmLocalGovernment: parsed.farm.lga,
        farmState: parsed.state,
        farmOwnership: 'Owner', // Default
      },
    });
    
    // Update cluster stats
    await prisma.cluster.update({
      where: { id: clusterId },
      data: {
        totalFarmers: { increment: 1 },
        totalFarms: { increment: 1 },
        totalFarmSize: { increment: parsed.farm.farmSize || 0 },
      },
    });
    
    return { success: true, farmerId: farmer.id };
  } catch (error: any) {
    // Handle unique constraint violations
    if (error.code === 'P2002') {
      const field = error.meta?.target?.[0] || 'unknown';
      return { success: false, error: `Duplicate ${field}` };
    }
    
    return { success: false, error: error.message };
  }
}

// Main seeding function
export async function seedFarmers(
  csvRows: CSVFarmerRow[],
  options: {
    startFromCheckpoint?: boolean;
    onProgress?: (stats: SeederStats) => void;
  } = {}
): Promise<SeederStats> {
  const config = DEFAULT_CONFIG;
  
  // Ensure data directory exists
  const dataDir = './data';
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }
  
  // Initialize stats
  let stats: SeederStats = {
    totalProcessed: 0,
    validated: 0,
    validationFailed: 0,
    seeded: 0,
    skippedDuplicate: 0,
    skippedNoCluster: 0,
    errors: 0,
    startTime: new Date(),
    currentBatch: 0,
    totalBatches: Math.ceil(csvRows.length / config.batchSize),
  };
  
  let startIndex = 0;
  
  // Load checkpoint if resuming
  if (options.startFromCheckpoint) {
    const checkpoint = loadCheckpoint(config);
    if (checkpoint) {
      startIndex = checkpoint.lastProcessedIndex + 1;
      stats = { ...checkpoint.stats, startTime: new Date() };
      log(`Resuming from checkpoint at index ${startIndex}`);
    }
  }
  
  // Load validated NINs cache
  const validatedCache = loadValidatedCache(config);
  const failedNINs: NINValidationResult[] = [];
  
  // Cluster cache
  const clusterCache = new Map<string, string | null>();
  
  log(`Starting seeder with ${csvRows.length} rows, batch size ${config.batchSize}`);
  log(`Starting from index ${startIndex}`);
  
  // Process in batches
  for (let i = startIndex; i < csvRows.length; i++) {
    const row = csvRows[i];
    const nin = row.identityNumber.trim();
    
    stats.totalProcessed++;
    stats.currentBatch = Math.floor(i / config.batchSize) + 1;
    
    // Log progress every 100 records
    if (stats.totalProcessed % 100 === 0) {
      log(`Progress: ${stats.totalProcessed}/${csvRows.length} (${((stats.totalProcessed / csvRows.length) * 100).toFixed(1)}%)`);
      log(`  Validated: ${stats.validated}, Seeded: ${stats.seeded}, Duplicates: ${stats.skippedDuplicate}, Errors: ${stats.errors}`);
    }
    
    try {
      // Check if NIN is valid format
      if (!nin || !/^\d{11}$/.test(nin)) {
        stats.validationFailed++;
        failedNINs.push({ success: false, nin, error: 'Invalid NIN format' });
        continue;
      }
      
      // Check if already processed in database
      const phone = row.phone.replace(/\D/g, '');
      const normalizedPhone = phone.length === 10 ? '0' + phone : phone;
      
      const existCheck = await farmerExists(nin, normalizedPhone);
      if (existCheck.exists) {
        stats.skippedDuplicate++;
        log(`Skipped ${nin}: ${existCheck.reason}`);
        continue;
      }
      
      // Validate NIN (use cache if available)
      let nimcResult: NINValidationResult;
      
      if (validatedCache.has(nin)) {
        nimcResult = validatedCache.get(nin)!;
      } else {
        nimcResult = await validateNIN(nin);
        
        if (nimcResult.success) {
          validatedCache.set(nin, nimcResult);
          stats.validated++;
        } else {
          stats.validationFailed++;
          failedNINs.push(nimcResult);
          log(`NIN validation failed for ${nin}: ${nimcResult.error}`);
          continue;
        }
      }
      
      // Get or create cluster
      // Use "JIGAWA STATE" as the main cluster, and the CSV cluster as subCluster
      const mainClusterName = "JIGAWA STATE";
      const subClusterName = row.cluster.trim();
      let clusterId: string | null;
      
      // We always call getOrCreateCluster to ensure subCluster is updated
      clusterId = await getOrCreateCluster(mainClusterName, subClusterName);
      
      if (!clusterId) {
        stats.skippedNoCluster++;
        log(`Skipped ${nin}: Could not get/create cluster ${mainClusterName} / ${subClusterName}`);
        continue;
      }
      
      // Create farmer with farm
      const createResult = await createFarmerWithFarm(row, nimcResult, clusterId);
      
      if (createResult.success) {
        stats.seeded++;
      } else {
        if (createResult.error?.includes('Duplicate')) {
          stats.skippedDuplicate++;
        } else {
          stats.errors++;
        }
        log(`Failed to create farmer ${nin}: ${createResult.error}`);
      }
      
      // Save checkpoint every batch
      if (stats.totalProcessed % config.batchSize === 0) {
        saveCheckpoint(i, stats, config);
        saveValidatedCache(validatedCache, config);
        saveFailedNINs(failedNINs, config);
      }
      
      // Call progress callback
      if (options.onProgress) {
        options.onProgress(stats);
      }
      
    } catch (error: any) {
      stats.errors++;
      log(`Error processing row ${i} (NIN: ${nin}): ${error.message}`);
    }
  }
  
  // Final save
  stats.endTime = new Date();
  saveCheckpoint(csvRows.length - 1, stats, config);
  saveValidatedCache(validatedCache, config);
  saveFailedNINs(failedNINs, config);
  
  // Log final stats
  const duration = stats.endTime.getTime() - stats.startTime.getTime();
  log(`\n=== Seeding Complete ===`);
  log(`Total Processed: ${stats.totalProcessed}`);
  log(`Validated: ${stats.validated}`);
  log(`Validation Failed: ${stats.validationFailed}`);
  log(`Seeded: ${stats.seeded}`);
  log(`Skipped (Duplicate): ${stats.skippedDuplicate}`);
  log(`Skipped (No Cluster): ${stats.skippedNoCluster}`);
  log(`Errors: ${stats.errors}`);
  log(`Duration: ${(duration / 1000 / 60).toFixed(2)} minutes`);
  
  return stats;
}

// Get current stats without running
export async function getSeederStatus(): Promise<SeederStats | null> {
  const checkpoint = loadCheckpoint(DEFAULT_CONFIG);
  return checkpoint?.stats || null;
}

// Clear checkpoint to start fresh
export function clearCheckpoint(): void {
  const config = DEFAULT_CONFIG;
  
  if (fs.existsSync(config.checkpointFile)) {
    fs.unlinkSync(config.checkpointFile);
  }
  if (fs.existsSync(config.validatedCacheFile)) {
    fs.unlinkSync(config.validatedCacheFile);
  }
  if (fs.existsSync(config.failedNINsFile)) {
    fs.unlinkSync(config.failedNINsFile);
  }
  if (fs.existsSync(config.logFile)) {
    fs.unlinkSync(config.logFile);
  }
  
  console.log('Checkpoint cleared');
}
