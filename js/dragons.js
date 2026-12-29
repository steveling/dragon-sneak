/* ==========================================================================
   Dragon Sneak — js/dragons.js (window.DS_DRAGONS)
   Sprite preloader (all 21 illustrated .webp sprites), dragon/Momma/Baron
   Canvas 2D renderer, Master Crown & Egg-on-head anchors, stealth cover,
   ability flare FX, ambient elemental particles & fireworks.
   ========================================================================== */
(function () {
  'use strict';

  const SPRITE_KEYS = [
    'dragon_earth', 'dragon_water', 'dragon_fire', 'dragon_wind', 'dragon_star',
    'momma_earth', 'momma_water', 'momma_fire', 'momma_wind', 'momma_star',
    'baron_nabbers',
    'pose_fire_egg', 'pose_earth_cover', 'pose_star_cloak', 'pose_water_hatch',
    'crown',
    'egg_earth', 'egg_water', 'egg_fire', 'egg_wind', 'egg_star'
  ];

  // Fallback ratios measured from actual assets/sprites/*.webp pixels
  const FALLBACK_RATIOS = {
    baron_nabbers: 277 / 420,
    crown: 280 / 185,
    dragon_earth: 273 / 273,
    dragon_fire: 376 / 342,
    dragon_star: 254 / 303,
    dragon_water: 264 / 299,
    dragon_wind: 279 / 317,
    egg_earth: 173 / 220,
    egg_fire: 171 / 220,
    egg_star: 171 / 220,
    egg_water: 171 / 220,
    egg_wind: 172 / 220,
    momma_earth: 336 / 319,
    momma_fire: 420 / 366,
    momma_star: 327 / 315,
    momma_water: 318 / 400,
    momma_wind: 420 / 413,
    pose_earth_cover: 440 / 216,
    pose_fire_egg: 440 / 221,
    pose_star_cloak: 440 / 218,
    pose_water_hatch: 440 / 297
  };

  // Native facing of each dragon sprite (1 = right, -1 = left)
  const NATIVE_FACING = {
    earth: 1,
    water: 1,
    fire: 1,
    wind: -1,
    star: 1
  };

  // Exact tested anchors from dragon_mocks.html (% of sprite box)
  const FALLBACK_CROWN_ANCHORS = {
    earth: { x: 78, y: 15, w: 20, rot: 8 },
    water: { x: 79, y: 15.5, w: 18.5, rot: 9 },
    fire:  { x: 45, y: 15.5, w: 16, rot: -10 },
    wind:  { x: 27.5, y: 26, w: 17.5, rot: -12 },
    star:  { x: 77, y: 16, w: 19, rot: 10 }
  };

  const FALLBACK_EGG_ANCHORS = {
    earth: { x: 64, y: 63, w: 24, rot: -6 },
    water: { x: 84, y: 58, w: 25, rot: 8 },
    fire:  { x: 50, y: 58, w: 20, rot: -4 },
    wind:  { x: 41, y: 69, w: 23, rot: -6 },
    star:  { x: 85, y: 62, w: 25, rot: 6 }
  };

  const ELEMENT_COLORS = {
    earth: { main: '#78b65b', accent: '#b67b4b', glow: '#9be27a', light: '#e6f5d5' },
    water: { main: '#38bdf8', accent: '#0284c7', glow: '#7dd3fc', light: '#dcf4ff' },
    fire:  { main: '#ff7849', accent: '#e11d48', glow: '#ffc93c', light: '#ffe4cf' },
    wind:  { main: '#a5b4fc', accent: '#6ee7b7', glow: '#c7d2fe', light: '#eef2ff' },
    star:  { main: '#9b6bff', accent: '#fde047', glow: '#fef08a', light: '#f3ebff' }
  };

  const images = {};
  const loaded = {};
  let loadedCount = 0;
  let startedPreload = false;

  const reducedMotion = (typeof window !== 'undefined' && window.matchMedia)
    ? window.matchMedia('(prefers-reduced-motion: reduce)').matches
    : false;

  function resolveSpritePath(key) {
    if (window.DS_DATA && window.DS_DATA.SPRITES && window.DS_DATA.SPRITES[key]) {
      const entry = window.DS_DATA.SPRITES[key];
      return typeof entry === 'string' ? entry : (entry.src || ('assets/sprites/' + key + '.webp'));
    }
    return 'assets/sprites/' + key + '.webp';
  }

  function preload(onProgress) {
    if (startedPreload) {
      if (onProgress) onProgress(loadedCount / SPRITE_KEYS.length, loadedCount, SPRITE_KEYS.length);
      return Promise.resolve(images);
    }
    startedPreload = true;
    return new Promise((resolve) => {
      let settled = 0;
      const total = SPRITE_KEYS.length;
      const finishOne = (key, ok) => {
        settled++;
        if (ok) {
          loaded[key] = true;
          loadedCount++;
        }
        if (onProgress) onProgress(settled / total, loadedCount, total);
        if (settled >= total) resolve(images);
      };
      for (let i = 0; i < total; i++) {
        const key = SPRITE_KEYS[i];
        const img = new Image();
        img.decoding = 'async';
        img.onload = () => finishOne(key, true);
        img.onerror = () => finishOne(key, false);
        img.src = resolveSpritePath(key);
        images[key] = img;
      }
    });
  }

  function getSprite(key) {
    const img = images[key];
    if (img && loaded[key] && img.naturalWidth > 0) return img;
    return null;
  }

  function getRatio(key) {
    const img = getSprite(key);
    if (img) return img.naturalWidth / img.naturalHeight;
    return FALLBACK_RATIOS[key] || 1;
  }

  function normalizeAnchor(a) {
    if (!a) return { x: 0.5, y: 0.2, w: 0.2, rot: 0 };
    // Accepts either percentage (0..100) or normalized fraction (0..1)
    const isPct = (a.x > 1.5 || a.y > 1.5 || a.w > 1.5);
    return {
      x: isPct ? a.x / 100 : a.x,
      y: isPct ? a.y / 100 : a.y,
      w: isPct ? a.w / 100 : a.w,
      rot: a.rot || 0
    };
  }

  function getCrownAnchor(element) {
    const map = (window.DS_DATA && window.DS_DATA.CROWN_ANCHORS) || FALLBACK_CROWN_ANCHORS;
    return normalizeAnchor(map[element] || FALLBACK_CROWN_ANCHORS[element]);
  }

  function getEggAnchor(element) {
    const map = (window.DS_DATA && window.DS_DATA.EGG_ANCHORS) || FALLBACK_EGG_ANCHORS;
    return normalizeAnchor(map[element] || FALLBACK_EGG_ANCHORS[element]);
  }

  function colorsOf(element) {
    return ELEMENT_COLORS[element] || ELEMENT_COLORS.earth;
  }

  function drawFallbackSilhouette(ctx, w, h, color, isEgg) {
    ctx.save();
    ctx.fillStyle = color;
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = Math.max(2, w * 0.04);
    ctx.beginPath();
    if (isEgg) {
      ctx.ellipse(0, -h * 0.48, w * 0.42, h * 0.48, 0, 0, Math.PI * 2);
    } else {
      ctx.ellipse(0, -h * 0.42, w * 0.36, h * 0.36, 0, 0, Math.PI * 2);
    }
    ctx.fill();
    ctx.stroke();
    if (!isEgg) {
      ctx.fillStyle = '#fff8ea';
      ctx.beginPath();
      ctx.arc(w * 0.1, -h * 0.5, w * 0.09, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#2b1d14';
      ctx.beginPath();
      ctx.arc(w * 0.12, -h * 0.5, w * 0.045, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawShadow(ctx, x, y, rx, ry, alpha) {
    ctx.save();
    ctx.fillStyle = 'rgba(43, 29, 20, ' + (alpha == null ? 0.22 : alpha) + ')';
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function drawBushDisguise(ctx, x, y, size, element, time, alpha) {
    const col = colorsOf(element);
    const wiggle = reducedMotion ? 0 : Math.sin(time * 7) * 0.03;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(wiggle);
    ctx.globalAlpha = alpha == null ? 1 : alpha;

    // Elemental spine crest peeking out above the disguise leaves!
    ctx.fillStyle = col.main;
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.5;
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * 11 - 6, -size * 0.42);
      ctx.lineTo(i * 11, -size * 0.62 - (i === 0 ? 5 : 0));
      ctx.lineTo(i * 11 + 6, -size * 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Lush leaf puffs
    const puffs = [
      { ox: -16, oy: -14, r: 17, c: '#4d9b4d' },
      { ox: 16, oy: -13, r: 16, c: '#4d9b4d' },
      { ox: -9, oy: -25, r: 15, c: '#65b858' },
      { ox: 10, oy: -24, r: 15, c: '#65b858' },
      { ox: 0, oy: -18, r: 19, c: '#78c962' }
    ];
    for (let i = 0; i < puffs.length; i++) {
      const p = puffs[i];
      ctx.fillStyle = p.c;
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Cute peeking eyes
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.ellipse(-6, -22, 4.5, 5, 0, 0, Math.PI * 2);
    ctx.ellipse(6, -22, 4.5, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2b1d14';
    const lookX = Math.sin(time * 2.1) * 1.4;
    ctx.beginPath();
    ctx.arc(-6 + lookX, -22, 2.2, 0, Math.PI * 2);
    ctx.arc(6 + lookX, -22, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Soft leaf sparkles
    ctx.fillStyle = '#fff8ea';
    ctx.globalAlpha *= 0.85;
    ctx.font = '700 12px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('shh!', 0, -size * 0.72 + Math.sin(time * 4) * 2);

    ctx.restore();
  }

  function drawEgg(ctx, x, y, element, opts) {
    opts = opts || {};
    const h = opts.height || 44;
    const key = 'egg_' + (element || 'earth');
    const ratio = getRatio(key);
    const w = h * ratio;
    const img = getSprite(key);
    const col = colorsOf(element);
    const time = opts.time || 0;
    const wobble = opts.wobble ? Math.sin(time * 16) * (opts.wobbleAmp || 0.08) : 0;

    ctx.save();
    ctx.translate(x, y);

    if (opts.shadow !== false) {
      drawShadow(ctx, 0, 2, w * 0.48, w * 0.2, 0.24);
    }

    if (opts.glow !== false) {
      const gr = Math.max(w, h) * (0.78 + Math.sin(time * 3.5) * 0.08);
      const grad = ctx.createRadialGradient(0, -h * 0.45, 4, 0, -h * 0.45, gr);
      grad.addColorStop(0, col.glow + 'aa');
      grad.addColorStop(1, col.glow + '00');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -h * 0.45, gr, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.rotate(wobble);
    if (img) {
      ctx.drawImage(img, -w / 2, -h, w, h);
    } else {
      drawFallbackSilhouette(ctx, w, h, col.main, true);
    }

    if (opts.bubbled) {
      const br = Math.max(w, h) * 0.62;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.fillStyle = 'rgba(186,230,253,0.28)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, -h * 0.48, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath();
      ctx.arc(-br * 0.32, -h * 0.48 - br * 0.32, br * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  function drawAbilityFlare(ctx, x, y, element, progress) {
    // progress 0 -> 1
    if (progress <= 0 || progress >= 1) return;
    const col = colorsOf(element);
    const ease = 1 - Math.pow(1 - progress, 3);
    const alpha = Math.max(0, 1 - progress);
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = alpha;

    if (element === 'earth') {
      // Ground-smash ring + bouncing dirt rings
      ctx.strokeStyle = '#b67b4b';
      ctx.lineWidth = 8 * (1 - progress * 0.6);
      ctx.beginPath();
      ctx.ellipse(0, 0, 26 + ease * 78, 14 + ease * 40, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeStyle = '#9be27a';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 18 + ease * 62, 10 + ease * 31, 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (element === 'water') {
      // Splash arc + bubbles
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 7 * alpha + 2;
      ctx.beginPath();
      ctx.ellipse(0, -6, 22 + ease * 76, 13 + ease * 42, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#e0f2fe';
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + progress * 2;
        const dist = 20 + ease * 64;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * dist, -12 + Math.sin(ang) * dist * 0.5 - ease * 18, 6 * (1 - progress * 0.4), 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (element === 'fire') {
      // Warm flame burst ring
      const grad = ctx.createRadialGradient(0, -18, 6, 0, -18, 26 + ease * 76);
      grad.addColorStop(0, 'rgba(255, 240, 140, 0.9)');
      grad.addColorStop(0.55, 'rgba(255, 120, 73, 0.55)');
      grad.addColorStop(1, 'rgba(225, 29, 72, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, -18, 26 + ease * 76, 0, Math.PI * 2);
      ctx.fill();
    } else if (element === 'wind') {
      // Swirling gale ribbons
      ctx.strokeStyle = '#a5b4fc';
      ctx.lineWidth = 4.5;
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const start = progress * 6 + i * (Math.PI * 2 / 3);
        ctx.beginPath();
        ctx.ellipse(0, -14, 24 + ease * 66, 12 + ease * 30, 0, start, start + 1.9);
        ctx.stroke();
      }
      ctx.strokeStyle = '#6ee7b7';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -24, 16 + ease * 50, 9 + ease * 20, 0, -progress * 5, -progress * 5 + 2.6);
      ctx.stroke();
    } else {
      // Starlight shimmer burst
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(0, -22, 22 + ease * 68, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#fef08a';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2 + progress * 3;
        const r = 20 + ease * 58;
        drawMiniStar(ctx, Math.cos(a) * r, -22 + Math.sin(a) * r * 0.75, 8 * (1 - progress * 0.3));
      }
    }
    ctx.restore();
  }

  function drawMiniStar(ctx, x, y, r) {
    ctx.save();
    ctx.translate(x, y);
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const ang = (i * Math.PI) / 5 - Math.PI / 2;
      const rad = i % 2 === 0 ? r : r * 0.42;
      if (i === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
      else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDragon(ctx, opts) {
    const el = opts.element || 'earth';
    const x = opts.x || 0;
    const y = opts.y || 0;
    const baseH = opts.height || 74;
    const dir = opts.dir < 0 ? -1 : 1;
    const time = opts.time || 0;
    const moving = !!opts.moving;
    const hiding = !!opts.hiding;
    const cloaked = !!opts.cloaked;
    const carryingEgg = !!opts.carryingEgg;
    const eggEl = opts.eggElement || el;
    const col = colorsOf(el);

    // Choose sprite key based on special pose
    let spriteKey = 'dragon_' + el;
    let isPoseEarthCover = false;
    let isPoseFireEgg = false;
    let isPoseStarCloak = false;

    if (hiding && el === 'earth' && !carryingEgg) {
      spriteKey = 'pose_earth_cover';
      isPoseEarthCover = true;
    } else if (cloaked && el === 'star') {
      spriteKey = 'pose_star_cloak';
      isPoseStarCloak = true;
    } else if (carryingEgg && el === 'fire' && eggEl === 'fire') {
      spriteKey = 'pose_fire_egg';
      isPoseFireEgg = true;
    }

    const ratio = getRatio(spriteKey);
    const drawH = (isPoseEarthCover || isPoseStarCloak || isPoseFireEgg) ? baseH * 0.80 : baseH;
    const drawW = drawH * ratio;

    // Gentle animation: breathing squash/stretch + walk hop + glide hover
    let bobY = 0;
    let sx = 1;
    let sy = 1;
    let rot = 0;

    if (!reducedMotion) {
      if (opts.gliding) {
        bobY = -12 + Math.sin(time * 9) * 4;
        rot = Math.sin(time * 6) * 0.05;
      } else if (moving && !hiding) {
        const wave = Math.sin(time * 13);
        bobY = -Math.abs(wave) * 7;
        sx = 1 + wave * 0.045;
        sy = 1 - wave * 0.045;
        rot = wave * 0.035;
      } else {
        const breath = Math.sin(time * 3.1);
        sx = 1 + breath * 0.025;
        sy = 1 - breath * 0.025;
      }
      if (hiding) {
        sy *= 0.88;
        sx *= 1.07;
      }
      if (opts.abilityTimer > 0) {
        const bump = Math.sin(opts.abilityTimer * 18);
        sx *= 1 + bump * 0.08;
        sy *= 1 - bump * 0.08;
      }
    }

    // Active ability flare drawn under dragon
    if (opts.flareProgress > 0 && opts.flareProgress < 1) {
      drawAbilityFlare(ctx, x, y, el, opts.flareProgress);
    }

    // Ground contact shadow
    const shadowScale = opts.gliding ? 0.72 : (moving ? 0.92 : 1.0);
    drawShadow(ctx, x, y + 2, drawW * 0.36 * shadowScale, drawW * 0.14 * shadowScale, cloaked ? 0.12 : 0.24);

    // If hiding with a non-earth dragon, render leafy boulder-shrub disguise!
    if (hiding && !isPoseEarthCover) {
      ctx.save();
      ctx.globalAlpha = cloaked ? 0.55 : 1;
      drawBushDisguise(ctx, x, y + 2, baseH * 0.92, el, time, 1);
      if (carryingEgg) {
        drawEgg(ctx, x, y - baseH * 0.55, eggEl, { height: 32, time: time, glow: true, shadow: false, bubbled: true });
      }
      ctx.restore();
      if (opts.playerTag) drawPlayerTag(ctx, x, y - baseH - 18, opts.playerTag, col.main);
      if (opts.emote) drawEmoteBubble(ctx, x, y - baseH - 42, opts.emote, time);
      return;
    }

    ctx.save();
    ctx.translate(x, y + bobY);

    // Star-cloak shimmer aura
    if (cloaked) {
      const auraR = Math.max(drawW, drawH) * 0.62;
      const g = ctx.createRadialGradient(0, -drawH * 0.48, 4, 0, -drawH * 0.48, auraR);
      g.addColorStop(0, 'rgba(253, 224, 71, 0.38)');
      g.addColorStop(0.6, 'rgba(155, 107, 255, 0.25)');
      g.addColorStop(1, 'rgba(155, 107, 255, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(0, -drawH * 0.48, auraR, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.58 + Math.sin(time * 9) * 0.14;
    } else if (opts.alpha != null) {
      ctx.globalAlpha = opts.alpha;
    }

    // Horizontal flip matching travel direction vs native sprite facing
    const native = NATIVE_FACING[el] || 1;
    const flipX = dir * native;
    ctx.scale(flipX * sx, sy);
    ctx.rotate(rot);

    // Draw sprite (or fallback silhouette)
    const img = getSprite(spriteKey);
    if (img) {
      ctx.drawImage(img, -drawW / 2, -drawH, drawW, drawH);
    } else {
      drawFallbackSilhouette(ctx, drawW, drawH, col.main, false);
    }

    // Carrying Egg (for non-pose_fire_egg combos, cradle cleanly using exact EGG_ANCHORS)
    if (carryingEgg && !isPoseFireEgg && !isPoseEarthCover && !isPoseStarCloak) {
      const ea = getEggAnchor(el);
      const eggW = drawW * ea.w;
      const eggH = eggW / getRatio('egg_' + eggEl);
      const ex = -drawW / 2 + drawW * ea.x;
      const ey = -drawH + drawH * ea.y;
      ctx.save();
      ctx.translate(ex, ey);
      ctx.rotate((ea.rot * Math.PI) / 180);
      const eImg = getSprite('egg_' + eggEl);
      if (eImg) {
        ctx.drawImage(eImg, -eggW / 2, -eggH / 2, eggW, eggH);
      } else {
        drawFallbackSilhouette(ctx, eggW, eggH, colorsOf(eggEl).main, true);
      }
      if (opts.eggBubbled) {
        ctx.strokeStyle = 'rgba(255,255,255,0.9)';
        ctx.fillStyle = 'rgba(186,230,253,0.28)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, Math.max(eggW, eggH) * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (carryingEgg && isPoseStarCloak) {
      // Tiny sparkly egg floats safely beside cloaked Twinkle
      drawEgg(ctx, 18, -drawH * 0.65 + Math.sin(time * 6) * 3, eggEl, {
        height: 28, time: time, glow: true, shadow: false, bubbled: true
      });
    } else if (carryingEgg && isPoseFireEgg && opts.eggBubbled) {
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, -drawH * 0.45, 22, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Master Dragon Rescuer Crown (anchored precisely between horns above brow!)
    if (opts.crown && !isPoseEarthCover && !isPoseStarCloak && !isPoseFireEgg) {
      const ca = getCrownAnchor(el);
      const cw = drawW * ca.w * 1.15;
      const ch = cw / getRatio('crown');
      const cx = -drawW / 2 + drawW * ca.x;
      const cy = -drawH + drawH * ca.y;
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((ca.rot * Math.PI) / 180);
      const cImg = getSprite('crown');
      if (cImg) {
        ctx.drawImage(cImg, -cw / 2, -ch * 0.88, cw, ch);
      } else {
        ctx.fillStyle = '#ffc93c';
        ctx.strokeStyle = '#2b1d14';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(-cw * 0.45, 0);
        ctx.lineTo(-cw * 0.45, -ch * 0.7);
        ctx.lineTo(-cw * 0.18, -ch * 0.35);
        ctx.lineTo(0, -ch * 0.9);
        ctx.lineTo(cw * 0.18, -ch * 0.35);
        ctx.lineTo(cw * 0.45, -ch * 0.7);
        ctx.lineTo(cw * 0.45, 0);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    ctx.restore();

    // Goofy spinning stars after Momma's Boop-Sneeze
    if (opts.bonkTimer > 0) {
      ctx.save();
      ctx.translate(x, y - baseH - 4);
      for (let i = 0; i < 3; i++) {
        const ang = time * 8 + i * ((Math.PI * 2) / 3);
        ctx.fillStyle = '#fde047';
        ctx.strokeStyle = '#2b1d14';
        ctx.lineWidth = 1.4;
        drawMiniStar(ctx, Math.cos(ang) * 20, Math.sin(ang) * 7, 7);
      }
      ctx.restore();
    }

    // Floating P1 / P2 badge in Co-op
    if (opts.playerTag) {
      drawPlayerTag(ctx, x, y - drawH - (opts.crown ? 18 : 8), opts.playerTag, opts.playerTag === 'P1' ? '#ffc93c' : '#38bdf8');
    }

    // Co-op emote bubble
    if (opts.emote) {
      drawEmoteBubble(ctx, x, y - drawH - (opts.playerTag ? 44 : 26), opts.emote, time);
    }

    // Star-cloak sparkles drifting around dragon
    if (cloaked && !reducedMotion) {
      ctx.save();
      ctx.fillStyle = '#fef08a';
      for (let i = 0; i < 4; i++) {
        const a = time * 2.8 + i * 1.57;
        drawMiniStar(ctx, x + Math.cos(a) * 28, y - drawH * 0.5 + Math.sin(a * 1.3) * 18, 4 + Math.sin(time * 8 + i) * 1.5);
      }
      ctx.restore();
    }
  }

  function drawPlayerTag(ctx, x, y, tag, bg) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = bg || '#ffc93c';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2;
    roundRect(ctx, -16, -12, 32, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b1d14';
    ctx.font = '700 10.5px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(tag, 0, -2.5);
    ctx.restore();
  }

  function drawEmoteBubble(ctx, x, y, emoji, time) {
    const bob = reducedMotion ? 0 : Math.sin(time * 6) * 3;
    ctx.save();
    ctx.translate(x, y + bob);
    ctx.fillStyle = '#fff8ea';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.5;
    roundRect(ctx, -22, -24, 44, 38, 16);
    ctx.fill();
    ctx.stroke();
    ctx.font = '22px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(emoji, 0, -5);
    ctx.restore();
  }

  function drawMomma(ctx, opts) {
    const el = opts.element || 'earth';
    const x = opts.x || 0;
    const y = opts.y || 0;
    const state = opts.state || 'snooze'; // snooze | wake | look | happy
    const time = opts.time || 0;
    const h = opts.height || 124;
    const key = 'momma_' + el;
    const w = h * getRatio(key);
    const col = colorsOf(el);

    // Cozy nest cushion beneath Momma
    ctx.save();
    ctx.translate(x, y + 6);
    ctx.fillStyle = el === 'wind' ? 'rgba(255,255,255,0.85)' :
                    el === 'water' ? '#58c990' :
                    el === 'star' ? '#4a3d80' :
                    el === 'fire' ? '#8c4b3a' : '#a87e4c';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(0, 0, w * 0.62, w * 0.24, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,248,234,0.45)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, -3, w * 0.5, w * 0.16, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    drawShadow(ctx, x, y + 2, w * 0.44, w * 0.14, 0.22);

    // Body bob based on state
    let sx = 1;
    let sy = 1;
    let rot = 0;
    let oy = 0;
    if (!reducedMotion) {
      if (state === 'snooze') {
        const s = Math.sin(time * 2.1);
        sx = 1 + s * 0.04;
        sy = 1 - s * 0.045;
      } else if (state === 'wake') {
        oy = -Math.abs(Math.sin(time * 12)) * 5;
        rot = Math.sin(time * 22) * 0.04;
      } else if (state === 'look') {
        oy = -6 + Math.sin(time * 4) * 2;
        rot = Math.sin(time * 2.4) * 0.06;
      } else if (state === 'happy') {
        rot = Math.sin(time * 3.8) * 0.07;
        oy = -Math.abs(Math.sin(time * 3.8)) * 5;
      }
    }

    ctx.save();
    ctx.translate(x, y + oy);
    ctx.scale((opts.dir < 0 ? -1 : 1) * sx, sy);
    ctx.rotate(rot);
    const img = getSprite(key);
    if (img) {
      ctx.drawImage(img, -w / 2, -h, w, h);
    } else {
      drawFallbackSilhouette(ctx, w, h, col.main, false);
    }
    ctx.restore();

    // State telegraph badge + particles!
    const badgeX = x + 36;
    const badgeY = y - h - 6;

    if (state === 'snooze') {
      // Mint ZZZ rising softly
      ctx.save();
      ctx.fillStyle = '#36c48c';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.2;
      for (let i = 0; i < 3; i++) {
        const p = (time * 0.55 + i * 0.33) % 1;
        const zx = x + 28 + Math.sin(time * 2 + i) * 7 + p * 18;
        const zy = y - h * 0.78 - p * 46;
        ctx.globalAlpha = 1 - p * 0.85;
        ctx.font = '700 ' + Math.round(14 + p * 10) + 'px Fredoka, sans-serif';
        ctx.strokeText('Z', zx, zy);
        ctx.fillText('Z', zx, zy);
      }
      // Signature snore bubble for Lagoon
      if (el === 'water') {
        const br = 8 + Math.sin(time * 2.1) * 5;
        ctx.globalAlpha = 0.75;
        ctx.fillStyle = 'rgba(186, 230, 253, 0.7)';
        ctx.strokeStyle = '#0284c7';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x + (opts.dir < 0 ? -38 : 38), y - h * 0.56, Math.max(4, br), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    } else if (state === 'wake') {
      drawStatePill(ctx, badgeX, badgeY + Math.sin(time * 14) * 3, '?', '#ffc93c', '#2b1d14');
    } else if (state === 'look') {
      drawStatePill(ctx, badgeX, badgeY + Math.sin(time * 10) * 2, '!', '#ff6b6b', '#fff8ea');
    } else if (state === 'happy') {
      drawStatePill(ctx, badgeX, badgeY + Math.sin(time * 4) * 3, '♥', '#ff6fae', '#fff8ea');
      ctx.save();
      ctx.fillStyle = '#ff6fae';
      for (let i = 0; i < 3; i++) {
        const p = (time * 0.5 + i * 0.33) % 1;
        ctx.globalAlpha = 1 - p;
        ctx.font = '700 16px sans-serif';
        ctx.fillText('♥', x - 20 + i * 22 + Math.sin(time * 3 + i) * 5, y - h * 0.85 - p * 44);
      }
      ctx.restore();
    }
  }

  function drawStatePill(ctx, x, y, text, bg, fg) {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = bg;
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fg;
    ctx.font = '700 22px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, 0, 1);
    ctx.restore();
  }

  function drawBaron(ctx, opts) {
    const x = opts.x || 0;
    const y = opts.y || 0;
    const h = opts.height || 112;
    const w = h * getRatio('baron_nabbers');
    const time = opts.time || 0;
    const dir = opts.dir < 0 ? -1 : 1;
    const mode = opts.mode || 'patrol'; // patrol | snooze | sneeze | tumbled

    drawShadow(ctx, x, y + 4, w * 0.42, w * 0.14, 0.26);

    ctx.save();
    ctx.translate(x, y);

    if (mode === 'tumbled') {
      ctx.translate(0, -18);
      ctx.rotate(Math.PI * 0.65 + Math.sin(time * 5) * 0.08);
    } else if (mode === 'sneeze') {
      ctx.rotate(Math.sin(time * 28) * 0.14);
      ctx.scale(1.06, 0.94);
    } else if (mode === 'snooze') {
      const b = Math.sin(time * 2);
      ctx.scale(1 + b * 0.03, 1 - b * 0.03);
    } else if (!reducedMotion && opts.moving !== false) {
      const wobble = Math.sin(time * 8);
      ctx.rotate(wobble * 0.06);
      ctx.translate(0, -Math.abs(wobble) * 4);
    }

    ctx.scale(dir, 1);
    const img = getSprite('baron_nabbers');
    if (img) {
      ctx.drawImage(img, -w / 2, -h, w, h);
    } else {
      drawFallbackSilhouette(ctx, w, h, '#5b235d', false);
    }
    ctx.restore();

    if (mode === 'sneeze') {
      ctx.save();
      ctx.fillStyle = '#fff8ea';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2;
      for (let i = 0; i < 4; i++) {
        const px = x + dir * (28 + i * 11 + Math.sin(time * 18 + i) * 4);
        const py = y - h * 0.58 + (i % 2 === 0 ? -8 : 6);
        ctx.beginPath();
        ctx.arc(px, py, 9 - i * 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
      drawStatePill(ctx, x + dir * 24, y - h - 10, '🤧', '#fff8ea', '#2b1d14');
    } else if (mode === 'snooze') {
      ctx.save();
      ctx.fillStyle = '#a5b4fc';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2;
      for (let i = 0; i < 2; i++) {
        const p = (time * 0.45 + i * 0.5) % 1;
        ctx.globalAlpha = 1 - p;
        ctx.font = '700 ' + Math.round(16 + p * 8) + 'px Fredoka, sans-serif';
        ctx.strokeText('Z', x + 22 + p * 20, y - h * 0.8 - p * 40);
        ctx.fillText('Z', x + 22 + p * 20, y - h * 0.8 - p * 40);
      }
      ctx.restore();
    } else if (opts.mustacheBlind) {
      drawStatePill(ctx, x, y - h - 12, '?!', '#ffc93c', '#2b1d14');
    }
  }

  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + w - r, y);
    ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r);
    ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
    ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }

  // Lightweight particle system for ambient wisps, bursts & victory fireworks
  function createFX() {
    return { list: [] };
  }

  function spawnBurst(fx, x, y, color, count, opts) {
    if (!fx) return;
    opts = opts || {};
    const n = reducedMotion ? Math.min(4, count) : count;
    for (let i = 0; i < n; i++) {
      const ang = (opts.ang != null ? opts.ang : Math.random() * Math.PI * 2);
      const spd = (opts.speed || 95) * (0.45 + Math.random() * 0.85);
      fx.list.push({
        x: x,
        y: y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - (opts.lift || 45),
        life: 0,
        maxLife: (opts.life || 0.75) * (0.7 + Math.random() * 0.55),
        r: (opts.size || 6) * (0.6 + Math.random() * 0.7),
        color: Array.isArray(color) ? color[i % color.length] : color,
        gravity: opts.gravity != null ? opts.gravity : 180,
        star: !!opts.star,
        ring: false
      });
    }
  }

  function spawnElementalPuff(fx, x, y, element) {
    const col = colorsOf(element);
    spawnBurst(fx, x, y - 24, [col.main, col.glow, '#fff8ea'], 12, {
      speed: 110, lift: 35, size: 7, life: 0.55, star: element === 'star'
    });
  }

  function spawnAmbient(fx, x, y, element) {
    if (!fx || reducedMotion || fx.list.length > 120) return;
    const col = colorsOf(element);
    fx.list.push({
      x: x + (Math.random() - 0.5) * 42,
      y: y - 8 - Math.random() * 36,
      vx: (Math.random() - 0.5) * 20,
      vy: element === 'earth' ? 14 : -18 - Math.random() * 18,
      life: 0,
      maxLife: 0.7 + Math.random() * 0.5,
      r: element === 'star' ? 5 : 3.5 + Math.random() * 2.5,
      color: Math.random() > 0.45 ? col.glow : col.main,
      gravity: element === 'earth' ? 28 : -8,
      star: element === 'star',
      ring: false
    });
  }

  function spawnFirework(fx, x, y) {
    const colors = ['#ffc93c', '#ff6fae', '#38bdf8', '#78b65b', '#a5b4fc', '#fde047', '#ff7849'];
    spawnBurst(fx, x, y, colors, 22, {
      speed: 170, lift: 25, size: 6.5, life: 1.15, gravity: 95, star: true
    });
  }

  function updateFX(fx, dt) {
    if (!fx) return;
    for (let i = fx.list.length - 1; i >= 0; i--) {
      const p = fx.list[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        fx.list.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }

  function drawFX(ctx, fx) {
    if (!fx) return;
    for (let i = 0; i < fx.list.length; i++) {
      const p = fx.list[i];
      const a = Math.max(0, 1 - p.life / p.maxLife);
      ctx.save();
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      if (p.star) {
        drawMiniStar(ctx, p.x, p.y, p.r * (0.65 + 0.35 * a));
      } else {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.r * a + 1, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
  }

  function drawFloatingText(ctx, text, x, y, color, alpha, scale) {
    ctx.save();
    ctx.globalAlpha = alpha == null ? 1 : alpha;
    ctx.translate(x, y);
    ctx.scale(scale || 1, scale || 1);
    ctx.font = '700 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 5;
    ctx.strokeStyle = '#2b1d14';
    ctx.strokeText(text, 0, 0);
    ctx.fillStyle = color || '#fff8ea';
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  window.DS_DRAGONS = {
    SPRITE_KEYS: SPRITE_KEYS,
    ELEMENT_COLORS: ELEMENT_COLORS,
    NATIVE_FACING: NATIVE_FACING,
    preload: preload,
    getSprite: getSprite,
    getRatio: getRatio,
    isReady: function () { return loadedCount >= SPRITE_KEYS.length; },
    getProgress: function () { return loadedCount / SPRITE_KEYS.length; },
    colorsOf: colorsOf,
    drawDragon: drawDragon,
    drawMomma: drawMomma,
    drawBaron: drawBaron,
    drawEgg: drawEgg,
    drawAbilityFlare: drawAbilityFlare,
    drawBushDisguise: drawBushDisguise,
    drawShadow: drawShadow,
    drawMiniStar: drawMiniStar,
    drawFloatingText: drawFloatingText,
    roundRect: roundRect,
    createFX: createFX,
    spawnBurst: spawnBurst,
    spawnElementalPuff: spawnElementalPuff,
    spawnAmbient: spawnAmbient,
    spawnFirework: spawnFirework,
    updateFX: updateFX,
    drawFX: drawFX
  };
})();
