import { api } from '../api.js';
import { state } from '../state.js';
import { escapeHTML, formatDateShort, ICONS, requestCurrentGps } from '../utils.js';

export function renderAdminSettings(container, { toast }) {
  let tab = 'geofence'; // 'geofence' | 'rules' | 'holidays' | 'sms'
  let data = null;

  function paint() {
    const s = data?.settings || {};
    const geo = s.geofence || {};
    const rules = s.rules || {};
    const sms = data?.sms || {};
    const holidays = data?.holidays || [];
    const shifts = data?.shifts || [];

    container.innerHTML = `
      <div class="flex-col gap-4" style="max-width:860px;">
        <div class="segmented" style="flex-wrap:wrap;">
          <button type="button" class="seg-btn ${tab === 'geofence' ? 'active' : ''}" data-t="geofence">Office Geofence</button>
          <button type="button" class="seg-btn ${tab === 'rules' ? 'active' : ''}" data-t="rules">Rules &amp; Shifts</button>
          <button type="button" class="seg-btn ${tab === 'holidays' ? 'active' : ''}" data-t="holidays">Holidays (${holidays.length})</button>
          <button type="button" class="seg-btn ${tab === 'sms' ? 'active' : ''}" data-t="sms">SMS OTP Provider</button>
        </div>

        ${tab === 'geofence' ? `
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Office Geofence Configuration</div>
                <div class="card-sub">Tag check-ins as Outside Geofence when employees punch beyond the radius</div>
              </div>
              <label class="switch">
                <input type="checkbox" id="set-geo-enabled" ${geo.enabled ? 'checked' : ''} />
                <span class="switch-track"></span>
              </label>
            </div>
            <form id="geo-form" class="flex-col gap-3">
              <div class="field">
                <label class="field-label">Office Name</label>
                <input id="set-geo-name" class="input" value="${escapeHTML(geo.officeName || 'HQ Office')}" required />
              </div>
              <div class="grid grid-2">
                <div class="field">
                  <label class="field-label">Latitude</label>
                  <input id="set-geo-lat" type="number" step="0.000001" class="input mono" value="${geo.lat ?? ''}" required />
                </div>
                <div class="field">
                  <label class="field-label">Longitude</label>
                  <input id="set-geo-lng" type="number" step="0.000001" class="input mono" value="${geo.lng ?? ''}" required />
                </div>
              </div>
              <div class="field">
                <label class="field-label">Allowed Radius: <strong class="mono" id="rad-val">${geo.radiusMeters || 200}m</strong></label>
                <input id="set-geo-radius" type="range" min="50" max="2000" step="25" value="${geo.radiusMeters || 200}" />
              </div>
              <div class="flex items-center justify-between" style="padding:10px 12px;background:var(--bg-subtle);border-radius:12px;">
                <span style="font-size:13px;font-weight:500;">Allow punch outside fence (flagged as Outside Geofence)</span>
                <label class="switch">
                  <input type="checkbox" id="set-allow-outside" ${rules.allowOutsideGeofencePunch !== false ? 'checked' : ''} />
                  <span class="switch-track"></span>
                </label>
              </div>
              <div class="flex gap-2 mt-2 flex-wrap">
                <button type="button" id="use-my-gps" class="btn btn-secondary">${ICONS.mapPin} Use My Current GPS</button>
                <button type="submit" class="btn btn-primary">Save Geofence</button>
              </div>
            </form>
          </section>
        ` : tab === 'rules' ? `
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Attendance &amp; Biometric Rules</div>
                <div class="card-sub">Grace period, half-day threshold, and face match sensitivity</div>
              </div>
            </div>
            <form id="rules-form" class="flex-col gap-3">
              <div class="grid grid-3">
                <div class="field">
                  <label class="field-label">Late Grace Period (min)</label>
                  <input id="r-grace" type="number" min="0" max="120" class="input mono" value="${rules.lateGraceMinutes ?? 15}" />
                </div>
                <div class="field">
                  <label class="field-label">Half-Day Late After (min)</label>
                  <input id="r-hd-after" type="number" min="30" max="360" class="input mono" value="${rules.halfDayAfterMinutes ?? 120}" />
                </div>
                <div class="field">
                  <label class="field-label">Min Hours for Full Day</label>
                  <input id="r-hd-hrs" type="number" min="1" max="8" step="0.5" class="input mono" value="${rules.halfDayMinHours ?? 4}" />
                </div>
              </div>
              <div class="field">
                <label class="field-label">Face Match Max Distance (strict 0.40 – relaxed 0.60): <strong class="mono">${rules.faceMatchMaxDistance ?? 0.52}</strong></label>
                <input id="r-face-dist" type="number" min="0.35" max="0.68" step="0.01" class="input mono" value="${rules.faceMatchMaxDistance ?? 0.52}" />
              </div>
              <button type="submit" class="btn btn-primary" style="align-self:flex-start;">Save Rules</button>
            </form>
          </section>

          <section class="card">
            <div class="card-header">
              <div class="card-title">Configured Shifts</div>
            </div>
            <div class="grid grid-3 mb-4">
              ${shifts.map((sh) => `
                <div class="result-meta-item">
                  <div style="font-weight:700;font-size:13.5px;">${escapeHTML(sh.name)}</div>
                  <div class="mono" style="font-size:12px;color:var(--text-muted);margin-top:3px;">${escapeHTML(sh.startTime)} – ${escapeHTML(sh.endTime)}</div>
                  <div style="font-size:11.5px;color:var(--text-faint);margin-top:2px;">Grace: ${sh.graceMinutes}m</div>
                </div>
              `).join('')}
            </div>
            <form id="shift-form" class="flex items-end gap-2 flex-wrap">
              <div class="field" style="flex:2;min-width:150px;"><label class="field-label">Shift Name</label><input id="sh-name" class="input" placeholder="Night Shift" required /></div>
              <div class="field" style="min-width:110px;"><label class="field-label">Start</label><input id="sh-start" type="time" class="input mono" value="14:00" required /></div>
              <div class="field" style="min-width:110px;"><label class="field-label">End</label><input id="sh-end" type="time" class="input mono" value="23:00" required /></div>
              <button type="submit" class="btn btn-secondary">${ICONS.plus} Add Shift</button>
            </form>
          </section>
        ` : tab === 'holidays' ? `
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Holiday Calendar</div>
                <div class="card-sub">Automatically reflected on every employee's monthly grid</div>
              </div>
            </div>
            <form id="hol-form" class="flex items-end gap-2 flex-wrap mb-4">
              <div class="field" style="min-width:150px;"><label class="field-label">Date</label><input id="hol-date" type="date" class="input" required /></div>
              <div class="field" style="flex:2;min-width:160px;"><label class="field-label">Holiday Name</label><input id="hol-name" class="input" placeholder="e.g., Sankranti" required /></div>
              <div class="field" style="min-width:120px;">
                <label class="field-label">Type</label>
                <select id="hol-type" class="select"><option>Public</option><option>National</option><option>Festival</option><option>Optional</option></select>
              </div>
              <button type="submit" class="btn btn-primary">${ICONS.plus} Add</button>
            </form>
            <div class="flex-col gap-2">
              ${holidays.map((h) => `
                <div class="card-compact flex items-center justify-between gap-2" style="background:var(--bg-subtle);border:1px solid var(--border);">
                  <div class="flex items-center gap-3">
                    <span class="badge badge-violet">${escapeHTML(formatDateShort(h.date))}</span>
                    <strong style="font-size:13.5px;">${escapeHTML(h.name)}</strong>
                    <span style="font-size:11.5px;color:var(--text-muted);">${escapeHTML(h.type)}</span>
                  </div>
                  <button type="button" class="btn btn-ghost btn-sm" data-del-hol="${h.id}" style="color:var(--rose-text);">Remove</button>
                </div>
              `).join('')}
            </div>
          </section>
        ` : `
          <section class="card">
            <div class="card-header">
              <div>
                <div class="card-title">SMS OTP Provider Settings</div>
                <div class="card-sub">Required in production mode — secrets are encrypted with AES-256-GCM</div>
              </div>
              <span class="badge ${sms.configured ? 'badge-emerald' : 'badge-amber'}">${sms.configured ? 'Configured' : 'Not Configured'}</span>
            </div>
            ${sms.envControlled ? `
              <div class="alert alert-info mb-3">${ICONS.shield}<div>SMS provider is currently overridden by environment variables (<code>SMS_PROVIDER</code>).</div></div>
            ` : ''}
            <form id="sms-form" class="flex-col gap-3">
              <div class="field">
                <label class="field-label">Active SMS Provider</label>
                <select id="sms-provider" class="select">
                  <option value="none" ${sms.provider === 'none' ? 'selected' : ''}>Disabled / None</option>
                  <option value="msg91" ${sms.provider === 'msg91' ? 'selected' : ''}>MSG91 (India +91)</option>
                  <option value="twilio" ${sms.provider === 'twilio' ? 'selected' : ''}>Twilio (International)</option>
                  <option value="fast2sms" ${sms.provider === 'fast2sms' ? 'selected' : ''}>Fast2SMS (India)</option>
                  <option value="webhook" ${sms.provider === 'webhook' ? 'selected' : ''}>Custom HTTPS Webhook</option>
                </select>
              </div>
              <div class="grid grid-2">
                <div class="field"><label class="field-label">MSG91 Auth Key</label><input id="sms-msg91-key" class="input mono" placeholder="${sms.msg91AuthKeyMasked || 'Enter Auth Key'}" /></div>
                <div class="field"><label class="field-label">MSG91 Template ID</label><input id="sms-msg91-tpl" class="input mono" value="${escapeHTML(sms.msg91TemplateId || '')}" /></div>
              </div>
              <div class="grid grid-3">
                <div class="field"><label class="field-label">Twilio Account SID</label><input id="sms-tw-sid" class="input mono" placeholder="${sms.twilioAccountSidMasked || 'AC...'}" /></div>
                <div class="field"><label class="field-label">Twilio Auth Token</label><input id="sms-tw-tok" class="input mono" placeholder="${sms.twilioAuthTokenMasked || 'Enter Token'}" /></div>
                <div class="field"><label class="field-label">Twilio From #</label><input id="sms-tw-from" class="input mono" value="${escapeHTML(sms.twilioFromNumber || '')}" placeholder="+1..." /></div>
              </div>
              <div class="grid grid-2">
                <div class="field"><label class="field-label">Fast2SMS API Key</label><input id="sms-f2-key" class="input mono" placeholder="${sms.fast2smsApiKeyMasked || 'Enter API Key'}" /></div>
                <div class="field"><label class="field-label">Webhook URL</label><input id="sms-wh-url" class="input mono" value="${escapeHTML(sms.webhookUrl || '')}" placeholder="https://..." /></div>
              </div>
              <button type="submit" class="btn btn-primary mt-2" style="align-self:flex-start;">Save SMS Provider</button>
            </form>
          </section>
        `}
      </div>
    `;

    container.querySelectorAll('.seg-btn').forEach((b) => {
      b.addEventListener('click', () => { tab = b.dataset.t; paint(); });
    });

    container.querySelector('#set-geo-radius')?.addEventListener('input', (e) => {
      const lbl = container.querySelector('#rad-val');
      if (lbl) lbl.textContent = `${e.target.value}m`;
    });

    container.querySelector('#use-my-gps')?.addEventListener('click', async () => {
      const g = await requestCurrentGps();
      if (!g.ok) return toast(g.error, 'error');
      container.querySelector('#set-geo-lat').value = g.location.lat;
      container.querySelector('#set-geo-lng').value = g.location.lng;
      toast('Captured current GPS coordinates', 'success');
    });

    container.querySelector('#geo-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.updateSettings({
          geofence: {
            enabled: container.querySelector('#set-geo-enabled').checked,
            officeName: container.querySelector('#set-geo-name').value.trim(),
            lat: Number(container.querySelector('#set-geo-lat').value),
            lng: Number(container.querySelector('#set-geo-lng').value),
            radiusMeters: Number(container.querySelector('#set-geo-radius').value),
          },
          rules: {
            ...data.settings.rules,
            allowOutsideGeofencePunch: container.querySelector('#set-allow-outside').checked,
          },
        });
        state.settings = res.settings;
        toast('Geofence updated', 'success');
        load();
      } catch (err) { toast(err.message, 'error'); }
    });

    container.querySelector('#rules-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        const res = await api.updateSettings({
          rules: {
            ...data.settings.rules,
            lateGraceMinutes: Number(container.querySelector('#r-grace').value),
            halfDayAfterMinutes: Number(container.querySelector('#r-hd-after').value),
            halfDayMinHours: Number(container.querySelector('#r-hd-hrs').value),
            faceMatchMaxDistance: Number(container.querySelector('#r-face-dist').value),
          },
        });
        state.settings = res.settings;
        toast('Attendance rules saved', 'success');
        load();
      } catch (err) { toast(err.message, 'error'); }
    });

    container.querySelector('#shift-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.createShift({
          name: container.querySelector('#sh-name').value.trim(),
          startTime: container.querySelector('#sh-start').value,
          endTime: container.querySelector('#sh-end').value,
        });
        toast('Shift added', 'success');
        load();
      } catch (err) { toast(err.message, 'error'); }
    });

    container.querySelector('#hol-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.createHoliday({
          date: container.querySelector('#hol-date').value,
          name: container.querySelector('#hol-name').value.trim(),
          type: container.querySelector('#hol-type').value,
        });
        toast('Holiday added', 'success');
        load();
      } catch (err) { toast(err.message, 'error'); }
    });

    container.querySelectorAll('[data-del-hol]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        try {
          await api.deleteHoliday(btn.dataset.delHol);
          toast('Holiday removed', 'success');
          load();
        } catch (err) { toast(err.message, 'error'); }
      });
    });

    container.querySelector('#sms-form')?.addEventListener('submit', async (e) => {
      e.preventDefault();
      try {
        await api.updateSettings({
          sms: {
            provider: container.querySelector('#sms-provider').value,
            msg91AuthKey: container.querySelector('#sms-msg91-key').value.trim(),
            msg91TemplateId: container.querySelector('#sms-msg91-tpl').value.trim(),
            twilioAccountSid: container.querySelector('#sms-tw-sid').value.trim(),
            twilioAuthToken: container.querySelector('#sms-tw-tok').value.trim(),
            twilioFromNumber: container.querySelector('#sms-tw-from').value.trim(),
            fast2smsApiKey: container.querySelector('#sms-f2-key').value.trim(),
            webhookUrl: container.querySelector('#sms-wh-url').value.trim(),
          },
        });
        toast('SMS OTP provider settings saved', 'success');
        load();
      } catch (err) { toast(err.message, 'error'); }
    });
  }

  async function load() {
    container.innerHTML = `<div class="skeleton" style="height:260px;border-radius:22px;"></div>`;
    try {
      data = await api.getSettings();
      paint();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  load();
}
