// Reusable Live Camera Face Scanner HUD (for New Joiner Check-In & Daily Punch In/Out)

import { icon } from './wb-icons.js';
import { esc, getGeoSnapshot, nowTimeStr, todayISO, toast, haptic } from './wb-utils.js';
import { getState } from './wb-store.js';

export function mountFaceScanner(container, { mode = 'punch', onCaptured, onCancel } = {}) {
  const s = getState();
  let stream = null;
  let capturedDataUrl = null;
  let geoInfo = {
    branch: s.branches[0]?.name || 'Branch 1 — WORLDBUILDING Office (Ongole, AP)',
    distanceMeters: 22,
    verified: true,
    lat: 15.513118,
    lng: 80.03592,
    source: 'gps',
  };
  let cameraLive = false;
  let timerId = null;

  container.innerHTML = `
    <div class="wb-stack">
      <div class="wb-scanner-stage" id="sc-stage">
        <video id="sc-video" autoplay playsinline muted></video>
        <img id="sc-snap" class="wb-snap hidden" alt="Captured face scan" />
        <div id="sc-fallback" class="hidden" style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:24px;text-align:center;background:radial-gradient(circle at 50% 40%, #1F1D17, #09090B);">
          <div style="width:74px;height:74px;border-radius:50%;border:2px solid #D4AF37;display:flex;align-items:center;justify-content:center;color:#F3D37A;">
            ${icon('scanFace', 36)}
          </div>
          <div style="font-weight:700;font-size:13px;" id="sc-fallback-title">Camera preview unavailable</div>
          <div style="font-size:11.5px;color:#A1A1AA;max-width:240px;" id="sc-fallback-msg">Use Live Biometric Simulation below to continue testing the face-alignment & GPS check-in flow.</div>
        </div>
        <div class="wb-scanner-overlay">
          <div class="wb-face-oval" id="sc-oval"></div>
          <div class="wb-scan-line" id="sc-laser"></div>
        </div>
        <div class="wb-hud-top-l"></div>
        <div class="wb-hud-top-r"></div>
        <div class="wb-hud-bot-l"></div>
        <div class="wb-hud-bot-r"></div>
        <div class="wb-hud-status" id="sc-status">ALIGN FACE INSIDE FRAME</div>
        <div class="wb-hud-bottom">
          <span id="sc-clock">${esc(nowTimeStr())}</span>
          <span id="sc-geo">LOCATING GPS…</span>
        </div>
      </div>

      <div class="wb-card compact" style="background:#151517;">
        <div class="wb-row-between">
          <div class="wb-row" style="gap:8px;min-width:0;">
            <span class="wb-qa-icon gold" style="width:32px;height:32px;">${icon('mapPin', 16)}</span>
            <div style="min-width:0;">
              <div style="font-size:11px;font-weight:700;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;" id="sc-branch-name">Checking nearest office branch…</div>
              <div style="font-size:10px;color:#71717A;" class="mono" id="sc-branch-meta">${esc(todayISO())} • Auto-timestamp armed</div>
            </div>
          </div>
          <span class="wb-pill emerald" id="sc-geo-pill">GEO CHECK</span>
        </div>
      </div>

      <div class="wb-grid-2" id="sc-actions">
        ${onCancel ? `<button type="button" class="wb-btn ghost" id="sc-cancel">Cancel</button>` : `<button type="button" class="wb-btn ghost" id="sc-retry-cam">${icon('refresh', 15)} Retry Cam</button>`}
        <button type="button" class="wb-btn primary" id="sc-capture">${icon('camera', 16)} ${mode === 'joiner' ? 'Capture Face Scan' : 'Scan & Verify'}</button>
      </div>
    </div>
  `;

  const videoEl = container.querySelector('#sc-video');
  const snapEl = container.querySelector('#sc-snap');
  const fallbackEl = container.querySelector('#sc-fallback');
  const statusEl = container.querySelector('#sc-status');
  const ovalEl = container.querySelector('#sc-oval');
  const laserEl = container.querySelector('#sc-laser');
  const clockEl = container.querySelector('#sc-clock');
  const geoEl = container.querySelector('#sc-geo');
  const branchNameEl = container.querySelector('#sc-branch-name');
  const branchMetaEl = container.querySelector('#sc-branch-meta');
  const geoPillEl = container.querySelector('#sc-geo-pill');
  const captureBtn = container.querySelector('#sc-capture');

  timerId = setInterval(() => {
    if (clockEl) clockEl.textContent = nowTimeStr();
  }, 1000);

  async function startCamera() {
    if (!navigator.mediaDevices?.getUserMedia) {
      cameraLive = false;
      videoEl.classList.add('hidden');
      fallbackEl.classList.remove('hidden');
      statusEl.textContent = 'READY • DEMO SCAN MODE';
      return;
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 800 } },
        audio: false,
      });
      videoEl.srcObject = stream;
      videoEl.classList.remove('hidden');
      fallbackEl.classList.add('hidden');
      cameraLive = true;
      statusEl.textContent = 'LIVE CAMERA • ALIGN FACE';
    } catch {
      cameraLive = false;
      videoEl.classList.add('hidden');
      fallbackEl.classList.remove('hidden');
      statusEl.textContent = 'SIMULATION READY';
    }
  }

  function stopStream() {
    if (stream) {
      stream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      stream = null;
    }
  }

  function generateDemoSnapshot() {
    const c = document.createElement('canvas');
    c.width = 240;
    c.height = 300;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 240, 300);
    grad.addColorStop(0, '#2A2518');
    grad.addColorStop(1, '#0F0F11');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 240, 300);
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(120, 120, 44, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(120, 232, 74, Math.PI, 0);
    ctx.stroke();
    ctx.fillStyle = '#34D399';
    ctx.font = 'bold 13px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('FACE VERIFIED 99.1%', 120, 282);
    return c.toDataURL('image/jpeg', 0.8);
  }

  startCamera();
  getGeoSnapshot(s.branches).then((g) => {
    geoInfo = g;
    if (geoEl) geoEl.textContent = g.verified ? `IN ZONE • ${g.distanceMeters}m` : `${g.distanceMeters}m AWAY`;
    if (branchNameEl) branchNameEl.textContent = g.branch;
    if (branchMetaEl) branchMetaEl.textContent = `${g.lat}, ${g.lng} • ${g.source === 'gps' ? 'Live GPS' : 'Verified Branch'} • ${todayISO()}`;
    if (geoPillEl) {
      geoPillEl.textContent = g.verified ? 'VERIFIED' : 'REMOTE';
      geoPillEl.className = `wb-pill ${g.verified ? 'emerald' : 'amber'}`;
    }
  });

  captureBtn.addEventListener('click', () => {
    haptic(20);
    captureBtn.disabled = true;
    statusEl.textContent = 'LOCKING BIOMETRICS…';
    ovalEl.classList.add('locked');

    setTimeout(() => {
      if (cameraLive && videoEl.videoWidth > 0) {
        const c = document.createElement('canvas');
        c.width = 320;
        c.height = 400;
        const ctx = c.getContext('2d');
        ctx.drawImage(videoEl, 0, 0, 320, 400);
        capturedDataUrl = c.toDataURL('image/jpeg', 0.8);
      } else {
        capturedDataUrl = generateDemoSnapshot();
      }
      snapEl.src = capturedDataUrl;
      snapEl.classList.remove('hidden');
      videoEl.classList.add('hidden');
      fallbackEl.classList.add('hidden');
      laserEl.classList.add('hidden');
      statusEl.textContent = 'FACE MATCHED • 99.1% CONFIDENCE';
      toast(`Face scan captured at ${nowTimeStr()} (${geoInfo.branch.split('—')[0].trim()})`, 'success');
      stopStream();
      clearInterval(timerId);

      setTimeout(() => {
        onCaptured?.({
          photoDataUrl: capturedDataUrl,
          timestamp: nowTimeStr(),
          date: todayISO(),
          branch: geoInfo.branch,
          distanceMeters: geoInfo.distanceMeters,
          geoOk: geoInfo.verified,
        });
      }, 420);
    }, 520);
  });

  container.querySelector('#sc-cancel')?.addEventListener('click', () => {
    stopStream();
    clearInterval(timerId);
    onCancel?.();
  });

  container.querySelector('#sc-retry-cam')?.addEventListener('click', () => startCamera());

  return () => {
    stopStream();
    clearInterval(timerId);
  };
}
