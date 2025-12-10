// NIN Validation Service
// Validates NIN numbers against the NIMC API

const NIN_API_BASE_URL = process.env.NIN_API_BASE_URL || 'https://e-nvs.digitalpulseapi.net';
const NIN_API_KEY = process.env.NIN_API_KEY || '';

export interface NINValidationResult {
  success: boolean;
  nin: string;
  data?: {
    firstName?: string;
    middleName?: string;
    lastName?: string;
    dateOfBirth?: string;
    gender?: string;
    photoUrl?: string;
    state?: string;
    lga?: string;
    maritalStatus?: string;
    employmentStatus?: string;
  };
  error?: string;
  status?: number;
}

// Rate limiter helper
let lastRequestTime = 0;
const MIN_REQUEST_INTERVAL = parseInt(process.env.RATE_LIMIT_DELAY_MS || '1000');

async function waitForRateLimit(): Promise<void> {
  const now = Date.now();
  const timeSinceLastRequest = now - lastRequestTime;
  
  if (timeSinceLastRequest < MIN_REQUEST_INTERVAL) {
    await new Promise(resolve => setTimeout(resolve, MIN_REQUEST_INTERVAL - timeSinceLastRequest));
  }
  
  lastRequestTime = Date.now();
}

export async function validateNIN(nin: string, retries = 3): Promise<NINValidationResult> {
  // Basic format validation
  const cleanNIN = nin.trim();
  
  if (!cleanNIN) {
    return { success: false, nin, error: 'NIN is required', status: 400 };
  }
  
  if (!/^\d{11}$/.test(cleanNIN)) {
    return { success: false, nin, error: 'Invalid NIN format - must be 11 digits', status: 400 };
  }
  
  // Wait for rate limit
  await waitForRateLimit();
  
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const url = `${NIN_API_BASE_URL}/api/lookup/nin?op=level-4&nin=${cleanNIN}`;
      
      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'Content-Type': 'application/json',
          'api-key': NIN_API_KEY,
        },
      });
      
      const data = await response.json();
      
      // Log for debugging
      if (process.env.DEBUG_NIN_API === 'true') {
        console.log(`[NIN API Response] HTTP: ${response.status}, API Status: ${data.status}, Data:`, JSON.stringify(data).substring(0, 300));
      }
      
      // Check HTTP response status
      if (!response.ok) {
        // Check for specific error codes
        if (data.status === 718 || data.message?.includes('nin must be length = 11')) {
          return { success: false, nin, error: 'Invalid NIN length', status: 718 };
        }
        
        if (data.message === 'norecord' || data.status === 503) {
          return { success: false, nin, error: 'NIN not found in NIMC database', status: 404 };
        }
        
        throw new Error(data.message || 'API request failed');
      }
      
      // Check API response status - success is when status === 200 and data exists
      if (data.status !== 200 || !data.data) {
        const errorMsg = data.message || 'NIN not found or invalid';
        console.log(`[${new Date().toISOString()}] NIN validation failed for ${cleanNIN}: ${errorMsg}`);
        return { success: false, nin, error: errorMsg, status: data.status || 404 };
      }
      
      // Extract the data from the response
      const nimcData = data.data || data;
      
      // Debug logging
      if (process.env.DEBUG_NIN_API === 'true') {
        console.log(`[NIN API Data Extracted]:`, JSON.stringify(nimcData).substring(0, 300));
      }
      
      // Check if we have valid data - NIMC API uses lowercase field names
      if (!nimcData || (!nimcData.firstname && !nimcData.firstName && !nimcData.first_name)) {
        // Log the actual response for debugging
        console.log(`[NIN Validation Debug] No name data for ${cleanNIN}, response:`, JSON.stringify(data).substring(0, 300));
        return { success: false, nin, error: 'Invalid response from NIMC', status: 500 };
      }
      
      // Normalize the response data - handle all possible field name formats
      return {
        success: true,
        nin: cleanNIN,
        data: {
          firstName: cleanNimcValue(nimcData.firstname || nimcData.firstName || nimcData.first_name),
          middleName: cleanNimcValue(nimcData.middlename || nimcData.middleName || nimcData.middle_name),
          lastName: cleanNimcValue(nimcData.lastname || nimcData.lastName || nimcData.last_name || nimcData.surname),
          dateOfBirth: nimcData.birthdate || nimcData.dateOfBirth || nimcData.dob,
          gender: (nimcData.gender || '').toLowerCase(),
          photoUrl: nimcData.photo || nimcData.photoUrl || nimcData.picture,
          state: cleanNimcValue(nimcData.state || nimcData.residence_state),
          lga: cleanNimcValue(nimcData.lga || nimcData.residence_lga),
          maritalStatus: nimcData.maritalstatus || nimcData.maritalStatus || nimcData.marital_status,
          employmentStatus: nimcData.employmentStatus || nimcData.employment_status || 'Farmer',
        },
        status: 200,
      };
    } catch (error: any) {
      console.error(`NIN validation attempt ${attempt}/${retries} failed for ${cleanNIN}:`, error.message);
      
      if (attempt < retries) {
        // Exponential backoff
        await new Promise(resolve => setTimeout(resolve, Math.pow(2, attempt) * 1000));
        continue;
      }
      
      return {
        success: false,
        nin: cleanNIN,
        error: error.message || 'Failed to validate NIN',
        status: 500,
      };
    }
  }
  
  return { success: false, nin, error: 'Max retries exceeded', status: 500 };
}

// Helper function to clean NIMC values (remove *** and invalid data)
function cleanNimcValue(value: string | undefined | null): string | undefined {
  if (!value) return undefined;
  const cleaned = String(value).trim();
  if (!cleaned || cleaned === '***' || cleaned === '****' || /^[*\s]+$/.test(cleaned)) {
    return undefined;
  }
  return cleaned;
}

// Batch validation with progress callback
export async function validateNINBatch(
  nins: string[],
  onProgress?: (completed: number, total: number, result: NINValidationResult) => void
): Promise<{
  valid: NINValidationResult[];
  invalid: NINValidationResult[];
}> {
  const valid: NINValidationResult[] = [];
  const invalid: NINValidationResult[] = [];
  
  for (let i = 0; i < nins.length; i++) {
    const result = await validateNIN(nins[i]);
    
    if (result.success) {
      valid.push(result);
    } else {
      invalid.push(result);
    }
    
    if (onProgress) {
      onProgress(i + 1, nins.length, result);
    }
  }
  
  return { valid, invalid };
}
