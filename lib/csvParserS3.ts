// CSV Parser for S3 stored files
// Handles parsing and data transformation from cloud storage

import { Readable } from 'stream';
import { getFileFromS3, extractS3Key } from './s3Client';
import { CSVFarmerRow } from './csvParser';

/**
 * Parse CSV from S3 stream
 */
export async function parseCSVFromS3(s3UrlOrKey: string): Promise<CSVFarmerRow[]> {
  const key = extractS3Key(s3UrlOrKey);
  const stream = await getFileFromS3(key);
  
  return new Promise((resolve, reject) => {
    const rows: CSVFarmerRow[] = [];
    let buffer = '';
    let headersParsed = false;
    let headers: string[] = [];

    stream.on('data', (chunk: Buffer) => {
      buffer += chunk.toString();
      const lines = buffer.split('\n');
      
      // Keep the last incomplete line in buffer
      buffer = lines.pop() || '';

      for (const line of lines) {
        const trimmedLine = line.trim();
        if (!trimmedLine) continue;

        if (!headersParsed) {
          // Parse headers
          headers = parseCSVLine(trimmedLine);
          headersParsed = true;
          continue;
        }

        // Parse data row
        const values = parseCSVLine(trimmedLine);
        if (values.length === headers.length) {
          const row = parseRowData(headers, values);
          if (row) {
            rows.push(row);
          }
        }
      }
    });

    stream.on('end', () => {
      // Process any remaining buffer
      if (buffer.trim()) {
        const values = parseCSVLine(buffer.trim());
        if (values.length === headers.length) {
          const row = parseRowData(headers, values);
          if (row) {
            rows.push(row);
          }
        }
      }
      resolve(rows);
    });

    stream.on('error', (error) => {
      reject(error);
    });
  });
}

/**
 * Parse a CSV line handling quotes
 */
function parseCSVLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    
    if (char === '"') {
      inQuotes = !inQuotes;
    } else if (char === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += char;
    }
  }
  
  result.push(current.trim());
  return result;
}

/**
 * Parse row data into CSVFarmerRow
 */
function parseRowData(headers: string[], values: string[]): CSVFarmerRow | null {
  const rowObj: any = {};
  
  headers.forEach((header, index) => {
    rowObj[header] = values[index] || '';
  });

  try {
    // Map CSV columns to CSVFarmerRow structure
    const row: CSVFarmerRow = {
      name: rowObj['NAME'] || rowObj['name'] || '',
      gender: rowObj['GENDER'] || rowObj['gender'] || '',
      age: parseInt(rowObj['AGE'] || rowObj['age'] || '0'),
      phone: rowObj['PHONE'] || rowObj['phone'] || '',
      identityType: rowObj['IDENTITY TYPE'] || rowObj['identity_type'] || 'NIN',
      identityNumber: rowObj['IDENTITY NUMBER'] || rowObj['identity_number'] || '',
      farmSize: parseFloat(rowObj['FARM SIZE'] || rowObj['farm_size'] || '0'),
      farmLocation: rowObj['FARM LOCATION'] || rowObj['farm_location'] || '',
      farmCoordinates: rowObj['FARM COORDINATES'] || rowObj['farm_coordinates'] || '',
      farmWard: rowObj['FARM WARD'] || rowObj['farm_ward'] || '',
      lga: rowObj['LGA'] || rowObj['lga'] || '',
      cluster: rowObj['CLUSTER'] || rowObj['cluster'] || '',
      farmingClassType: rowObj['FARMING CLASS TYPE'] || rowObj['farming_class_type'] || '',
      cropType: rowObj['CROP TYPE'] || rowObj['crop_type'] || '',
      cropVariety: rowObj['CROP VARIETY'] || rowObj['crop_variety'] || '',
      sourceFile: 'S3 Upload',
    };

    // Validate required fields
    if (!row.identityNumber || !row.name) {
      return null;
    }

    return row;
  } catch (e) {
    console.error('Error parsing row:', e);
    return null;
  }
}

/**
 * Get unique NINs from CSV data
 */
export function getUniqueNINs(rows: CSVFarmerRow[]): string[] {
  const nins = new Set<string>();
  rows.forEach(row => {
    if (row.identityNumber) {
      nins.add(row.identityNumber);
    }
  });
  return Array.from(nins);
}
