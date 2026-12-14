/* Remote Control by WhitteLabs — vanilla JS, local rendering only. */
(() => {
  'use strict';
  const $ = (selector, root = document) => root.querySelector(selector);
  const all = (selector, root = document) => [...root.querySelectorAll(selector)];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const narrow = matchMedia('(max-width: 800px)');
  const fine = matchMedia('(hover: hover) and (pointer: fine)');
  const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
  const icon = name => '<svg class="icon" aria-hidden="true"><use href="#' + name + '"/></svg>';

  // Short, replayable launch. No download ever waits for an animation or a request.
  const root = document.documentElement;
  const splash = $('.splash');
  const motionButton = $('#motion');
  const lowMotion = () => reduced.matches || root.classList.contains('quiet');
  const launching = () => root.classList.contains('launch');
  let introFallback;
  const introReveals = new Set();
  function beginEntrance() {
    root.classList.add('entering');
    for (const animation of introReveals) animation.play();
    introReveals.clear();
  }
  function finishLaunch() {
    clearTimeout(introFallback);
    beginEntrance();
    root.classList.remove('launch', 'entering');
  }
  function skipLaunch() {
    if (launching()) finishLaunch();
  }
  function startLaunch() {
    if (lowMotion()) return finishLaunch();
    root.classList.add('launch');
    // Keep the underlying page usable if animation events are unavailable.
    introFallback = setTimeout(finishLaunch, 1850);
  }
  splash.addEventListener('animationend', e => {
    if (!launching()) return;
    if (e.animationName === 'charge') beginEntrance();
    if (e.animationName === 'unveil') finishLaunch();
  });
  splash.addEventListener('click', skipLaunch);
  splash.addEventListener('touchmove', skipLaunch, { passive: true });
  window.addEventListener('keydown', skipLaunch);
  window.addEventListener('wheel', skipLaunch, { passive: true });
  window.addEventListener('pageshow', event => { if (event.persisted) finishLaunch(); });
  $('#replay').addEventListener('click', () => {
    if (lowMotion()) return;
    if (location.hash && location.hash !== '#overview') {
      window.history.replaceState(null, '', '#overview');
    }
    window.scrollTo({ top: 0, behavior: 'instant' });
    $('.brand').focus({ preventScroll: true });
    startLaunch();
    // Restart only the entrance animations. Leave continuous effects alone.
    for (const el of all('.bar, .copy > *, .machines, .desktop, .notebook, .wire, .link-status, .gleam')) {
      for (const animation of el.getAnimations()) {
        if (animation.animationName && animation.animationName !== 'drift') animation.currentTime = 0;
      }
    }
  });
  if ((location.hash && location.hash !== '#overview') || window.scrollY > 50) finishLaunch();
  else startLaunch();

  // Localized ripple feedback for mouse and touch.
  for (const button of all('.btn')) {
    button.addEventListener('pointerdown', e => {
      if (lowMotion() || !button.animate || e.button !== 0) return;
      const bounds = button.getBoundingClientRect();
      const wave = document.createElement('span');
      wave.className = 'touch-wave';
      wave.setAttribute('aria-hidden', 'true');
      wave.style.left = e.clientX - bounds.left + 'px';
      wave.style.top = e.clientY - bounds.top + 'px';
      button.append(wave);
      const animation = wave.animate([
        { transform: 'scale(0)', opacity: .9 },
        { transform: 'scale(1)', opacity: 0 }
      ], { duration: 620, easing: 'ease-out' });
      animation.onfinish = animation.oncancel = () => wave.remove();
    });
  }

  // The keyboard is drawn once, using keys with different physical widths.
  function drawKeyboard() {
    const rows = [
      ['esc', 'F1', 'F2', 'F3', 'F4', 'F5', 'F6', 'F7', 'F8', 'F9', 'F10', 'F11', 'F12', '●'],
      ['~','1','2','3','4','5','6','7','8','9','0','-','=','delete'],
      ['tab','Q','W','E','R','T','Y','U','I','O','P','[',']','|'],
      ['caps','A','S','D','F','G','H','J','K','L',';',':','enter'],
      ['shift','Z','X','C','V','B','N','M',',','.','/','shift'],
      ['ctrl','fn','⊞','alt',' ','alt','ctrl','◂','▴','▸']
    ];
    let keys = '';
    rows.forEach((row, i) => {
      const weights = row.map(k => k === ' ' ? 5.7 : k === 'shift' ? 2.25 : k.length > 2 && i !== 0 ? 1.65 : 1);
      const unit = 277 / weights.reduce((sum, w) => sum + w);
      let x = 15;
      const y = i === 0 ? 14 : 27 + (i - 1) * 18.4;
      const h = i === 0 ? 10 : 15.8;
      row.forEach((key, j) => {
        const w = weights[j] * unit - 2;
        keys += '<rect x="' + x + '" y="' + y + '" width="' + w + '" height="' + h +
          '" rx="2.7" fill="#12101d" stroke="#8a7dab" stroke-width=".92"/>' +
          '<text x="' + (x + w / 2) + '" y="' + (y + h / 2 + 1.5) + '">' + key + '</text>';
        x += w + 2;
      });
    });
    $('#keyboard').innerHTML = '<g font-family="Arial,sans-serif" font-size="5" text-anchor="middle" fill="#e1dcfa">' + keys + '</g>';
  }

  // Render the shared wallpaper into a single texture. Each ribbon has a
  // translucent core, a soft light falloff and a thin reflective edge.
  function drawWallpaper() {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const w = canvas.width = narrow.matches ? 660 : 880;
    const h = canvas.height = Math.round(w * 249 / 440);
    const pixels = ctx.createImageData(w, h);
    const rgb = pixels.data;
    const { exp, sin, cos, abs, pow } = Math;
    const bell = t => exp(-t * t);

    // Cache the light profile along a cross-section so that every screen
    // pixel only needs a lookup, even on a phone without GPU acceleration.
    const steps = 600;
    const profile = new Float32Array(6 * steps * 4);
    for (let k = 0; k < profile.length; k += 4) {
      const d = k / (4 * steps) - 2;
      const intensity = d < 0 ? .42 * exp(3.2 * d) : .93 * exp(-2.2 * d);
      profile[k] = d > 0 ? .9 : .65 * bell(d * 3.5);
      profile[k + 1] = intensity;
      profile[k + 2] = .42 * exp(-abs(d) * 17) + .45 * exp(-abs(d) * 94);
      profile[k + 3] = d > 0 ? pow(.5 + .5 * cos(138 * d), 8) * intensity * .18 : 0;
    }
    const hazeA = Float32Array.from({ length: h }, (_, j) => .65 * bell((j / h - .26) * 3.3));
    const hazeB = Float32Array.from({ length: h }, (_, j) => .36 * bell((j / h - .52) * 4));

    for (let i = 0; i < w; i++) {
      const x = i / w;
      const crest = .61 - .61 * x + .113 * sin(7.5 * x - 2.44);
      const curl = .67 - .42 * x - .15 * sin(5.42 * x + .51);
      const glow = bell((x - .68) * 2.8);
      const edge = bell((x - .34) * 3);
      // Height, thickness, brightness, red and green contributions, fine lines.
      const ridges = [
        [crest - .18 + .09 * cos(4 * x), .23, .42, .37, .13, 0],
        [crest - .068 + .07 * sin(6 * x), .20, .74, .36, .12, 0],
        [crest, .20 + .095 * sin(7 * x), 1.35 + .5 * glow, .49, .19, 1],
        [crest + .055 + .105 * sin(4.5 * x + 1.35), .13, .78, .35, .15, 0],
        [curl, .13 + .15 * x, .37 + 1.1 * edge, .63, .22, 1],
        [curl + .056 + .067 * cos(7.6 * x), .13, .9, .45, .16, 0],
        [crest + .32 + .069 * sin(6.7 * x), .21, .78 + .48 * glow, .30, .13, 1],
        [curl + .33 + .07 * sin(8 * x), .17, .65, .60, .18, 0],
        [.98 - .26 * x + .1 * sin(6 * x - 2), .2, .5, .37, .11, 0]
      ];
      for (let j = 0; j < h; j++) {
        const y = j / h;
        const haze = hazeA[j] * glow + hazeB[j] * edge;
        let red = 14 + haze * 70, green = 5 + haze * 28, blue = 38 + haze * 154;
        for (let r = 0; r < ridges.length; r++) {
          const ridge = ridges[r];
          const d = (y - ridge[0]) / ridge[1];
          if (d < -1.6) continue;
          const k = Math.min(profile.length - 4, Math.floor((d + 2) * steps) * 4);
          const alpha = profile[k];
          const light = profile[k + 1] * ridge[2];
          const rim = profile[k + 2] * ridge[2];
          const lines = profile[k + 3] * ridge[2] * ridge[5];
          red = red * (1 - alpha) + alpha * 12 + 210 * (ridge[3] * light + .88 * rim + lines);
          green = green * (1 - alpha) + alpha * 4 + 199 * (ridge[4] * light + .77 * rim + lines);
          blue = blue * (1 - alpha) + alpha * 33 + 246 * (.97 * light + .84 * rim + lines);
        }
        const offset = (j * w + i) * 4, grain = Math.random() * 4 - 2;
        rgb[offset] = red + grain;
        rgb[offset + 1] = green + grain;
        rgb[offset + 2] = blue + grain;
        rgb[offset + 3] = 255;
      }
    }
    ctx.putImageData(pixels, 0, 0);
    const url = canvas.toDataURL('image/jpeg', .96);
    $('#wallpaper').setAttribute('href', url);
    $('.remote').style.setProperty('--wall', 'url("' + url + '")');
    return url;
  }

  drawKeyboard();
  let wallpaper;
  try {
    wallpaper = drawWallpaper();
  } catch {
    // The vector background remains usable when canvas export is disabled.
    wallpaper = null;
  }
  // Both screens use the same local coordinates. Mirror the visitor's
  // pointer between them without a frame loop or a real remote session.
  const screens = all('.screen-hit');
  const pointers = all('.paired-pointer');
  const mirrors = $('.machines');
  let hideEcho;
  function showEcho(event) {
    const screen = event.currentTarget;
    const point = new DOMPoint(event.clientX, event.clientY).matrixTransform(screen.getScreenCTM().inverse());
    const x = clamp(point.x, 0, 440), y = clamp(point.y, 0, 249);
    pointers.forEach(pointer => pointer.setAttribute('transform', 'translate(' + x + ' ' + y + ')'));
    clearTimeout(hideEcho);
    mirrors.classList.add('mirroring');
  }
  function stopEcho() {
    hideEcho = setTimeout(() => mirrors.classList.remove('mirroring'), 320);
  }
  screens.forEach(screen => {
    screen.addEventListener('pointermove', showEcho);
    screen.addEventListener('pointerleave', stopEcho);
    screen.addEventListener('pointercancel', stopEcho);
    screen.addEventListener('pointerdown', event => {
      showEcho(event);
      if (event.pointerType !== 'mouse') stopEcho();
      if (lowMotion()) return;
      for (const ring of all('.echo')) {
        ring.animate([{ r: '2px', opacity: .95 }, { r: '44px', opacity: 0 }],
          { duration: 580, easing: 'ease-out' });
      }
    });
  });
  const dust = $('.dust');
  for (let i = 0; i < 48; i++) {
    const star = document.createElement('i');
    star.style.cssText = 'left:' + Math.random() * 100 + '%;top:' + Math.random() * 100 +
      '%;--size:' + (.8 + Math.random() * 1.9) + 'px;--time:' + (1.8 + Math.random() * 3.2) +
      's;animation-delay:-' + Math.random() * 5 + 's';
    dust.append(star);
  }

  const hero = $('.hero');
  const rig = $('.rig');
  hero.addEventListener('pointermove', e => {
    if (!fine.matches || lowMotion() || narrow.matches || e.target.matches('.screen-hit')) return;
    const box = hero.getBoundingClientRect();
    rig.style.setProperty('--mx', ((e.clientX - box.left) / box.width - .5) * 12 + 'px');
    rig.style.setProperty('--my', ((e.clientY - box.top) / box.height - .5) * 10 + 'px');
  });
  const resetScene = () => { rig.style.removeProperty('--mx'); rig.style.removeProperty('--my'); };
  hero.addEventListener('pointerleave', resetScene);
  reduced.addEventListener('change', resetScene);
  all('.feature').forEach(card => {
    card.addEventListener('pointermove', e => {
      if (!fine.matches || lowMotion()) return;
      const box = card.getBoundingClientRect();
      card.style.setProperty('--tilt-x', (0.5 - (e.clientY - box.top) / box.height) * 6 + 'deg');
      card.style.setProperty('--tilt-y', ((e.clientX - box.left) / box.width - 0.5) * 6 + 'deg');
      card.style.setProperty('--x', e.clientX - box.left + 'px');
      card.style.setProperty('--y', e.clientY - box.top + 'px');
    });
    card.addEventListener('pointerleave', () => {
      card.style.removeProperty('--tilt-x');
      card.style.removeProperty('--tilt-y');
      card.style.removeProperty('--x');
      card.style.removeProperty('--y');
    });
  });

  // The illuminated nodes drift inside the hero and respond to nearby pointers.
  // Stop drawing while the scene is out of view, in the background or under the demo.
  function createStarField() {
    const canvas = $('.constellation');
    const ctx = canvas.getContext('2d');
    if (!ctx) return () => {};
    const pointer = { x: -1000, y: -1000 };
    const stars = Array.from({ length: 60 }, () => ({
      u: Math.random(), v: Math.random(), phase: Math.random() * Math.PI * 2,
      speed: .24 + Math.random() * .46, size: .6 + Math.random() * .95
    }));
    let width, height, frame, last = 0, visible = true;
    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      const ratio = Math.min(1.3, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    }
    function draw(ms) {
      frame = requestAnimationFrame(draw);
      if (ms - last < 1000 / 24 || launching()) return;
      last = ms;
      const t = ms / 1000;
      ctx.clearRect(0, 0, width, height);
      const count = width < 650 ? 32 : stars.length;
      const reach = Math.min(width * .16, 135);
      ctx.fillStyle = '#d6c6ff';
      ctx.strokeStyle = '#b691ff';
      ctx.lineWidth = .85;
      for (let i = 0; i < count; i++) {
        const p = stars[i], a = t * p.speed + p.phase;
        p.x = p.u * width + Math.sin(a) * 22;
        p.y = p.v * height + Math.cos(a * .8) * 17;
        const dx = pointer.x - p.x, dy = pointer.y - p.y;
        const near = Math.max(0, 1 - Math.hypot(dx, dy) / 170);
        p.x += dx * near * .33;
        p.y += dy * near * .33;
        p.alpha = clamp(Math.min(p.u, 1 - p.u, p.v, 1 - p.v) * 6, 0, 1);
        ctx.globalAlpha = p.alpha * (.45 + .22 * Math.sin(2 * a) + near * .32);
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size + near, 0, Math.PI * 2);
        ctx.fill();
        for (let j = 0; j < i; j++) {
          const q = stars[j];
          const distance2 = (p.x - q.x) ** 2 + (p.y - q.y) ** 2;
          if (distance2 >= reach ** 2) continue;
          ctx.globalAlpha = p.alpha * q.alpha * (.19 + near * .48) * (1 - distance2 / (reach ** 2));
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(q.x, q.y);
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    }
    function sync() {
      cancelAnimationFrame(frame);
      const run = visible && !lowMotion() && !document.hidden && !$('#demo').open;
      hero.classList.toggle('resting', !run);
      if (run) {
        if (!width || !height) resize();
        frame = requestAnimationFrame(draw);
      }
    }
    hero.addEventListener('pointermove', e => {
      if (lowMotion() || !fine.matches) return;
      const rect = canvas.getBoundingClientRect();
      pointer.x = e.clientX - rect.left;
      pointer.y = e.clientY - rect.top;
    });
    hero.addEventListener('pointerleave', () => { pointer.x = pointer.y = -1000; });
    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(hero);
    }
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', sync);
    resize();
    sync();
    return sync;
  }
  const syncField = createStarField();

  // Mobile navigation, current section and scroll entrances.
  const menu = $('.menu');
  const nav = $('#nav');
  const navItems = all('a', nav);
  function openMenu(value) {
    menu.setAttribute('aria-expanded', value);
    nav.classList.toggle('open', value);
  }
  menu.addEventListener('click', () => {
    openMenu(!nav.classList.contains('open'));
    if (nav.classList.contains('open')) navItems[0].focus({preventScroll:true});
  });
  document.addEventListener('click', e => {
    if (!menu.contains(e.target) && nav.classList.contains('open')) openMenu(false);
  });
  document.addEventListener('focusin', e => {
    if (nav.classList.contains('open') && !e.target.closest('.header')) openMenu(false);
  });
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      openMenu(false);
      menu.focus();
    }
  });
  narrow.addEventListener('change', () => openMenu(false));

  let pending = false;
  function showCurrentSection() {
    const maxY = Math.max(1, root.scrollHeight - innerHeight);
    const end = window.scrollY >= maxY - 3;
    if (!lowMotion()) {
      $('.scroll-line').style.setProperty('--read', clamp(window.scrollY / maxY, 0, 1));
      $('.floor').style.setProperty('--ground', clamp(window.scrollY * .13, 0, 86) + 'px');
    }
    let active = navItems[0];
    for (const item of navItems) {
      if ($(item.hash).getBoundingClientRect().top <= innerHeight * .31 || end) active = item;
    }
    navItems.forEach(item => {
      if (item === active) item.setAttribute('aria-current', 'location');
      else item.removeAttribute('aria-current');
    });
    pending = false;
  }
  function queueSectionCheck() {
    if (!pending) requestAnimationFrame(showCurrentSection);
    pending = true;
  }
  window.addEventListener('scroll', queueSectionCheck, { passive: true });
  window.addEventListener('resize', queueSectionCheck);
  showCurrentSection();
  if ('ResizeObserver' in window) new ResizeObserver(queueSectionCheck).observe(document.body);
  function showLicense() {
    if (location.hash === '#license') $('#license').open = true;
  }
  showLicense();
  window.addEventListener('hashchange', showLicense);
  $('a[href="#license"]').addEventListener('click', () => { $('#license').open = true; });

  if ('IntersectionObserver' in window && !lowMotion()) {
    const enters = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        const el = entry.target;
        el.classList.add('visible');
        const delay = el.matches('.feature') && !narrow.matches ? all('.feature').indexOf(el) * 70 : 0;
        if (!lowMotion() && el.animate) {
          if (el.matches('.steps, .answers')) {
            [...el.children].forEach((item, i) => item.animate([
              { opacity: 0, transform: 'translateY(17px)' }, { opacity: 1, transform: 'none' }
            ], { duration: 500, delay: i * 95, easing: 'cubic-bezier(.2,.72,.24,1)', fill: 'backwards' }));
          } else {
            const reveal = el.animate([{ opacity: 0, translate: '0 18px' }, { opacity: 1, translate: '0 0' }],
              { duration: 580, delay, easing: 'cubic-bezier(.2,.72,.24,1)', fill: 'backwards' });
            if (launching() && !root.classList.contains('entering')) {
              reveal.pause();
              introReveals.add(reveal);
            }
          }
        }
        enters.unobserve(el);
      }
    }, { threshold: .04 });
    all('.reveal').forEach(el => enters.observe(el));
  }

  // Demo state is local to this tab. The three views use the same sample PC.
  const demo = $('#demo');
  const pause = $('#pause-chart');
  const note = $('.note');
  const editor = $('textarea', note);
  let currentView = 'hardware', metric = 0, timer;
  let paused = lowMotion();
  const labels = ['CPU', 'GPU', 'Memory'];
  const history = [32,68,46].map((base, index) =>
    Array.from({length:61}, (_, i) => Math.round(base + (Math.sin(i * .49) * 8 + Math.random() * 17 - 8) * (index === 2 ? .18 : 1)))
  );
  function renderChart() {
    const values = history[metric];
    const path = values.map((value, i) => (i ? 'L' : 'M') + (10 * i) + ' ' + (164 - 1.64 * value).toFixed(1)).join('');
    $('.plot').setAttribute('d', path);
    $('.fill').setAttribute('d', path + 'V164H0Z');
    all('[data-metric]').forEach((btn, i) => {
      btn.setAttribute('aria-pressed', metric === i);
      btn.style.setProperty('--usage', history[i][60] / 100);
      $('strong', btn).textContent = history[i][60] + '%';
    });
    $('#chart-label').textContent = labels[metric] + ' usage over the last minute';
  }
  function updateTimer() {
    clearInterval(timer);
    pause.setAttribute('aria-label', paused ? 'Resume demo chart' : 'Pause demo chart');
    $('use', pause).setAttribute('href', paused ? '#play' : '#pause');
    if (!demo.open || currentView !== 'hardware' || paused || document.hidden) return;
    timer = setInterval(() => {
      history.forEach((values, i) => {
        const target = [32,68,46][i];
        const change = (Math.random() - .5) * (i === 2 ? 3 : 29);
        values.push(clamp(Math.round(.7 * values[60] + .3 * target + change), 3, 98));
        values.shift();
      });
      renderChart();
    }, 1000);
  }
  all('[data-metric]').forEach(btn => btn.addEventListener('click', () => {
    metric = Number(btn.dataset.metric);
    renderChart();
  }));
  pause.addEventListener('click', () => { paused = !paused; updateTimer(); });
  document.addEventListener('visibilitychange', updateTimer);
  function syncMotion() {
    if (lowMotion()) {
      finishLaunch();
      resetScene();
      for (const animation of document.getAnimations()) {
        if (!animation.animationName && animation.playState === 'running') animation.cancel();
      }
    }
    paused = lowMotion();
    updateTimer();
    syncField();
    queueSectionCheck();
    $('use', motionButton).setAttribute('href', paused ? '#play' : '#pause');
    $('span', motionButton).textContent = paused ? 'Resume motion' : 'Pause motion';
  }
  motionButton.addEventListener('click', () => {
    root.classList.toggle('quiet');
    syncMotion();
  });
  reduced.addEventListener('change', syncMotion);

  // Nested file browser. Notes.txt reflects edits made in the Control view.
  const samples = {
    Documents: { 'Notes.txt': () => editor.value, 'Setup.txt': () => '1. Extract the entire ZIP.\n2. Open RemoteControl.exe on both PCs.\n3. Follow the pairing instructions included in the download.' },
    ...(wallpaper ? { Pictures: { 'Violet.jpg': () => wallpaper } } : {})
  };
  let path = [];
  function renderFiles() {
    const crumbs = $('.path'), list = $('.browser');
    crumbs.replaceChildren();
    list.replaceChildren();
    const node = path.reduce((folder, key) => folder[key], samples);
    function navigate(nextPath) {
      path = nextPath;
      renderFiles();
      ($('button', list) || all('button', crumbs).at(-1))?.focus({preventScroll:true});
    }
    ['Desktop PC', ...path].forEach((label, index) => {
      const current = index === path.length;
      const item = document.createElement(current ? 'span' : 'button');
      if (index) crumbs.append(' / ');
      item.textContent = label;
      if (!current) item.addEventListener('click', () => navigate(path.slice(0, index)));
      crumbs.append(item);
    });
    if (typeof node !== 'function') {
      Object.keys(node).forEach(label => {
        const row = document.createElement('button');
        const folder = typeof node[label] === 'object';
        row.innerHTML = icon(folder ? 'folder' : 'document');
        row.append(label);
        const type = document.createElement('small');
        type.textContent = folder ? 'Folder' : label.endsWith('.jpg') ? 'Image' : 'Text';
        row.append(type);
        row.addEventListener('click', () => navigate([...path, label]));
        list.append(row);
      });
    } else if (path.at(-1).endsWith('.jpg') && node()) {
      const img = document.createElement('img');
      img.alt = 'Violet waves wallpaper';
      img.src = node();
      list.append(img);
    } else {
      const text = document.createElement('pre');
      text.textContent = node() || '(Empty file)';
      list.append(text);
    }
  }

  const bar = $('.titlebar');
  const area = $('.desktop-area');
  let drag;
  function placeNote(left, top) {
    note.style.left = clamp(left, 0, area.clientWidth - note.offsetWidth) + 'px';
    note.style.top = clamp(top, 0, area.clientHeight - note.offsetHeight) + 'px';
  }
  function fitNote() {
    if (demo.open && currentView === 'control' && !note.hidden) placeNote(note.offsetLeft, note.offsetTop);
  }
  bar.addEventListener('pointerdown', e => {
    if (e.target.closest('button') || e.button !== 0) return;
    drag = { x: e.clientX - note.offsetLeft, y: e.clientY - note.offsetTop };
    bar.setPointerCapture(e.pointerId);
  });
  bar.addEventListener('pointermove', e => {
    if (drag && bar.hasPointerCapture(e.pointerId)) placeNote(e.clientX - drag.x, e.clientY - drag.y);
  });
  bar.addEventListener('lostpointercapture', () => { drag = null; });
  $('#minimize').addEventListener('click', () => { note.hidden = true; $('#restore').focus(); });
  $('#restore').addEventListener('click', () => {
    note.hidden = !note.hidden;
    fitNote();
    if (!note.hidden) editor.focus();
  });
  window.addEventListener('resize', fitNote);

  function showView(name) {
    currentView = name;
    all('.view', demo).forEach(view => { view.hidden = view.id !== name; });
    all('[data-view]').forEach(button => button.setAttribute('aria-pressed', button.dataset.view === name));
    if (name === 'hardware') renderChart();
    if (name === 'files') renderFiles();
    if (name === 'control') fitNote();
    updateTimer();
  }
  all('[data-view]').forEach(button => button.addEventListener('click', () => showView(button.dataset.view)));
  all('[data-demo]').forEach(button => button.addEventListener('click', () => {
    path = [];
    note.hidden = false;
    demo.showModal();
    syncField();
    showView(button.dataset.demo);
  }));
  $('#dismiss').addEventListener('click', () => demo.close());
  demo.addEventListener('click', e => { if (e.target === demo) demo.close(); });
  demo.addEventListener('close', () => { updateTimer(); syncField(); });
  document.documentElement.classList.remove('no-js');
})();
