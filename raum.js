(function () {
  'use strict';

  const tau = 2 * Math.PI;
  const angle = tau / 10;
  const number = i => String(i).padStart(2, '0');
  const clamp = (lo, v, hi) => Math.min(hi, Math.max(lo, v));
  const px = n => n.toFixed(3) + 'px';
  const icon = path => '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="' + path + '"/></svg>';

  // A repeating, locally generated tile of lightly brushed oak boards.
  let floorTile;
  function boards() {
    if (floorTile) return floorTile;
    const tile = document.createElement('canvas');
    tile.width = tile.height = 512;
    const ctx = tile.getContext('2d');
    if (!ctx) return 'none';
    let seed = 431;
    function rand() {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    }
    ctx.fillStyle = '#d7c9b6';
    ctx.fillRect(0, 0, 512, 512);
    for (let y = 0; y < 512; y += 64) {
      const joint = Math.floor(rand() * 512);
      ctx.fillStyle = 'rgba(139,104,75,' + rand() * .12 + ')';
      ctx.fillRect(0, y, 512, 64);
      for (let line = 0; line < 180; line++) {
        const start = rand() * 512;
        const height = y + rand() * 64;
        const len = 8 + rand() * 210;
        const dy = rand() * 4 - 2;
        ctx.strokeStyle = rand() > .5 ? '#624f3511' : '#fffcf11c';
        ctx.lineWidth = .3 + rand();
        for (const x of [start, start - 512]) {
          ctx.beginPath();
          ctx.moveTo(x, height);
          ctx.quadraticCurveTo(x + len * .62, height + dy, x + len, height);
          ctx.stroke();
        }
      }
      ctx.fillStyle = '#836b5040';
      ctx.fillRect(0, y, 512, 1);
      ctx.fillRect(joint, y, 1, 64);
      ctx.fillStyle = '#fffcf159';
      ctx.fillRect(0, y + 1, 512, 1);
    }
    floorTile = 'url(' + tile.toDataURL() + ')';
    return floorTile;
  }

  window.initRaum = function initRaum(container, works, startIndex, onDetails) {
    const count = works.length;
    if (!count) return function () {};
    const indexOf = pos => ((pos % count) + count) % count;
    const labelOf = i => works[i].title || works[i].alt || 'Werk ' + number(i + 1);
    const events = new AbortController();
    const listen = (el, name, callback) => el.addEventListener(name, callback, {signal: events.signal});
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const has3D = window.CSS && CSS.supports('transform-style', 'preserve-3d');
    const root = document.createElement('div');
    root.className = 'ba-raum';
    root.setAttribute('role', 'region');
    root.setAttribute('aria-label', 'Virtueller Ausstellungsraum');
    root.innerHTML =
      '<div class="ba-raum-view">' +
        '<div class="ba-raum-deck"><div class="ba-raum-floor"></div></div>' +
        '<div class="ba-raum-space"></div>' +
      '</div>' +
      '<div class="ba-raum-bar">' +
        '<div class="ba-raum-nav">' +
          '<button type="button" class="ba-raum-arrow" aria-label="Vorheriges Werk">' + icon('M20 12H4m7-7-7 7 7 7') + '</button>' +
          '<div class="ba-raum-index" aria-hidden="true"><span></span><i></i><span>' + number(count) + '</span></div>' +
          '<button type="button" class="ba-raum-arrow" aria-label="Nächstes Werk">' + icon('M4 12h16m-7-7 7 7-7 7') + '</button>' +
        '</div>' +
        '<div class="ba-raum-info" aria-live="polite" aria-atomic="true">' +
          '<div class="ba-raum-title"></div><div class="ba-raum-size"></div>' +
        '</div>' +
        '<button type="button" class="ba-raum-details">Details ' + icon('M9 4H4v5m11-5h5v5M4 15v5h5m11-5v5h-5') + '</button>' +
      '</div>';
    const find = name => root.querySelector('.ba-raum-' + name);
    const view = find('view');
    const space = find('space');
    const floor = find('floor');
    const title = find('title');
    const info = find('info');
    const size = find('size');
    const current = find('index span');
    const [back, next] = root.querySelectorAll('.ba-raum-arrow');
    const details = find('details');
    const set = (name, value) => root.style.setProperty('--ba-' + name, value);
    find('nav').hidden = count < 2;
    find('deck').hidden = !has3D;
    set('boards', boards());
    container.appendChild(root);

    let active = indexOf(Number.isInteger(startIndex) ? startIndex : 0);
    let position = active;
    let frame = 0;
    let flight = null;
    let pointer = null;
    let skipClickUntil = 0;
    let width, height, span, radius, maxArtHeight, focal, frameWidth;
    let sway = 0, swayGoal = 0;
    let captionAnimation;
    const panels = new Map();

    function caption(animate) {
      const i = indexOf(active);
      const text = labelOf(i);
      current.textContent = number(i + 1);
      title.textContent = text;
      title.style.fontSize = text.length > 36 ? 'clamp(16px,2.9cqh,28px)' : '';
      size.textContent = works[i].size || '';
      details.setAttribute('aria-label', 'Details zu «' + text + '»');
      if (animate && !reduced.matches && info.animate) {
        captionAnimation?.cancel();
        captionAnimation = info.animate(
          [{opacity: .2, transform: 'translateY(5px)'}, {opacity: 1, transform: 'translateY(0)'}],
          {duration: 370, easing: 'ease-out'}
        );
      }
    }

    function fit(panel) {
      if (!panel.piece) return;
      const work = works[panel.i];
      const ratio = (work.w / work.h) || 1;
      const maxWidth = span * (width < 550 ? .85 : .79);
      const h = Math.min(maxArtHeight, maxWidth / ratio);
      panel.piece.style.width = px(h * ratio + frameWidth * 2);
      panel.piece.style.height = px(h + frameWidth * 2);
    }

    function createPanel(slot) {
      const wall = document.createElement('div');
      wall.className = 'ba-raum-wall';
      space.appendChild(wall);
      const i = indexOf(slot);
      const panel = {wall, i};
      panels.set(slot, panel);
      if (count === 1 && slot !== active) return panel;
      const work = works[i];
      wall.innerHTML = '<div class="ba-raum-piece">' +
        '<button type="button" class="ba-raum-painting"><img draggable="false" alt=""></button>' +
        '<span class="ba-raum-plaque" aria-hidden="true"></span></div>';
      panel.piece = wall.firstElementChild;
      panel.button = panel.piece.firstElementChild;
      panel.button.dataset.slot = String(slot);
      panel.img = panel.button.firstElementChild;
      panel.img.alt = work.alt || labelOf(i);
      panel.img.decoding = 'async';
      panel.img.fetchPriority = slot === active ? 'high' : 'auto';
      if (work.thumb && work.src && work.src !== work.thumb) {
        panel.img.onerror = function () {
          this.onerror = null;
          this.src = work.thumb;
        };
      }
      panel.img.src = work.src || work.thumb;
      fit(panel);
      return panel;
    }

    function draw() {
      if (!width || !height) return;
      const nearest = Math.round(position);
      const range = has3D ? 2 : 0;
      for (const [slot, panel] of panels) {
        if (Math.abs(slot - nearest) > range) {
          panel.wall.remove();
          panels.delete(slot);
        }
      }
      // The eye moves around a decagonal room and pulls back between paintings.
      const dolly = reduced.matches ? 0 : Math.pow(Math.sin(Math.PI * position), 2) * .085 * focal;
      for (let slot = nearest - range; slot <= nearest + range; slot++) {
        const panel = panels.get(slot) || createPanel(slot);
        const turn = (slot - position) * angle + sway;
        const x = radius * Math.sin(turn);
        const z = radius * (1 - Math.cos(turn)) - dolly;
        if (has3D) {
          panel.wall.style.transform = 'translate3d(' + px(x) + ',0,' + px(z) + ') rotateY(' + (-turn) + 'rad)';
        }
        const selected = slot === active;
        if (panel.button && panel.selected !== selected) {
          panel.selected = selected;
          panel.button.tabIndex = selected ? 0 : -1;
          panel.button.setAttribute('aria-label', (selected ? 'Details zu ' : 'Zum Werk ') + '«' + labelOf(panel.i) + '»');
        }
      }
      if (has3D) {
        floor.style.transform = 'translateY(' + px(radius - dolly) + ') rotate(' + (sway - position * angle) +
          'rad) translateY(' + px(-radius) + ')';
      }
    }

    function layout() {
      width = root.clientWidth;
      height = root.clientHeight;
      if (width < 1 || height < 1) return;
      const stacked = width <= 890 && height >= 510;
      const eye = height * (stacked ? .37 : .391) + clamp(0, 82 - .14 * height, 29);
      const bottom = height * (stacked ? .617 : height < 510 ? .716 : .664);
      span = has3D ? clamp(width * .377, height * .61, width * .72) : width;
      focal = Math.max(width * .93, span * 1.7);
      radius = span / (2 * Math.tan(angle / 2));
      maxArtHeight = Math.max(54, Math.min(height * .435, (eye - 85) * 2, (bottom - eye) * 1.64));
      frameWidth = clamp(1.8, Math.min(span * .009, height * .0053), 7);
      set('frame', px(frameWidth));
      set('depth', px(frameWidth * 2.6));
      set('eye', px(eye));
      set('above', px(eye + height * .13));
      set('below', px(bottom - eye));
      set('span', px(span));
      set('focal', px(focal));
      set('tile', px(Math.max(180, height * .48)));
      for (const panel of panels.values()) fit(panel);
      draw();
    }

    function tick(now) {
      frame = 0;
      if (flight) {
        const t = reduced.matches ? 1 : clamp(0, (now - flight.start) / flight.ms, 1);
        const progress = t * t * t * (10 + t * (-15 + t * 6));
        position = flight.from + (active - flight.from) * progress;
        if (t >= 1) { flight = null; position = active; }
      }
      if (reduced.matches) swayGoal = sway = 0;
      sway += (swayGoal - sway) * .13;
      if (Math.abs(swayGoal - sway) < .0001) sway = swayGoal;
      draw();
      if (flight || sway !== swayGoal) schedule();
    }
    function schedule() { if (!frame) frame = requestAnimationFrame(tick); }
    function travel(to) {
      if (count < 2) return;
      const distance = Math.abs(to - position);
      const changed = active !== to;
      active = to;
      pointer = null;
      view.classList.remove('ba-raum-moving');
      if (changed) caption(true);
      if (!has3D || reduced.matches || distance < .002 || distance > 3) {
        flight = null;
        position = active;
        draw();
      } else {
        flight = {from: position, start: performance.now(), ms: clamp(300, 790 * Math.sqrt(distance), 1050)};
        schedule();
      }
    }
    function openDetails() { onDetails(indexOf(active)); }
    listen(details, 'click', openDetails);
    listen(back, 'click', () => travel(active - 1));
    listen(next, 'click', () => travel(active + 1));
    listen(view, 'click', e => {
      if (e.detail && performance.now() < skipClickUntil) return;
      const button = e.target.closest('.ba-raum-painting');
      if (!button) return;
      const slot = Number(button.dataset.slot);
      if (slot === active) openDetails();
      else travel(slot);
    });
    listen(document, 'keydown', e => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || !root.isConnected || !root.getClientRects().length) return;
      const owner = container.closest('dialog,[role="dialog"]');
      if (owner && document.activeElement !== document.body && document.activeElement.closest('dialog,[role="dialog"]') !== owner) return;
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      if (!e.repeat) travel(active + (e.key === 'ArrowLeft' ? -1 : 1));
    });
    listen(view, 'pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || count < 2) return;
      skipClickUntil = 0;
      pointer = {id: e.pointerId, x: e.clientX, time: performance.now(), moved: false};
    });
    listen(view, 'pointermove', e => {
      if (!pointer) {
        if (e.pointerType === 'mouse' && !reduced.matches && has3D) {
          swayGoal = clamp(-1, (e.clientX - root.getBoundingClientRect().left) * 2 / width - 1, 1) * -.031;
          schedule();
        }
        return;
      }
      if (pointer.id !== e.pointerId) return;
      const dx = e.clientX - pointer.x;
      if (!pointer.moved) {
        if (Math.abs(dx) < 7) return;
        view.setPointerCapture(e.pointerId);
        view.classList.add('ba-raum-moving');
        pointer.moved = true;
        pointer.origin = position;
        flight = null;
        swayGoal = 0;
      }
      if (!reduced.matches && has3D) {
        position = pointer.origin - clamp(-1.6, dx / span, 1.6);
        schedule();
      }
    });
    function release(e) {
      // Touch screens first capture the pointer on the painting under the finger.
      if (e.type === 'lostpointercapture' && e.target !== view) return;
      if (!pointer || pointer.id !== e.pointerId) return;
      const drag = pointer;
      pointer = null;
      if (!drag.moved) return;
      skipClickUntil = performance.now() + 300;
      const delta = drag.x - e.clientX;
      const fast = Math.abs(delta) / Math.max(1, performance.now() - drag.time) > .36;
      const forward = Math.abs(delta) > Math.min(70, span * .18) || (fast && Math.abs(delta) > 19);
      const steps = forward ? Math.sign(delta) * clamp(1, Math.round(Math.abs(delta) / span), 2) : 0;
      travel(e.type === 'pointerup' ? Math.round(drag.origin) + steps : active);
    }
    listen(view, 'pointerup', release);
    listen(view, 'pointercancel', release);
    listen(view, 'lostpointercapture', release);
    listen(view, 'pointerleave', () => {
      if (pointer && !pointer.moved) pointer = null;
      swayGoal = 0;
      schedule();
    });
    caption(false);
    layout();
    const observer = new ResizeObserver(layout);
    observer.observe(root);
    function cleanup() {
      events.abort();
      observer.disconnect();
      captionAnimation?.cancel();
      cancelAnimationFrame(frame);
      panels.clear();
      root.remove();
    }
    cleanup.select = index => {
      if (indexOf(active) !== index) travel(active + index - indexOf(active));
    };
    return cleanup;
  };
})();
