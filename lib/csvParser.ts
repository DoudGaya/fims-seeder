// CSV Parser for farmers NIN.csv
// Handles parsing and data transformation

import fs from 'fs';
import path from 'path';

export interface CSVFarmerRow {
  name: string;
  gender: string;
  age: number;
  phone: string;
  identityType: string;
  identityNumber: string; // NIN
  farmSize: number;
  farmLocation: string;
  farmCoordinates: string;
  farmWard: string;
  lga: string;
  cluster: string;
  farmingClassType: string;
  cropType: string;
  cropVariety: string;
  sourceFile: string;
}

export interface ParsedFarmer {
  // From CSV
  nin: string;
  firstName: string;
  lastName: string;
  middleName?: string;
  gender: string;
  estimatedDateOfBirth?: Date;
  phone: string;
  state: string; // Derived from cluster/LGA
  lga: string;
  ward: string;
  clusterName: string;
  
  // Farm data
  farm: {
    farmSize: number;
    farmLocation: string;
    latitude?: number;
    longitude?: number;
    elevation?: number;
    accuracy?: number;
    ward: string;
    lga: string;
    landforms: string;
    primaryCrop: string;
    cropVariety: string;
  };
}

// Parse name into first, middle, last
function parseName(fullName: string): { firstName: string; middleName?: string; lastName: string } {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);
  
  if (parts.length === 0) {
    return { firstName: 'Unknown', lastName: 'Unknown' };
  }
  
  if (parts.length === 1) {
    return { firstName: parts[0], lastName: parts[0] };
  }
  
  if (parts.length === 2) {
    return { firstName: parts[0], lastName: parts[1] };
  }
  
  // 3 or more parts: first, middle(s), last
  return {
    firstName: parts[0],
    middleName: parts.slice(1, -1).join(' '),
    lastName: parts[parts.length - 1],
  };
}

// Normalize phone number (add 0 prefix if needed)
function normalizePhone(phone: string): string {
  const cleaned = phone.replace(/\D/g, '');
  
  if (cleaned.length === 10) {
    return '0' + cleaned;
  }
  
  if (cleaned.length === 11 && cleaned.startsWith('0')) {
    return cleaned;
  }
  
  if (cleaned.length === 13 && cleaned.startsWith('234')) {
    return '0' + cleaned.substring(3);
  }
  
  return cleaned;
}

// Parse coordinates string: "lat long elevation accuracy"
function parseCoordinates(coordString: string): {
  latitude?: number;
  longitude?: number;
  elevation?: number;
  accuracy?: number;
} {
  if (!coordString) return {};
  
  const parts = coordString.trim().split(/\s+/);
  
  return {
    latitude: parts[0] ? parseFloat(parts[0]) : undefined,
    longitude: parts[1] ? parseFloat(parts[1]) : undefined,
    elevation: parts[2] ? parseFloat(parts[2]) : undefined,
    accuracy: parts[3] ? parseFloat(parts[3]) : undefined,
  };
}

// Convert age to estimated date of birth
function ageToDateOfBirth(age: number): Date | undefined {
  if (!age || isNaN(age) || age < 0 || age > 150) return undefined;
  
  const today = new Date();
  const birthYear = today.getFullYear() - age;
  
  // Assume birthday is January 1st for estimation
  return new Date(birthYear, 0, 1);
}

// Normalize gender
function normalizeGender(gender: string): string {
  const g = (gender || '').toLowerCase().trim();
  if (g === 'male' || g === 'm') return 'Male';
  if (g === 'female' || g === 'f') return 'Female';
  return 'Unknown';
}

// Capitalize first letter of each word
function capitalize(str: string): string {
  if (!str) return '';
  return str.toLowerCase().replace(/\b\w/g, l => l.toUpperCase());
}

// Derive state from LGA (mapping based on Nigerian states)
function deriveStateFromLGA(lga: string): string {
  const lgaLower = lga.toLowerCase();
  
  // Jigawa State LGAs
  const jigawaLGAs = [
    'auyo', 'babura', 'birnin kudu', 'birniwa', 'buji', 'dutse', 'gagarawa',
    'garki', 'gumel', 'guri', 'gwaram', 'gwiwa', 'hadejia', 'jahun', 'kafin hausa',
    'kaugama', 'kazaure', 'kiri kasamma', 'kiyawa', 'maigatari', 'malam madori',
    'miga', 'ringim', 'roni', 'sule tankarkar', 'taura', 'yankwashi'
  ];
  
  if (jigawaLGAs.some(l => lgaLower.includes(l))) {
    return 'Jigawa';
  }
  
  // Default - will be updated based on actual data patterns
  return 'Jigawa'; // Since the sample data appears to be from Jigawa
}

// Parse CSV content
export function parseCSV(content: string): CSVFarmerRow[] {
  const lines = content.split('\n').filter(line => line.trim());
  
  if (lines.length < 2) {
    throw new Error('CSV file is empty or has no data rows');
  }
  
  // Parse header
  const headerLine = lines[0];
  const headers = headerLine.split(',').map(h => h.trim().toLowerCase());
  
  // Map column indices
  const columnMap: Record<string, number> = {};
  headers.forEach((header, index) => {
    columnMap[header] = index;
  });
  
  const rows: CSVFarmerRow[] = [];
  
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;
    
    // Parse CSV line (handling commas within quoted fields)
    const values = parseCSVLine(line);
    
    try {
      const row: CSVFarmerRow = {
        name: values[columnMap['name']] || '',
        gender: values[columnMap['gender']] || '',
        age: parseInt(values[columnMap['age']] || '0', 10),
        phone: values[columnMap['phone']] || '',
        identityType: values[columnMap['identity type']] || '',
        identityNumber: values[columnMap['identity number']] || '',
        farmSize: parseFloat(values[columnMap['farm size']] || '0'),
        farmLocation: values[columnMap['farm location']] || '',
        farmCoordinates: values[columnMap['farm coordinates']] || '',
        farmWard: values[columnMap['farm ward']] || '',
        lga: values[columnMap['lga']] || '',
        cluster: values[columnMap['cluster']] || '',
        farmingClassType: values[columnMap['farming class type']] || '',
        cropType: values[columnMap['crop type']] || '',
        cropVariety: values[columnMap['crop variety']] || '',
        sourceFile: values[columnMap['source_file']] || '',
      };
      
      // Only include rows with valid NIN
      if (row.identityNumber && row.identityNumber.length === 11) {
        rows.push(row);
      }
    } catch (error) {
      console.error(`Error parsing row ${i}:`, error);
    }
  }
  
  return rows;
}

// Parse a single CSV line handling quoted fields
function parseCSVLine(line: string): string[] {
  const values: string[] = [];
  let current = '';
  let inQuotes = false;
  
  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      values.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  values.push(current.trim());
  return values;
}

// Convert CSV row to parsed farmer format
export function transformCSVRow(row: CSVFarmerRow): ParsedFarmer {
  const nameParts = parseName(row.name);
  const coordinates = parseCoordinates(row.farmCoordinates);
  
  return {
    nin: row.identityNumber.trim(),
    firstName: capitalize(nameParts.firstName),
    lastName: capitalize(nameParts.lastName),
    middleName: nameParts.middleName ? capitalize(nameParts.middleName) : undefined,
    gender: normalizeGender(row.gender),
    estimatedDateOfBirth: ageToDateOfBirth(row.age),
    phone: normalizePhone(row.phone),
    state: deriveStateFromLGA(row.lga),
    lga: capitalize(row.lga),
    ward: capitalize(row.farmWard),
    clusterName: (row.cluster || 'JIGAWA STATE').toLowerCase(),
    
    farm: {
      farmSize: row.farmSize || 0,
      farmLocation: row.farmLocation,
      latitude: coordinates.latitude,
      longitude: coordinates.longitude,
      elevation: coordinates.elevation,
      accuracy: coordinates.accuracy,
      ward: capitalize(row.farmWard),
      lga: capitalize(row.lga),
      landforms: row.farmingClassType || 'lowland',
      primaryCrop: capitalize(row.cropType),
      cropVariety: row.cropVariety,
    },
  };
}

// Load and parse CSV file
export async function loadCSVFile(filePath: string): Promise<CSVFarmerRow[]> {
  const absolutePath = path.resolve(filePath);
  
  if (!fs.existsSync(absolutePath)) {
    throw new Error(`CSV file not found: ${absolutePath}`);
  }
  
  const content = fs.readFileSync(absolutePath, 'utf-8');
  return parseCSV(content);
}

// Get unique NINs from CSV rows
export function getUniqueNINs(rows: CSVFarmerRow[]): string[] {
  const ninSet = new Set<string>();
  
  for (const row of rows) {
    const nin = row.identityNumber.trim();
    if (nin && nin.length === 11 && /^\d+$/.test(nin)) {
      ninSet.add(nin);
    }
  }
  
  return Array.from(ninSet);
}

// Group CSV rows by NIN (for handling potential duplicates)
export function groupByNIN(rows: CSVFarmerRow[]): Map<string, CSVFarmerRow[]> {
  const groups = new Map<string, CSVFarmerRow[]>();
  
  for (const row of rows) {
    const nin = row.identityNumber.trim();
    if (!nin) continue;
    
    if (!groups.has(nin)) {
      groups.set(nin, []);
    }
    groups.get(nin)!.push(row);
  }
  
  return groups;
}
