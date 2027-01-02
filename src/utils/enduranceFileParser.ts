/**
 * Parser client-side leggero (zero dipendenze) per file GPX e TCX
 * esportati da Garmin Connect, Apple Watch, Polar, Suunto, Strava, Coros, ecc.
 */

export interface ParsedEnduranceActivity {
  name: string;
  sport_type: string;
  start_date: string;
  distance_m: number;
  moving_time_s: number;
  elevation_gain_m: number;
  average_hr: number | null;
  max_hr: number | null;
  calories: number | null;
  sourceFormat: 'gpx' | 'tcx';
}

const EARTH_RADIUS_M = 6371000;

function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

function haversineDistanceM(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return EARTH_RADIUS_M * c;
}

function normalizeSportType(raw: string): string {
  const s = raw.toLowerCase();
  if (s.includes('trail')) return 'TrailRun';
  if (s.includes('run') || s.includes('corsa')) return 'Run';
  if (s.includes('bik') || s.includes('cycl') || s.includes('ride') || s.includes('bici')) return 'Ride';
  if (s.includes('row') || s.includes('vog')) return 'Rowing';
  if (s.includes('swim') || s.includes('nuot')) return 'Swim';
  if (s.includes('walk') || s.includes('cammin')) return 'Walk';
  if (s.includes('hik') || s.includes('trek')) return 'Hike';
  if (s.includes('other') || s.includes('hiit') || s.includes('workout') || s.includes('fitness')) return 'Workout';
  return 'Run';
}

function cleanFileTitle(fileName: string): string {
  return fileName
    .replace(/\.(gpx|tcx)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function parseGpx(xmlText: string, fileName: string): ParsedEnduranceActivity {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Il file GPX non è valido o è danneggiato.');
  }

  const trkName = doc.querySelector('trk > name')?.textContent?.trim();
  const trkType = doc.querySelector('trk > type')?.textContent?.trim() || '';
  const points = Array.from(doc.getElementsByTagName('trkpt'));

  if (points.length === 0) {
    throw new Error('Nessun punto GPS (<trkpt>) trovato nel file GPX.');
  }

  let distanceM = 0;
  let elevationGainM = 0;
  let prevLat: number | null = null;
  let prevLon: number | null = null;
  let prevEle: number | null = null;
  let firstTimeMs: number | null = null;
  let lastTimeMs: number | null = null;
  let hrSum = 0;
  let hrCount = 0;
  let maxHr: number | null = null;

  for (const pt of points) {
    const latAttr = pt.getAttribute('lat');
    const lonAttr = pt.getAttribute('lon');
    const lat = latAttr ? Number(latAttr) : NaN;
    const lon = lonAttr ? Number(lonAttr) : NaN;

    if (Number.isFinite(lat) && Number.isFinite(lon)) {
      if (prevLat !== null && prevLon !== null) {
        const seg = haversineDistanceM(prevLat, prevLon, lat, lon);
        if (seg < 500) {
          distanceM += seg;
        }
      }
      prevLat = lat;
      prevLon = lon;
    }

    const eleText = pt.getElementsByTagName('ele')[0]?.textContent;
    if (eleText) {
      const ele = Number(eleText);
      if (Number.isFinite(ele)) {
        if (prevEle !== null && ele > prevEle + 0.5) {
          elevationGainM += ele - prevEle;
        }
        prevEle = ele;
      }
    }

    const timeText = pt.getElementsByTagName('time')[0]?.textContent;
    if (timeText) {
      const ts = new Date(timeText).getTime();
      if (Number.isFinite(ts)) {
        if (firstTimeMs === null || ts < firstTimeMs) firstTimeMs = ts;
        if (lastTimeMs === null || ts > lastTimeMs) lastTimeMs = ts;
      }
    }

    // Estensione cardio Garmin/Strava: <gpxtpx:hr> o <ns3:hr> o <hr>
    const hrNode =
      pt.getElementsByTagName('gpxtpx:hr')[0] ||
      pt.getElementsByTagName('ns3:hr')[0] ||
      pt.getElementsByTagName('hr')[0];
    if (hrNode?.textContent) {
      const hr = Number(hrNode.textContent);
      if (Number.isFinite(hr) && hr >= 35 && hr <= 240) {
        hrSum += hr;
        hrCount += 1;
        if (maxHr === null || hr > maxHr) maxHr = hr;
      }
    }
  }

  const movingTimeS =
    firstTimeMs !== null && lastTimeMs !== null && lastTimeMs > firstTimeMs
      ? Math.round((lastTimeMs - firstTimeMs) / 1000)
      : 0;

  return {
    name: trkName || cleanFileTitle(fileName) || 'Attività GPX',
    sport_type: normalizeSportType(trkType || trkName || fileName),
    start_date: firstTimeMs !== null ? new Date(firstTimeMs).toISOString() : new Date().toISOString(),
    distance_m: Math.round(distanceM),
    moving_time_s: movingTimeS,
    elevation_gain_m: Math.round(elevationGainM),
    average_hr: hrCount > 0 ? Math.round(hrSum / hrCount) : null,
    max_hr: maxHr !== null ? Math.round(maxHr) : null,
    calories: null,
    sourceFormat: 'gpx',
  };
}

function parseTcx(xmlText: string, fileName: string): ParsedEnduranceActivity {
  const doc = new DOMParser().parseFromString(xmlText, 'application/xml');
  const parserError = doc.querySelector('parsererror');
  if (parserError) {
    throw new Error('Il file TCX non è valido o è danneggiato.');
  }

  const activity = doc.getElementsByTagName('Activity')[0];
  if (!activity) {
    throw new Error('Nessuna attività (<Activity>) trovata nel file TCX.');
  }

  const sportAttr = activity.getAttribute('Sport') || 'Run';
  const idText = activity.getElementsByTagName('Id')[0]?.textContent?.trim();
  const laps = Array.from(activity.getElementsByTagName('Lap'));

  let totalTimeS = 0;
  let totalDistanceM = 0;
  let totalCalories = 0;
  let hasCalories = false;

  for (const lap of laps) {
    const tText = lap.getElementsByTagName('TotalTimeSeconds')[0]?.textContent;
    if (tText && Number.isFinite(Number(tText))) totalTimeS += Number(tText);

    const dText = lap.getElementsByTagName('DistanceMeters')[0]?.textContent;
    if (dText && Number.isFinite(Number(dText))) totalDistanceM += Number(dText);

    const cText = lap.getElementsByTagName('Calories')[0]?.textContent;
    if (cText && Number.isFinite(Number(cText))) {
      totalCalories += Number(cText);
      hasCalories = true;
    }
  }

  const trackpoints = Array.from(activity.getElementsByTagName('Trackpoint'));
  let elevationGainM = 0;
  let prevAlt: number | null = null;
  let hrSum = 0;
  let hrCount = 0;
  let maxHr: number | null = null;
  let firstTimeMs: number | null = null;
  let lastTimeMs: number | null = null;

  for (const tp of trackpoints) {
    const altText = tp.getElementsByTagName('AltitudeMeters')[0]?.textContent;
    if (altText) {
      const alt = Number(altText);
      if (Number.isFinite(alt)) {
        if (prevAlt !== null && alt > prevAlt + 0.5) {
          elevationGainM += alt - prevAlt;
        }
        prevAlt = alt;
      }
    }

    const hrBlock = tp.getElementsByTagName('HeartRateBpm')[0];
    const hrVal = hrBlock?.getElementsByTagName('Value')[0]?.textContent;
    if (hrVal) {
      const hr = Number(hrVal);
      if (Number.isFinite(hr) && hr >= 35 && hr <= 240) {
        hrSum += hr;
        hrCount += 1;
        if (maxHr === null || hr > maxHr) maxHr = hr;
      }
    }

    const timeText = tp.getElementsByTagName('Time')[0]?.textContent;
    if (timeText) {
      const ts = new Date(timeText).getTime();
      if (Number.isFinite(ts)) {
        if (firstTimeMs === null || ts < firstTimeMs) firstTimeMs = ts;
        if (lastTimeMs === null || ts > lastTimeMs) lastTimeMs = ts;
      }
    }
  }

  if (totalTimeS <= 0 && firstTimeMs !== null && lastTimeMs !== null && lastTimeMs > firstTimeMs) {
    totalTimeS = (lastTimeMs - firstTimeMs) / 1000;
  }

  const startDate =
    idText && Number.isFinite(new Date(idText).getTime())
      ? new Date(idText).toISOString()
      : firstTimeMs !== null
      ? new Date(firstTimeMs).toISOString()
      : new Date().toISOString();

  return {
    name: cleanFileTitle(fileName) || `Attività ${sportAttr}`,
    sport_type: normalizeSportType(sportAttr),
    start_date: startDate,
    distance_m: Math.round(totalDistanceM),
    moving_time_s: Math.round(totalTimeS),
    elevation_gain_m: Math.round(elevationGainM),
    average_hr: hrCount > 0 ? Math.round(hrSum / hrCount) : null,
    max_hr: maxHr !== null ? Math.round(maxHr) : null,
    calories: hasCalories ? Math.round(totalCalories) : null,
    sourceFormat: 'tcx',
  };
}

export async function parseEnduranceFile(file: File): Promise<ParsedEnduranceActivity> {
  const lower = file.name.toLowerCase();
  if (!lower.endsWith('.gpx') && !lower.endsWith('.tcx')) {
    throw new Error('Formato non supportato. Carica un file .gpx oppure .tcx.');
  }
  const text = await file.text();
  if (lower.endsWith('.tcx')) {
    return parseTcx(text, file.name);
  }
  return parseGpx(text, file.name);
}
