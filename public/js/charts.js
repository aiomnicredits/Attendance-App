export function renderDonutChart(segments, { size = 148, stroke = 16, centerValue = '0%', centerLabel = 'Rate' } = {}) {
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const total = segments.reduce((s, seg) => s + Math.max(0, seg.value || 0), 0) || 1;

  let offset = 0;
  const arcs = segments
    .filter((s) => s.value > 0)
    .map((seg) => {
      const len = (seg.value / total) * circ;
      const el = `<circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${seg.color}" stroke-width="${stroke}" stroke-dasharray="${len.toFixed(2)} ${circ.toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" stroke-linecap="butt" transform="rotate(-90 ${size / 2} ${size / 2})"/>`;
      offset += len;
      return el;
    })
    .join('');

  return `
    <div style="position:relative;width:${size}px;height:${size}px;flex-shrink:0;">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="var(--bg-subtle)" stroke-width="${stroke}"/>
        ${arcs}
      </svg>
      <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;">
        <div class="tabular" style="font-size:24px;font-weight:800;letter-spacing:-0.03em;">${centerValue}</div>
        <div style="font-size:11px;font-weight:600;color:var(--text-muted);">${centerLabel}</div>
      </div>
    </div>
  `;
}

export function renderHourlyBarChart(hourly) {
  const max = Math.max(4, ...hourly.map((h) => h.onTime + h.late));
  const bars = hourly
    .map((h) => {
      const total = h.onTime + h.late;
      const onH = Math.round((h.onTime / max) * 100);
      const lateH = Math.round((h.late / max) * 100);
      return `
        <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;min-width:22px;">
          <div style="width:100%;max-width:26px;height:124px;display:flex;flex-direction:column-reverse;gap:2px;background:var(--bg-subtle);border-radius:8px;padding:3px;justify-content:flex-start;" title="${h.label}: ${h.onTime} On Time, ${h.late} Late">
            ${onH > 0 ? `<div style="height:${onH}%;background:var(--emerald);border-radius:5px;transition:height .4s ease;"></div>` : ''}
            ${lateH > 0 ? `<div style="height:${lateH}%;background:var(--amber);border-radius:5px;transition:height .4s ease;"></div>` : ''}
          </div>
          <span class="mono" style="font-size:10px;color:var(--text-muted);">${h.label.slice(0, 2)}h</span>
          <span class="tabular" style="font-size:10px;font-weight:700;color:${total > 0 ? 'var(--text)' : 'var(--text-faint)'};">${total || ''}</span>
        </div>
      `;
    })
    .join('');

  return `<div style="display:flex;align-items:flex-end;gap:8px;overflow-x:auto;padding-bottom:4px;">${bars}</div>`;
}

export function renderTrendSparkBars(trend) {
  const max = Math.max(4, ...trend.map((t) => t.present));
  return `
    <div style="display:flex;align-items:flex-end;gap:10px;height:120px;">
      ${trend
        .map((t) => {
          const pct = Math.max(6, Math.round((t.present / max) * 100));
          return `
            <div style="flex:1;display:flex;flex-direction:column;align-items:center;gap:6px;height:100%;justify-content:flex-end;">
              <span class="tabular" style="font-size:10.5px;font-weight:700;color:var(--text-secondary);">${t.present}</span>
              <div style="width:100%;max-width:34px;height:${pct}%;background:var(--brand-grad);border-radius:8px 8px 4px 4px;opacity:${t.present > 0 ? 1 : 0.22};transition:height .4s ease;" title="${t.date}: ${t.present} present (${t.late} late)"></div>
              <span style="font-size:11px;font-weight:600;color:var(--text-muted);">${t.label}</span>
            </div>
          `;
        })
        .join('')}
    </div>
  `;
}

export function renderConfidenceMiniRing(percent) {
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const color = p >= 80 ? 'var(--emerald)' : p >= 65 ? 'var(--amber)' : 'var(--rose)';
  const r = 9;
  const c = 2 * Math.PI * r;
  const dash = (p / 100) * c;
  return `
    <span class="badge" style="background:var(--bg-subtle);border:1px solid var(--border);color:var(--text);padding:3px 9px 3px 5px;">
      <svg width="20" height="20" viewBox="0 0 24 24">
        <circle cx="12" cy="12" r="${r}" fill="none" stroke="var(--border-strong)" stroke-width="2.5"/>
        <circle cx="12" cy="12" r="${r}" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="${dash.toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 12 12)" stroke-linecap="round"/>
      </svg>
      <span class="mono" style="font-size:11px;font-weight:700;">${p ? p.toFixed(1) + '%' : 'N/A'}</span>
    </span>
  `;
}
