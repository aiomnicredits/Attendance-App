import { api } from '../api.js';
import { state, setToken } from '../state.js';
import { COUNTRY_CODES, escapeHTML, ICONS } from '../utils.js';

export function renderAuthView(container, { onAuthenticated, toast }) {
  let step = 'phone'; // 'phone' | 'otp'
  let countryCode = '+91';
  let phoneNumber = '';
  let challengeId = '';
  let phoneMasked = '';
  let resendTimer = null;
  let resendRemaining = 0;
  let expiryTimer = null;
  let expiryRemaining = 0;
  let errorMsg = '';
  let errorCode = '';
  let busy = false;

  function clearTimers() {
    if (resendTimer) clearInterval(resendTimer);
    if (expiryTimer) clearInterval(expiryTimer);
    resendTimer = null;
    expiryTimer = null;
  }

  function startCountdowns(resendSec = 30, expiresSec = 300) {
    clearTimers();
    resendRemaining = resendSec;
    expiryRemaining = expiresSec;
    resendTimer = setInterval(() => {
      resendRemaining = Math.max(0, resendRemaining - 1);
      const btn = container.querySelector('#resend-otp-btn');
      if (btn) {
        btn.disabled = resendRemaining > 0;
        btn.textContent = resendRemaining > 0 ? `Resend OTP in ${resendRemaining}s` : 'Resend OTP';
      }
      if (resendRemaining === 0 && resendTimer) {
        clearInterval(resendTimer);
        resendTimer = null;
      }
    }, 1000);

    expiryTimer = setInterval(() => {
      expiryRemaining = Math.max(0, expiryRemaining - 1);
      const lbl = container.querySelector('#otp-expiry-label');
      if (lbl) {
        const m = Math.floor(expiryRemaining / 60);
        const s = expiryRemaining % 60;
        lbl.textContent = expiryRemaining > 0 ? `Expires in ${m}:${String(s).padStart(2, '0')}` : 'OTP expired — request a new code';
      }
      if (expiryRemaining === 0 && expiryTimer) {
        clearInterval(expiryTimer);
        expiryTimer = null;
      }
    }, 1000);
  }

  function paint() {
    const prodNoSms = state.health?.isProduction && !state.health?.smsConfigured;
    const countryOptions = COUNTRY_CODES.map(
      (c) => `<option value="${c.code}" ${c.code === countryCode ? 'selected' : ''}>${c.flag} ${c.code}</option>`
    ).join('');

    container.innerHTML = `
      <div class="auth-screen">
        <aside class="auth-hero">
          <div class="flex items-center gap-3">
            <div class="brand-mark" style="width:44px;height:44px;">${ICONS.brandLogo}</div>
            <div>
              <div style="font-size:20px;font-weight:800;letter-spacing:-0.025em;">PulseAttend</div>
              <div style="font-size:12px;opacity:0.72;">Smart Workforce Attendance PWA</div>
            </div>
          </div>

          <div>
            <h1 class="auth-hero-title">Attendance reimagined with speed, trust, and zero friction.</h1>
            <p class="auth-hero-sub">
              Every check-in is protected by mobile SMS OTP authentication, live front-camera liveness checks, biometric face matching, and GPS geofencing.
            </p>
            <div class="auth-feature-list">
              <div class="auth-feature">
                <div class="auth-feature-icon">${ICONS.phone}</div>
                <div><strong>Mandatory Phone + OTP Login</strong><br/><span style="opacity:0.75;font-size:12px;">6-digit SMS verification with resend guard &amp; +91 default</span></div>
              </div>
              <div class="auth-feature">
                <div class="auth-feature-icon">${ICONS.scanFace}</div>
                <div><strong>Live Liveness &amp; Face Matching</strong><br/><span style="opacity:0.75;font-size:12px;">Blink &amp; head-turn verification — gallery uploads blocked</span></div>
              </div>
              <div class="auth-feature">
                <div class="auth-feature-icon">${ICONS.mapPin}</div>
                <div><strong>GPS Geofence &amp; Real-Time Cards</strong><br/><span style="opacity:0.75;font-size:12px;">Instant On Time, Late, Half-Day &amp; Outside Geofence feedback</span></div>
              </div>
            </div>
          </div>

          <div style="font-size:12px;opacity:0.65;">
            Mode: ${state.health?.isProduction ? 'Production Security Enforced' : 'Development Environment'} • Encrypted Biometrics (AES-256-GCM)
          </div>
        </aside>

        <main class="auth-panel">
          <div class="auth-card">
            <div class="flex items-center justify-between mb-4">
              <div class="flex items-center gap-2">
                <div class="brand-mark" style="width:36px;height:36px;">${ICONS.brandLogo}</div>
                <div>
                  <div style="font-weight:800;font-size:16px;">PulseAttend</div>
                  <div style="font-size:11px;color:var(--text-muted);">Employee &amp; HR Portal</div>
                </div>
              </div>
              <span class="badge ${state.health?.isProduction ? 'badge-emerald' : 'badge-amber'}">
                <span class="badge-dot"></span>${state.health?.isProduction ? 'Production' : 'Dev Mode'}
              </span>
            </div>

            ${prodNoSms ? `
              <div class="alert alert-warning mb-4">
                ${ICONS.alert}
                <div>
                  <strong>SMS OTP provider not configured yet.</strong><br/>
                  Production mode strictly blocks mocked/bypassed OTPs. Configure MSG91, Twilio, Fast2SMS, or a Webhook in <code>.env</code> to enable logins.
                </div>
              </div>
            ` : ''}

            ${!state.health?.isProduction && state.health?.devConsoleOtpEnabled ? `
              <div class="alert alert-info mb-4">
                ${ICONS.shield}
                <div>
                  <strong>Dev mode active:</strong> SMS OTPs are printed to the server console (never bypassed or returned in API responses).
                </div>
              </div>
            ` : ''}

            ${step === 'phone' ? `
              <h2 style="font-size:22px;font-weight:800;letter-spacing:-0.025em;margin:0 0 6px;">Sign in with your mobile</h2>
              <p style="font-size:13.5px;color:var(--text-muted);margin:0 0 22px;">
                We’ll send a 6-digit one-time passcode (OTP) to your registered work phone number.
              </p>

              <form id="phone-form" class="flex-col gap-3">
                <div class="field">
                  <label class="field-label" for="auth-phone">Mobile Phone Number</label>
                  <div class="phone-group">
                    <select id="auth-country" class="select" aria-label="Country code">
                      ${countryOptions}
                    </select>
                    <input id="auth-phone" class="input mono" type="tel" inputmode="numeric" autocomplete="tel-national"
                      placeholder="98765 43210" value="${escapeHTML(phoneNumber)}" required maxlength="14" />
                  </div>
                </div>

                ${errorMsg ? `
                  <div class="alert alert-error" role="alert">
                    ${ICONS.alert}
                    <div>
                      <strong>${escapeHTML(errorCode === 'SMS_PROVIDER_NOT_CONFIGURED' ? 'SMS Gateway Required' : 'Unable to send OTP')}</strong><br/>
                      ${escapeHTML(errorMsg)}
                    </div>
                  </div>
                ` : ''}

                <button type="submit" class="btn btn-primary btn-lg w-full mt-2" ${busy ? 'disabled' : ''}>
                  ${busy ? '<span class="spinner"></span> Sending OTP…' : 'Send 6-Digit OTP'}
                </button>
              </form>

              <div style="margin-top:20px;padding-top:16px;border-top:1px solid var(--border);font-size:12px;color:var(--text-muted);line-height:1.5;">
                First time logging in? You’ll complete a quick <strong>3-angle live face enrollment</strong> right after OTP verification.
              </div>
            ` : `
              <button type="button" id="back-to-phone" class="btn btn-ghost btn-sm" style="margin-left:-10px;margin-bottom:8px;">
                ${ICONS.chevronLeft} Change number
              </button>
              <h2 style="font-size:22px;font-weight:800;letter-spacing:-0.025em;margin:0 0 6px;">Enter 6-digit OTP</h2>
              <p style="font-size:13.5px;color:var(--text-muted);margin:0 0 6px;">
                Sent to <strong class="mono">${escapeHTML(phoneMasked || `${countryCode} ${phoneNumber}`)}</strong>
              </p>
              <div id="otp-expiry-label" class="mono" style="font-size:12px;color:var(--brand-text);font-weight:600;margin-bottom:10px;">
                Expires in 5:00
              </div>

              <form id="otp-form">
                <div class="otp-grid" role="group" aria-label="6-digit OTP code">
                  ${[0, 1, 2, 3, 4, 5].map((i) => `<input type="text" inputmode="numeric" maxlength="1" class="otp-box" data-idx="${i}" aria-label="Digit ${i + 1}" />`).join('')}
                </div>

                ${errorMsg ? `
                  <div class="alert alert-error mb-3" role="alert">
                    ${ICONS.alert}
                    <div>${escapeHTML(errorMsg)}</div>
                  </div>
                ` : ''}

                <button type="submit" class="btn btn-primary btn-lg w-full mt-2" ${busy ? 'disabled' : ''}>
                  ${busy ? '<span class="spinner"></span> Verifying…' : 'Verify &amp; Continue'}
                </button>
              </form>

              <div class="flex items-center justify-between mt-4" style="font-size:12.5px;">
                <span style="color:var(--text-muted);">Didn’t receive the SMS?</span>
                <button type="button" id="resend-otp-btn" class="btn btn-ghost btn-sm" style="color:var(--brand-text);" ${resendRemaining > 0 ? 'disabled' : ''}>
                  ${resendRemaining > 0 ? `Resend OTP in ${resendRemaining}s` : 'Resend OTP'}
                </button>
              </div>
            `}
          </div>
        </main>
      </div>
    `;

    bindEvents();
  }

  function bindEvents() {
    if (step === 'phone') {
      const form = container.querySelector('#phone-form');
      const ccSel = container.querySelector('#auth-country');
      const phInput = container.querySelector('#auth-phone');
      ccSel?.addEventListener('change', (e) => { countryCode = e.target.value; });
      phInput?.addEventListener('input', (e) => {
        phoneNumber = e.target.value.replace(/[^\d\s-]/g, '');
      });

      form?.addEventListener('submit', async (e) => {
        e.preventDefault();
        errorMsg = '';
        errorCode = '';
        const digits = phoneNumber.replace(/\D/g, '');
        if (digits.length < 6) {
          errorMsg = 'Please enter a valid mobile number (at least 6 digits).';
          paint();
          return;
        }
        busy = true;
        paint();
        try {
          const res = await api.sendOtp(countryCode, digits);
          challengeId = res.challengeId;
          phoneMasked = res.phoneMasked;
          step = 'otp';
          busy = false;
          errorMsg = '';
          paint();
          startCountdowns(res.resendAfterSec || 30, res.expiresInSec || 300);
          toast('6-digit OTP sent to your mobile number', 'success');
          setTimeout(() => container.querySelector('.otp-box[data-idx="0"]')?.focus(), 60);
        } catch (err) {
          busy = false;
          errorMsg = err.message;
          errorCode = err.code || '';
          paint();
        }
      });
    } else {
      const boxes = [...container.querySelectorAll('.otp-box')];
      boxes.forEach((box, idx) => {
        box.addEventListener('input', (e) => {
          const val = e.target.value.replace(/\D/g, '');
          e.target.value = val.slice(-1);
          if (val && idx < 5) boxes[idx + 1].focus();
        });
        box.addEventListener('keydown', (e) => {
          if (e.key === 'Backspace' && !box.value && idx > 0) {
            boxes[idx - 1].focus();
          }
        });
        box.addEventListener('paste', (e) => {
          e.preventDefault();
          const pasted = (e.clipboardData?.getData('text') || '').replace(/\D/g, '').slice(0, 6);
          pasted.split('').forEach((ch, i) => {
            if (boxes[i]) boxes[i].value = ch;
          });
          boxes[Math.min(5, pasted.length)]?.focus();
        });
      });

      container.querySelector('#back-to-phone')?.addEventListener('click', () => {
        clearTimers();
        step = 'phone';
        errorMsg = '';
        paint();
      });

      container.querySelector('#resend-otp-btn')?.addEventListener('click', async () => {
        if (resendRemaining > 0) return;
        errorMsg = '';
        try {
          const res = await api.sendOtp(countryCode, phoneNumber.replace(/\D/g, ''));
          challengeId = res.challengeId;
          phoneMasked = res.phoneMasked;
          startCountdowns(res.resendAfterSec || 30, res.expiresInSec || 300);
          toast('A new 6-digit OTP has been sent', 'success');
        } catch (err) {
          errorMsg = err.message;
          paint();
        }
      });

      container.querySelector('#otp-form')?.addEventListener('submit', async (e) => {
        e.preventDefault();
        const code = boxes.map((b) => b.value).join('');
        if (code.length !== 6) {
          errorMsg = 'Please enter all 6 digits of your OTP.';
          paint();
          return;
        }
        errorMsg = '';
        busy = true;
        paint();
        try {
          const res = await api.verifyOtp(countryCode, phoneNumber.replace(/\D/g, ''), code, challengeId);
          clearTimers();
          setToken(res.token);
          state.user = res.user;
          state.settings = res.settings;
          state.needsFaceEnrollment = res.needsFaceEnrollment;
          toast(`Welcome, ${res.user.name.split(' ')[0]}!`, 'success');
          onAuthenticated(res);
        } catch (err) {
          busy = false;
          errorMsg = err.message;
          errorCode = err.code || '';
          paint();
        }
      });
    }
  }

  paint();
  return clearTimers;
}
