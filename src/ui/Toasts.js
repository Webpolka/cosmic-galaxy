/** Transient in-game notifications, localized at display time. */
export class Toasts {
  constructor(container, i18n) {
    this.container = container;
    this.i18n = i18n;
    this.timers = new Set();
  }

  show(kind) {
    const config = this._config(kind);
    if (!config) return;

    const toast = document.createElement('div');
    toast.className = `toast toast--${config.variant}`;
    toast.setAttribute('role', 'status');

    if (config.icon) {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('class', 'toast__icon');
      svg.setAttribute('aria-hidden', 'true');
      const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
      use.setAttribute('href', config.icon);
      svg.appendChild(use);
      toast.appendChild(svg);
    }

    const title = document.createElement('span');
    title.textContent = config.title;
    toast.appendChild(title);

    if (config.sub) {
      const sub = document.createElement('span');
      sub.className = 'toast__sub';
      sub.textContent = config.sub;
      toast.appendChild(sub);
    }

    this.container.appendChild(toast);
    while (this.container.children.length > 3) {
      this.container.firstElementChild?.remove();
    }

    const timer = window.setTimeout(() => {
      toast.classList.add('is-leaving');
      const removeTimer = window.setTimeout(() => {
        toast.remove();
        this.timers.delete(removeTimer);
      }, 340);
      this.timers.add(removeTimer);
    }, 2600);
    this.timers.add(timer);
  }

  _config(kind) {
    if (kind === 'extra-life') {
      return {
        variant: 'life',
        icon: '#i-ship',
        title: this.i18n.t('notify.extraLife'),
        sub: this.i18n.t('notify.extraLifeSub'),
      };
    }
    if (kind === 'one-up') {
      return {
        variant: 'life',
        icon: '#i-ship',
        title: this.i18n.t('notify.oneUp'),
        sub: this.i18n.t('notify.oneUpSub'),
      };
    }
    if (kind === 'missile-ready') {
      return {
        variant: 'missile',
        icon: '#i-rocket',
        title: this.i18n.t('notify.missile'),
        sub: this.i18n.t('notify.missileHint'),
      };
    }
    return null;
  }

  clear() {
    this.timers.forEach((timer) => window.clearTimeout(timer));
    this.timers.clear();
    this.container.replaceChildren();
  }
}
