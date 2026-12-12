import {
  ALARM_MODES,
  DEFAULT_ALARM_CATEGORIES,
  FEEDBACK_FORM_URL,
  LEAD_TIME_OPTIONS
} from '../constants.js';
import { state } from '../state.js';
import { saveAlarmSettings } from '../storage.js';
import { $, $$, escapeHtml, icon } from '../utils.js';

function categoryCardHtml(cat) {
  const modeOptions = ALARM_MODES.map((m) => (
    `<option value="${escapeHtml(m.value)}"${cat.mode === m.value ? ' selected' : ''}>${escapeHtml(m.label)}</option>`
  )).join('');

  const leadChips = LEAD_TIME_OPTIONS.map((opt) => {
    const checked = Array.isArray(cat.leadHours) && cat.leadHours.includes(opt.hours);
    return `<label class="lead-chip${checked ? ' is-checked' : ''}">
      <input type="checkbox" data-cat-lead="${escapeHtml(cat.id)}" value="${opt.hours}"${checked ? ' checked' : ''}>
      ${escapeHtml(opt.label)}
    </label>`;
  }).join('');

  const keywordControl = cat.id === 'universal'
    ? '<div class="setting-static-note">Kategori fallback untuk semua tugas yang tidak cocok dengan kata kunci kategori lain.</div>'
    : `<input type="text" class="setting-input" data-cat-keywords="${escapeHtml(cat.id)}" value="${escapeHtml(cat.keywords || '')}" placeholder="Pisahkan kata kunci dengan koma...">`;

  return `<article class="panel alarm-setting-card">
    <div class="alarm-setting-card__head">
      <div>
        <span class="category-pill category-pill--${escapeHtml(cat.id)}">${escapeHtml(cat.name)}</span>
        <p class="alarm-setting-card__desc">${escapeHtml(cat.description)}</p>
      </div>
      <label class="switch-label">
        <input type="checkbox" data-cat-enabled="${escapeHtml(cat.id)}"${cat.enabled ? ' checked' : ''}>
        Aktif
      </label>
    </div>
    <div class="alarm-setting-card__body">
      <div class="setting-field">
        <label for="mode-${escapeHtml(cat.id)}">Mode Intervensi Alarm</label>
        <select id="mode-${escapeHtml(cat.id)}" class="course-filter" data-cat-mode="${escapeHtml(cat.id)}">
          ${modeOptions}
        </select>
      </div>
      <div class="setting-field">
        <label>Jadwal Pengingat Sebelum Tenggat</label>
        <div class="lead-chips">${leadChips}</div>
      </div>
      <div class="setting-field">
        <label>Kata Kunci Deteksi Otomatis</label>
        ${keywordControl}
      </div>
    </div>
  </article>`;
}

export function renderSettingsView(container, { onNotify, onTestAlarm } = {}) {
  container.innerHTML = `
    <div class="settings-header-bar">
      <p>Sesuaikan intensitas alarm, jadwal pengingat, dan kata kunci otomatis untuk setiap kategori tugas. Perubahan tersimpan otomatis di browser Anda.</p>
      <div class="settings-header-actions">
        ${onTestAlarm ? `<button id="test-alarm-now" class="button button--secondary button--small" type="button">${icon('bell')} Uji Layar Kunci</button>` : ''}
        <button id="reset-alarm-settings" class="button button--secondary button--small" type="button">Reset Default</button>
      </div>
    </div>
    <div class="settings-grid">
      ${state.alarmSettings.map(categoryCardHtml).join('')}
    </div>
    <section class="panel feedback-panel">
      <div>
        <h2>Masukan & Laporan Bug Buff LMS</h2>
        <p>Punya saran fitur anti-prokrastinasi baru atau menemukan kendala saat sinkronisasi LMS Tel-U? Sampaikan melalui formulir evaluasi.</p>
      </div>
      <a class="button button--primary" href="${escapeHtml(FEEDBACK_FORM_URL)}" target="_blank" rel="noopener noreferrer">Kirim Masukan ↗</a>
    </section>
  `;

  const persist = (message = null) => {
    saveAlarmSettings(state.alarmSettings);
    if (message && onNotify) onNotify(message);
  };

  $$('[data-cat-enabled]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const target = state.alarmSettings.find((c) => c.id === checkbox.dataset.catEnabled);
      if (!target) return;
      target.enabled = checkbox.checked;
      persist(`Alarm ${target.name} ${target.enabled ? 'diaktifkan' : 'dinonaktifkan'}.`);
    });
  });

  $$('[data-cat-mode]').forEach((select) => {
    select.addEventListener('change', () => {
      const target = state.alarmSettings.find((c) => c.id === select.dataset.catMode);
      if (!target) return;
      target.mode = select.value;
      persist(`Mode alarm ${target.name} diperbarui.`);
    });
  });

  $$('[data-cat-lead]').forEach((checkbox) => {
    checkbox.addEventListener('change', () => {
      const catId = checkbox.dataset.catLead;
      const hours = Number(checkbox.value);
      const target = state.alarmSettings.find((c) => c.id === catId);
      if (!target || !Number.isFinite(hours)) return;

      const nextHours = new Set(target.leadHours || []);
      if (checkbox.checked) {
        nextHours.add(hours);
      } else {
        nextHours.delete(hours);
      }
      target.leadHours = [...nextHours].sort((a, b) => b - a);
      checkbox.closest('.lead-chip')?.classList.toggle('is-checked', checkbox.checked);
      persist(`Jadwal pengingat ${target.name} diperbarui.`);
    });
  });

  $$('[data-cat-keywords]').forEach((input) => {
    input.addEventListener('change', () => {
      const target = state.alarmSettings.find((c) => c.id === input.dataset.catKeywords);
      if (!target) return;
      target.keywords = input.value.trim();
      persist(`Kata kunci ${target.name} disimpan.`);
    });
  });

  $('#reset-alarm-settings')?.addEventListener('click', () => {
    state.alarmSettings = structuredClone(DEFAULT_ALARM_CATEGORIES);
    saveAlarmSettings(state.alarmSettings);
    renderSettingsView(container, { onNotify, onTestAlarm });
    onNotify?.('Pengaturan alarm dikembalikan ke default.');
  });

  $('#test-alarm-now')?.addEventListener('click', () => {
    onTestAlarm?.();
  });
}
