/* ==========================================================================
   Dragon Sneak — js/main.js (window.DS_MAIN & window.DS)
   Main rAF game loop (dt <= 0.05s), DPR-scaled responsive Canvas 2D camera,
   hybrid touch + keyboard controls, Camp/Biomes/Lair state machine,
   5-minute daily timer + 20s egg-finish grace, multi-tab sync,
   and Online 2P Co-op glue.
   ========================================================================== */
(function () {
  'use strict';

  let canvas = null;
  let ctx = null;
  let viewW = 1280;
  let viewH = 720;
  let dpr = 1;

  let save = null;
  let mode = 'title'; // title | play | lair | hatch | night | parade
  let pausedByModal = false;
  let zone = 'camp';
  let map = null;
  let momma = null;
  let lairRoom = null;
  let lairStartTime = 0;

  let time = 0;
  let lastFrame = 0;
  let stepTimer = 0;
  let ambientTimer = 0;
  let fireworkTimer = 0;
  let warn60Done = false;
  let warn30Done = false;
  let graceSec = 0;
  let inGrace = false;

  let fx = null;
  let floatingTexts = [];
  let portalCooldown = 0;
  let exitArmed = false;

  // Player state
  const player = {
    x: 640,
    y: 540,
    vx: 0,
    vy: 0,
    dir: 1,
    moving: false,
    hiding: false,
    sneakHeld: false,
    cloaked: false,
    cloakTimer: 0,
    gliding: false,
    swimming: false,
    carryingEgg: null, // element string or null
    eggBubbled: false,
    bonkTimer: 0,
    abilityTimer: 0,
    flareProgress: 0,
    emote: null,
    emoteTimer: 0
  };

  // Remote Co-op peer state
  const remote = {
    active: false,
    x: 640,
    y: 540,
    tx: 640,
    ty: 540,
    dir: 1,
    dragon: 'water',
    hiding: false,
    cloaked: false,
    carryingEgg: null,
    emote: null,
    emoteTimer: 0
  };
  let eggOwner = null; // null | 'host' | 'guest'
  let netSyncTimer = 0;

  // Camera
  const cam = { x: 0, y: 0 };

  // Input
  const keys = {};
  const stick = { active: false, dragged: false, id: null, startX: 0, startY: 0, dx: 0, dy: 0 };
  let walkTarget = null;

  function resize() {
    if (!canvas) return;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    viewW = window.innerWidth || 1280;
    viewH = window.innerHeight || 720;
    canvas.width = Math.round(viewW * dpr);
    canvas.height = Math.round(viewH * dpr);
    canvas.style.width = viewW + 'px';
    canvas.style.height = viewH + 'px';
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function addFloat(text, x, y, color) {
    floatingTexts.push({ text: text, x: x, y: y, color: color || '#fff8ea', life: 0, maxLife: 1.05 });
  }

  function currentDragon() {
    return (save && save.activeDragon) || (save && save.starter) || 'fire';
  }

  function enterCamp() {
    mode = 'play';
    zone = 'camp';
    lairRoom = null;
    momma = null;
    map = window.DS_WORLD.buildCampMap();
    player.x = map.spawn.x;
    player.y = map.spawn.y;
    player.bonkTimer = 0;
    walkTarget = null;
    portalCooldown = 0.8;
    snapCamera();
    window.DS_UI.clearToasts();
    window.DS_UI.clearScreen();
    window.DS_UI.setHudVisible(true, { coopConnected: isCoopActive() });
    syncHud();
  }

  function enterBiome(biomeId) {
    if (!biomeId || biomeId === 'camp') { enterCamp(); return; }
    if (biomeId === 'star' && !window.DS_SAVE.isUnlocked(save, 'b5')) {
      window.DS_UI.showToast('Hatch Pebble, Splash, Ember & Gust first!', 'is-sun');
      return;
    }
    mode = 'play';
    zone = biomeId;
    lairRoom = null;
    map = window.DS_WORLD.buildBiomeMap(biomeId, save);
    const hatched = (save.eggsHatched || []).includes(biomeId);
    const mm = window.DS_DATA.MOMMAS[biomeId];
    momma = window.DS_STEALTH.createMommaController(map.nest, {
      element: biomeId,
      happy: hatched,
      snoozeDur: mm ? mm.snoozeSec : 5.0,
      wakeDur: mm ? mm.wakeSec : 1.4,
      lookDur: mm ? mm.lookSec : 3.0,
      coneRange: map.nest.coneRange
    });
    player.x = map.spawn.x;
    player.y = map.spawn.y;
    player.bonkTimer = 0;
    player.carryingEgg = null;
    walkTarget = null;
    portalCooldown = 1.0;
    exitArmed = false;
    snapCamera();
    window.DS_UI.clearToasts();
    window.DS_UI.clearScreen();
    window.DS_UI.setHudVisible(true, { coopConnected: isCoopActive() });
    window.DS_UI.showToast(map.name + '!', 'is-sun');
    syncHud();
  }

  function enterLair(roomIdx) {
    if (!window.DS_SAVE.isUnlocked(save, 'lair')) {
      window.DS_UI.showToast('Hatch all 5 dragons to open the Secret Lair!', 'is-sun');
      return;
    }
    const idx = roomIdx != null ? roomIdx : ((save.lair && save.lair.room) || 0);
    mode = 'lair';
    zone = 'lair';
    map = null;
    momma = null;
    lairRoom = window.DS_LAIR.buildRoom(idx);
    if (idx === 0) lairStartTime = time;
    player.x = lairRoom.spawn.x;
    player.y = lairRoom.spawn.y;
    player.carryingEgg = null;
    player.bonkTimer = 0;
    walkTarget = null;
    portalCooldown = 0.8;
    snapCamera();
    window.DS_UI.clearToasts();
    window.DS_UI.clearScreen();
    window.DS_UI.setHudVisible(true, { coopConnected: isCoopActive() });
    window.DS_UI.showToast(lairRoom.name + '!', 'is-plum');
    syncHud();
  }

  function startHatch(el) {
    mode = 'hatch';
    player.carryingEgg = null;
    player.eggBubbled = false;
    eggOwner = null;
    walkTarget = null;
    window.DS_UI.setHudVisible(false);
    window.DS_UI.showHatch(el, () => {
      const res = window.DS_SAVE.markEggHatched(save, el);
      if (res.isNew) {
        save.activeDragon = el;
        window.DS_SAVE.save(save);
      }
      if (isCoopActive()) {
        window.DS_NET.send({ k: 'hatch', el: el });
      }
      if (inGrace) {
        enterNightCamp();
        return;
      }
      enterCamp();
      if (res.allDragonsHatched) {
        window.DS_UI.showToast('All 5 dragons hatched! Secret Lair Gate is OPEN! 🎪', 'is-plum');
      } else if (res.allElementsHatched) {
        window.DS_UI.showToast('Rainbow Bridge to Starlight Sky-Isles is OPEN! ✨', 'is-go');
      } else {
        window.DS_UI.showToast(window.DS_DATA.DRAGONS[el].name + ' joined your team!', 'is-go');
      }
    });
  }

  function enterNightCamp() {
    mode = 'night';
    zone = 'camp';
    lairRoom = null;
    momma = null;
    walkTarget = null;
    // Drop any unhatched egg safely back to the nest on bedtime
    if (player.carryingEgg) {
      player.carryingEgg = null;
      if (isCoopActive()) window.DS_NET.send({ k: 'eggDrop' });
    }
    if (isCoopActive()) {
      window.DS_NET.leave();
      remote.active = false;
    }
    map = window.DS_WORLD.buildCampMap();
    window.DS_SAVE.flush();
    if (window.DS_SOUND) window.DS_SOUND.play('bedtime');
    window.DS_UI.showNightCamp(save);
  }

  function startVictoryParade() {
    mode = 'parade';
    zone = 'camp';
    lairRoom = null;
    map = window.DS_WORLD.buildCampMap();
    save.crown = true;
    save.lair.cleared = true;
    save.lair.room = 0;
    const elapsed = Math.max(1, Math.round((time - lairStartTime) * 10) / 10);
    if (!save.lair.bestSec || elapsed < save.lair.bestSec) save.lair.bestSec = elapsed;
    window.DS_SAVE.save(save);
    if (window.DS_SOUND) window.DS_SOUND.play('egg_hatch');
    fireworkTimer = 0.05;
    window.DS_UI.showVictoryParade(save, () => {
      enterCamp();
    });
  }

  function snapCamera() {
    const w = map ? map.w : (lairRoom ? lairRoom.w : viewW);
    const h = map ? map.h : (lairRoom ? lairRoom.h : viewH);
    cam.x = (w <= viewW) ? (w - viewW) / 2 : Math.max(0, Math.min(w - viewW, player.x - viewW / 2));
    cam.y = (h <= viewH) ? (h - viewH) / 2 : Math.max(0, Math.min(h - viewH, player.y - viewH / 2));
  }

  function updateCamera(dt) {
    const w = map ? map.w : (lairRoom ? lairRoom.w : viewW);
    const h = map ? map.h : (lairRoom ? lairRoom.h : viewH);
    const tx = (w <= viewW) ? (w - viewW) / 2 : Math.max(0, Math.min(w - viewW, player.x - viewW / 2));
    const ty = (h <= viewH) ? (h - viewH) / 2 : Math.max(0, Math.min(h - viewH, player.y - viewH / 2));
    const k = Math.min(1, dt * 6.5);
    cam.x += (tx - cam.x) * k;
    cam.y += (ty - cam.y) * k;
  }

  function switchDragon(el) {
    if (!save) return;
    const canUse = (save.settings && save.settings.unlockAll) || (save.dragons || []).includes(el);
    if (!canUse) return;
    if (save.activeDragon === el) return;
    save.activeDragon = el;
    window.DS_SAVE.save(save);
    player.cloaked = false;
    player.cloakTimer = 0;
    window.DS_DRAGONS.spawnElementalPuff(fx, player.x, player.y, el);
    if (window.DS_SOUND) window.DS_SOUND.play('switch_dragon', { element: el });
    const dm = window.DS_DATA.DRAGONS[el];
    if (dm) addFloat(dm.name + '!', player.x, player.y - 84, dm.color);
    syncHud();
  }

  function triggerAbility() {
    if (mode !== 'play' && mode !== 'lair') return;
    const el = currentDragon();
    const dm = window.DS_DATA.DRAGONS[el];
    player.abilityTimer = 0.35;
    player.flareProgress = 0.01;
    if (player.carryingEgg) player.eggBubbled = true;

    if (window.DS_SOUND) window.DS_SOUND.play(dm ? dm.soundKey : 'ability_star');
    window.DS_DRAGONS.spawnElementalPuff(fx, player.x, player.y, el);

    // Twinkle's Star-Cloak: 4.5s sparkle-invisibility tiptoe!
    if (el === 'star') {
      player.cloaked = true;
      player.cloakTimer = 4.5;
      addFloat('Star-Cloak!', player.x, player.y - 86, '#fde047');
    }

    if (mode === 'play' && map) {
      const res = window.DS_WORLD.triggerAbility(map, player.x, player.y, el);
      if (res.cleared.length > 0) {
        for (let i = 0; i < res.cleared.length; i++) {
          const o = res.cleared[i];
          window.DS_DRAGONS.spawnBurst(fx, o.x, o.y - 16, [dm.color, '#fde047', '#fff8ea'], 14, { star: true });
          if (res.synergyStep) {
            const nextMeta = window.DS_DATA.DRAGONS[o.step2Req];
            window.DS_UI.showToast('Step 1 done! Now use ' + (nextMeta ? nextMeta.name : o.step2Req) + '!', 'is-sun');
          } else {
            addFloat('POP!', o.x, o.y - 42, '#fde047');
          }
        }
      } else if (res.hinted) {
        const hm = window.DS_DATA.DRAGONS[res.hinted];
        window.DS_UI.showToast('Try ' + (hm ? hm.name + ' (' + hm.element + ')' : res.hinted) + ' here!', 'is-sun');
      }
      // Also allow waving/distracting Momma in Co-op!
      if (isCoopActive() && momma && Math.hypot(player.x - momma.x, player.y - momma.y) < 360) {
        momma.distractedBy = player;
        momma.distractTimer = 2.0;
      }
    } else if (mode === 'lair' && lairRoom) {
      const res = window.DS_LAIR.triggerLairAbility(lairRoom, player.x, player.y, el);
      if (res.task) {
        window.DS_DRAGONS.spawnBurst(fx, res.task.x, res.task.y - 12, ['#fde047', '#36c48c', '#fff8ea'], 16, { star: true });
        if (res.sneezed) {
          if (window.DS_SOUND) window.DS_SOUND.play('baron_sneeze');
          window.DS_UI.showToast('ACHOO! Baron’s mustache covered his eyes! 😂', 'is-plum');
        } else {
          window.DS_UI.showToast(res.task.label + ' done! ✅', 'is-go');
        }
      } else if (res.hinted) {
        const hm = window.DS_DATA.DRAGONS[res.hinted];
        window.DS_UI.showToast('Switch to ' + (hm ? hm.name : res.hinted) + '!', 'is-sun');
      }
    }
  }

  function triggerEmote(emoji) {
    player.emote = emoji;
    player.emoteTimer = 2.4;
    if (isCoopActive()) {
      window.DS_NET.send({ k: 'emote', e: emoji });
      if (momma) {
        momma.distractedBy = player;
        momma.distractTimer = 2.2;
      }
    }
  }

  function isCoopActive() {
    return !!(window.DS_NET && window.DS_NET.isConnected());
  }

  function bindNetCallbacks() {
    return {
      onCode: (code) => {
        window.DS_UI.updateCoopView({ mode: 'hosting', code: code, status: 'Waiting for your friend to join…' });
      },
      onPaired: (info) => {
        remote.active = true;
        eggOwner = null;
        window.DS_UI.showToast('Friend joined Room ' + info.code + '! 🎉', 'is-go');
        window.DS_UI.closeModal();
        window.DS_UI.setHudVisible(mode === 'play' || mode === 'lair', { coopConnected: true });
        syncHud();
      },
      onMessage: (m) => {
        if (m.k === 'p') {
          remote.active = true;
          remote.tx = m.x;
          remote.ty = m.y;
          remote.dir = m.dir || 1;
          remote.dragon = m.d || 'water';
          remote.hiding = !!m.h;
          remote.cloaked = !!m.c;
          remote.carryingEgg = m.eg || null;
        } else if (m.k === 'emote') {
          remote.emote = m.e;
          remote.emoteTimer = 2.4;
        } else if (m.k === 'collect' && m.qid) {
          window.DS_SAVE.markQuestPickup(save, m.qid, 1);
          if (map && m.pid) {
            const p = map.pickups.find((x) => x.id === m.pid);
            if (p) p.collected = true;
          }
          syncHud();
        } else if (m.k === 'eggGrab') {
          eggOwner = window.DS_NET.isHost() ? 'guest' : 'host';
          window.DS_UI.showToast('Your friend grabbed the egg! Distract Momma! 👀', 'is-sun');
        } else if (m.k === 'eggDrop') {
          eggOwner = null;
        } else if (m.k === 'hatch' && m.el) {
          window.DS_SAVE.markEggHatched(save, m.el);
          window.DS_UI.showToast('Egg hatched together! 🎉', 'is-go');
          syncHud();
        }
      },
      onPeerLeft: () => {
        remote.active = false;
        if (eggOwner === 'guest' || eggOwner === 'host') {
          if (eggOwner !== (window.DS_NET.isHost() ? 'host' : 'guest')) {
            eggOwner = null;
          }
        }
        window.DS_UI.showToast('Your friend waved goodbye! Playing solo now.', 'is-sun');
        window.DS_UI.setHudVisible(mode === 'play' || mode === 'lair', { coopConnected: false });
        syncHud();
      },
      onError: (reason) => {
        const msg = reason === 'notfound' ? 'Room not found. Check the 4 digits!' :
                    reason === 'full' ? 'That room already has 2 dragons!' :
                    reason === 'badcode' ? 'Enter a 4-digit room code.' :
                    'Co-op relay unavailable right now — Solo works great!';
        window.DS_UI.updateCoopView({ mode: 'menu', error: msg });
        window.DS_UI.showToast(msg, 'is-sun');
      }
    };
  }

  function handleBoopSneeze(reason) {
    player.bonkTimer = 1.15;
    player.eggBubbled = false;
    if (window.DS_SOUND) window.DS_SOUND.play('momma_spot');
    window.DS_DRAGONS.spawnBurst(fx, player.x, player.y - 24, ['#fde047', '#ff8cc6', '#fff8ea'], 14, { star: true });

    if (mode === 'play' && map && momma) {
      const mercy = window.DS_STEALTH.registerMommaBonk(momma);
      player.x = map.nestEntrance.x;
      player.y = map.nestEntrance.y;
      if (player.carryingEgg) {
        player.carryingEgg = null;
        eggOwner = null;
        if (isCoopActive()) window.DS_NET.send({ k: 'eggDrop' });
      }
      addFloat('Boop-Sneeze! 🤧', player.x, player.y - 80, '#ff8cc6');
      if (mercy) {
        window.DS_UI.showToast('Momma got sleepy! Follow the glowing paw-prints! 🐾', 'is-sun');
      } else {
        window.DS_UI.showToast('Achoo! Try hiding behind a bush! 🌿', 'is-sun');
      }
    } else if (mode === 'lair' && lairRoom) {
      player.x = lairRoom.spawn.x;
      player.y = lairRoom.spawn.y;
      addFloat(reason === 'duck' ? 'Honk-Honk! 🦆' : 'Hmm, the wind! 🧐', player.x, player.y - 80, '#ffc93c');
      const quotes = (window.DS_DATA.BARON && window.DS_DATA.BARON.quotes) || ['Hmm, must be the wind!'];
      window.DS_UI.showToast(reason === 'duck' ? 'Toot-toot! Robotic duck bounced you back!' : quotes[0], 'is-plum');
    }
    walkTarget = null;
  }

  function handleHighFiveStep() {
    if (!lairRoom || !lairRoom.highFive) return;
    const res = window.DS_LAIR.tapHighFive(lairRoom);
    if (!res) return;
    if (window.DS_SOUND) window.DS_SOUND.play('ability_' + res.element);
    window.DS_DRAGONS.spawnFirework(fx, lairRoom.baron.x - 60, lairRoom.baron.y - 50);
    addFloat(res.word, player.x, player.y - 88, '#fde047');
    if (res.done) {
      if (window.DS_SOUND) window.DS_SOUND.play('baron_sneeze');
      window.DS_UI.clearScreen();
      window.DS_UI.showToast('Baron Nabbers tumbled into the marshmallow pit! 🎉', 'is-go');
      setTimeout(() => startVictoryParade(), 1300);
    } else {
      window.DS_UI.showHighFive(res.step, res.word, handleHighFiveStep);
    }
  }

  let lastHudSig = '';

  function syncHud(force) {
    const rem = window.DS_SAVE ? window.DS_SAVE.getRemainingSec(save) : 300;
    const remKey = Number.isFinite(rem) ? Math.ceil(rem) : 'inf';
    const graceKey = inGrace ? Math.ceil(graceSec) : 0;
    const qSig = save && save.quests ? JSON.stringify(save.quests) : '';
    const dSig = save && save.dragons ? save.dragons.join(',') : '';
    const eSig = save && save.eggsHatched ? save.eggsHatched.join(',') : '';
    const sig = [
      mode, zone, lairRoom ? lairRoom.index : -1, currentDragon(),
      remKey, graceKey, isCoopActive() ? 1 : 0,
      save && save.crown ? 1 : 0,
      save && save.settings && save.settings.unlockAll ? 1 : 0,
      dSig, eSig, qSig
    ].join('|');
    if (!force && sig === lastHudSig) return;
    lastHudSig = sig;
    window.DS_UI.updateHud({
      save: save,
      mode: mode,
      zone: zone,
      zoneName: map ? map.name : (lairRoom ? lairRoom.name : 'Dragon Camp'),
      roomName: lairRoom ? lairRoom.name : '',
      lairRoom: lairRoom ? lairRoom.index : 0,
      activeDragon: currentDragon(),
      remainingSec: rem,
      inGrace: inGrace,
      graceSec: graceSec,
      coopConnected: isCoopActive()
    });
  }

  function update(dt) {
    time += dt;
    window.DS_DRAGONS.updateFX(fx, dt);

    // Update floating text pops
    for (let i = floatingTexts.length - 1; i >= 0; i--) {
      const f = floatingTexts[i];
      f.life += dt;
      f.y -= 36 * dt;
      if (f.life >= f.maxLife) floatingTexts.splice(i, 1);
    }

    // Fireworks during Victory Parade
    if (mode === 'parade') {
      fireworkTimer -= dt;
      if (fireworkTimer <= 0) {
        fireworkTimer = 0.55 + Math.random() * 0.45;
        window.DS_DRAGONS.spawnFirework(
          fx,
          cam.x + 120 + Math.random() * Math.max(200, viewW - 240),
          cam.y + 80 + Math.random() * Math.max(120, viewH * 0.48)
        );
      }
      return;
    }

    if (mode !== 'play' && mode !== 'lair') return;
    if (pausedByModal || document.hidden) return;

    // 5-Minute Daily Timer tick (active gameplay only!)
    const rem = window.DS_SAVE.addUsedSec(save, dt);
    if (Number.isFinite(rem)) {
      if (rem <= 60 && !warn60Done) {
        warn60Done = true;
        if (window.DS_SOUND) window.DS_SOUND.play('timer_warn');
        window.DS_UI.showToast('1 minute left — cozy sunset time! 🌅', 'is-sun');
      }
      if (rem <= 30 && !warn30Done) {
        warn30Done = true;
        window.DS_UI.showToast('Almost dragon bedtime! 🌙', 'is-plum');
      }
      if (rem <= 0) {
        if (player.carryingEgg) {
          if (!inGrace) {
            inGrace = true;
            graceSec = 20;
            window.DS_UI.showToast('20s bonus to reach the Exit Arch! 🥚', 'is-sun');
          } else {
            graceSec -= dt;
            if (graceSec <= 0) {
              inGrace = false;
              enterNightCamp();
              return;
            }
          }
        } else {
          enterNightCamp();
          return;
        }
      } else {
        inGrace = false;
      }
    }

    if (portalCooldown > 0) portalCooldown -= dt;
    if (player.bonkTimer > 0) player.bonkTimer = Math.max(0, player.bonkTimer - dt);
    if (player.abilityTimer > 0) player.abilityTimer = Math.max(0, player.abilityTimer - dt);
    if (player.flareProgress > 0) {
      player.flareProgress += dt * 2.2;
      if (player.flareProgress >= 1) {
        player.flareProgress = 0;
        player.eggBubbled = false;
      }
    }
    if (player.cloakTimer > 0) {
      player.cloakTimer = Math.max(0, player.cloakTimer - dt);
      if (player.cloakTimer <= 0) player.cloaked = false;
    }
    if (player.emoteTimer > 0) {
      player.emoteTimer = Math.max(0, player.emoteTimer - dt);
      if (player.emoteTimer <= 0) player.emote = null;
    }

    // Read movement input (keyboard + virtual thumbstick + tap-to-walk)
    let mx = 0;
    let my = 0;
    if (keys['ArrowLeft'] || keys['KeyA']) mx -= 1;
    if (keys['ArrowRight'] || keys['KeyD']) mx += 1;
    if (keys['ArrowUp'] || keys['KeyW']) my -= 1;
    if (keys['ArrowDown'] || keys['KeyS']) my += 1;

    if (stick.active) {
      mx += stick.dx;
      my += stick.dy;
      walkTarget = null;
    } else if (mx !== 0 || my !== 0) {
      walkTarget = null;
    } else if (walkTarget) {
      const dx = walkTarget.x - player.x;
      const dy = walkTarget.y - player.y;
      const d = Math.hypot(dx, dy);
      if (d > 14) {
        mx = dx / d;
        my = dy / d;
      } else {
        walkTarget = null;
      }
    }

    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    const el = currentDragon();
    const dm = window.DS_DATA.DRAGONS[el];
    let speed = dm ? dm.speed : 210;
    if (player.carryingEgg) speed *= 0.80; // Playful 80% egg-carry dash!
    if (player.sneakHeld) speed *= 0.45;

    player.moving = mag > 0.08;
    const inCover = mode === 'play' ? window.DS_WORLD.isInCover(map, player.x, player.y) :
                    (lairRoom ? window.DS_LAIR.isInLairCover(lairRoom, player.x, player.y) : false);
    player.hiding = !!(player.sneakHeld || (inCover && !player.moving));

    if (player.moving) {
      if (Math.abs(mx) > 0.05) player.dir = mx >= 0 ? 1 : -1;
      const nextX = player.x + mx * speed * dt;
      const nextY = player.y + my * speed * dt;
      if (mode === 'play' && map) {
        const res = window.DS_WORLD.resolveMove(map, nextX, nextY, 22, el, player.abilityTimer > 0);
        player.x = res.x;
        player.y = res.y;
        player.gliding = res.gliding;
        player.swimming = res.swimming;
      } else if (mode === 'lair' && lairRoom) {
        player.x = Math.max(54, Math.min(lairRoom.w - 54, nextX));
        player.y = Math.max(82, Math.min(lairRoom.h - 54, nextY));
      }

      stepTimer -= dt;
      if (stepTimer <= 0) {
        stepTimer = 0.28;
        if (window.DS_SOUND) window.DS_SOUND.play('step', { biome: zone });
      }
    } else {
      player.gliding = false;
      player.swimming = false;
    }

    // Subtle ambient elemental sparkles on dragon
    ambientTimer -= dt;
    if (ambientTimer <= 0) {
      ambientTimer = 0.42;
      window.DS_DRAGONS.spawnAmbient(fx, player.x, player.y, el);
    }

    // Mode-specific gameplay checks
    if (mode === 'play' && map) {
      if (zone === 'camp' && portalCooldown <= 0) {
        // Portals
        for (let i = 0; i < map.portals.length; i++) {
          const pt = map.portals[i];
          if (Math.hypot(player.x - pt.x, player.y - pt.y) < pt.r) {
            enterBiome(pt.biome);
            return;
          }
        }
        // Secret Lair Gate
        if (Math.hypot(player.x - map.lairGate.x, player.y - map.lairGate.y) < map.lairGate.r) {
          enterLair();
          return;
        }
        // Quest Signpost
        if (Math.hypot(player.x - map.signpost.x, player.y - map.signpost.y) < map.signpost.r + 24) {
          portalCooldown = 1.6;
          window.DS_UI.openJournal();
          return;
        }
        // Hatch Pedestal (when carrying egg!)
        if (player.carryingEgg && Math.hypot(player.x - map.pedestal.x, player.y - map.pedestal.y) < map.pedestal.r + 22) {
          startHatch(player.carryingEgg);
          return;
        }
      } else if (zone !== 'camp') {
        // Quest pickups
        const picked = window.DS_WORLD.checkPickups(map, player.x, player.y, 22);
        for (let i = 0; i < picked.length; i++) {
          const p = picked[i];
          const res = window.DS_SAVE.markQuestPickup(save, p.questId, 1);
          window.DS_DRAGONS.spawnBurst(fx, p.x, p.y - 12, ['#fde047', '#36c48c', '#fff8ea'], 12, { star: true });
          if (res.justDone) {
            if (window.DS_SOUND) window.DS_SOUND.play('quest_done');
            const qMeta = window.DS_DATA.QUESTS.find((q) => q.id === p.questId);
            window.DS_UI.showToast('Quest Done! ' + (qMeta ? qMeta.name : '') + ' ✅', 'is-go');
          } else {
            if (window.DS_SOUND) window.DS_SOUND.play('collect');
            addFloat(p.icon + ' ' + res.got + '/' + res.target, p.x, p.y - 34, '#fde047');
          }
          if (isCoopActive()) window.DS_NET.send({ k: 'collect', qid: p.questId, pid: p.id });
          syncHud();
        }

        // Momma Stealth cycle
        if (momma) {
          const tr = window.DS_STEALTH.updateMomma(momma, dt, { forceHappy: (save.eggsHatched || []).includes(zone) });
          if (tr === 'wake' && window.DS_SOUND) window.DS_SOUND.play('momma_wake');
          if (tr === 'snooze' && window.DS_SOUND) window.DS_SOUND.play('momma_snore');
          if (window.DS_STEALTH.checkMommaSpotsPlayer(momma, player, inCover)) {
            handleBoopSneeze('momma');
          }
        }

        // Biome 5 Star Curtain Watcher beam check
        if (map.starWatcher && !player.cloaked && !(player.hiding && !player.moving) && player.bonkTimer <= 0) {
          const sw = map.starWatcher;
          if (window.DS_STEALTH.isPointInCone(player.x, player.y - 12, sw.x, sw.y - 16, sw.currentAngle || sw.angle, sw.range, sw.halfWidth)) {
            player.x = 980;
            player.y = 775;
            player.bonkTimer = 0.8;
            window.DS_UI.showToast('Use Twinkle’s Star-Cloak or tiptoe carefully! ✨', 'is-plum');
          }
        }

        // Grab Biome Egg!
        const eggAlreadyHatched = (save.eggsHatched || []).includes(zone);
        if (!eggAlreadyHatched && !player.carryingEgg && !eggOwner && map.eggPos) {
          if (Math.hypot(player.x - map.eggPos.x, player.y - map.eggPos.y) < 46) {
            player.carryingEgg = zone;
            eggOwner = isCoopActive() ? (window.DS_NET.isHost() ? 'host' : 'guest') : 'host';
            if (window.DS_SOUND) window.DS_SOUND.play('egg_grab');
            window.DS_DRAGONS.spawnBurst(fx, map.eggPos.x, map.eggPos.y - 18, ['#fde047', '#fff8ea'], 14, { star: true });
            window.DS_UI.showToast('Got the egg! Dash to the Camp Exit Arch! 🏡', 'is-sun');
            if (isCoopActive()) window.DS_NET.send({ k: 'eggGrab' });
          }
        }

        // Exit Arch (zips straight to Camp Hatch Pedestal if carrying egg!)
        if (map.exitArch) {
          const exitDist = Math.hypot(player.x - map.exitArch.x, player.y - map.exitArch.y);
          if (!exitArmed && (player.carryingEgg || exitDist > map.exitArch.r + 28)) {
            exitArmed = true;
          }
          if (exitArmed && portalCooldown <= 0 && exitDist < map.exitArch.r) {
            if (player.carryingEgg) {
              startHatch(player.carryingEgg);
              return;
            }
            enterCamp();
            return;
          }
        }
      }
    } else if (mode === 'lair' && lairRoom) {
      const ev = window.DS_LAIR.updateRoom(lairRoom, dt, time, player);
      if (ev.spotted) handleBoopSneeze(ev.spotted);
      if (ev.keyGot) {
        if (window.DS_SOUND) window.DS_SOUND.play('collect');
        window.DS_DRAGONS.spawnBurst(fx, ev.keyGot.x, ev.keyGot.y - 10, ['#fde047', '#fff8ea'], 12, { star: true });
        addFloat('Key! 🗝️', ev.keyGot.x, ev.keyGot.y - 34, '#fde047');
      }
      if (ev.squeak) addFloat('SQUEAK!', player.x, player.y - 72, '#ffc93c');
      if (ev.doorOpened) {
        if (window.DS_SOUND) window.DS_SOUND.play('quest_done');
        window.DS_UI.showToast('The velvet door swung OPEN! 🚪', 'is-go');
      }
      if (ev.bellReady) {
        if (window.DS_SOUND) window.DS_SOUND.play('ability_star');
        window.DS_UI.showHighFive(0, '', handleHighFiveStep);
      }
      // Enter next room door
      if (lairRoom.exitDoor && lairRoom.exitDoor.open && portalCooldown <= 0) {
        if (Math.hypot(player.x - lairRoom.exitDoor.x, player.y - lairRoom.exitDoor.y) < lairRoom.exitDoor.r) {
          const nextIdx = lairRoom.index + 1;
          save.lair.room = Math.min(2, nextIdx);
          window.DS_SAVE.save(save);
          enterLair(nextIdx);
          return;
        }
      }
    }

    // Smooth remote peer interpolation + 10 Hz sync
    if (isCoopActive()) {
      remote.x += (remote.tx - remote.x) * Math.min(1, dt * 10);
      remote.y += (remote.ty - remote.y) * Math.min(1, dt * 10);
      if (remote.emoteTimer > 0) {
        remote.emoteTimer -= dt;
        if (remote.emoteTimer <= 0) remote.emote = null;
      }
      netSyncTimer -= dt;
      if (netSyncTimer <= 0) {
        netSyncTimer = 0.1;
        window.DS_NET.send({
          k: 'p',
          x: Math.round(player.x),
          y: Math.round(player.y),
          dir: player.dir,
          d: el,
          h: player.hiding ? 1 : 0,
          c: player.cloaked ? 1 : 0,
          eg: player.carryingEgg || null
        });
      }
    }

    updateCamera(dt);
    syncHud();
  }

  function render() {
    if (!ctx) return;
    ctx.clearRect(0, 0, viewW, viewH);

    // Cozy backdrop behind world
    ctx.fillStyle = mode === 'night' ? '#161d38' : (zone === 'lair' ? '#2b2250' : '#232d52');
    ctx.fillRect(0, 0, viewW, viewH);

    ctx.save();
    ctx.translate(-cam.x, -cam.y);

    if (mode === 'lair' && lairRoom) {
      window.DS_LAIR.drawRoom(ctx, lairRoom, time);
    } else if (map) {
      window.DS_WORLD.drawWorld(ctx, map, {
        time: time,
        save: save,
        night: mode === 'night',
        carryingEgg: !!player.carryingEgg
      });

      // Momma Dragon & Search Cone & Egg in nest!
      if (momma && map.nest) {
        if (momma.mercyActive && map.mercyPath) {
          window.DS_STEALTH.drawMercyTrail(ctx, map.mercyPath, time);
        }
        window.DS_STEALTH.drawMommaCone(ctx, momma, time);
        window.DS_DRAGONS.drawMomma(ctx, {
          x: momma.x,
          y: momma.y,
          element: momma.element,
          state: momma.state,
          time: time,
          dir: -1
        });
        const eggHatched = (save.eggsHatched || []).includes(zone);
        if (!eggHatched && !player.carryingEgg && !eggOwner && map.eggPos) {
          window.DS_DRAGONS.drawEgg(ctx, map.eggPos.x, map.eggPos.y, zone, {
            height: 48, time: time, glow: true, wobble: momma.state === 'snooze', wobbleAmp: 0.04
          });
        }
      }
    }

    // Night Camp cozy snoozing dragon circle!
    if (mode === 'night' && map) {
      const crew = (save && save.dragons && save.dragons.length) ? save.dragons : [currentDragon()];
      for (let i = 0; i < crew.length; i++) {
        const ang = (i / Math.max(1, crew.length)) * Math.PI * 2 + 0.5;
        const dx = map.campfire.x + Math.cos(ang) * 112;
        const dy = map.campfire.y + Math.sin(ang) * 68;
        window.DS_DRAGONS.drawDragon(ctx, {
          element: crew[i], x: dx, y: dy, dir: Math.cos(ang) > 0 ? -1 : 1,
          time: time, height: 68, hiding: false, crown: !!(save.crown && i === 0)
        });
      }
      // Subtle starry twilight veil over camp
      ctx.fillStyle = 'rgba(22, 29, 56, 0.42)';
      ctx.fillRect(cam.x, cam.y, viewW, viewH);
    } else if (mode === 'parade' && map) {
      const crew = ['earth', 'water', 'fire', 'wind', 'star'];
      for (let i = 0; i < crew.length; i++) {
        const px = 420 + i * 110;
        const py = 540 - Math.abs(Math.sin(time * 5 + i)) * 22;
        window.DS_DRAGONS.drawDragon(ctx, {
          element: crew[i], x: px, y: py, dir: i % 2 === 0 ? 1 : -1,
          time: time, height: 78, moving: true, crown: true
        });
      }
    } else if (mode === 'play' || mode === 'lair') {
      // Remote Co-op dragon
      if (isCoopActive() && remote.active) {
        window.DS_DRAGONS.drawDragon(ctx, {
          element: remote.dragon,
          x: remote.x,
          y: remote.y,
          dir: remote.dir,
          time: time,
          hiding: remote.hiding,
          cloaked: remote.cloaked,
          carryingEgg: !!remote.carryingEgg,
          eggElement: remote.carryingEgg || remote.dragon,
          playerTag: window.DS_NET.isHost() ? 'P2' : 'P1',
          emote: remote.emote
        });
      }
      // Active local player dragon
      window.DS_DRAGONS.drawDragon(ctx, {
        element: currentDragon(),
        x: player.x,
        y: player.y,
        dir: player.dir,
        time: time,
        moving: player.moving,
        hiding: player.hiding,
        cloaked: player.cloaked,
        gliding: player.gliding,
        carryingEgg: !!player.carryingEgg,
        eggElement: player.carryingEgg || currentDragon(),
        eggBubbled: player.eggBubbled,
        crown: !!(save && save.crown),
        bonkTimer: player.bonkTimer,
        abilityTimer: player.abilityTimer,
        flareProgress: player.flareProgress,
        playerTag: isCoopActive() ? (window.DS_NET.isHost() ? 'P1' : 'P2') : null,
        emote: player.emote
      });
    }

    // Particles & floating text
    window.DS_DRAGONS.drawFX(ctx, fx);
    for (let i = 0; i < floatingTexts.length; i++) {
      const f = floatingTexts[i];
      window.DS_DRAGONS.drawFloatingText(ctx, f.text, f.x, f.y, f.color, Math.max(0, 1 - f.life / f.maxLife));
    }

    ctx.restore();

    // Tap-to-walk destination ring (works on both left & right sides!)
    if (walkTarget && (mode === 'play' || mode === 'lair')) {
      const rx = walkTarget.x - cam.x;
      const ry = walkTarget.y - cam.y;
      const pulse = 10 + Math.sin(time * 8) * 3;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 234, 0.75)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(rx, ry, pulse, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // Virtual thumbstick indicator (shows once finger actually drags!)
    if (stick.active && stick.dragged) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 248, 234, 0.72)';
      ctx.fillStyle = 'rgba(43, 29, 20, 0.22)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(stick.startX, stick.startY, 44, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 201, 60, 0.9)';
      ctx.beginPath();
      ctx.arc(stick.startX + stick.dx * 34, stick.startY + stick.dy * 34, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function loop(ts) {
    if (!lastFrame) lastFrame = ts;
    const dt = Math.min(0.05, Math.max(0, (ts - lastFrame) / 1000));
    lastFrame = ts;
    update(dt);
    render();
    requestAnimationFrame(loop);
  }

  function bindInputs() {
    window.addEventListener('keydown', (e) => {
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(e.code)) {
        e.preventDefault();
      }
      keys[e.code] = true;
      if (window.DS_SOUND) window.DS_SOUND.init();
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        player.sneakHeld = true;
        window.DS_UI.setSneakVisual(true);
        if (window.DS_SOUND) window.DS_SOUND.play('freeze_bush');
      } else if (e.code === 'Space' || e.code === 'KeyE') {
        if (lairRoom && lairRoom.highFive && lairRoom.highFive.active) handleHighFiveStep();
        else triggerAbility();
      } else if (e.code === 'Digit1') switchDragon('earth');
      else if (e.code === 'Digit2') switchDragon('water');
      else if (e.code === 'Digit3') switchDragon('fire');
      else if (e.code === 'Digit4') switchDragon('wind');
      else if (e.code === 'Digit5') switchDragon('star');
      else if (e.code === 'KeyM') {
        const nextMuted = !window.DS_SOUND.isMuted();
        window.DS_SOUND.setMuted(nextMuted);
        save.settings.sound = !nextMuted;
        window.DS_SAVE.save(save);
        window.DS_UI.showToast(nextMuted ? 'Sound muted 🔇' : 'Sound on 🔊', 'is-sun');
      } else if (e.code === 'Escape') {
        if (window.DS_UI.isModalOpen()) window.DS_UI.closeModal();
        else if (mode === 'play' || mode === 'lair') window.DS_UI.openSettings();
      }
    });

    window.addEventListener('keyup', (e) => {
      keys[e.code] = false;
      if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        player.sneakHeld = false;
        window.DS_UI.setSneakVisual(false);
      }
    });

    // Hybrid touch / pointer: tap ANYWHERE (left or right!) to walk; drag on left half for thumbstick
    canvas.addEventListener('pointerdown', (e) => {
      if (mode !== 'play' && mode !== 'lair') return;
      if (window.DS_SOUND) window.DS_SOUND.init();
      const rect = canvas.getBoundingClientRect();
      const px = e.clientX - rect.left;
      const py = e.clientY - rect.top;
      if (px < viewW * 0.45 && e.pointerType !== 'mouse') {
        stick.active = true;
        stick.dragged = false;
        stick.id = e.pointerId;
        stick.startX = px;
        stick.startY = py;
        stick.dx = 0;
        stick.dy = 0;
      } else {
        walkTarget = { x: px + cam.x, y: py + cam.y };
      }
    });

    window.addEventListener('pointermove', (e) => {
      if (!stick.active || e.pointerId !== stick.id) return;
      const rect = canvas.getBoundingClientRect();
      const dx = (e.clientX - rect.left) - stick.startX;
      const dy = (e.clientY - rect.top) - stick.startY;
      const d = Math.hypot(dx, dy);
      if (!stick.dragged && d <= 12) return;
      stick.dragged = true;
      const max = 44;
      stick.dx = d > 4 ? Math.max(-1, Math.min(1, dx / max)) : 0;
      stick.dy = d > 4 ? Math.max(-1, Math.min(1, dy / max)) : 0;
    });

    ['pointerup', 'pointercancel'].forEach((ev) => {
      window.addEventListener(ev, (e) => {
        if (stick.active && e.pointerId === stick.id) {
          if (ev === 'pointerup' && !stick.dragged) {
            walkTarget = { x: stick.startX + cam.x, y: stick.startY + cam.y };
          }
          stick.active = false;
          stick.dragged = false;
          stick.id = null;
          stick.dx = 0;
          stick.dy = 0;
        }
      });
    });
  }

  function boot() {
    canvas = document.getElementById('game');
    if (!canvas) return;
    ctx = canvas.getContext('2d');
    fx = window.DS_DRAGONS.createFX();

    save = window.DS_SAVE.load();
    if (window.DS_SOUND) window.DS_SOUND.setMuted(!(save.settings && save.settings.sound !== false));

    // Multi-tab timer sync listener
    window.DS_SAVE.listenMultiTab((updated) => {
      save = updated;
      if ((mode === 'play' || mode === 'lair') && window.DS_SAVE.isExpired(save) && !player.carryingEgg) {
        enterNightCamp();
      }
      syncHud();
    });

    window.DS_UI.init({
      getSave: () => save,
      onStart: (starterEl) => {
        if (!save.starter) {
          save.starter = starterEl;
          if (!save.dragons.includes(starterEl)) save.dragons.push(starterEl);
          save.activeDragon = starterEl;
          window.DS_SAVE.save(save);
        }
        if (window.DS_SAVE.isExpired(save)) {
          enterNightCamp();
        } else {
          enterCamp();
        }
      },
      onGoCamp: enterCamp,
      onSwitchDragon: switchDragon,
      onAbility: triggerAbility,
      onSneak: (on) => {
        player.sneakHeld = !!on;
        if (on && window.DS_SOUND) window.DS_SOUND.play('freeze_bush');
      },
      onEmote: triggerEmote,
      onToggleSound: (on) => {
        save.settings.sound = !!on;
        if (window.DS_SOUND) window.DS_SOUND.setMuted(!on);
        window.DS_SAVE.save(save);
      },
      onModalChange: (open) => { pausedByModal = !!open; },
      onHatchConfetti: () => {
        window.DS_DRAGONS.spawnFirework(fx, viewW * 0.5 + cam.x, viewH * 0.4 + cam.y);
      },
      onCoopCreate: () => {
        if (window.DS_NET) window.DS_NET.createRoom(bindNetCallbacks());
      },
      onCoopJoin: (code) => {
        if (window.DS_NET) window.DS_NET.joinRoom(code, bindNetCallbacks());
      },
      onCoopLeave: () => {
        if (window.DS_NET) window.DS_NET.leave();
        remote.active = false;
        syncHud();
      },
      onParentAction: (action, val) => {
        const res = window.DS_PARENTS.applyAction(save, action, val);
        save = res.save;
        if (res.reset) {
          warn60Done = false;
          warn30Done = false;
          mode = 'title';
          window.DS_UI.showTitle(save);
        } else if (mode === 'night' && !window.DS_SAVE.isExpired(save)) {
          warn60Done = false;
          warn30Done = false;
          enterCamp();
        }
        syncHud();
        return res;
      }
    });

    resize();
    window.addEventListener('resize', resize);
    bindInputs();

    // Start preloading all 21 illustrated sprites right away!
    window.DS_DRAGONS.preload();

    // Show Title Screen (renders behind live meadow preview!)
    map = window.DS_WORLD.buildCampMap();
    snapCamera();
    window.DS_UI.showTitle(save);

    requestAnimationFrame(loop);
  }

  // Expose clean inspection API for debugging / Playwright QA (no cheats in player UI)
  window.DS = {
    getState: function () {
      return {
        mode: mode,
        zone: zone,
        lairRoom: lairRoom ? lairRoom.index : null,
        dragon: currentDragon(),
        player: { x: Math.round(player.x), y: Math.round(player.y), carryingEgg: player.carryingEgg, hiding: player.hiding, cloaked: player.cloaked },
        mommaState: momma ? momma.state : null,
        remainingSec: window.DS_SAVE ? window.DS_SAVE.getRemainingSec(save) : null,
        save: save,
        spritesReady: window.DS_DRAGONS ? window.DS_DRAGONS.isReady() : false
      };
    },
    goCamp: enterCamp,
    enterBiome: enterBiome,
    enterLair: enterLair,
    startHatch: startHatch,
    showNightCamp: enterNightCamp,
    showParade: startVictoryParade,
    triggerAbility: triggerAbility,
    switchDragon: switchDragon
  };

  window.DS_MAIN = { boot: boot };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', boot);
  } else {
    boot();
  }
})();
