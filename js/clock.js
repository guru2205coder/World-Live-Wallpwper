/**
 * Live Indian Standard Time (IST / Asia/Kolkata) clock display.
 * Synchronizes ticks closely to the real-time second boundary to avoid drift.
 */

const TIME_ZONE = 'Asia/Kolkata';

const timeFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const dateFormatter = new Intl.DateTimeFormat('en-IN', {
  timeZone: TIME_ZONE,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
  year: 'numeric',
});

function formatParts(date) {
  const parts = timeFormatter.formatToParts(date);
  let hour = '00';
  let minute = '00';
  let second = '00';

  for (const part of parts) {
    if (part.type === 'hour') hour = part.value === '24' ? '00' : part.value;
    else if (part.type === 'minute') minute = part.value;
    else if (part.type === 'second') second = part.value;
  }

  return {
    hm: `${hour}:${minute}`,
    sec: `:${second}`,
    dateText: dateFormatter.format(date),
  };
}

export class IstClock {
  constructor({ overlayEl, hmEl, secEl, dateEl, getTime = () => new Date() }) {
    this.overlayEl = overlayEl;
    this.hmEl = hmEl;
    this.secEl = secEl;
    this.dateEl = dateEl;
    this.getTime = getTime;
    this._timerId = null;
    this._disposed = false;
  }

  start() {
    if (this._disposed) return;
    this.update();
    this._scheduleNextTick();
  }

  update() {
    const now = this.getTime();
    const { hm, sec, dateText } = formatParts(now);

    if (this.hmEl && this.hmEl.textContent !== hm) {
      this.hmEl.textContent = hm;
    }
    if (this.secEl && this.secEl.textContent !== sec) {
      this.secEl.textContent = sec;
    }
    if (this.dateEl && this.dateEl.textContent !== dateText) {
      this.dateEl.textContent = dateText;
    }
  }

  _scheduleNextTick() {
    if (this._disposed) return;
    // Align to the next wall-clock second boundary for crisp updates and minimal CPU usage.
    const msUntilNextSecond = 1000 - (Date.now() % 1000) + 12;
    this._timerId = window.setTimeout(() => {
      this.update();
      this._scheduleNextTick();
    }, msUntilNextSecond);
  }

  setVisible(visible) {
    if (!this.overlayEl) return;
    this.overlayEl.classList.toggle('is-hidden', !visible);
  }

  dispose() {
    this._disposed = true;
    if (this._timerId !== null) {
      window.clearTimeout(this._timerId);
      this._timerId = null;
    }
  }
}
