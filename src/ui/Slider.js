/**
 * Overlay controls for the demos.
 *
 *   Slider — one parameter: its symbol, its value, and a track.
 *   Panel  — the corner card the sliders sit in.
 *
 * A Slider made without a panel attaches itself to a shared default panel,
 * so the common one-parameter demo stays a single call:
 *
 *   new Slider({ label: 'a', min: 0.1, max: 2, step: 0.01, value: 0.5,
 *                onChange: setA });
 *
 * The visible track is drawn from divs with a fully transparent
 * <input type="range"> laid over it. Native range styling is inconsistent
 * across browsers and cannot carry tick marks, so the input is kept purely
 * as the interaction surface — it still provides keyboard control, correct
 * drag mapping, and accessibility.
 */

// Half the thumb width. The thumb's centre travels between THUMB_R and
// (track width - THUMB_R), so the fill and the ticks must inset by the same
// amount or they drift away from the thumb at the ends.
const THUMB = 13;
const THUMB_R = THUMB / 2;

export class Panel {
  /**
   * @param {Object} [options]
   * @param {string} [options.position] - 'bottom-left' | 'bottom-right' | 'top-left' | 'top-right'
   * @param {string} [options.accent]   - CSS colour for the filled part of a track
   */
  constructor({ position = 'bottom-left', accent } = {}) {
    injectStyles();

    this.el = document.createElement('div');
    this.el.className = `sp-panel sp-${position}`;
    if (accent) this.el.style.setProperty('--sp-accent', accent);

    document.body.appendChild(this.el);
  }

  /** Add a slider to this panel. Same options as the Slider constructor. */
  addSlider(options) {
    return new Slider({ ...options, panel: this });
  }

  /** The panel every Slider falls back to when none is given. */
  static default() {
    if (!Panel._default) Panel._default = new Panel();
    return Panel._default;
  }

  remove() {
    this.el.remove();
    if (Panel._default === this) Panel._default = null;
  }
}

export class Slider {
  /**
   * @param {Object} options
   * @param {string}   options.label    - The parameter symbol, set in italic, e.g. 'a'
   * @param {number}   options.min
   * @param {number}   options.max
   * @param {number}   options.step
   * @param {number}   options.value
   * @param {function} options.onChange - Called with the new value on every input event
   * @param {function} [options.format] - Value formatter: (value) → string. Defaults to 2dp.
   * @param {number[]} [options.ticks]  - Values to mark on the track.
   * @param {Panel}    [options.panel]  - Panel to attach to; defaults to the shared one.
   */
  constructor({ label, min, max, step, value, onChange, format, ticks = [], panel }) {
    this.panel = panel ?? Panel.default();
    this._format = format ?? (v => v.toFixed(2));
    this._ticks = ticks;
    this._onChange = onChange;
    this._min = min;
    this._max = max;
    this._step = step;

    this.row = document.createElement('div');
    this.row.className = 'sp-row';

    // --- head: symbol, value ---

    const head = document.createElement('div');
    head.className = 'sp-rowhead';

    const sym = document.createElement('span');
    sym.className = 'sp-sym';
    sym.textContent = label;

    this.valueEl = document.createElement('span');
    this.valueEl.className = 'sp-val';

    head.append(sym, this.valueEl);

    // --- track ---

    const track = document.createElement('div');
    track.className = 'sp-track';

    // The input comes first so the visual parts can be addressed with `~`
    // for focus styling; it is lifted above them with z-index, not order.
    this.input = document.createElement('input');
    this.input.type = 'range';
    this.input.className = 'sp-input';
    this.input.min = min;
    this.input.max = max;
    this.input.step = step;
    this.input.value = value;
    this.input.setAttribute('aria-label', label);

    const rail = document.createElement('div');
    rail.className = 'sp-rail';

    this.fill = document.createElement('div');
    this.fill.className = 'sp-fill';

    this.ticksEl = document.createElement('div');
    this.ticksEl.className = 'sp-ticks';

    this.thumb = document.createElement('div');
    this.thumb.className = 'sp-thumb';

    track.append(this.input, rail, this.fill, this.ticksEl, this.thumb);
    this.row.append(head, track);
    this.panel.el.appendChild(this.row);

    this.input.addEventListener('input', () => {
      const v = parseFloat(this.input.value);
      this._paint(v);
      this._onChange(v);
    });

    this._renderTicks();
    this._paint(value);
  }

  get value() {
    return parseFloat(this.input.value);
  }

  /** Set the value without firing onChange. */
  setValue(v) {
    this.input.value = v;
    this._paint(parseFloat(this.input.value));
  }

  /**
   * Change the bounds after construction — for a parameter whose valid range
   * depends on another slider. Clamps the current value into the new range and
   * returns it, so a caller can tell whether it moved.
   */
  setRange({ min, max, step } = {}) {
    if (min != null) { this.input.min = min; this._min = min; }
    if (max != null) { this.input.max = max; this._max = max; }
    if (step != null) { this.input.step = step; this._step = step; }
    this._renderTicks();
    this.setValue(parseFloat(this.input.value));
    return this.value;
  }

  remove() {
    this.row.remove();
  }

  // --- internals ---

  _fraction(v) {
    const span = this._max - this._min;
    if (!(span > 0)) return 0;
    return Math.min(1, Math.max(0, (v - this._min) / span));
  }

  _renderTicks() {
    this.ticksEl.textContent = '';
    for (const at of this._ticks) {
      if (at < this._min || at > this._max) continue;
      const mark = document.createElement('i');
      mark.className = 'sp-tick';
      mark.style.left = `${this._fraction(at) * 100}%`;
      this.ticksEl.appendChild(mark);
    }
  }

  _paint(v) {
    this.row.style.setProperty('--sp-p', this._fraction(v));
    this.valueEl.textContent = this._format(v);
  }
}

// --- Styles (injected once) ---

let stylesInjected = false;

function injectStyles() {
  if (stylesInjected) return;
  stylesInjected = true;

  const style = document.createElement('style');
  style.textContent = `
    .sp-panel {
      --sp-accent: #f2ece4;
      --sp-dim: rgba(255, 255, 255, 0.42);

      position: fixed;
      z-index: 20;
      display: flex;
      flex-direction: column;
      gap: 15px;
      min-width: 214px;
      max-width: min(300px, calc(100vw - 32px));
      padding: 14px 15px 15px;
      border-radius: 11px;
      border: 1px solid rgba(255, 255, 255, 0.11);
      background: rgba(9, 11, 17, 0.5);
      box-shadow:
        inset 0 1px 0 rgba(255, 255, 255, 0.07),
        0 10px 34px rgba(0, 0, 0, 0.42);
      color: rgba(255, 255, 255, 0.94);
      -webkit-backdrop-filter: blur(20px) saturate(150%);
      backdrop-filter: blur(20px) saturate(150%);
      -webkit-user-select: none;
      user-select: none;
      animation: sp-in 0.36s cubic-bezier(0.2, 0.7, 0.3, 1) both;
    }

    /* Without a backdrop filter the panel needs its own opacity to stay legible. */
    @supports not ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
      .sp-panel { background: rgba(9, 11, 17, 0.84); }
    }

    @keyframes sp-in {
      from { opacity: 0; transform: translateY(7px); }
    }

    .sp-bottom-left  { left: 22px;  bottom: 22px; }
    .sp-bottom-right { right: 22px; bottom: 22px; }
    .sp-top-left     { left: 22px;  top: 22px; }
    .sp-top-right    { right: 22px; top: 22px; }

    .sp-row { display: flex; flex-direction: column; gap: 9px; }

    .sp-rowhead { display: flex; align-items: baseline; gap: 8px; }
    .sp-sym {
      flex: none;
      font: italic 500 14.5px/1 Georgia, "Times New Roman", serif;
      letter-spacing: 0.01em;
    }
    .sp-val {
      flex: none;
      margin-left: auto;
      padding-left: 6px;
      white-space: nowrap;
      font: 500 12px/1 ui-monospace, SFMono-Regular, Menlo, monospace;
      font-variant-numeric: tabular-nums;
      color: rgba(255, 255, 255, 0.88);
    }

    .sp-track { position: relative; height: ${THUMB}px; }

    .sp-input {
      position: absolute;
      inset: 0;
      z-index: 3;
      width: 100%;
      height: 100%;
      margin: 0;
      padding: 0;
      opacity: 0;
      cursor: grab;
      background: transparent;
      -webkit-appearance: none;
      appearance: none;
    }
    .sp-input:active { cursor: grabbing; }
    .sp-input::-webkit-slider-thumb {
      -webkit-appearance: none;
      width: ${THUMB}px;
      height: ${THUMB}px;
    }
    .sp-input::-moz-range-thumb {
      width: ${THUMB}px;
      height: ${THUMB}px;
      border: 0;
      border-radius: 50%;
    }

    .sp-rail, .sp-fill {
      position: absolute;
      top: 50%;
      height: 3px;
      margin-top: -1.5px;
      border-radius: 2px;
      pointer-events: none;
    }
    .sp-rail {
      left: 0;
      right: 0;
      background: rgba(255, 255, 255, 0.16);
    }
    .sp-fill {
      left: 0;
      width: calc(${THUMB_R}px + (100% - ${THUMB}px) * var(--sp-p, 0));
      background: var(--sp-accent);
    }

    .sp-ticks {
      position: absolute;
      left: ${THUMB_R}px;
      right: ${THUMB_R}px;
      top: 0;
      height: 100%;
      pointer-events: none;
    }
    .sp-tick {
      position: absolute;
      top: 50%;
      width: 1px;
      height: 9px;
      margin: -4.5px 0 0 -0.5px;
      background: rgba(255, 255, 255, 0.34);
    }

    .sp-thumb {
      position: absolute;
      top: 50%;
      left: calc((100% - ${THUMB}px) * var(--sp-p, 0));
      width: ${THUMB}px;
      height: ${THUMB}px;
      margin-top: -${THUMB_R}px;
      border-radius: 50%;
      background: #fff;
      box-shadow: 0 1px 4px rgba(0, 0, 0, 0.55);
      pointer-events: none;
      transition: transform 0.14s ease, box-shadow 0.14s ease;
    }
    .sp-track:hover .sp-thumb { transform: scale(1.16); }
    .sp-input:active ~ .sp-thumb { transform: scale(1.16); }
    .sp-input:focus-visible ~ .sp-thumb {
      transform: scale(1.16);
      box-shadow: 0 0 0 3px rgba(255, 255, 255, 0.3), 0 1px 4px rgba(0, 0, 0, 0.55);
    }

    @media (max-width: 560px) {
      .sp-panel {
        left: 12px;
        right: 12px;
        bottom: 12px;
        top: auto;
        max-width: none;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .sp-panel { animation: none; }
      .sp-thumb { transition: none; }
    }
  `;
  document.head.appendChild(style);
}
