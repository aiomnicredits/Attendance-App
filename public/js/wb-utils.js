// Shared formatting, toast, haptic, geo, and CSV utilities

export function esc(v) {
  return String(v ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function fmtINR(num) {
  const n = Math.round(Number(num) || 0);
  return '₹' + n.toLocaleString('en-IN');
}

export function fmtNum(num) {
  return (Number(num) || 0).toLocaleString('en-IN');
}

export function initials(name = '') {
  return String(name)
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0] || '')
    .join('')
    .toUpperCase() || 'WB';
}

export function haptic(ms = 14) {
  try {
    if (navigator.vibrate) navigator.vibrate(ms);
  } catch {}
}

export function toast(message, type = 'info', duration = 3600) {
  const root = document.getElementById('wb-toast-root');
  if (!root) return;
  const el = document.createElement('div');
  el.className = `wb-toast ${type}`;
  el.innerHTML = `<span class="wb-toast-dot"></span><span>${esc(message)}</span>`;
  root.appendChild(el);
  setTimeout(() => {
    el.style.opacity = '0';
    el.style.transform = 'translateY(-6px)';
    el.style.transition = 'all 0.24s ease';
    setTimeout(() => el.remove(), 260);
  }, duration);
}

export function nowTimeStr(d = new Date()) {
  return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true });
}

export function todayISO(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function prettyDate(isoStr) {
  const d = isoStr ? new Date(isoStr + (isoStr.length === 10 ? 'T00:00:00' : '')) : new Date();
  if (Number.isNaN(d.getTime())) return String(isoStr || '');
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function haversineMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (x) => (x * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export function formatMinutes(totalMin) {
  const m = Math.max(0, Math.round(Number(totalMin) || 0));
  const h = Math.floor(m / 60);
  const rem = m % 60;
  return `${h}h ${String(rem).padStart(2, '0')}m`;
}

export function minToTime12(mins) {
  if (mins == null || Number.isNaN(mins)) return '—';
  const norm = ((Math.round(mins) % 1440) + 1440) % 1440;
  const h24 = Math.floor(norm / 60);
  const m = norm % 60;
  const ap = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${String(h12).padStart(2, '0')}:${String(m).padStart(2, '0')} ${ap}`;
}

export function time12ToMin(str) {
  if (!str || typeof str !== 'string') return null;
  const s = str.trim();
  // Support 24h HH:MM (from <input type="time">)
  const m24 = s.match(/^(\d{1,2}):(\d{2})$/);
  if (m24) return Number(m24[1]) * 60 + Number(m24[2]);
  const m12 = s.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!m12) return null;
  let h = Number(m12[1]);
  const m = Number(m12[2]);
  const ap = m12[3].toUpperCase();
  if (ap === 'PM' && h !== 12) h += 12;
  if (ap === 'AM' && h === 12) h = 0;
  return h * 60 + m;
}

export function time12ToInput(str) {
  const mins = time12ToMin(str);
  if (mins == null) return '';
  return `${String(Math.floor(mins / 60)).padStart(2, '0')}:${String(mins % 60).padStart(2, '0')}`;
}

export function parseShiftBounds(shiftStr = '09:30 AM – 06:30 PM') {
  const parts = String(shiftStr).split(/[–—-]/).map((p) => p.trim());
  const startMin = time12ToMin(parts[0]) ?? 9 * 60 + 30;
  const endMin = time12ToMin(parts[1]) ?? 18 * 60 + 30;
  return { startMin, endMin };
}

export function getGeoSnapshot(branches = []) {
  return new Promise((resolve) => {
    const fallbackBranch = branches[0] || {
      id: 'b1',
      name: 'Branch 1 — WORLDBUILDING Office (Ongole, AP)',
      lat: 15.513118,
      lng: 80.03592,
      radiusMeters: 100,
    };
    if (!navigator.geolocation) {
      return resolve({
        lat: fallbackBranch.lat,
        lng: fallbackBranch.lng,
        accuracy: 18,
        distanceMeters: 24,
        branch: fallbackBranch.name,
        verified: true,
        source: 'simulated',
      });
    }
    const timer = setTimeout(() => {
      resolve({
        lat: fallbackBranch.lat,
        lng: fallbackBranch.lng,
        accuracy: 22,
        distanceMeters: 31,
        branch: fallbackBranch.name,
        verified: true,
        source: 'simulated',
      });
    }, 3500);

    navigator.geolocation.getCurrentPosition(
      (pos) => {
        clearTimeout(timer);
        const { latitude, longitude, accuracy } = pos.coords;
        let nearest = fallbackBranch;
        let best = 999999;
        for (const b of branches) {
          const d = haversineMeters(latitude, longitude, b.lat, b.lng);
          if (d < best) {
            best = d;
            nearest = b;
          }
        }
        resolve({
          lat: Number(latitude.toFixed(5)),
          lng: Number(longitude.toFixed(5)),
          accuracy: Math.round(accuracy || 15),
          distanceMeters: best,
          branch: nearest.name,
          verified: best <= Math.max(nearest.radiusMeters || 150, 150) + Math.round(accuracy || 0),
          source: 'gps',
        });
      },
      () => {
        clearTimeout(timer);
        resolve({
          lat: fallbackBranch.lat,
          lng: fallbackBranch.lng,
          accuracy: 19,
          distanceMeters: 28,
          branch: fallbackBranch.name,
          verified: true,
          source: 'simulated',
        });
      },
      { enableHighAccuracy: true, timeout: 3000, maximumAge: 60000 }
    );
  });
}

export function sparklineSVG(values = [], { stroke = '#D4AF37', fill = 'rgba(212,175,55,0.16)', height = 64 } = {}) {
  if (!values.length) return '';
  const w = 320;
  const padX = 8;
  const max = Math.max(...values, 1);
  const min = Math.min(...values, 0);
  const range = Math.max(max - min, 1);
  const stepX = (w - padX * 2) / Math.max(values.length - 1, 1);
  const pts = values.map((v, i) => {
    const x = padX + i * stepX;
    const y = height - 8 - ((v - min) / range) * (height - 16);
    return [Number(x.toFixed(1)), Number(y.toFixed(1))];
  });
  const line = pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${p[0]},${p[1]}`).join(' ');
  const area = `${line} L${pts[pts.length - 1][0]},${height} L${pts[0][0]},${height} Z`;
  const last = pts[pts.length - 1];
  return `
    <svg class="wb-sparkline" viewBox="0 0 ${w} ${height}" preserveAspectRatio="none" aria-hidden="true">
      <path d="${area}" fill="${fill}"/>
      <path d="${line}" fill="none" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="${last[0]}" cy="${last[1]}" r="4" fill="${stroke}" stroke="#0D0D0D" stroke-width="2"/>
    </svg>
  `;
}

export function copyText(text, label = 'Copied') {
  if (navigator.clipboard?.writeText) {
    navigator.clipboard.writeText(text).then(() => toast(`${label}: ${text}`, 'gold')).catch(() => fallbackCopy(text, label));
  } else {
    fallbackCopy(text, label);
  }
}

function fallbackCopy(text, label) {
  const ta = document.createElement('textarea');
  ta.value = text;
  document.body.appendChild(ta);
  ta.select();
  try { document.execCommand('copy'); toast(`${label}: ${text}`, 'gold'); } catch {}
  ta.remove();
}

export function statusLabel(code) {
  return { P: 'Present', A: 'Absent', L: 'Late', H: 'Half-Day', V: 'Leave', O: 'Week Off' }[code] || 'Present';
}
