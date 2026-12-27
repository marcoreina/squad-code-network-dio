// Internationalization engine: en (default for new workspaces) and pt-BR dictionaries, t(), domain label helpers, and shell hydration.
import en from './locales/en.js';
import ptBR from './locales/pt-BR.js';

export const SUPPORTED_LANGS = ['en', 'pt-BR'];

let currentLang = 'en';

export const STRINGS = {
  'pt-BR': ptBR,
  en,
};

export function normalizeLang(v) {
  return v === 'pt-BR' ? 'pt-BR' : 'en';
}

export function lang() {
  return currentLang;
}

export function setLang(next) {
  currentLang = normalizeLang(next);
  if (typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.lang = currentLang;
  }
  return currentLang;
}

export function t(key, vars = null) {
  const dict = STRINGS[currentLang] || STRINGS.en;
  let out = dict[key] ?? STRINGS.en[key] ?? STRINGS['pt-BR'][key] ?? key;
  if (vars && typeof vars === 'object') {
    out = out.replace(/\{([A-Za-z0-9_]+)\}/g, (_, k) => (k in vars ? String(vars[k]) : `{${k}}`));
  }
  return out;
}

// Dynamic domain label helpers (keep stored workspace/enum keys unchanged while localizing UI display text).
export const statusLabel = k => (k && Object.hasOwn(STRINGS.en, `status.${k}`) ? t(`status.${k}`) : String(k || ''));
export const scopeLabel = k => (k && Object.hasOwn(STRINGS.en, `scope.${k}`) ? t(`scope.${k}`) : String(k || ''));
export const priorityLabel = k => (k && Object.hasOwn(STRINGS.en, `priority.${k}`) ? t(`priority.${k}`) : String(k || ''));
export const roleName = k => (k && Object.hasOwn(STRINGS.en, `role.${k}`) ? t(`role.${k}`) : String(k || ''));
export const roleGroupLabel = k => (k && Object.hasOwn(STRINGS.en, `roleGroup.${k}`) ? t(`roleGroup.${k}`) : String(k || ''));
export const toolInfoLabel = k => (k && Object.hasOwn(STRINGS.en, `tool.${k}`) ? t(`tool.${k}`) : String(k || ''));
export const permModeLabel = k => (k && Object.hasOwn(STRINGS.en, `perm.${k}`) ? t(`perm.${k}`) : String(k || ''));
export const stageLabel = k => (k && Object.hasOwn(STRINGS.en, `stage.${k}`) ? t(`stage.${k}`) : String(k || ''));
export const stageShort = k => (k && Object.hasOwn(STRINGS.en, `stage.${k}.short`) ? t(`stage.${k}.short`) : String(k || '').toUpperCase());
export const effortLabel = e => t(`effort.${e || 'default'}`);
export const effortDesc = e => t(`effort.${e || 'default'}.desc`);
// Claude may still answer with a Portuguese status when the app is in pt-BR: it is read as the canonical (English) one.
const PT_ADR_STATUS = { Proposto: 'Proposed', Aceito: 'Accepted', Rejeitado: 'Rejected', Depreciado: 'Deprecated', Descartado: 'Deprecated', Substituído: 'Superseded' };
export const adrStatusLabel = s => {
  const k = PT_ADR_STATUS[s] || s;
  return k && Object.hasOwn(STRINGS.en, `adrStatus.${k}`) ? t(`adrStatus.${k}`) : String(s || '');
};
export const slotLabel = slot => (slot && Object.hasOwn(STRINGS.en, `slot.${slot}`) ? t(`slot.${slot}`) : String(slot || ''));
export const opCatLabel = k => (k && Object.hasOwn(STRINGS.en, `opCat.${k}`) ? t(`opCat.${k}`) : String(k || ''));
export const opCatDesc = k => (k && Object.hasOwn(STRINGS.en, `opCat.${k}.desc`) ? t(`opCat.${k}.desc`) : '');
export const feFieldLabel = field => (field && Object.hasOwn(STRINGS.en, `fe.field.${field}`) ? t(`fe.field.${field}`) : String(field || ''));
export const joinList = list => (list.length > 1 ? list.slice(0, -1).join(', ') + t('common.and') + list.at(-1) : list[0] || '');

export function applyShellI18n() {
  if (typeof document === 'undefined' || typeof document.querySelectorAll !== 'function') return;
  if (document.documentElement) document.documentElement.lang = currentLang;
  for (const el of document.querySelectorAll('[data-i18n]')) {
    el.textContent = t(el.dataset.i18n);
  }
  for (const el of document.querySelectorAll('[data-i18n-html]')) {
    el.innerHTML = t(el.dataset.i18nHtml);
  }
  for (const el of document.querySelectorAll('[data-i18n-aria]')) {
    el.setAttribute('aria-label', t(el.dataset.i18nAria));
  }
  for (const el of document.querySelectorAll('[data-i18n-title]')) {
    el.setAttribute('title', t(el.dataset.i18nTitle));
  }
}
