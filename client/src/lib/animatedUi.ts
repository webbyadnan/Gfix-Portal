/* =====================================================================
   SOUNDS + TYPING + DROPDOWN (from handover)
   Sound values, timings, and easing curves preserved exactly.
   ===================================================================== */

export const UISound = (function () {
  let ctx: AudioContext | null = null;
  let out: GainNode;
  let reverb: GainNode;
  let noiseBuffer: AudioBuffer | null = null;
  let scanSource: AudioBufferSourceNode | null = null;

  const api = {
    enabled: true,
    type: (_isDelete?: boolean) => {},
    open: () => {},
    close: () => {},
    pick: () => {},
    tick: () => {},
    copy: () => {},
    save: () => {},
    remove: () => {},
    confirm: () => {},
    error: () => {},
    upload: () => {},
    uploaded: () => {},
    fold: (_opening: boolean) => {},
    beep: () => {},
    done: () => {},
    scanStart: () => {},
    scanStop: () => {},
  };

  /* creates the audio system on first use */
  function audio(): AudioContext | null {
    if (!api.enabled || typeof window === 'undefined') return null;
    try {
      if (!ctx) {
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        ctx = new AudioCtx();
        const comp = ctx.createDynamicsCompressor();
        comp.threshold.value = -16;
        comp.connect(ctx.destination);

        out = ctx.createGain();
        out.gain.value = 1.1; /* master volume */
        out.connect(comp);

        /* small room reverb, makes the notes feel soft */
        const length = Math.floor(ctx.sampleRate * 0.9);
        const room = ctx.createBuffer(2, length, ctx.sampleRate);
        for (let c = 0; c < 2; c++) {
          const data = room.getChannelData(c);
          for (let i = 0; i < length; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3);
          }
        }
        const conv = ctx.createConvolver();
        conv.buffer = room;
        reverb = ctx.createGain();
        reverb.gain.value = 0.22;
        reverb.connect(conv);
        conv.connect(comp);
      }
      if (ctx.state === 'suspended') ctx.resume().catch(function () {});
      return ctx;
    } catch {
      return null;
    }
  }

  /* one musical note: frequency, delay, duration, volume, wave, end frequency */
  function note(
    freq: number,
    delay: number,
    dur: number,
    vol: number,
    type?: OscillatorType,
    endFreq?: number
  ) {
    const a = audio();
    if (!a) return;
    const o = a.createOscillator();
    const g = a.createGain();
    const t = a.currentTime + delay + 0.005;
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t);
    if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur * 0.7);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g);
    g.connect(out);
    g.connect(reverb);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  /* soft air or click: delay, duration, volume, start filter, end filter, sharpness */
  function air(
    delay: number,
    dur: number,
    vol: number,
    from: number,
    to?: number,
    q?: number
  ) {
    const a = audio();
    if (!a) return;
    if (!noiseBuffer) {
      noiseBuffer = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
      const d = noiseBuffer.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    const s = a.createBufferSource();
    const f = a.createBiquadFilter();
    const g = a.createGain();
    const t = a.currentTime + delay + 0.005;
    s.buffer = noiseBuffer;
    f.type = 'bandpass';
    f.Q.value = q || 1;
    f.frequency.setValueAtTime(from, t);
    f.frequency.exponentialRampToValueAtTime(to || from, t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + Math.min(0.1, dur * 0.3));
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f);
    f.connect(g);
    g.connect(out);
    s.start(t, Math.random());
    s.stop(t + dur + 0.02);
  }

  /* shop barcode scanner beep: fixed pitch, clean start and end */
  function scannerBeep(delay: number, dur: number, vol: number) {
    const a = audio();
    if (!a) return;
    const t = a.currentTime + delay + 0.005;
    const g = a.createGain();
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(vol, t + 0.004);
    g.gain.setValueAtTime(vol, t + dur - 0.012);
    g.gain.linearRampToValueAtTime(0, t + dur);
    g.connect(out);
    [
      [2730, 1],
      [5460, 0.12],
    ].forEach(function (p) {
      const o = a.createOscillator();
      const v = a.createGain();
      o.frequency.value = p[0];
      v.gain.value = p[1];
      o.connect(v);
      v.connect(g);
      o.start(t);
      o.stop(t + dur + 0.02);
    });
  }

  /* ---- fields and dropdown ---- */
  api.type = function (isDelete?: boolean) {
    air(0, 0.045, 0.035, isDelete ? 520 : 760 + Math.random() * 140, 0, 0.7);
    note(isDelete ? 250 : 330 + Math.random() * 30, 0, 0.07, 0.03, 'sine', isDelete ? 190 : 260);
  };
  api.open = function () {
    air(0, 0.22, 0.06, 500, 1900, 1.2);
    note(330, 0, 0.18, 0.05, 'sine', 494);
  };
  api.close = function () {
    air(0, 0.18, 0.045, 1600, 450, 1.2);
    note(440, 0, 0.15, 0.04, 'sine', 300);
  };
  api.pick = function () {
    note(784, 0, 0.16, 0.1, 'triangle');
    note(1047, 0.08, 0.35, 0.1, 'triangle');
  };
  api.tick = function () {
    air(0, 0.03, 0.14, 1800, 0, 3);
    note(620, 0, 0.07, 0.07, 'triangle');
  };

  /* ---- actions ---- */
  api.copy = function () {
    note(118, 0, 0.17, 0.34, 'sine', 62);
    air(0, 0.05, 0.12, 900, 0, 0.8);
    note(784, 0.09, 0.28, 0.1, 'triangle');
    note(1175, 0.17, 0.6, 0.1);
    air(0.1, 0.3, 0.03, 1800, 5200);
  };
  api.save = function () {
    note(140, 0, 0.14, 0.25, 'sine', 70);
    [523, 659, 784, 1047, 1319].forEach(function (f, i) {
      note(f, 0.08 + i * 0.07, 0.5, 0.13, 'triangle');
    });
    air(0.12, 0.55, 0.07, 700, 5200);
    note(1568, 0.62, 0.8, 0.12);
    note(2093, 0.68, 0.9, 0.09);
    note(3136, 0.74, 0.7, 0.03);
  };
  api.remove = function () {
    [1047, 880, 698, 523].forEach(function (f, i) {
      note(f, i * 0.065, 0.22, 0.1, 'sine', f * 0.8);
    });
    note(260, 0.3, 0.16, 0.18, 'sine', 720);
    note(1760, 0.42, 0.5, 0.04);
  };
  api.confirm = function () {
    note(523, 0, 0.18, 0.08, 'triangle');
    note(415, 0.11, 0.3, 0.08, 'triangle');
  };
  api.error = function () {
    note(294, 0, 0.22, 0.13, 'triangle', 247);
    note(220, 0.17, 0.4, 0.13, 'triangle', 185);
  };
  api.upload = function () {
    air(0, 0.75, 0.075, 420, 1900, 0.6);
    note(294, 0.02, 0.6, 0.07, 'sine', 440);
    note(440, 0.2, 0.6, 0.05, 'sine', 587);
  };
  api.uploaded = function () {
    note(587, 0, 0.28, 0.1, 'triangle');
    note(880, 0.085, 0.6, 0.1);
    note(1760, 0.085, 0.4, 0.02);
  };
  api.fold = function (opening: boolean) {
    air(0, 0.28, 0.09, opening ? 500 : 1600, opening ? 1900 : 450, 1.2);
    note(opening ? 330 : 440, 0, 0.2, 0.06, 'sine', opening ? 494 : 300);
  };

  /* ---- scanner ---- */
  api.beep = function () {
    scannerBeep(0, 0.095, 0.2);
  };
  api.done = function () {
    scannerBeep(0, 0.075, 0.2);
    scannerBeep(0.125, 0.11, 0.2);
  };
  api.scanStart = function () {
    api.scanStop();
    api.beep();
    const a = audio();
    if (!a) return;
    const rate = a.sampleRate;
    const buf = a.createBuffer(1, Math.floor(rate * 1.4), rate);
    const d = buf.getChannelData(0);
    const n = Math.floor(rate * 0.045);
    for (let i = 0; i < n; i++) {
      d[i] =
        Math.sin((2 * Math.PI * 2050 * i) / rate) *
        Math.min(1, i / (rate * 0.004), (n - i) / (rate * 0.02));
    }
    const s = a.createBufferSource();
    const g = a.createGain();
    s.buffer = buf;
    s.loop = true; /* one blip every 1.4 seconds */
    g.gain.value = 0.05;
    s.connect(g);
    g.connect(out);
    s.start(a.currentTime + 1.58);
    scanSource = s;
  };
  api.scanStop = function () {
    if (!scanSource) return;
    try {
      scanSource.stop();
    } catch {
      /* ignore */
    }
    scanSource = null;
  };

  return api;
})();

/* =====================================================================
   SHARED
   ===================================================================== */
function uiCalm(): boolean {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion:reduce)').matches;
}

/* =====================================================================
   DROPDOWN
   ===================================================================== */
type EnhancedSelect = HTMLSelectElement & {
  _button?: HTMLButtonElement;
  _optObserver?: MutationObserver;
};

interface OpenPopup {
  pop: HTMLDivElement;
  button: HTMLButtonElement;
  box: Element;
  outside: (e: Event) => void;
  resize: () => void;
}

export const UIDropdown = (function () {
  let current: OpenPopup | null = null; /* the popup that is open now */
  const ARROW =
    '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';

  function refresh(select: HTMLSelectElement | null) {
    const s = select as EnhancedSelect | null;
    if (!s || !s._button) return;
    const option = s.options[s.selectedIndex];
    if (s._button.firstChild) {
      s._button.firstChild.textContent = option ? option.text : '';
    }
  }

  function close(silent?: boolean, returnFocus?: boolean) {
    if (!current) return;
    const c = current;
    current = null;
    window.removeEventListener('pointerdown', c.outside, true);
    window.removeEventListener('resize', c.resize);
    c.box.classList.remove('on');
    c.button.setAttribute('aria-expanded', 'false');
    if (returnFocus) c.button.focus({ preventScroll: true });
    if (!silent) UISound.close();
    if (uiCalm()) return c.pop.remove();
    c.pop.animate([{}, { opacity: 0, transform: 'scale(.9)' }], { duration: 130 }).onfinish = function () {
      c.pop.remove();
    };
  }

  function open(select: EnhancedSelect) {
    const button = select._button;
    if (!button) return;
    const box = button.closest('.fw');
    if (!box) return;
    if (current && current.button === button) return close(false, true);
    close(true);

    /* build the popup */
    const pop = document.createElement('div');
    pop.className = 'dd-pop';
    pop.setAttribute('role', 'listbox');
    pop.setAttribute('aria-label', button.getAttribute('aria-label') || 'Options');
    const buttons: HTMLButtonElement[] = [];

    function addGroup(title: string, options: HTMLOptionElement[]) {
      if (!options.length) return;
      if (title) {
        const h = document.createElement('div');
        h.className = 'dd-title';
        h.textContent = title;
        pop.append(h);
      }
      const grid = document.createElement('div');
      grid.className = 'dd-grid';
      options.forEach(function (option) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'dd-option';
        b.textContent = option.text;
        b.disabled = option.disabled;
        b.setAttribute('role', 'option');
        b.setAttribute('aria-selected', String(option.selected));
        b.onclick = function () {
          const changed = select.selectedIndex !== option.index;
          select.selectedIndex = option.index;
          refresh(select);
          UISound.pick();
          close(true, true);
          if (changed) {
            select.dispatchEvent(new Event('input', { bubbles: true }));
            select.dispatchEvent(new Event('change', { bubbles: true }));
          }
        };
        grid.append(b);
        buttons.push(b);
      });
      pop.append(grid);
    }

    let loose: HTMLOptionElement[] = [];
    Array.prototype.forEach.call(select.children, function (child: Element) {
      if (child.tagName === 'OPTGROUP') {
        addGroup('', loose);
        loose = [];
        addGroup(
          (child as HTMLOptGroupElement).label,
          Array.prototype.slice.call(child.children) as HTMLOptionElement[]
        );
      } else if (child.tagName === 'OPTION') {
        loose.push(child as HTMLOptionElement);
      }
    });
    addGroup('', loose);

    /* place it below the field, or above when there is no room */
    const pageWidth = document.documentElement.clientWidth;
    const width = Math.min(330, pageWidth - 20);
    pop.style.width = width + 'px';
    document.body.append(pop);
    const r = button.getBoundingClientRect();
    const h = pop.offsetHeight;
    const up = r.bottom + h + 16 > window.innerHeight && r.top > h + 16;
    pop.classList.toggle('up', up);
    pop.style.left = window.scrollX + Math.max(10, Math.min(r.left, pageWidth - width - 10)) + 'px';
    pop.style.top = window.scrollY + (up ? r.top - h - 10 : r.bottom + 10) + 'px';

    /* open animation: the popup springs in, then the options follow one by one */
    UISound.open();
    if (!uiCalm()) {
      pop.animate(
        [
          { opacity: 0, transform: 'translateY(' + (up ? 16 : -16) + 'px) scale(.8)' },
          { opacity: 1, transform: 'none' },
        ],
        { duration: 340, easing: 'cubic-bezier(.2,1.5,.4,1)' }
      );
      buttons.forEach(function (b, i) {
        b.animate(
          [
            { opacity: 0, transform: 'translateY(10px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 240, delay: 30 + i * 18, fill: 'backwards' }
        );
      });
    }

    box.classList.add('on');
    button.setAttribute('aria-expanded', 'true');
    current = {
      pop: pop,
      button: button,
      box: box,
      outside: function (e: Event) {
        if (!pop.contains(e.target as Node) && !button.contains(e.target as Node)) close();
      },
      /* width only: on phones the keyboard closing also fires resize */
      resize: function () {
        if (document.documentElement.clientWidth !== pageWidth) close(true);
      },
    };
    window.addEventListener('pointerdown', current.outside, true);
    window.addEventListener('resize', current.resize);

    /* keyboard: arrows move, Enter picks, Escape closes */
    const active =
      buttons.filter(function (b) {
        return b.getAttribute('aria-selected') === 'true';
      })[0] || buttons[0];
    if (active) active.focus({ preventScroll: true });
    pop.onkeydown = function (e: KeyboardEvent) {
      if (e.key === 'Escape') {
        e.preventDefault();
        return close(false, true);
      }
      if (e.key === 'Tab') return close(true, true);
      const step = ({ ArrowDown: 2, ArrowUp: -2, ArrowRight: 1, ArrowLeft: -1 } as Record<string, number>)[e.key];
      if (!step) return;
      e.preventDefault();
      const i = buttons.indexOf(document.activeElement as HTMLButtonElement);
      buttons[Math.max(0, Math.min(buttons.length - 1, i + step))].focus();
    };
  }

  function init(root?: ParentNode) {
    (root || document).querySelectorAll('select[data-dropdown]').forEach(function (el) {
      const select = el as EnhancedSelect;
      if (select._button) {
        refresh(select);
        return;
      }
      const label = select.labels && select.labels[0];
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'dd-button';
      button.innerHTML = '<span></span>' + ARROW;
      button.setAttribute('aria-haspopup', 'listbox');
      button.setAttribute('aria-expanded', 'false');
      if (label) {
        button.setAttribute('aria-label', label.textContent?.trim() || '');
        label.addEventListener('click', function (e) {
          e.preventDefault();
          button.focus();
        });
      }
      button.onclick = function () {
        open(select);
      };
      select._button = button;
      select.classList.add('dd-native');
      select.after(button);
      select.addEventListener('change', function () {
        refresh(select);
      });
      /* Keep button label synced when React updates options asynchronously */
      const obs = new MutationObserver(function () {
        refresh(select);
      });
      obs.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['value'] });
      select._optObserver = obs;
      refresh(select);
    });
  }

  return { init: init, refresh: refresh, close: close };
})();

/* =====================================================================
   ONE-TIME GLOBAL INITIALIZATION (load once)
   ===================================================================== */
let initialized = false;

export function initAnimatedUi() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  /* Expose globally as well for any imperative callers */
  (window as unknown as { UISound: typeof UISound; UIDropdown: typeof UIDropdown }).UISound = UISound;
  (window as unknown as { UIDropdown: typeof UIDropdown }).UIDropdown = UIDropdown;

  /* focus ring only when the keyboard is used */
  window.addEventListener('keydown', function (e) {
    if (e.key === 'Tab') document.documentElement.classList.add('kb');
  });
  window.addEventListener(
    'pointerdown',
    function () {
      document.documentElement.classList.remove('kb');
    },
    true
  );

  /* TYPING: sound, green tint, flying letter */
  const measure = document.createElement('canvas').getContext('2d');
  document.addEventListener('input', function (e) {
    const input = e.target as HTMLInputElement | null;
    if (!input || input.tagName !== 'INPUT') return;
    const box = input.closest('.fw') as (HTMLElement & { _typing?: ReturnType<typeof setTimeout> }) | null;
    if (!box) return;

    const ie = e as InputEvent;
    const isDelete = (ie.inputType || '').indexOf('delete') === 0;
    UISound.type(isDelete);

    box.classList.add('type');
    if (box._typing) clearTimeout(box._typing);
    box._typing = setTimeout(function () {
      box.classList.remove('type');
    }, 260);

    /* never show letters of a password */
    if (isDelete || !ie.data || uiCalm() || input.type === 'password' || !measure) return;
    const style = getComputedStyle(input);
    measure.font = style.font;
    const letter = document.createElement('b');
    letter.className = 'fly';
    letter.textContent = ie.data.slice(-1);
    letter.style.left =
      Math.min(
        input.clientWidth - 24,
        parseFloat(style.paddingLeft) + measure.measureText(input.value).width - 6
      ) + 'px';
    input.after(letter);
    letter
      .animate(
        [
          { transform: 'translateY(-50%) scale(1.7)', opacity: 0.95 },
          { transform: 'translateY(-190%) scale(.6) rotate(14deg)', opacity: 0 },
        ],
        { duration: 520, easing: 'ease-out' }
      )
      .onfinish = function () {
      letter.remove();
    };
  });

  UIDropdown.init();

  /* Auto-init any <select data-dropdown> rendered later by React routes/modals */
  const bodyObserver = new MutationObserver(function (mutations) {
    for (const m of mutations) {
      if (m.addedNodes.length > 0) {
        UIDropdown.init();
        break;
      }
    }
  });
  bodyObserver.observe(document.body, { childList: true, subtree: true });
}
