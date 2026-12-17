/**
 * Shared Indian PIN code lookup helper.
 * Primary: https://api.postalpincode.in/pincode/{pin}
 * Fallback: https://aniket-thapa.github.io/india-pincode-api/pincodes/{pin}.json
 */

const STATE_ALIASES = {
  'nct of delhi': 'Delhi',
  'new delhi': 'Delhi',
  'orissa': 'Odisha',
  'pondicherry': 'Puducherry',
  'uttaranchal': 'Uttarakhand',
  'jammu & kashmir': 'Jammu and Kashmir',
  'andaman & nicobar islands': 'Andaman and Nicobar Islands',
  'andaman & nicobar': 'Andaman and Nicobar Islands',
  'dadra & nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman & diu': 'Dadra and Nagar Haveli and Daman and Diu',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
};

function toTitleCase(value) {
  return String(value || '')
    .trim()
    .toLowerCase()
    .replace(/\b([a-z])/g, (m) => m.toUpperCase());
}

export function normalizeIndianState(rawState, validStates = []) {
  const cleaned = String(rawState || '').trim().replace(/\s+/g, ' ');
  if (!cleaned) return '';

  const lower = cleaned.toLowerCase();
  const aliased = STATE_ALIASES[lower];
  if (aliased) {
    const aliasMatch = validStates.find((s) => s.toLowerCase() === aliased.toLowerCase());
    return aliasMatch || aliased;
  }

  const normalizedAmp = lower.replace(/&/g, 'and').replace(/\s+/g, ' ');
  const exactMatch = validStates.find((s) => {
    const sl = s.toLowerCase();
    return sl === lower || sl === normalizedAmp;
  });

  return exactMatch || toTitleCase(cleaned);
}

async function fetchJsonWithTimeout(url, timeoutMs = 6000) {
  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timerId = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
    if (!res.ok) {
      const err = new Error(`HTTP ${res.status}`);
      err.status = res.status;
      throw err;
    }
    return await res.json();
  } finally {
    if (timerId) clearTimeout(timerId);
  }
}

/**
 * Looks up Indian PIN code location details using India Post API first,
 * automatically falling back to the GitHub-hosted India Pincode JSON API if
 * India Post fails, times out, or returns an invalid/empty response.
 */
export async function lookupIndianPincode(pin, validStates = []) {
  const cleanPin = String(pin || '').replace(/\D/g, '').trim();
  if (cleanPin.length !== 6) {
    return { found: false, invalid: true };
  }

  let primaryNotFound = false;

  // 1. Primary: Official India Post API
  try {
    const data = await fetchJsonWithTimeout(`https://api.postalpincode.in/pincode/${cleanPin}`, 6000);
    if (Array.isArray(data) && data[0]?.Status === 'Success' && Array.isArray(data[0]?.PostOffice) && data[0].PostOffice.length > 0) {
      const po = data[0].PostOffice[0];
      const state = normalizeIndianState(po.State, validStates);
      const district = toTitleCase(po.District || po.Block || po.Name);
      if (state || district) {
        return { found: true, state, district, source: 'india-post' };
      }
    } else if (Array.isArray(data) && data[0]?.Status === 'Error') {
      primaryNotFound = true;
    }
  } catch (primaryErr) {
    console.warn('India Post API unavailable, switching to fallback PIN API:', primaryErr?.message || primaryErr);
  }

  // 2. Fallback: GitHub India Pincode JSON API
  try {
    const fallbackData = await fetchJsonWithTimeout(
      `https://aniket-thapa.github.io/india-pincode-api/pincodes/${cleanPin}.json`,
      8000
    );

    const firstOffice = Array.isArray(fallbackData?.offices) && fallbackData.offices.length > 0
      ? fallbackData.offices[0]
      : null;

    const rawState = fallbackData?.state || firstOffice?.stateName || '';
    const rawDistrict = fallbackData?.district || firstOffice?.districtName || firstOffice?.officeName || '';

    const state = normalizeIndianState(rawState, validStates);
    const district = toTitleCase(rawDistrict);

    if (state || district) {
      return { found: true, state, district, source: 'fallback-github' };
    }
    return { found: false, notFound: true };
  } catch (fallbackErr) {
    console.warn('Fallback Pincode API error:', fallbackErr?.message || fallbackErr);
    if (fallbackErr?.status === 404 || primaryNotFound) {
      return { found: false, notFound: true };
    }
    return { found: false, error: true };
  }
}

