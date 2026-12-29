/* ==========================================================================
   Dragon Sneak — js/lair.js (window.DS_LAIR)
   All 3 bite-sized Baron Nabbers Secret Lair heist rooms with auto-checkpoints:
   - Room 1: Sock & Bellows Hall (crates, steam pipe, decoy lantern, mustache-gust)
   - Room 2: The Velvet Vault (squeaky floorboards vs velvet pillows, spotlight rug, 4 Velvet Keys)
   - Room 3: Throne of Snooze (Tickle-Feather Bell + 5-Dragon Team High-Five -> Marshmallow Pit!)
   ========================================================================== */
(function () {
  'use strict';

  const LAIR_W = 1280;
  const LAIR_H = 820;

  function buildRoom(roomIdx) {
    const idx = Math.max(0, Math.min(2, Number(roomIdx) || 0));
    if (idx === 0) {
      return {
        index: 0,
        id: 'room1',
        name: 'Sock & Bellows Hall',
        w: LAIR_W,
        h: LAIR_H,
        spawn: { x: 140, y: 420 },
        exitDoor: { x: 1150, y: 420, r: 58, open: false },
        baron: { x: 960, y: 240, dir: -1, angle: Math.PI * 0.72, range: 300, halfWidth: 0.38, blindTimer: 0, mode: 'patrol' },
        ducks: [
          { x: 460, y: 240, dir: 1, speed: 92, idx: 1, points: [{ x: 420, y: 240 }, { x: 420, y: 600 }] },
          { x: 760, y: 590, dir: -1, speed: 102, idx: 0, points: [{ x: 760, y: 230 }, { x: 760, y: 610 }] }
        ],
        covers: [
          { x: 300, y: 270, r: 44, kind: 'basket' },
          { x: 580, y: 540, r: 46, kind: 'basket' },
          { x: 890, y: 590, r: 46, kind: 'basket' }
        ],
        tasks: [
          { id: 'crate',   req: 'earth', x: 340, y: 490, r: 40, done: false, label: 'Smash Crate',   icon: '🪨' },
          { id: 'steam',   req: 'water', x: 540, y: 290, r: 40, done: false, label: 'Cool Pipe',     icon: '💧' },
          { id: 'lantern', req: 'fire',  x: 680, y: 470, r: 40, done: false, label: 'Light Decoy',   icon: '🔥' },
          { id: 'stache',  req: 'wind',  x: 920, y: 360, r: 44, done: false, label: 'Blow Mustache', icon: '🌬️' }
        ],
        plushNests: [
          { x: 250, y: 150, color: '#ff7849' },
          { x: 640, y: 135, color: '#38bdf8' },
          { x: 1050, y: 150, color: '#78b65b' }
        ],
        squeakZones: [],
        pillows: [],
        keys: [],
        bell: null,
        highFive: null
      };
    }

    if (idx === 1) {
      return {
        index: 1,
        id: 'room2',
        name: 'The Velvet Vault',
        w: LAIR_W,
        h: LAIR_H,
        spawn: { x: 140, y: 420 },
        exitDoor: { x: 1150, y: 420, r: 58, open: false },
        baron: { x: 640, y: 155, dir: 1, angle: Math.PI * 0.5, range: 260, halfWidth: 0.34, blindTimer: 0, mode: 'patrol' },
        spotlightRug: { x: 640, y: 420, angle: 0, range: 320, halfWidth: 0.34, speed: 0.85 },
        ducks: [],
        // Giant golden turnip statues act as stealth cover!
        covers: [
          { x: 380, y: 420, r: 46, kind: 'turnip' },
          { x: 640, y: 270, r: 46, kind: 'turnip' },
          { x: 640, y: 580, r: 46, kind: 'turnip' },
          { x: 900, y: 420, r: 46, kind: 'turnip' }
        ],
        // Squeaky wooden floorboards vs silent velvet pillows!
        squeakZones: [
          { x: 260, y: 220, w: 760, h: 90 },
          { x: 260, y: 520, w: 760, h: 90 }
        ],
        pillows: [
          { x: 350, y: 265, r: 38 },
          { x: 640, y: 265, r: 38 },
          { x: 920, y: 265, r: 38 },
          { x: 350, y: 565, r: 38 },
          { x: 640, y: 565, r: 38 },
          { x: 920, y: 565, r: 38 }
        ],
        tasks: [],
        keys: [
          { id: 'vkey_1', x: 350, y: 170, r: 30, got: false },
          { id: 'vkey_2', x: 930, y: 170, r: 30, got: false },
          { id: 'vkey_3', x: 350, y: 670, r: 30, got: false },
          { id: 'vkey_4', x: 930, y: 670, r: 30, got: false }
        ],
        cage: { x: 1090, y: 420, unlocked: false },
        plushNests: [],
        bell: null,
        highFive: null
      };
    }

    // Room 3 — Throne of Snooze (Finale "Sneak-Off" + 5-Dragon Team High-Five!)
    return {
      index: 2,
      id: 'room3',
      name: 'Throne of Snooze',
      w: LAIR_W,
      h: LAIR_H,
      spawn: { x: 150, y: 420 },
      exitDoor: null,
      baron: { x: 980, y: 390, dir: -1, angle: Math.PI, range: 350, halfWidth: 0.44, blindTimer: 0, mode: 'snooze', blinkTimer: 0, blinking: false },
      marshmallowPit: { x: 1110, y: 525, rx: 110, ry: 72 },
      ducks: [],
      covers: [
        { x: 350, y: 330, r: 44, kind: 'basket' },
        { x: 540, y: 510, r: 46, kind: 'turnip' },
        { x: 720, y: 340, r: 46, kind: 'turnip' }
      ],
      tasks: [],
      keys: [],
      squeakZones: [],
      pillows: [],
      plushNests: [],
      bell: { x: 865, y: 405, r: 42, rung: false },
      highFive: {
        active: false,
        step: 0,
        order: ['earth', 'water', 'fire', 'wind', 'star'],
        words: ['Smash!', 'Splash!', 'Spark!', 'Whoosh!', 'Twinkle!'],
        finished: false,
        finishTimer: 0
      }
    };
  }

  function isInLairCover(room, x, y) {
    if (!room || !room.covers) return false;
    for (let i = 0; i < room.covers.length; i++) {
      const c = room.covers[i];
      if (Math.hypot(x - c.x, y - c.y) < c.r + 14) return true;
    }
    return false;
  }

  function isOnPillow(room, x, y) {
    if (!room || !room.pillows) return false;
    for (let i = 0; i < room.pillows.length; i++) {
      const p = room.pillows[i];
      if (Math.hypot(x - p.x, y - p.y) < p.r + 8) return true;
    }
    return false;
  }

  function updateRoom(room, dt, time, player) {
    const events = { spotted: null, doorOpened: false, bellReady: false, squeak: false };
    if (!room) return events;
    const inCover = isInLairCover(room, player.x, player.y);

    // Update ducks
    for (let i = 0; i < (room.ducks || []).length; i++) {
      const d = room.ducks[i];
      window.DS_STEALTH.updateDuck(d, dt);
      if (window.DS_STEALTH.checkDuckHitsPlayer(d, player, inCover)) {
        events.spotted = 'duck';
      }
    }

    // Update Baron & spotlight beams
    const b = room.baron;
    if (b) {
      if (b.blindTimer > 0) {
        b.blindTimer = Math.max(0, b.blindTimer - dt);
        b.mode = 'sneeze';
        if (b.blindTimer <= 0 && room.index < 2) b.mode = 'patrol';
      } else if (room.index === 0) {
        b.angle = Math.PI * 0.72 + Math.sin(time * 0.95) * 0.52;
        if (!player.cloaked && !inCover && !(player.hiding && !player.moving) && player.bonkTimer <= 0) {
          if (window.DS_STEALTH.isPointInCone(player.x, player.y - 12, b.x, b.y - 36, b.angle, b.range, b.halfWidth)) {
            events.spotted = 'baron';
          }
        }
      } else if (room.index === 1 && room.spotlightRug) {
        const sr = room.spotlightRug;
        sr.angle = (sr.angle + dt * sr.speed) % (Math.PI * 2);
        // Squeaky floorboard detection!
        if (player.moving && !player.cloaked && !player.hiding && !isOnPillow(room, player.x, player.y)) {
          for (let s = 0; s < room.squeakZones.length; s++) {
            const z = room.squeakZones[s];
            if (player.x > z.x && player.x < z.x + z.w && player.y > z.y && player.y < z.y + z.h) {
              if (!player._squeakCd || player._squeakCd <= 0) {
                events.squeak = true;
                player._squeakCd = 0.9;
                sr.angle = Math.atan2(player.y - sr.y, player.x - sr.x);
              }
            }
          }
        }
        if (player._squeakCd > 0) player._squeakCd -= dt;
        if (!player.cloaked && !inCover && !(player.hiding && !player.moving) && player.bonkTimer <= 0) {
          if (window.DS_STEALTH.isPointInCone(player.x, player.y - 12, sr.x, sr.y, sr.angle, sr.range, sr.halfWidth)) {
            events.spotted = 'spotlight';
          }
        }
      } else if (room.index === 2 && room.highFive && !room.highFive.active && !room.highFive.finished) {
        // Throne of Snooze: Baron blinks every ~4.5s!
        b.blinkTimer = (b.blinkTimer + dt) % 5.2;
        b.blinking = b.blinkTimer > 3.6;
        b.mode = b.blinking ? 'patrol' : 'snooze';
        b.angle = Math.PI + Math.sin(time * 2.2) * 0.25;
        if (b.blinking && !player.cloaked && !inCover && !(player.hiding && !player.moving) && player.bonkTimer <= 0) {
          if (window.DS_STEALTH.isPointInCone(player.x, player.y - 12, b.x, b.y - 36, b.angle, b.range, b.halfWidth)) {
            events.spotted = 'baron';
          }
        }
      }
    }

    // Room 1: check all 4 dragon tasks done -> open exit door!
    if (room.index === 0 && room.exitDoor && !room.exitDoor.open) {
      if (room.tasks.every((t) => t.done)) {
        room.exitDoor.open = true;
        events.doorOpened = true;
      }
    }

    // Room 2: collect Velvet Keys
    if (room.index === 1) {
      for (let i = 0; i < room.keys.length; i++) {
        const k = room.keys[i];
        if (!k.got && Math.hypot(player.x - k.x, player.y - k.y) < k.r + 22) {
          k.got = true;
          events.keyGot = k;
        }
      }
      if (room.exitDoor && !room.exitDoor.open && room.keys.every((k) => k.got)) {
        room.exitDoor.open = true;
        if (room.cage) room.cage.unlocked = true;
        events.doorOpened = true;
      }
    }

    // Room 3: reach Tickle-Feather Bell!
    if (room.index === 2 && room.bell && !room.bell.rung && !room.highFive.active) {
      if (Math.hypot(player.x - room.bell.x, player.y - room.bell.y) < room.bell.r + 32) {
        room.bell.rung = true;
        room.highFive.active = true;
        events.bellReady = true;
      }
    }

    // Room 3: advance post-high-five tumble timer
    if (room.index === 2 && room.highFive && room.highFive.finished) {
      room.highFive.finishTimer += dt;
    }

    return events;
  }

  function triggerLairAbility(room, x, y, dragonId) {
    if (!room || !room.tasks) return { task: null, hinted: null, sneezed: false };
    for (let i = 0; i < room.tasks.length; i++) {
      const t = room.tasks[i];
      if (t.done) continue;
      if (Math.hypot(x - t.x, y - t.y) < 105) {
        if (t.req === dragonId) {
          t.done = true;
          let sneezed = false;
          if (t.id === 'stache' && room.baron) {
            room.baron.blindTimer = 4.5;
            room.baron.mode = 'sneeze';
            sneezed = true;
          }
          return { task: t, hinted: null, sneezed: sneezed };
        }
        return { task: null, hinted: t.req, sneezed: false };
      }
    }
    return { task: null, hinted: null, sneezed: false };
  }

  function tapHighFive(room) {
    if (!room || !room.highFive || !room.highFive.active || room.highFive.finished) return null;
    const hf = room.highFive;
    const idx = hf.step;
    const el = hf.order[idx];
    const word = hf.words[idx];
    hf.step++;
    if (hf.step >= hf.order.length) {
      hf.finished = true;
      hf.active = false;
      if (room.baron) {
        room.baron.mode = 'tumbled';
        room.baron.x = room.marshmallowPit.x;
        room.baron.y = room.marshmallowPit.y + 8;
      }
    }
    return { element: el, word: word, step: hf.step, total: hf.order.length, done: hf.finished };
  }

  function drawRoom(ctx, room, time) {
    const pal = room.index === 0 ? { floor: '#4b2a56', trim: '#f4d35e', rug: '#b93b6b' } :
                room.index === 1 ? { floor: '#382356', trim: '#ffc93c', rug: '#6d28d9' } :
                                   { floor: '#2b2250', trim: '#fde047', rug: '#a82b59' };

    // Plush chamber floor
    ctx.fillStyle = pal.floor;
    ctx.fillRect(0, 0, room.w, room.h);

    // Ornate wooden plank / stone lines
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.lineWidth = 2;
    for (let y = 80; y < room.h; y += 64) {
      ctx.beginPath(); ctx.moveTo(40, y); ctx.lineTo(room.w - 40, y); ctx.stroke();
    }

    // Center velvet runner rug
    window.DS_DRAGONS.roundRect(ctx, 110, 350, room.w - 220, 140, 32);
    ctx.fillStyle = pal.rug;
    ctx.fill();
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 5;
    ctx.stroke();

    // Room wall frame
    ctx.strokeStyle = pal.trim;
    ctx.lineWidth = 14;
    ctx.strokeRect(20, 20, room.w - 40, room.h - 40);

    // Room 2 squeaky floorboards & silent velvet pillows
    for (let i = 0; i < (room.squeakZones || []).length; i++) {
      const z = room.squeakZones[i];
      ctx.fillStyle = 'rgba(180, 120, 60, 0.42)';
      ctx.fillRect(z.x, z.y, z.w, z.h);
      ctx.strokeStyle = 'rgba(255, 224, 150, 0.35)';
      ctx.lineWidth = 2;
      for (let bx = z.x + 24; bx < z.x + z.w; bx += 42) {
        ctx.beginPath(); ctx.moveTo(bx, z.y); ctx.lineTo(bx, z.y + z.h); ctx.stroke();
      }
    }
    for (let i = 0; i < (room.pillows || []).length; i++) {
      const p = room.pillows[i];
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.fillStyle = '#9b6bff';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      window.DS_DRAGONS.roundRect(ctx, -p.r, -p.r * 0.68, p.r * 2, p.r * 1.36, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.font = '700 10px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('QUIET', 0, 4);
      ctx.restore();
    }

    // Room 1 plush rope-nests with baby mini-dragons
    for (let i = 0; i < (room.plushNests || []).length; i++) {
      const n = room.plushNests[i];
      ctx.save();
      ctx.translate(n.x, n.y);
      ctx.fillStyle = '#e5b887';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.ellipse(0, 0, 44, 24, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = n.color;
      ctx.beginPath(); ctx.arc(0, -14 + Math.sin(time * 4 + i) * 3, 18, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.beginPath(); ctx.arc(5, -18, 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b1d14';
      ctx.beginPath(); ctx.arc(6, -18, 2, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }

    // Room 3 giant Marshmallow Pit!
    if (room.marshmallowPit) {
      const mp = room.marshmallowPit;
      ctx.save();
      ctx.translate(mp.x, mp.y);
      ctx.fillStyle = '#6c3468';
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(0, 0, mp.rx + 12, mp.ry + 10, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      for (let m = 0; m < 16; m++) {
        const ang = (m / 16) * Math.PI * 2;
        const rr = m % 2 === 0 ? 0.58 : 0.3;
        ctx.fillStyle = m % 3 === 0 ? '#ffe4f1' : '#fff8ea';
        ctx.strokeStyle = '#d8b4fe';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(Math.cos(ang) * mp.rx * rr, Math.sin(ang) * mp.ry * rr, 22, 0, Math.PI * 2);
        ctx.fill(); ctx.stroke();
      }
      ctx.restore();
    }

    // Stealth Cover (Laundry baskets / Golden turnip statues!)
    for (let i = 0; i < (room.covers || []).length; i++) {
      const c = room.covers[i];
      ctx.save();
      ctx.translate(c.x, c.y);
      window.DS_DRAGONS.drawShadow(ctx, 0, 8, c.r * 0.85, c.r * 0.35, 0.25);
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3;
      if (c.kind === 'turnip') {
        ctx.fillStyle = '#f4d35e';
        ctx.beginPath(); ctx.ellipse(0, -16, 30, 34, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#36c48c';
        ctx.beginPath(); ctx.ellipse(0, -52, 16, 12, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      } else {
        ctx.fillStyle = '#d97742';
        window.DS_DRAGONS.roundRect(ctx, -32, -28, 64, 38, 12);
        ctx.fill(); ctx.stroke();
        ctx.fillStyle = '#ff8cc6';
        ctx.beginPath(); ctx.arc(-10, -28, 12, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath(); ctx.arc(10, -26, 10, 0, Math.PI * 2); ctx.fill();
      }
      window.DS_DRAGONS.roundRect(ctx, -20, c.r * 0.56 - 9, 40, 16, 8);
      ctx.fillStyle = 'rgba(43, 29, 20, 0.78)';
      ctx.fill();
      ctx.strokeStyle = '#fff8ea';
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.fillStyle = '#fff8ea';
      ctx.font = '700 9.5px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('HIDE', 0, c.r * 0.56 - 0.5);
      ctx.restore();
    }

    // Room 1 interactive tasks
    for (let i = 0; i < (room.tasks || []).length; i++) {
      const t = room.tasks[i];
      ctx.save();
      ctx.translate(t.x, t.y);
      ctx.fillStyle = t.done ? '#36c48c' : '#fff8ea';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -10, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '24px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(t.done ? '✅' : t.icon, 0, -9);
      ctx.restore();
      if (!t.done) window.DS_WORLD.drawSignpostBadge(ctx, t.x, t.y - 6, t.req, t.label, time);
    }

    // Room 2 Velvet Keys
    for (let i = 0; i < (room.keys || []).length; i++) {
      const k = room.keys[i];
      if (k.got) continue;
      ctx.save();
      ctx.translate(k.x, k.y + Math.sin(time * 5 + i) * 5);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(0, -12, 22, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '22px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🗝️', 0, -11);
      ctx.restore();
    }

    // Room 2 Spotlight Rug beam
    if (room.spotlightRug) {
      const sr = room.spotlightRug;
      window.DS_STEALTH.drawSearchCone(ctx, sr.x, sr.y, sr.angle, sr.range, sr.halfWidth, {
        time: time, color: '253, 224, 71', alpha: 0.28
      });
      ctx.save();
      ctx.translate(sr.x, sr.y);
      ctx.fillStyle = '#fde047';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, 0, 20, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.restore();
    }

    // Room 3 Tickle-Feather Bell!
    if (room.bell) {
      const bl = room.bell;
      ctx.save();
      ctx.translate(bl.x, bl.y);
      const glow = bl.rung ? 0.2 : (0.55 + Math.sin(time * 6) * 0.25);
      ctx.fillStyle = 'rgba(253, 224, 71, ' + glow + ')';
      ctx.beginPath(); ctx.arc(0, -10, 48, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffc93c';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(0, -10, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '26px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('🪶', 0, -9);
      ctx.font = '700 12px Fredoka, sans-serif';
      ctx.fillStyle = '#fff8ea';
      ctx.fillText(bl.rung ? 'RINGING!' : 'TICKLE BELL!', 0, 32);
      ctx.restore();
    }

    // Exit door (Rooms 1 & 2)
    if (room.exitDoor) {
      window.DS_WORLD.drawPortal(ctx, {
        x: room.exitDoor.x,
        y: room.exitDoor.y,
        color: room.exitDoor.open ? '#36c48c' : '#64748b',
        icon: room.exitDoor.open ? '🚪' : '🔒'
      }, room.exitDoor.open, time, room.exitDoor.open ? 'Next Room!' : 'Locked');
    }

    // Baron's flashlight beam (when active)
    if (room.baron && room.baron.blindTimer <= 0 && room.index === 0) {
      window.DS_STEALTH.drawSearchCone(ctx, room.baron.x, room.baron.y - 36, room.baron.angle, room.baron.range, room.baron.halfWidth, {
        time: time, color: '255, 201, 60', alpha: 0.28
      });
    } else if (room.baron && room.index === 2 && room.baron.blinking && !room.highFive.finished) {
      window.DS_STEALTH.drawSearchCone(ctx, room.baron.x, room.baron.y - 36, room.baron.angle, room.baron.range, room.baron.halfWidth, {
        time: time, color: '255, 107, 107', alpha: 0.26
      });
    }

    // Draw ducks
    for (let i = 0; i < (room.ducks || []).length; i++) {
      window.DS_STEALTH.drawDuck(ctx, room.ducks[i], time);
    }

    // Draw Baron Nabbers
    if (room.baron) {
      window.DS_DRAGONS.drawBaron(ctx, {
        x: room.baron.x,
        y: room.baron.y,
        dir: room.baron.dir,
        mode: room.baron.mode,
        mustacheBlind: room.baron.blindTimer > 0,
        time: time,
        height: 118
      });
    }
  }

  window.DS_LAIR = {
    LAIR_W: LAIR_W,
    LAIR_H: LAIR_H,
    buildRoom: buildRoom,
    isInLairCover: isInLairCover,
    updateRoom: updateRoom,
    triggerLairAbility: triggerLairAbility,
    tapHighFive: tapHighFive,
    drawRoom: drawRoom
  };
})();
