import { api } from '../api.js';
import {
  analyzeLighting,
  captureSelfieThumbnail,
  detectSingleFaceWithDescriptor,
  loadBiometricModels,
  openFrontCamera,
  stopCameraStream,
} from '../camera.js';
import { state } from '../state.js';
import { escapeHTML, ICONS } from '../utils.js';

const ANGLE_PLAN = [
  { key: 'front', title: '1. Look Straight', hint: 'Center your face inside the oval and look directly at the camera.', checkYaw: (y) => Math.abs(y) < 0.22 },
  { key: 'left', title: '2. Turn Slightly Left', hint: 'Slowly turn your head slightly to your left.', checkYaw: (y) => y < -0.10 },
  { key: 'right', title: '3. Turn Slightly Right', hint: 'Now gently turn your head slightly to your right.', checkYaw: (y) => y > 0.10 },
];

export function renderEnrollView(container, { onEnrolled, onLogout, toast }) {
  let stream = null;
  let stepIdx = 0;
  let captures = []; // { angle, descriptor, thumbnail }
  let cameraReady = false;
  let modelStatus = 'Initializing camera & biometric engine…';
  let errorMsg = '';
  let lightingMsg = '';
  let lightingOk = true;
  let saving = false;
  let capturing = false;
  let disposed = false;

  function cleanup() {
    disposed = true;
    stopCameraStream(stream);
    stream = null;
  }

  function updateHud() {
    const pill = container.querySelector('#enroll-hud-pill');
    const inst = container.querySelector('#enroll-hud-inst');
    const oval = container.querySelector('#enroll-oval');
    const btn = container.querySelector('#enroll-capture-btn');
    const active = ANGLE_PLAN[stepIdx];
    if (pill) {
      pill.innerHTML = `<span class="hud-dot ${!lightingOk ? 'warn' : cameraReady ? '' : 'warn'}"></span> ${escapeHTML(lightingOk ? (cameraReady ? 'Live Camera' : modelStatus) : 'Poor Lighting')}`;
    }
    if (inst && active) {
      inst.textContent = lightingOk ? active.hint : lightingMsg;
    }
    if (oval) {
      oval.className = `face-oval ${!lightingOk ? 'warn' : cameraReady ? 'ready' : ''}`;
    }
    if (btn) {
      btn.disabled = !cameraReady || capturing || saving || stepIdx >= 3;
    }
  }

  function paint() {
    const active = ANGLE_PLAN[stepIdx];
    container.innerHTML = `
      <div style="min-height:100vh;display:flex;align-items:center;justify-content:center;padding:20px 14px;background:var(--bg);">
        <div class="card" style="width:100%;max-width:560px;padding:26px;">
          <div class="flex items-center justify-between gap-2 mb-3">
            <div class="flex items-center gap-2">
              <div class="brand-mark" style="width:36px;height:36px;">${ICONS.scanFace}</div>
              <div>
                <h1 style="margin:0;font-size:19px;font-weight:800;letter-spacing:-0.02em;">First-Time Face Enrollment</h1>
                <div style="font-size:12px;color:var(--text-muted);">Hi ${escapeHTML(state.user?.name || '')} • Capture 3 live angles to secure check-ins</div>
              </div>
            </div>
            <button type="button" id="enroll-logout" class="btn btn-ghost btn-sm">Sign out</button>
          </div>

          <div class="alert alert-info mb-3" style="font-size:12.5px;">
            ${ICONS.shield}
            <div>Your biometric face template is encrypted with <strong>AES-256-GCM</strong>. Only the live front camera is allowed — no photo uploads.</div>
          </div>

          <div class="camera-stage">
            <video id="enroll-video" class="camera-video" autoplay playsinline muted></video>
            <div class="camera-overlay">
              <div id="enroll-oval" class="face-oval"></div>
            </div>
            <div class="camera-hud-top">
              <span id="enroll-hud-pill" class="hud-pill"><span class="hud-dot warn"></span> ${escapeHTML(modelStatus)}</span>
              <span class="hud-pill mono">${captures.length}/3</span>
            </div>
            <div class="camera-hud-bottom">
              <span id="enroll-hud-inst" class="hud-instruction">${escapeHTML(active ? active.hint : 'All 3 angles captured!')}</span>
            </div>
          </div>

          <div class="angle-steps">
            ${ANGLE_PLAN.map((p, idx) => {
              const cap = captures.find((c) => c.angle === p.key);
              const cls = cap ? 'done' : idx === stepIdx ? 'active' : '';
              return `
                <div class="angle-step-card ${cls}">
                  ${cap ? `<img src="${cap.thumbnail}" alt="${p.title}" class="angle-thumb" />` : `<div style="height:44px;display:flex;align-items:center;justify-content:center;opacity:0.55;">${ICONS.camera}</div>`}
                  <div>${p.title}</div>
                </div>
              `;
            }).join('')}
          </div>

          ${errorMsg ? `
            <div class="alert alert-error mt-3" role="alert">
              ${ICONS.alert}
              <div>${escapeHTML(errorMsg)}</div>
            </div>
          ` : ''}

          <div class="flex gap-2 mt-4">
            ${captures.length < 3 ? `
              <button type="button" id="enroll-capture-btn" class="btn btn-primary btn-lg w-full" ${!cameraReady || capturing ? 'disabled' : ''}>
                ${capturing ? '<span class="spinner"></span> Analyzing Face…' : `${ICONS.camera} Capture ${active?.title || 'Angle'}`}
              </button>
            ` : `
              <button type="button" id="enroll-retake-btn" class="btn btn-secondary btn-lg" ${saving ? 'disabled' : ''}>Retake</button>
              <button type="button" id="enroll-save-btn" class="btn btn-success btn-lg" style="flex:1;" ${saving ? 'disabled' : ''}>
                ${saving ? '<span class="spinner"></span> Encrypting &amp; Saving…' : `${ICONS.checkCircle} Complete Enrollment`}
              </button>
            `}
          </div>
          ${errorMsg && !cameraReady ? `
            <button type="button" id="enroll-retry-cam" class="btn btn-secondary w-full mt-2">${ICONS.refresh} Retry Camera &amp; Models</button>
          ` : ''}
        </div>
      </div>
    `;

    bindEvents();
    const videoEl = container.querySelector('#enroll-video');
    if (videoEl && stream && videoEl.srcObject !== stream) {
      videoEl.srcObject = stream;
      videoEl.play().catch(() => {});
    }
    updateHud();
  }

  async function initCameraAndModels() {
    errorMsg = '';
    cameraReady = false;
    modelStatus = 'Opening front camera…';
    updateHud();
    try {
      const videoEl = container.querySelector('#enroll-video');
      stream = await openFrontCamera(videoEl);
      await loadBiometricModels((msg) => {
        modelStatus = msg;
        updateHud();
      });
      if (disposed) return;
      cameraReady = true;
      modelStatus = 'Ready';
      updateHud();
      monitorLighting();
    } catch (err) {
      errorMsg = err.message;
      cameraReady = false;
      paint();
    }
  }

  function monitorLighting() {
    if (disposed || !stream) return;
    const videoEl = container.querySelector('#enroll-video');
    if (videoEl && videoEl.readyState >= 2) {
      const light = analyzeLighting(videoEl);
      lightingOk = light.ok;
      lightingMsg = light.message;
      updateHud();
    }
    setTimeout(monitorLighting, 1200);
  }

  function bindEvents() {
    container.querySelector('#enroll-logout')?.addEventListener('click', () => {
      cleanup();
      onLogout();
    });

    container.querySelector('#enroll-retry-cam')?.addEventListener('click', () => {
      stopCameraStream(stream);
      stream = null;
      paint();
      initCameraAndModels();
    });

    container.querySelector('#enroll-retake-btn')?.addEventListener('click', () => {
      captures = [];
      stepIdx = 0;
      errorMsg = '';
      paint();
    });

    container.querySelector('#enroll-capture-btn')?.addEventListener('click', async () => {
      if (!cameraReady || capturing || stepIdx >= 3) return;
      const videoEl = container.querySelector('#enroll-video');
      errorMsg = '';

      const light = analyzeLighting(videoEl);
      if (!light.ok) {
        errorMsg = light.message;
        paint();
        return;
      }

      capturing = true;
      updateHud();
      try {
        const res = await detectSingleFaceWithDescriptor(videoEl);
        if (!res.ok) {
          errorMsg = res.message;
          capturing = false;
          paint();
          return;
        }
        const plan = ANGLE_PLAN[stepIdx];
        const thumbnail = captureSelfieThumbnail(videoEl, 320, 0.78);
        captures.push({
          angle: plan.key,
          descriptor: res.descriptor,
          thumbnail,
          yaw: Math.round(res.yaw * 100) / 100,
        });
        stepIdx += 1;
        capturing = false;
        toast(`${plan.title} captured`, 'success');
        paint();
      } catch (err) {
        capturing = false;
        errorMsg = err.message || 'Face analysis failed. Please try again.';
        paint();
      }
    });

    container.querySelector('#enroll-save-btn')?.addEventListener('click', async () => {
      if (captures.length !== 3 || saving) return;
      saving = true;
      errorMsg = '';
      paint();
      try {
        const res = await api.enrollFace(captures);
        state.user = res.user;
        state.needsFaceEnrollment = false;
        cleanup();
        toast('Face biometric profile enrolled successfully!', 'success');
        onEnrolled(res.user);
      } catch (err) {
        saving = false;
        errorMsg = err.message;
        paint();
      }
    });
  }

  paint();
  initCameraAndModels();
  return cleanup;
}
