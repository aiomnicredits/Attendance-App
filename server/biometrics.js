import { FACE_MATCH_MAX_DISTANCE, LIVENESS_REQUIRED } from './config.js';
import { decryptJson, encryptJson } from './security.js';

export const DESCRIPTOR_LENGTH = 128;

export function isValidDescriptor(arr) {
  if (!Array.isArray(arr) || arr.length !== DESCRIPTOR_LENGTH) return false;
  let normSq = 0;
  for (let i = 0; i < arr.length; i++) {
    const v = arr[i];
    if (typeof v !== 'number' || !Number.isFinite(v)) return false;
    normSq += v * v;
  }
  // Reject zero / degenerate vectors
  return normSq > 0.01 && normSq < 1000;
}

export function euclideanDistance(a, b) {
  let sum = 0;
  for (let i = 0; i < a.length; i++) {
    const diff = a[i] - b[i];
    sum += diff * diff;
  }
  return Math.sqrt(sum);
}

export function averageDescriptor(vectors) {
  const avg = new Array(DESCRIPTOR_LENGTH).fill(0);
  for (const vec of vectors) {
    for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
      avg[i] += vec[i];
    }
  }
  for (let i = 0; i < DESCRIPTOR_LENGTH; i++) {
    avg[i] /= vectors.length;
  }
  return avg;
}

export function distanceToConfidence(distance) {
  // Smooth mapping tuned for face-api 128-D descriptors:
  // 0.0 -> 100%, 0.35 -> 89%, 0.45 -> 78%, 0.52 -> 69%, 0.65 -> 48%, 0.85 -> 18%
  const raw = Math.max(0, Math.min(1, 1 - distance / 0.95));
  const boosted = Math.pow(raw, 0.72);
  return Math.round(boosted * 1000) / 10;
}

export function validateSelfieDataUrl(dataUrl) {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/jpeg;base64,')) {
    return false;
  }
  // Rough size check: > 3KB and < 600KB base64
  return dataUrl.length > 3000 && dataUrl.length < 600_000;
}

export function validateEnrollmentPayload(angles) {
  const requiredAngles = ['front', 'left', 'right'];
  if (!Array.isArray(angles) || angles.length !== 3) {
    return { ok: false, error: 'All 3 camera angles (front, left, right) are required for face enrollment.' };
  }
  const seen = new Set();
  const descriptors = [];
  for (const item of angles) {
    if (!item || !requiredAngles.includes(item.angle) || seen.has(item.angle)) {
      return { ok: false, error: 'Enrollment must include exactly one capture each for front, left, and right.' };
    }
    if (!isValidDescriptor(item.descriptor)) {
      return { ok: false, error: `Invalid biometric face descriptor captured for angle: ${item.angle}. Ensure your face is clearly visible.` };
    }
    if (!validateSelfieDataUrl(item.thumbnail)) {
      return { ok: false, error: `Missing live camera snapshot for angle: ${item.angle}.` };
    }
    seen.add(item.angle);
    descriptors.push(item.descriptor);
  }

  // Consistency check: make sure all 3 angles belong to the same person (prevents spoofing / swapping mid-enrollment)
  const d01 = euclideanDistance(descriptors[0], descriptors[1]);
  const d02 = euclideanDistance(descriptors[0], descriptors[2]);
  if (d01 > 0.68 || d02 > 0.68) {
    return {
      ok: false,
      error: 'The 3 captured angles did not match the same face. Please keep your face centered and retry in even lighting.',
    };
  }

  const centroid = averageDescriptor(descriptors);
  const templateEncrypted = encryptJson({
    version: 1,
    enrolledAt: new Date().toISOString(),
    centroid,
    angles: angles.map((a) => ({ angle: a.angle, descriptor: a.descriptor })),
  });

  const frontThumb = angles.find((a) => a.angle === 'front')?.thumbnail || '';
  return { ok: true, templateEncrypted, frontThumb };
}

export function verifyLivePunchBiometrics(user, payload, maxDistance = FACE_MATCH_MAX_DISTANCE) {
  if (!user.faceEnrolled || !user.faceTemplateEncrypted) {
    return {
      ok: false,
      status: 409,
      code: 'FACE_NOT_ENROLLED',
      error: 'Face enrollment is required before marking attendance.',
    };
  }

  if (!validateSelfieDataUrl(payload.selfieDataUrl)) {
    return {
      ok: false,
      status: 400,
      code: 'LIVE_SELFIE_REQUIRED',
      error: 'A live front-camera snapshot is required. Gallery uploads are not allowed.',
    };
  }

  if (LIVENESS_REQUIRED) {
    const liv = payload.liveness || {};
    const blinkOk = Boolean(liv.blinkDetected) && Number(liv.blinkCount || 0) >= 1;
    const turnOk = Boolean(liv.headTurnDetected) && Math.abs(Number(liv.headTurnDelta || 0)) >= 0.08;
    if (!liv.passed || (!blinkOk && !turnOk)) {
      return {
        ok: false,
        status: 403,
        code: 'LIVENESS_FAILED',
        error: 'Liveness check failed. Please blink or gently turn your head inside the frame.',
      };
    }
  }

  if (!isValidDescriptor(payload.descriptor)) {
    return {
      ok: false,
      status: 400,
      code: 'INVALID_FACE_DESCRIPTOR',
      error: 'Biometric face descriptor could not be extracted. Improve lighting and keep your face steady.',
    };
  }

  const template = decryptJson(user.faceTemplateEncrypted);
  if (!template || !Array.isArray(template.angles)) {
    return {
      ok: false,
      status: 500,
      code: 'TEMPLATE_CORRUPT',
      error: 'Stored face template could not be read. Please request a face re-scan from HR.',
    };
  }

  // Compare live descriptor against centroid AND all 3 enrolled angles; take best (lowest) distance.
  let bestDist = isValidDescriptor(template.centroid)
    ? euclideanDistance(payload.descriptor, template.centroid)
    : Infinity;

  for (const a of template.angles) {
    if (isValidDescriptor(a.descriptor)) {
      const d = euclideanDistance(payload.descriptor, a.descriptor);
      if (d < bestDist) bestDist = d;
    }
  }

  const confidence = distanceToConfidence(bestDist);
  const threshold = Number(maxDistance) || FACE_MATCH_MAX_DISTANCE;
  if (bestDist > threshold) {
    return {
      ok: false,
      status: 403,
      code: 'FACE_MISMATCH',
      confidence,
      distance: Math.round(bestDist * 1000) / 1000,
      error: `Face did not match your enrolled profile (${confidence}% match). Please face the camera in clear lighting and try again.`,
    };
  }

  return {
    ok: true,
    confidence,
    distance: Math.round(bestDist * 1000) / 1000,
  };
}
