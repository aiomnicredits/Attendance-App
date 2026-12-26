// Live Front-Camera Biometrics Controller (NO gallery uploads allowed!)
// Uses @vladmandic/face-api (68-landmark EAR blink + head yaw + 128-D neural face descriptor)

const FACE_API_CDN = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/dist/face-api.esm.js';
const MODEL_URI = 'https://cdn.jsdelivr.net/npm/@vladmandic/face-api@1.7.14/model';

let faceApiModule = null;
let modelsLoadedPromise = null;

export async function loadBiometricModels(onProgress) {
  if (modelsLoadedPromise) return modelsLoadedPromise;

  modelsLoadedPromise = (async () => {
    try {
      onProgress?.('Loading face recognition engine…');
      faceApiModule = await import(FACE_API_CDN);

      onProgress?.('Downloading neural landmark models…');
      await Promise.all([
        faceApiModule.nets.tinyFaceDetector.loadFromUri(MODEL_URI),
        faceApiModule.nets.faceLandmark68Net.loadFromUri(MODEL_URI),
        faceApiModule.nets.faceRecognitionNet.loadFromUri(MODEL_URI),
      ]);
      onProgress?.('Biometric engine ready');
      return faceApiModule;
    } catch (err) {
      modelsLoadedPromise = null;
      throw new Error(
        'Biometric face verification models could not be loaded. Check your internet connection and retry (verification cannot be bypassed).'
      );
    }
  })();

  return modelsLoadedPromise;
}

export async function openFrontCamera(videoEl) {
  if (!window.isSecureContext && location.hostname !== 'localhost' && location.hostname !== '127.0.0.1') {
    throw new Error('Camera access requires HTTPS (or localhost). Open this app over a secure HTTPS URL.');
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    throw new Error('This browser does not support live camera access.');
  }

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: { ideal: 'user' },
        width: { ideal: 640 },
        height: { ideal: 480 },
      },
      audio: false,
    });
    videoEl.srcObject = stream;
    videoEl.setAttribute('playsinline', '');
    videoEl.muted = true;
    await videoEl.play();
    return stream;
  } catch (err) {
    if (err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError') {
      throw new Error('Camera permission denied. Allow front camera access in your browser site settings and try again.');
    }
    if (err.name === 'NotFoundError' || err.name === 'DevicesNotFoundError') {
      throw new Error('No front camera detected on this device.');
    }
    if (err.name === 'NotReadableError' || err.name === 'TrackStartError') {
      throw new Error('Camera is already in use by another app or tab. Close it and retry.');
    }
    throw new Error(`Unable to start live camera: ${err.message || err.name}`);
  }
}

export function stopCameraStream(stream) {
  if (!stream) return;
  for (const track of stream.getTracks()) {
    try {
      track.stop();
    } catch {}
  }
}

export function analyzeLighting(videoEl) {
  const w = 128;
  const h = 96;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(videoEl, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let sum = 0;
  let sumSq = 0;
  let count = 0;
  // Focus slightly on center face region
  for (let y = 16; y < h - 16; y++) {
    for (let x = 24; x < w - 24; x++) {
      const idx = (y * w + x) * 4;
      const lum = 0.2126 * data[idx] + 0.7152 * data[idx + 1] + 0.0722 * data[idx + 2];
      sum += lum;
      sumSq += lum * lum;
      count++;
    }
  }
  const mean = sum / count;
  const variance = Math.max(0, sumSq / count - mean * mean);
  const std = Math.sqrt(variance);

  if (mean < 48) {
    return { ok: false, issue: 'dark', mean: Math.round(mean), message: 'Poor lighting detected — face is too dark. Move to a brighter area.' };
  }
  if (mean > 228) {
    return { ok: false, issue: 'bright', mean: Math.round(mean), message: 'Overexposed lighting — step away from direct backlight.' };
  }
  if (std < 18) {
    return { ok: false, issue: 'contrast', mean: Math.round(mean), message: 'Low image contrast — avoid hazy lens or strong glare.' };
  }
  return { ok: true, issue: null, mean: Math.round(mean), message: 'Lighting good' };
}

export function captureSelfieThumbnail(videoEl, maxWidth = 360, quality = 0.78) {
  const vw = videoEl.videoWidth || 640;
  const vh = videoEl.videoHeight || 480;
  const scale = Math.min(1, maxWidth / vw);
  const w = Math.round(vw * scale);
  const h = Math.round(vh * scale);
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  // Mirror horizontally to match preview
  ctx.translate(w, 0);
  ctx.scale(-1, 1);
  ctx.drawImage(videoEl, 0, 0, w, h);
  return canvas.toDataURL('image/jpeg', quality);
}

function dist2d(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

// Eye Aspect Ratio (EAR) for real blink detection from 68 landmarks
export function computeEAR(eyePoints) {
  if (!eyePoints || eyePoints.length < 6) return 0.3;
  const v1 = dist2d(eyePoints[1], eyePoints[5]);
  const v2 = dist2d(eyePoints[2], eyePoints[4]);
  const h = dist2d(eyePoints[0], eyePoints[3]);
  return h > 0 ? (v1 + v2) / (2.0 * h) : 0.3;
}

// Approximate horizontal head yaw (-1 left .. 0 center .. +1 right)
export function estimateHeadYaw(landmarks) {
  const nose = landmarks.getNose()[3]; // nose tip
  const jaw = landmarks.getJawOutline();
  const leftCheek = jaw[1];
  const rightCheek = jaw[15];
  const span = rightCheek.x - leftCheek.x;
  if (span <= 1) return 0;
  const mid = (leftCheek.x + rightCheek.x) / 2;
  return (nose.x - mid) / (span / 2);
}

export async function detectSingleFaceWithDescriptor(videoEl) {
  if (!faceApiModule) {
    throw new Error('Biometric engine is not initialized.');
  }
  const options = new faceApiModule.TinyFaceDetectorOptions({ inputSize: 320, scoreThreshold: 0.5 });
  const detections = await faceApiModule
    .detectAllFaces(videoEl, options)
    .withFaceLandmarks()
    .withFaceDescriptors();

  if (!detections || detections.length === 0) {
    return { ok: false, reason: 'no_face', message: 'No face detected. Position your face inside the oval.' };
  }
  if (detections.length > 1) {
    return { ok: false, reason: 'multiple_faces', message: 'Multiple faces detected. Ensure only you are in the frame.' };
  }

  const det = detections[0];
  const landmarks = det.landmarks;
  const leftEAR = computeEAR(landmarks.getLeftEye());
  const rightEAR = computeEAR(landmarks.getRightEye());
  const ear = (leftEAR + rightEAR) / 2;
  const yaw = estimateHeadYaw(landmarks);

  return {
    ok: true,
    ear,
    yaw,
    score: det.detection.score,
    descriptor: Array.from(det.descriptor),
  };
}
