import { api } from '../api.js';
import {
  analyzeLighting,
  captureSelfieThumbnail,
  detectSingleFaceWithDescriptor,
  loadBiometricModels,
  openFrontCamera,
  stopCameraStream,
} from '../camera.js';
import { escapeHTML, formatTime, ICONS, requestCurrentGps, statusBadgeClass } from '../utils.js';

export function openPunchModal({ action, onSuccess, toast }) {
  const modalRoot = document.getElementById('modal-root');
  const isCheckOut = action === 'check-out';
  let stream = null;
  let disposed = false;
  let loopTimer = null;
  let phase = 'init'; // 'init' | 'liveness' | 'submitting' | 'done' | 'error'
  let statusText = 'Opening front camera…';
  let errorMsg = '';
  let lightingOk = true;
  let lightingMsg = '';

  // Liveness tracking state
  let baselineEar = null;
  let baselineYaw = null;
  let eyeClosedSeen = false;
  let blinkDetected = false;
  let blinkCount = 0;
  let headTurnDetected = false;
  let maxYawDelta = 0;
  let gpsState = { status: 'loading', location: null, error: null };
  let resultData = null;

  function close() {
    disposed = true;
    if (loopTimer) clearTimeout(loopTimer);
    stopCameraStream(stream);
    stream = null;
    modalRoot.innerHTML = '';
  }

  function renderFrame() {
    if (phase === 'done' && resultData) {
      const badgeCls = statusBadgeClass(resultData.status);
      const geo = resultData.geofence || {};
      modalRoot.innerHTML = `
        <div class="modal-backdrop">
          <div class="modal-sheet">
            <div class="modal-header">
              <div class="modal-title">${isCheckOut ? 'Checked Out' : 'Checked In'} Successfully</div>
              <button type="button" id="pm-close" class="icon-btn" aria-label="Close">${ICONS.x}</button>
            </div>
            <div class="punch-result-box">
              <img src="${resultData.selfie}" alt="Verified punch selfie" class="punch-result-thumb" />
              <div class="badge ${badgeCls}" style="font-size:13px;padding:6px 14px;">
                <span class="badge-dot"></span> ${escapeHTML(resultData.status)}
              </div>
              <div style="font-size:13px;color:var(--text-muted);margin-top:8px;">
                Live face &amp; liveness verified against your encrypted profile.
              </div>
              <div class="result-meta-grid">
                <div class="result-meta-item">
                  <div class="result-meta-label">Timestamp</div>
                  <div class="result-meta-val mono">${escapeHTML(formatTime(resultData.timestamp))}</div>
                </div>
                <div class="result-meta-item">
                  <div class="result-meta-label">Face Match</div>
                  <div class="result-meta-val mono" style="color:var(--emerald-text);">${resultData.confidence}%</div>
                </div>
                <div class="result-meta-item">
                  <div class="result-meta-label">Location</div>
                  <div class="result-meta-val">${escapeHTML(geo.label || 'GPS Logged')}</div>
                </div>
                <div class="result-meta-item">
                  <div class="result-meta-label">Liveness</div>
                  <div class="result-meta-val" style="color:var(--emerald-text);">Passed (${blinkDetected ? 'Blink' : 'Head Turn'})</div>
                </div>
              </div>
              <button type="button" id="pm-done-btn" class="btn btn-primary btn-lg w-full mt-4">Done</button>
            </div>
          </div>
        </div>
      `;
      modalRoot.querySelector('#pm-close')?.addEventListener('click', close);
      modalRoot.querySelector('#pm-done-btn')?.addEventListener('click', close);
      return;
    }

    modalRoot.innerHTML = `
      <div class="modal-backdrop">
        <div class="modal-sheet">
          <div class="modal-header">
            <div>
              <div class="modal-title">${isCheckOut ? 'Live Check-Out Verification' : 'Live Check-In Verification'}</div>
              <div style="font-size:12px;color:var(--text-muted);">Front camera only • Liveness &amp; GPS required</div>
            </div>
            <button type="button" id="pm-close" class="icon-btn" aria-label="Close">${ICONS.x}</button>
          </div>

          <div class="camera-stage">
            <video id="pm-video" class="camera-video" autoplay playsinline muted></video>
            <div class="camera-overlay">
              <div id="pm-oval" class="face-oval"></div>
            </div>
            <div class="camera-hud-top">
              <span id="pm-hud-status" class="hud-pill"><span class="hud-dot warn"></span> ${escapeHTML(statusText)}</span>
              <span id="pm-hud-gps" class="hud-pill">${ICONS.mapPin} GPS…</span>
            </div>
            <div class="camera-hud-bottom">
              <span id="pm-hud-inst" class="hud-instruction">Center your face inside the oval</span>
            </div>
          </div>

          <div class="grid grid-2 mt-3" style="gap:10px;">
            <div class="card-compact" style="background:var(--bg-subtle);border:1px solid var(--border);">
              <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Liveness Check</div>
              <div id="pm-liveness-badge" style="font-size:13px;font-weight:700;margin-top:4px;">Waiting for blink or head turn…</div>
            </div>
            <div class="card-compact" style="background:var(--bg-subtle);border:1px solid var(--border);">
              <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase;">Location Tag</div>
              <div id="pm-gps-badge" style="font-size:13px;font-weight:700;margin-top:4px;">Acquiring GPS…</div>
            </div>
          </div>

          ${errorMsg ? `
            <div class="alert alert-error mt-3" role="alert">
              ${ICONS.alert}
              <div>${escapeHTML(errorMsg)}</div>
            </div>
            <button type="button" id="pm-retry" class="btn btn-primary w-full mt-3">${ICONS.refresh} Try Again</button>
          ` : `
            <div style="font-size:12px;color:var(--text-muted);margin-top:12px;text-align:center;">
              No gallery uploads allowed. Blink once or gently turn your head to verify liveness automatically.
            </div>
          `}
        </div>
      </div>
    `;

    modalRoot.querySelector('#pm-close')?.addEventListener('click', close);
    modalRoot.querySelector('#pm-retry')?.addEventListener('click', () => {
      errorMsg = '';
      blinkDetected = false;
      blinkCount = 0;
      headTurnDetected = false;
      eyeClosedSeen = false;
      baselineEar = null;
      baselineYaw = null;
      maxYawDelta = 0;
      phase = 'init';
      renderFrame();
      startFlow();
    });
  }

  function updateHud(instruction, ovalCls = '') {
    const hudStatus = modalRoot.querySelector('#pm-hud-status');
    const hudInst = modalRoot.querySelector('#pm-hud-inst');
    const hudGps = modalRoot.querySelector('#pm-hud-gps');
    const oval = modalRoot.querySelector('#pm-oval');
    const livBadge = modalRoot.querySelector('#pm-liveness-badge');
    const gpsBadge = modalRoot.querySelector('#pm-gps-badge');

    if (hudStatus) {
      hudStatus.innerHTML = `<span class="hud-dot ${!lightingOk ? 'warn' : phase === 'liveness' ? '' : 'warn'}"></span> ${escapeHTML(statusText)}`;
    }
    if (hudInst && instruction) hudInst.textContent = instruction;
    if (oval) oval.className = `face-oval ${ovalCls}`;
    if (livBadge) {
      if (blinkDetected || headTurnDetected) {
        livBadge.style.color = 'var(--emerald-text)';
        livBadge.textContent = blinkDetected ? 'Passed — Blink verified' : 'Passed — Head turn verified';
      } else {
        livBadge.style.color = '';
        livBadge.textContent = 'Blink once or turn head slightly';
      }
    }
    if (hudGps) {
      hudGps.textContent = gpsState.status === 'ok'
        ? `GPS ±${gpsState.location.accuracy}m`
        : gpsState.status === 'error'
          ? 'GPS Denied'
          : 'GPS…';
    }
    if (gpsBadge) {
      gpsBadge.style.color = gpsState.status === 'ok' ? 'var(--emerald-text)' : gpsState.status === 'error' ? 'var(--amber-text)' : '';
      gpsBadge.textContent = gpsState.status === 'ok'
        ? `${gpsState.location.lat.toFixed(4)}, ${gpsState.location.lng.toFixed(4)}`
        : gpsState.status === 'error'
          ? gpsState.error
          : 'Acquiring GPS…';
    }
  }

  async function startFlow() {
    // Acquire GPS in parallel with camera + models
    gpsState = { status: 'loading', location: null, error: null };
    requestCurrentGps(10000).then((g) => {
      if (disposed) return;
      gpsState = g.ok
        ? { status: 'ok', location: g.location, error: null }
        : { status: 'error', location: null, error: g.error };
      updateHud();
    });

    try {
      const videoEl = modalRoot.querySelector('#pm-video');
      stream = await openFrontCamera(videoEl);
      statusText = 'Loading biometric engine…';
      updateHud('Initializing face verification…');
      await loadBiometricModels((m) => {
        statusText = m;
        updateHud(m);
      });
      if (disposed) return;
      phase = 'liveness';
      statusText = 'Live Verification';
      updateHud('Look straight, then blink once or turn head slightly', '');
      runLivenessLoop();
    } catch (err) {
      phase = 'error';
      errorMsg = err.message;
      stopCameraStream(stream);
      stream = null;
      renderFrame();
    }
  }

  async function runLivenessLoop() {
    if (disposed || phase !== 'liveness') return;
    const videoEl = modalRoot.querySelector('#pm-video');
    if (!videoEl || videoEl.readyState < 2) {
      loopTimer = setTimeout(runLivenessLoop, 200);
      return;
    }

    const light = analyzeLighting(videoEl);
    lightingOk = light.ok;
    lightingMsg = light.message;
    if (!light.ok) {
      statusText = 'Poor Lighting';
      updateHud(light.message, 'warn');
      loopTimer = setTimeout(runLivenessLoop, 350);
      return;
    }

    try {
      const det = await detectSingleFaceWithDescriptor(videoEl);
      if (!det.ok) {
        statusText = det.reason === 'multiple_faces' ? 'Multiple Faces' : 'Searching Face';
        updateHud(det.message, 'warn');
        loopTimer = setTimeout(runLivenessLoop, 260);
        return;
      }

      // Establish baselines from initial steady frames
      if (baselineEar === null) baselineEar = det.ear;
      else if (!eyeClosedSeen) baselineEar = baselineEar * 0.85 + det.ear * 0.15;

      if (baselineYaw === null) baselineYaw = det.yaw;

      // Detect real blink (EAR dip below 78% of baseline, then reopen)
      if (det.ear < Math.min(0.23, baselineEar * 0.78)) {
        eyeClosedSeen = true;
      } else if (eyeClosedSeen && det.ear > baselineEar * 0.86) {
        blinkDetected = true;
        blinkCount += 1;
        eyeClosedSeen = false;
      }

      // Detect subtle head turn (yaw shift >= 0.09)
      const yawDelta = det.yaw - baselineYaw;
      if (Math.abs(yawDelta) > Math.abs(maxYawDelta)) {
        maxYawDelta = yawDelta;
      }
      if (Math.abs(maxYawDelta) >= 0.09) {
        headTurnDetected = true;
      }

      if (blinkDetected || headTurnDetected) {
        statusText = 'Liveness Verified!';
        updateHud('Matching your face against enrolled profile…', 'ready');
        phase = 'submitting';
        const selfieDataUrl = captureSelfieThumbnail(videoEl, 360, 0.8);
        await submitPunch(det.descriptor, selfieDataUrl);
        return;
      }

      statusText = 'Live — Blink or Turn Head';
      updateHud('Blink once or gently turn your head to confirm liveness', 'ready');
    } catch (err) {
      phase = 'error';
      errorMsg = err.message || 'Face verification encountered an error.';
      stopCameraStream(stream);
      stream = null;
      renderFrame();
      return;
    }

    loopTimer = setTimeout(runLivenessLoop, 180);
  }

  async function submitPunch(descriptor, selfieDataUrl) {
    try {
      const res = await api.punch({
        action,
        descriptor,
        selfieDataUrl,
        location: gpsState.location || null,
        liveness: {
          passed: true,
          blinkDetected,
          blinkCount,
          headTurnDetected,
          headTurnDelta: Math.round(maxYawDelta * 1000) / 1000,
        },
      });
      stopCameraStream(stream);
      stream = null;
      resultData = {
        status: res.status,
        confidence: res.confidence,
        geofence: res.geofence,
        selfie: selfieDataUrl,
        timestamp: action === 'check-in' ? res.record.checkIn.at : res.record.checkOut.at,
      };
      phase = 'done';
      renderFrame();
      toast(`${isCheckOut ? 'Checked out' : 'Checked in'} — ${res.status}`, 'success');
      onSuccess?.(res);
    } catch (err) {
      phase = 'error';
      errorMsg = err.message;
      stopCameraStream(stream);
      stream = null;
      renderFrame();
    }
  }

  renderFrame();
  startFlow();
}
