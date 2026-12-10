import ru from './locales/ru.json';
import en from './locales/en.json';

const DICTIONARIES = { ru, en };
const SUPPORTED = Object.keys(DICTIONARIES);

function resolve(dictionary, path) {
  return path.split('.').reduce((value, key) => (value && typeof value === 'object' ? value[key] : undefined), dictionary);
}

function interpolate(template, params) {
  return template.replace(/\{(\w+)\}/g, (match, key) =>
    Object.prototype.hasOwnProperty.call(params, key) ? String(params[key]) : match
  );
}

export class I18n {
  constructor(lang = 'ru') {
    this.lang = SUPPORTED.includes(lang) ? lang : 'ru';
    this.listeners = new Set();
    this.apply();
  }

  get languages() {
    return [...SUPPORTED];
  }

  t(key, params = {}) {
    const value =
      resolve(DICTIONARIES[this.lang], key) ??
      resolve(DICTIONARIES.en, key) ??
      resolve(DICTIONARIES.ru, key);

    if (typeof value !== 'string') return key;
    return interpolate(value, params);
  }

  setLang(lang) {
    if (!SUPPORTED.includes(lang) || lang === this.lang) return false;
    this.lang = lang;
    this.apply();
    this.listeners.forEach((listener) => listener(lang));
    return true;
  }

  onChange(listener) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /** Translate every marked node in the document (or a subtree). */
  apply(root = document) {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = this.lang;

    root.querySelectorAll('[data-i18n]').forEach((node) => {
      node.textContent = this.t(node.dataset.i18n);
    });

    root.querySelectorAll('[data-i18n-aria]').forEach((node) => {
      node.setAttribute('aria-label', this.t(node.dataset.i18nAria));
    });
  }
}
