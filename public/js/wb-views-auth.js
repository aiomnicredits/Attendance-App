// WORLDBUILDING — Dual-Mode Authentication Screen
// 1. Existing / Registered Employees (10-digit Mobile + 6-digit OTP)
// 2. New Joining Employees (Live Camera Face Scanner + Onboarding Profile Form)

import { icon, wbWordmark } from './wb-icons.js';
import { DEPARTMENTS, getState, loginByPhone, registerNewJoiner } from './wb-store.js';
import { esc, haptic, toast, todayISO } from './wb-utils.js';
import { mountFaceScanner } from './wb-views-scanner.js';

export function renderAuthScreen(root, { onAuthenticated }) {
  let mode = 'otp'; // 'otp' | 'joiner'
  let otpStep = 'phone'; // 'phone' | 'verify'
  let phone = '';
  let generatedOtp = '';
  let resendTimer = null;
  let resendSec = 0;

  let joinerStep = 'scan'; // 'scan' | 'details'
  let scanData = null;
  let scannerCleanup = null;

  function cleanup() {
    if (resendTimer) { clearInterval(resendTimer); resendTimer = null; }
    if (scannerCleanup) { scannerCleanup(); scannerCleanup = null; }
  }

  function sendOtp() {
    const clean = phone.replace(/\D/g, '');
    if (clean.length !== 10) {
      toast('Enter a valid 10-digit mobile number', 'error');
      return;
    }
    const found = getState().employees.find((e) => e.phone.replace(/\D/g, '').slice(-10) === clean);
    if (!found) {
      toast('Number not found. Try a demo chip below or use New Joiner Check-In.', 'error', 4200);
      return;
    }
    generatedOtp = String(Math.floor(100000 + Math.random() * 900000));
    otpStep = 'verify';
    resendSec = 30;
    haptic(18);
    toast(`SMS OTP for +91 ${clean}: ${generatedOtp}`, 'gold', 7000);
    if (resendTimer) clearInterval(resendTimer);
    resendTimer = setInterval(() => {
      resendSec = Math.max(0, resendSec - 1);
      const el = root.querySelector('#auth-resend-lbl');
      if (el) el.textContent = resendSec > 0 ? `Resend in ${resendSec}s` : 'Resend OTP';
      const btn = root.querySelector('#auth-resend-btn');
      if (btn) btn.disabled = resendSec > 0;
    }, 1000);
    render();
  }

  function render() {
    if (scannerCleanup) { scannerCleanup(); scannerCleanup = null; }
    const s = getState();
    const demoStaff = s.employees.slice(0, 3);

    root.innerHTML = `
      <div class="wb-auth-wrap">
        <div style="text-align:center;display:flex;flex-direction:column;align-items:center;gap:10px;margin-bottom:4px;">
          <div style="background:#000000;border:1px solid #2C2C2E;border-radius:16px;padding:10px 18px;box-shadow:0 10px 30px rgba(0,0,0,0.7);">
            <img src="/assets/worldbuilding-logo.jpg" alt="WORLDBUILDING" style="width:196px;height:auto;display:block;border-radius:6px;" />
          </div>
          <div class="wb-eyebrow">STAFF ATTENDANCE • OPS • EARNINGS</div>
          <div style="font-size:11px;color:#A1A1AA;max-width:340px;line-height:1.4;">EMPLOYEE DAILY EARNINGS, INCENTIVES, EDITORS VIDEO &amp; GOOGLE DATA, STAFF WORKING DATA &amp; RECORDS</div>
        </div>

        <div class="wb-seg" role="tablist">
          <button type="button" class="${mode === 'otp' ? 'active' : ''}" data-mode="otp">Staff Login (OTP)</button>
          <button type="button" class="${mode === 'joiner' ? 'active' : ''}" data-mode="joiner">New Joiner Scan</button>
        </div>

        ${mode === 'otp' ? `
          <div class="wb-card gold-edge brutal wb-stack">
            ${otpStep === 'phone' ? `
              <div>
                <div class="wb-eyebrow">EXISTING STAFF</div>
                <h2 style="margin:4px 0 0;font-family:var(--wb-font-display);font-size:20px;">Sign in with Mobile OTP</h2>
                <p class="dim" style="margin:4px 0 0;font-size:12px;">Enter your registered 10-digit number to unlock your dashboard and attendance.</p>
              </div>
              <div class="wb-field">
                <label for="auth-phone">10-Digit Mobile Number</label>
                <div class="wb-phone-wrap">
                  <span class="wb-phone-cc">+91</span>
                  <input id="auth-phone" type="tel" inputmode="numeric" maxlength="10" placeholder="9876543210" value="${esc(phone)}" />
                </div>
              </div>
              <button type="button" class="wb-btn primary block" id="auth-send-otp">
                ${icon('bolt', 16)} Send 6-Digit OTP
              </button>
              <div class="wb-divider"></div>
              <div class="wb-stack-sm">
                <div style="font-family:var(--wb-font-mono);font-size:10px;color:#71717A;letter-spacing:0.12em;">QUICK DEMO ACCOUNTS</div>
                <div class="wb-chips">
                  ${demoStaff.map((e) => `
                    <button type="button" class="wb-chip" data-fill-phone="${esc(e.phone)}">
                      ${esc(e.name.split(' ')[0])} • ${e.isAdmin ? 'Admin' : 'Staff'}
                    </button>
                  `).join('')}
                </div>
              </div>
            ` : `
              <div class="wb-row-between">
                <div>
                  <div class="wb-eyebrow">VERIFY IDENTITY</div>
                  <h2 style="margin:4px 0 0;font-family:var(--wb-font-display);font-size:19px;">Enter 6-Digit OTP</h2>
                  <p class="dim" style="margin:2px 0 0;font-size:12px;">Sent to <span class="mono" style="color:#F3D37A;">+91 ${esc(phone)}</span></p>
                </div>
                <button type="button" class="wb-btn xs ghost" id="auth-change-num">Edit</button>
              </div>

              <div class="wb-card compact" style="background:#1A1811;border-color:rgba(212,175,55,0.35);">
                <div class="wb-row-between">
                  <span style="font-size:11px;color:#A1A1AA;">Demo SMS Code</span>
                  <strong class="mono" style="color:#F3D37A;letter-spacing:0.22em;font-size:15px;">${esc(generatedOtp)}</strong>
                </div>
              </div>

              <div class="wb-otp-row" id="otp-inputs">
                ${[0, 1, 2, 3, 4, 5].map((i) => `<input class="wb-otp-box" type="tel" inputmode="numeric" maxlength="1" data-idx="${i}" />`).join('')}
              </div>

              <button type="button" class="wb-btn primary block" id="auth-verify-otp">
                ${icon('shield', 16)} Verify &amp; Enter Dashboard
              </button>

              <div class="wb-row-between">
                <button type="button" class="wb-btn xs ghost" id="auth-autofill">Auto-Fill OTP</button>
                <button type="button" class="wb-btn xs ghost" id="auth-resend-btn" ${resendSec > 0 ? 'disabled' : ''}>
                  <span id="auth-resend-lbl">${resendSec > 0 ? `Resend in ${resendSec}s` : 'Resend OTP'}</span>
                </button>
              </div>
            `}
          </div>
        ` : `
          <div class="wb-card gold-edge brutal wb-stack">
            ${joinerStep === 'scan' ? `
              <div>
                <div class="wb-eyebrow">NEW JOINING EMPLOYEE</div>
                <h2 style="margin:4px 0 0;font-family:var(--wb-font-display);font-size:19px;">New Joiner Face Check-In</h2>
                <p class="dim" style="margin:3px 0 0;font-size:12px;">Scan your face to capture timestamp, date &amp; GPS branch check, then complete onboarding.</p>
              </div>
              <div id="joiner-scanner-slot"></div>
            ` : `
              <div class="wb-row" style="gap:12px;">
                ${scanData?.photoDataUrl ? `<img src="${scanData.photoDataUrl}" alt="Face scan" style="width:54px;height:66px;object-fit:cover;border-radius:12px;border:1.5px solid #D4AF37;" />` : ''}
                <div>
                  <span class="wb-pill emerald">${icon('check', 12)} FACE &amp; GPS VERIFIED</span>
                  <h2 style="margin:5px 0 0;font-family:var(--wb-font-display);font-size:18px;">Complete Onboarding</h2>
                  <p class="dim mono" style="margin:2px 0 0;font-size:10.5px;">${esc(scanData?.timestamp)} • ${esc(scanData?.date)}</p>
                </div>
              </div>
              <form id="joiner-form" class="wb-stack">
                <div class="wb-field">
                  <label>Full Name</label>
                  <input class="wb-input" name="name" required placeholder="e.g. Sai Kiran Reddy" />
                </div>
                <div class="wb-grid-2">
                  <div class="wb-field">
                    <label>Phone Number</label>
                    <input class="wb-input mono" name="phone" type="tel" maxlength="10" required placeholder="9876543299" />
                  </div>
                  <div class="wb-field">
                    <label>Emergency Contact</label>
                    <input class="wb-input mono" name="emergencyContact" type="tel" maxlength="10" required placeholder="9848011223" />
                  </div>
                </div>
                <div class="wb-grid-2">
                  <div class="wb-field">
                    <label>Department Track</label>
                    <select class="wb-select" name="division" id="joiner-div-sel">
                      <option value="IT">IT</option>
                      <option value="Non-IT">Non-IT</option>
                    </select>
                  </div>
                  <div class="wb-field">
                    <label>Sub-Team</label>
                    <select class="wb-select" name="department" id="joiner-dept-sel">
                      <option value="IT Telecallers">IT Telecallers</option>
                      <option value="Software Development">Software Development</option>
                      <option value="Google Data Leads">Google Data Leads</option>
                      <option value="Own Staff">Own Staff</option>
                    </select>
                  </div>
                </div>
                <div class="wb-field">
                  <label>Role / Designation</label>
                  <input class="wb-input" name="role" required placeholder="e.g. IT Telecaller / Software Dev / Editor" />
                </div>
                <div class="wb-grid-2">
                  <div class="wb-field">
                    <label>Joining Date</label>
                    <input class="wb-input" name="joiningDate" type="date" value="${todayISO()}" required />
                  </div>
                  <div class="wb-field">
                    <label>UPI ID (Optional)</label>
                    <input class="wb-input mono" name="upiId" placeholder="name@okaxis" />
                  </div>
                </div>
                <div class="wb-grid-2">
                  <button type="button" class="wb-btn ghost" id="joiner-rescan">Re-Scan</button>
                  <button type="submit" class="wb-btn primary">${icon('checkCircle', 16)} Register &amp; Check-In</button>
                </div>
              </form>
            `}
          </div>
        `}

        <div style="text-align:center;font-family:var(--wb-font-mono);font-size:10px;color:#52525B;letter-spacing:0.12em;">
          ENCRYPTED BIOMETRICS • DUAL-BRANCH GPS • PWA READY
        </div>
        ${window.__wbInstallPrompt ? `
          <button type="button" class="wb-btn ghost sm block" id="auth-install-pwa">
            ${icon('download', 14)} Install WORLDBUILDING App
          </button>
        ` : ''}
      </div>
    `;

    // Mode toggle
    root.querySelectorAll('[data-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        haptic(10);
        mode = btn.dataset.mode;
        render();
      });
    });

    if (mode === 'otp' && otpStep === 'phone') {
      const phoneInput = root.querySelector('#auth-phone');
      phoneInput?.addEventListener('input', (e) => {
        phone = e.target.value.replace(/\D/g, '').slice(0, 10);
        e.target.value = phone;
      });
      phoneInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') sendOtp();
      });
      root.querySelector('#auth-send-otp')?.addEventListener('click', sendOtp);
      root.querySelectorAll('[data-fill-phone]').forEach((btn) => {
        btn.addEventListener('click', () => {
          phone = btn.dataset.fillPhone;
          if (phoneInput) phoneInput.value = phone;
          haptic(10);
          sendOtp();
        });
      });
    } else if (mode === 'otp' && otpStep === 'verify') {
      const boxes = [...root.querySelectorAll('.wb-otp-box')];
      boxes[0]?.focus();
      boxes.forEach((box, i) => {
        box.addEventListener('input', (e) => {
          box.value = e.target.value.replace(/\D/g, '').slice(0, 1);
          if (box.value && boxes[i + 1]) boxes[i + 1].focus();
        });
        box.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !box.value && boxes[i - 1]) boxes[i - 1].focus();
          if (e.key === 'Enter') verify();
        });
      });
      const verify = () => {
        const entered = boxes.map((b) => b.value).join('');
        if (entered.length !== 6) {
          toast('Enter all 6 digits of the OTP', 'error');
          return;
        }
        if (entered !== generatedOtp) {
          toast('Incorrect OTP — check the Demo SMS code shown above', 'error');
          return;
        }
        const emp = loginByPhone(phone);
        if (!emp) return toast('Account not found', 'error');
        haptic(24);
        cleanup();
        toast(`Welcome back, ${emp.name}!`, 'gold');
        onAuthenticated(emp);
      };
      root.querySelector('#auth-verify-otp')?.addEventListener('click', verify);
      root.querySelector('#auth-autofill')?.addEventListener('click', () => {
        generatedOtp.split('').forEach((ch, i) => { if (boxes[i]) boxes[i].value = ch; });
        haptic(10);
      });
      root.querySelector('#auth-change-num')?.addEventListener('click', () => {
        otpStep = 'phone';
        render();
      });
      root.querySelector('#auth-resend-btn')?.addEventListener('click', sendOtp);
    } else if (mode === 'joiner' && joinerStep === 'scan') {
      const slot = root.querySelector('#joiner-scanner-slot');
      if (slot) {
        scannerCleanup = mountFaceScanner(slot, {
          mode: 'joiner',
          onCaptured: (data) => {
            scanData = data;
            joinerStep = 'details';
            render();
          },
        });
      }
    } else if (mode === 'joiner' && joinerStep === 'details') {
      root.querySelector('#joiner-rescan')?.addEventListener('click', () => {
        joinerStep = 'scan';
        render();
      });
      const divSel = root.querySelector('#joiner-div-sel');
      const deptSel = root.querySelector('#joiner-dept-sel');
      divSel?.addEventListener('change', () => {
        if (!deptSel) return;
        const opts = divSel.value === 'Non-IT'
          ? ['Non-IT Telecallers', 'Editors', 'Own Staff']
          : ['IT Telecallers', 'Software Development', 'Google Data Leads', 'Own Staff'];
        deptSel.innerHTML = opts.map((d) => `<option value="${esc(d)}">${esc(d)}</option>`).join('');
      });
      root.querySelector('#joiner-form')?.addEventListener('submit', (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const emp = registerNewJoiner({
          name: fd.get('name'),
          phone: fd.get('phone'),
          emergencyContact: fd.get('emergencyContact'),
          role: fd.get('role'),
          division: fd.get('division'),
          department: fd.get('department'),
          joiningDate: fd.get('joiningDate'),
          upiId: fd.get('upiId'),
          photoDataUrl: scanData?.photoDataUrl,
          branch: scanData?.branch,
          distanceMeters: scanData?.distanceMeters,
          geoOk: scanData?.geoOk,
        });
        haptic(28);
        cleanup();
        toast(`Welcome aboard, ${emp.name}! Check-in logged (${emp.id}).`, 'success', 4500);
        onAuthenticated(emp);
      });
    }

    root.querySelector('#auth-install-pwa')?.addEventListener('click', async () => {
      const promptEv = window.__wbInstallPrompt;
      if (!promptEv) return;
      promptEv.prompt();
      await promptEv.userChoice.catch(() => undefined);
      window.__wbInstallPrompt = null;
      render();
    });
  }

  render();
  return cleanup;
}
