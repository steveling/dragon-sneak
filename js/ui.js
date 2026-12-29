/* ==========================================================================
   Dragon Sneak — js/ui.js (window.DS_UI)
   Builds & drives all DOM overlays inside #ui-root using css/style.css:
   - Title & Starter Picker (real sprites, Continue, Play With a Friend, Back link)
   - Top HUD (Biome pill, Quest micro-chips, Sun-Arc 5:00 countdown, Gear w/ 2s hold)
   - Bottom HUD (Dragon Switcher Dock, chunky Ability + Freeze/Sneak buttons, Emotes)
   - 3-Tap Hatch Celebration (real egg -> crack x3 -> real dragon + Momma postcard)
   - 5-Dragon Team High-Five prompt (Lair Room 3)
   - Settings, Quest Journal (5x5 grid), Co-op 4-digit Room Modal, Grown-Ups Gate & Panel
   - Bedtime at Camp (Night Camp wrap-up) & Lair Victory Parade
   - Toast banner stack
   ========================================================================== */
(function () {
  'use strict';

  const HOME_URL = 'https://pocketgiggles.com';

  let root = null;
  let handlers = {};
  let refs = {};
  let toastBox = null;
  let holdCleanups = [];
  let selectedStarter = 'fire';
  let hatchState = null; // { element, taps, done }
  let gateProblem = null;
  let gateBuffer = '';
  let modalOpen = null; // null | 'settings' | 'journal' | 'coop' | 'gate' | 'parents'
  let coopView = { mode: 'menu', code: '', status: '', error: '' };
  let activeKeyEl = null;

  function el(tag, cls, attrs) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (attrs) {
      for (const k in attrs) {
        if (k === 'text') node.textContent = attrs[k];
        else if (k === 'html') node.innerHTML = attrs[k];
        else if (k.startsWith('on') && typeof attrs[k] === 'function') {
          node.addEventListener(k.slice(2).toLowerCase(), attrs[k]);
        } else {
          node.setAttribute(k, attrs[k]);
        }
      }
    }
    return node;
  }

  function clearHoldCleanups() {
    for (let i = 0; i < holdCleanups.length; i++) {
      try { holdCleanups[i](); } catch (_) {}
    }
    holdCleanups = [];
  }

  function spriteSrc(key) {
    const s = window.DS_DATA && window.DS_DATA.SPRITES && window.DS_DATA.SPRITES[key];
    return s ? (typeof s === 'string' ? s : s.src) : ('assets/sprites/' + key + '.webp');
  }

  function init(h) {
    handlers = h || {};
    root = document.getElementById('ui-root');
    if (!root) return;
    root.innerHTML = '';

    toastBox = el('div', 'toast-stack', { id: 'toast-stack' });
    refs.hudTop = el('div', 'hud-top', { id: 'hud-top', hidden: '' });
    refs.hudBottom = el('div', 'hud-bottom', { id: 'hud-bottom', hidden: '' });
    refs.emoteBar = el('div', 'emote-bar', { id: 'emote-bar', hidden: '' });
    refs.screenLayer = el('div', '', { id: 'screen-layer' });
    refs.modalLayer = el('div', '', { id: 'modal-layer' });

    root.appendChild(refs.hudTop);
    root.appendChild(refs.emoteBar);
    root.appendChild(refs.hudBottom);
    root.appendChild(refs.screenLayer);
    root.appendChild(refs.modalLayer);
    root.appendChild(toastBox);

    buildHudTop();
    buildHudBottom();
    buildEmoteBar();
  }

  function soundBtn() {
    if (window.DS_SOUND) {
      window.DS_SOUND.init();
      window.DS_SOUND.play('btn');
    }
  }

  function buildHudTop() {
    const left = el('div', 'hud-group');
    refs.biomePill = el('div', 'pill biome-pill', { id: 'biome-pill' });
    refs.questStrip = el('div', 'quest-strip', { id: 'quest-strip' });
    left.appendChild(refs.biomePill);
    left.appendChild(refs.questStrip);

    const right = el('div', 'hud-group');
    refs.timerPill = el('div', 'pill timer-pill', { id: 'timer-pill', text: '☀️ 5:00' });
    refs.campBtn = el('button', 'btn btn-sm btn-ghost', {
      type: 'button',
      id: 'camp-btn',
      text: '🏡 Camp',
      hidden: '',
      onclick: () => { soundBtn(); if (handlers.onGoCamp) handlers.onGoCamp(); }
    });
    refs.gearBtn = el('button', 'gear-btn', {
      type: 'button',
      id: 'gear-btn',
      'aria-label': 'Settings (hold 2s for Grown-Ups)',
      title: 'Settings (hold for Grown-Ups)',
      text: '⚙️'
    });
    // Tap opens Settings; 2s hold opens Grown-Ups Gate!
    let heldOpened = false;
    refs.gearBtn.addEventListener('pointerdown', () => { heldOpened = false; });
    refs.gearBtn.addEventListener('click', () => {
      if (heldOpened) { heldOpened = false; return; }
      soundBtn();
      openSettings();
    });
    if (window.DS_PARENTS) {
      window.DS_PARENTS.attachHoldGear(refs.gearBtn, () => {
        heldOpened = true;
        soundBtn();
        openGate();
      });
    }

    right.appendChild(refs.campBtn);
    right.appendChild(refs.timerPill);
    right.appendChild(refs.gearBtn);

    refs.hudTop.appendChild(left);
    refs.hudTop.appendChild(right);
  }

  function buildHudBottom() {
    refs.dock = el('div', 'dragon-dock', { id: 'dragon-dock' });

    const pad = el('div', 'action-pad');
    refs.abilityBtn = el('button', 'btn btn-sun btn-ability', {
      type: 'button',
      id: 'btn-ability',
      'aria-label': 'Use Dragon Ability',
      onclick: () => {
        if (window.DS_SOUND) window.DS_SOUND.init();
        if (handlers.onAbility) handlers.onAbility();
      }
    });
    refs.abilityIco = el('span', 'act-ico', { text: '🔥' });
    refs.abilityLbl = el('span', '', { text: 'Flame' });
    refs.abilityBtn.appendChild(refs.abilityIco);
    refs.abilityBtn.appendChild(refs.abilityLbl);

    refs.sneakBtn = el('button', 'btn btn-sneak', {
      type: 'button',
      id: 'btn-sneak',
      'aria-label': 'Hold to Freeze or Sneak'
    });
    refs.sneakBtn.appendChild(el('span', 'act-ico', { text: '🌿' }));
    refs.sneakBtn.appendChild(el('span', '', { text: 'Hide' }));

    const setSneak = (on) => {
      refs.sneakBtn.classList.toggle('is-active', !!on);
      if (handlers.onSneak) handlers.onSneak(!!on);
    };
    refs.sneakBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      if (window.DS_SOUND) window.DS_SOUND.init();
      setSneak(true);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach((ev) => {
      refs.sneakBtn.addEventListener(ev, () => setSneak(false));
    });

    pad.appendChild(refs.sneakBtn);
    pad.appendChild(refs.abilityBtn);

    refs.hudBottom.appendChild(el('div', '', { style: 'width:12px' }));
    refs.hudBottom.appendChild(refs.dock);
    refs.hudBottom.appendChild(pad);
  }

  function buildEmoteBar() {
    const emotes = (window.DS_DATA && window.DS_DATA.EMOTES) || [
      { id: 'wave', emoji: '👋', label: 'Hi!' },
      { id: 'heart', emoji: '❤️', label: 'Love' },
      { id: 'smile', emoji: '😄', label: 'Yay!' },
      { id: 'peek', emoji: '👀', label: 'Sneak!' }
    ];
    for (let i = 0; i < emotes.length; i++) {
      const em = emotes[i];
      const b = el('button', 'btn btn-ghost emote-btn', {
        type: 'button',
        'aria-label': em.label,
        text: em.emoji,
        onclick: () => {
          soundBtn();
          if (handlers.onEmote) handlers.onEmote(em.emoji);
        }
      });
      refs.emoteBar.appendChild(b);
    }
  }

  function setHudVisible(show, opts) {
    opts = opts || {};
    refs.hudTop.hidden = !show;
    refs.hudBottom.hidden = !show;
    refs.emoteBar.hidden = !(show && opts.coopConnected);
  }

  function setSneakVisual(active) {
    if (refs.sneakBtn) refs.sneakBtn.classList.toggle('is-active', !!active);
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec)) return '∞';
    const s = Math.max(0, Math.ceil(sec));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return m + ':' + (r < 10 ? '0' + r : r);
  }

  function updateHud(state) {
    if (!state) return;
    const save = state.save;
    const active = state.activeDragon || (save && save.activeDragon) || 'fire';
    const dragonMeta = (window.DS_DATA && window.DS_DATA.DRAGONS[active]) || { name: 'Ember', abilityShort: 'Flame', abilityIcon: '🔥', color: '#ff7849' };

    // Biome pill + Camp button
    const locName = state.mode === 'lair' ? ('🏰 ' + (state.roomName || 'Secret Lair')) :
                    state.zone === 'camp' ? '🏡 Dragon Camp' :
                    (state.zoneName || 'Biome');
    refs.biomePill.textContent = locName + (save && save.crown ? ' 👑' : '');
    refs.campBtn.hidden = (state.zone === 'camp' && state.mode !== 'lair');

    // Quest micro-tracker chips
    refs.questStrip.innerHTML = '';
    if (state.mode === 'lair') {
      const lbl = el('span', 'quest-chip is-done', { text: 'Room ' + ((state.lairRoom || 0) + 1) + '/3' });
      refs.questStrip.appendChild(lbl);
    } else if (state.zone !== 'camp' && window.DS_DATA) {
      const qs = window.DS_DATA.QUESTS.filter((q) => q.biome === state.zone);
      for (let i = 0; i < qs.length; i++) {
        const q = qs[i];
        const st = (save && save.quests && save.quests[q.id]) || { got: 0, done: false };
        const chip = el('span', 'quest-chip' + (st.done ? ' is-done' : ''), {
          title: q.name + ' (' + q.hint + ')',
          text: q.icon + ' ' + Math.min(q.target, st.got || 0) + '/' + q.target
        });
        refs.questStrip.appendChild(chip);
      }
    } else if (window.DS_DATA) {
      const doneTotal = window.DS_DATA.QUESTS.filter((q) => save && save.quests && save.quests[q.id] && save.quests[q.id].done).length;
      refs.questStrip.appendChild(el('span', 'quest-chip', { text: '📋 ' + doneTotal + '/25' }));
      refs.questStrip.appendChild(el('span', 'quest-chip', { text: '🥚 ' + ((save && save.eggsHatched ? save.eggsHatched.length : 0)) + '/4' }));
    }

    // Timer pill (Sunny Gold -> Peach -> Lavender -> Grace Coral)
    const rem = state.remainingSec;
    refs.timerPill.classList.remove('is-peach', 'is-lavender', 'is-grace');
    if (state.inGrace) {
      refs.timerPill.classList.add('is-grace');
      refs.timerPill.textContent = '🌙 +' + Math.ceil(state.graceSec || 0) + 's!';
    } else if (!Number.isFinite(rem)) {
      refs.timerPill.textContent = '☀️ ∞';
    } else {
      const ico = rem <= 30 ? '🌙' : (rem <= 60 ? '🌅' : '☀️');
      refs.timerPill.textContent = ico + ' ' + formatTime(rem);
      if (rem <= 30) refs.timerPill.classList.add('is-lavender');
      else if (rem <= 60) refs.timerPill.classList.add('is-peach');
    }

    // Dragon Switcher Dock
    refs.dock.innerHTML = '';
    const elements = (window.DS_DATA && window.DS_DATA.ELEMENTS) || ['earth', 'water', 'fire', 'wind', 'star'];
    const unlockedSet = new Set((save && save.dragons) || []);
    const unlockAll = !!(save && save.settings && save.settings.unlockAll);
    for (let i = 0; i < elements.length; i++) {
      const eid = elements[i];
      const dm = window.DS_DATA && window.DS_DATA.DRAGONS[eid];
      const isUnlocked = unlockAll || unlockedSet.has(eid);
      const isActive = (eid === active);
      const slot = el('button', 'dock-slot' + (isActive ? ' is-active' : '') + (isUnlocked ? '' : ' is-locked'), {
        type: 'button',
        'data-dragon': eid,
        'aria-label': isUnlocked ? ('Switch to ' + (dm ? dm.name : eid)) : (eid + ' dragon (locked egg)'),
        title: isUnlocked ? (dm ? dm.name + ' (' + dm.ability + ')' : eid) : 'Find & hatch egg!',
        onclick: () => {
          if (!isUnlocked) {
            showToast('Hatch the ' + (dm ? dm.element : eid) + ' egg to unlock!', 'is-sun');
            return;
          }
          soundBtn();
          if (handlers.onSwitchDragon) handlers.onSwitchDragon(eid);
        }
      });
      const img = el('img', '', {
        src: spriteSrc(isUnlocked ? ('dragon_' + eid) : ('egg_' + eid)),
        alt: isUnlocked ? (dm ? dm.name : eid) : 'Locked egg'
      });
      slot.appendChild(img);
      slot.appendChild(el('span', 'dock-key', { text: String(i + 1) }));
      refs.dock.appendChild(slot);
    }

    // Ability button color & icon match active dragon
    refs.abilityIco.textContent = dragonMeta.abilityIcon || '✨';
    refs.abilityLbl.textContent = dragonMeta.abilityShort || 'Go';
    refs.abilityBtn.style.background = dragonMeta.color || '#ffc93c';

    // Emote bar only when connected in Co-op
    refs.emoteBar.hidden = !state.coopConnected;
  }

  function showTitle(save) {
    clearScreen();
    setHudVisible(false);
    const hasSave = !!(save && save.starter);
    if (hasSave) selectedStarter = save.starter;

    const wrap = el('div', 'title-screen', { id: 'title-screen' });
    const panel = el('div', 'title-panel');
    panel.appendChild(el('h1', 'title-logo', { text: 'Dragon Sneak' }));
    panel.appendChild(el('p', 'title-tagline', { text: 'Sneak, hatch, and save all five dragon lands!' }));

    if (!hasSave) {
      panel.appendChild(el('div', '', {
        style: 'font-weight:700;font-size:1.02rem;margin-bottom:4px;',
        text: 'Pick your first dragon friend:'
      }));
      const grid = el('div', 'starter-grid', { id: 'starter-grid' });
      const starters = ['earth', 'water', 'fire', 'wind'];
      for (let i = 0; i < starters.length; i++) {
        const eid = starters[i];
        const d = window.DS_DATA.DRAGONS[eid];
        const card = el('button', 'starter-card' + (selectedStarter === eid ? ' is-selected' : ''), {
          type: 'button',
          'data-starter': eid,
          style: 'background:' + d.cardBg,
          onclick: () => {
            selectedStarter = eid;
            soundBtn();
            grid.querySelectorAll('.starter-card').forEach((c) => c.classList.toggle('is-selected', c.dataset.starter === eid));
          }
        });
        card.appendChild(el('img', '', { src: spriteSrc(d.sprite), alt: d.name }));
        card.appendChild(el('span', 'st-name', { text: d.name }));
        card.appendChild(el('span', 'st-el', { text: d.element + ' • ' + d.abilityShort }));
        grid.appendChild(card);
      }
      panel.appendChild(grid);
    } else {
      const dm = window.DS_DATA.DRAGONS[save.activeDragon || save.starter];
      const preview = el('div', '', { style: 'margin:10px 0 18px;' });
      preview.appendChild(el('img', '', {
        src: spriteSrc(dm.sprite),
        alt: dm.name,
        style: 'height:120px;width:auto;object-fit:contain;filter:drop-shadow(0 8px 10px rgba(43,29,20,.25));'
      }));
      preview.appendChild(el('div', '', {
        style: 'font-weight:700;margin-top:4px;',
        text: dm.name + ' is ready! (' + (save.dragons || []).length + '/5 Dragons)'
      }));
      panel.appendChild(preview);
    }

    const actions = el('div', 'title-actions');
    actions.appendChild(el('button', 'btn btn-lg btn-go', {
      type: 'button',
      id: 'btn-play',
      text: hasSave ? 'Continue ▶' : 'Start Adventure ▶',
      onclick: () => {
        soundBtn();
        if (handlers.onStart) handlers.onStart(selectedStarter);
      }
    }));

    if (!save || !save.settings || save.settings.friends !== false) {
      actions.appendChild(el('button', 'btn btn-sky', {
        type: 'button',
        id: 'btn-title-coop',
        text: '🤝 Play With a Friend',
        onclick: () => { soundBtn(); openCoop(); }
      }));
    }
    panel.appendChild(actions);

    const footer = el('div', 'title-footer');
    footer.appendChild(el('a', 'back-link', {
      href: HOME_URL,
      text: '← Back to Pocket Giggles'
    }));
    const gear = el('button', 'btn btn-sm btn-ghost', {
      type: 'button',
      text: '⚙️ Settings',
      onclick: () => { soundBtn(); openSettings(); }
    });
    footer.appendChild(gear);
    panel.appendChild(footer);

    wrap.appendChild(panel);
    refs.screenLayer.appendChild(wrap);
  }

  function clearScreen() {
    refs.screenLayer.innerHTML = '';
  }

  // 3-Tap Egg Hatch Celebration!
  function showHatch(element, onComplete) {
    closeModal();
    clearToasts();
    clearScreen();
    hatchState = { element: element, taps: 0, done: false, onComplete: onComplete };
    const dm = window.DS_DATA.DRAGONS[element];
    const mm = window.DS_DATA.MOMMAS[element];

    const wrap = el('div', 'hatch-overlay', { id: 'hatch-overlay' });
    const card = el('div', 'hatch-card');
    const title = el('h2', '', { id: 'hatch-title', text: 'Tap the Egg! (0/3)' });
    const stage = el('div', 'hatch-stage', { id: 'hatch-stage' });
    const img = el('img', '', { id: 'hatch-img', src: spriteSrc('egg_' + element), alt: dm.element + ' Egg' });
    stage.appendChild(img);

    const sub = el('p', '', { id: 'hatch-sub', text: 'Give it a gentle tap to help ' + dm.name + ' hatch!' });
    const btn = el('button', 'btn btn-lg btn-sun', { type: 'button', id: 'hatch-btn', text: 'Tap to Crack! 🥚' });

    const doTap = () => {
      if (!hatchState) return;
      if (hatchState.done) {
        const doneCb = hatchState.onComplete;
        hatchState = null;
        clearScreen();
        if (doneCb) doneCb();
        return;
      }
      hatchState.taps++;
      if (window.DS_SOUND) {
        window.DS_SOUND.init();
        if (hatchState.taps < 3) window.DS_SOUND.play('egg_crack', { step: hatchState.taps - 1 });
        else window.DS_SOUND.play('egg_hatch');
      }

      img.classList.remove('hatch-wobble', 'hatch-pop');
      void img.offsetWidth;

      if (hatchState.taps < 3) {
        img.classList.add('hatch-wobble');
        title.textContent = hatchState.taps === 1 ? 'Crack! Keep tapping! (1/3)' : 'Almost out!! (2/3)';
        sub.textContent = hatchState.taps === 1 ? 'Ooh, it wiggled!' : 'One more big tap!';
      } else {
        hatchState.done = true;
        img.src = spriteSrc(element === 'water' ? 'pose_water_hatch' : ('dragon_' + element));
        img.classList.add('hatch-pop');
        title.textContent = 'Welcome, ' + dm.name + '! 🎉';
        sub.textContent = dm.name + ' joined your crew with ' + dm.ability + '!';
        btn.textContent = 'Yay! Keep Exploring ▶';
        btn.className = 'btn btn-lg btn-go';

        // Momma waving postcard!
        const postcard = el('div', 'momma-postcard');
        postcard.appendChild(el('img', '', { src: spriteSrc(mm.sprite), alt: mm.name }));
        const txt = el('div');
        txt.appendChild(el('div', '', { style: 'font-weight:700;', text: mm.name + ' waves happily! ♥' }));
        txt.appendChild(el('div', '', { style: 'font-size:.84rem;color:var(--ink-soft);', text: '"' + mm.happyQuote + '"' }));
        postcard.appendChild(txt);
        card.appendChild(postcard);

        if (handlers.onHatchConfetti) handlers.onHatchConfetti();
      }
    };

    stage.addEventListener('click', doTap);
    btn.addEventListener('click', doTap);

    card.appendChild(title);
    card.appendChild(stage);
    card.appendChild(sub);
    card.appendChild(btn);
    wrap.appendChild(card);
    refs.screenLayer.appendChild(wrap);
  }

  // Room 3 — 5-Dragon Team High-Five overlay
  function showHighFive(step, word, onTap) {
    clearScreen();
    const wrap = el('div', 'hatch-overlay', { id: 'highfive-overlay', style: 'background:rgba(43,34,80,0.48);' });
    const card = el('div', 'hatch-card');
    card.appendChild(el('h2', '', { text: '5-Dragon Team High-Five!' }));
    card.appendChild(el('p', '', { text: 'Tap fast to ring the Silly Tickle-Feather Bell! (' + step + '/5)' }));
    const btn = el('button', 'btn btn-lg btn-sun', {
      type: 'button',
      id: 'btn-highfive',
      text: (word ? word + ' ' : '') + '✋ HIGH-FIVE!',
      onclick: () => { if (onTap) onTap(); }
    });
    card.appendChild(btn);
    wrap.appendChild(card);
    refs.screenLayer.appendChild(wrap);
  }

  function showVictoryParade(save, onKeepPlaying) {
    closeModal();
    clearToasts();
    clearScreen();
    setHudVisible(false);
    const wrap = el('div', 'parade-overlay', { id: 'parade-overlay' });
    const card = el('div', 'night-card');
    card.appendChild(el('h2', '', { text: '👑 You Saved Every Dragon!' }));
    card.appendChild(el('p', '', { text: 'Baron Nabbers tumbled into the marshmallow pit! You earned the Master Dragon Rescuer Crown!' }));
    const badges = el('div', 'sticker-recap');
    badges.appendChild(el('span', 'sticker-badge', { text: '👑 Master Crown' }));
    badges.appendChild(el('span', 'sticker-badge', { text: '🐉 5/5 Dragons' }));
    const doneQ = window.DS_DATA.QUESTS.filter((q) => save.quests && save.quests[q.id] && save.quests[q.id].done).length;
    badges.appendChild(el('span', 'sticker-badge', { text: '📋 ' + doneQ + '/25 Quests' }));
    card.appendChild(badges);
    const row = el('div', 'title-actions');
    row.appendChild(el('button', 'btn btn-go', {
      type: 'button',
      text: 'Play Camp Parade 🎉',
      onclick: () => { soundBtn(); clearScreen(); if (onKeepPlaying) onKeepPlaying(); }
    }));
    row.appendChild(el('a', 'back-link', { href: HOME_URL, text: '← Back to Pocket Giggles' }));
    card.appendChild(row);
    wrap.appendChild(card);
    refs.screenLayer.appendChild(wrap);
  }

  function showNightCamp(save) {
    closeModal();
    clearToasts();
    clearScreen();
    setHudVisible(false);
    const wrap = el('div', 'night-camp', { id: 'night-camp' });
    const card = el('div', 'night-card');
    card.appendChild(el('h2', '', { text: 'Bedtime at Camp 🌙' }));
    card.appendChild(el('p', '', { text: 'Your dragons curled up by the campfire. All progress is saved!' }));
    const today = (save && save.today) || { questsDone: 0, eggs: 0, pickups: 0 };
    const recap = el('div', 'sticker-recap');
    recap.appendChild(el('span', 'sticker-badge', { text: '+' + (today.questsDone || 0) + ' Quests' }));
    recap.appendChild(el('span', 'sticker-badge', { text: (today.eggs || 0) + ' Eggs Hatched' }));
    recap.appendChild(el('span', 'sticker-badge', { text: (today.pickups || 0) + ' Pickups' }));
    card.appendChild(recap);
    card.appendChild(el('p', '', { style: 'font-weight:700;font-size:1.08rem;color:var(--ember);', text: 'See you tomorrow! 🌙' }));
    const actions = el('div', 'title-actions');
    actions.appendChild(el('a', 'btn btn-sun', { href: HOME_URL, text: '← Back to Pocket Giggles' }));
    actions.appendChild(el('button', 'btn btn-sm btn-ghost', {
      type: 'button',
      text: '⚙️ Grown-Ups',
      onclick: () => { soundBtn(); openGate(); }
    }));
    card.appendChild(actions);
    wrap.appendChild(card);
    refs.screenLayer.appendChild(wrap);
  }

  function closeModal() {
    clearHoldCleanups();
    modalOpen = null;
    refs.modalLayer.innerHTML = '';
    if (handlers.onModalChange) handlers.onModalChange(false);
  }

  function openModalCard(titleText, id, kind) {
    closeModal();
    modalOpen = kind || id || 'modal';
    const bd = el('div', 'modal-backdrop', { id: id || 'modal-backdrop' });
    bd.addEventListener('click', (e) => { if (e.target === bd) { soundBtn(); closeModal(); } });
    const card = el('div', 'modal-card');
    const hdr = el('div', 'modal-header');
    hdr.appendChild(el('h2', '', { text: titleText, style: 'margin:0;' }));
    hdr.appendChild(el('button', 'btn btn-sm btn-ghost', {
      type: 'button',
      'aria-label': 'Close',
      text: '✖',
      onclick: () => { soundBtn(); closeModal(); }
    }));
    card.appendChild(hdr);
    bd.appendChild(card);
    refs.modalLayer.appendChild(bd);
    if (handlers.onModalChange) handlers.onModalChange(true);
    return card;
  }

  function openSettings() {
    const save = handlers.getSave ? handlers.getSave() : null;
    const card = openModalCard('Settings', 'modal-settings', 'settings');
    const list = el('div', 'modal-list');

    // Back to Pocket Giggles
    list.appendChild(el('a', 'btn btn-sun', {
      href: HOME_URL,
      id: 'settings-home-link',
      text: '← Back to Pocket Giggles'
    }));

    // Sound toggle
    const muted = window.DS_SOUND ? window.DS_SOUND.isMuted() : false;
    const sndRow = el('div', 'setting-row');
    sndRow.appendChild(el('span', '', { text: '🔊 Sound' }));
    const sndBtn = el('button', 'btn btn-sm ' + (muted ? 'btn-ghost' : 'btn-go'), {
      type: 'button',
      id: 'btn-sound-toggle',
      text: muted ? 'Off' : 'On',
      onclick: () => {
        const nextMuted = !(window.DS_SOUND && window.DS_SOUND.isMuted());
        if (handlers.onToggleSound) handlers.onToggleSound(!nextMuted);
        soundBtn();
        openSettings();
      }
    });
    sndRow.appendChild(sndBtn);
    list.appendChild(sndRow);

    // Quest Journal
    list.appendChild(el('button', 'btn btn-sky', {
      type: 'button',
      id: 'btn-open-journal',
      text: '📋 Quest Journal (25 Quests)',
      onclick: () => { soundBtn(); openJournal(); }
    }));

    // Play With a Friend (hidden if Grown-Ups turned friends off)
    if (!save || !save.settings || save.settings.friends !== false) {
      list.appendChild(el('button', 'btn btn-go', {
        type: 'button',
        id: 'btn-open-coop',
        text: (window.DS_NET && window.DS_NET.isConnected()) ? ('🤝 Room ' + window.DS_NET.getCode() + ' (Connected)') : '🤝 Play With a Friend',
        onclick: () => { soundBtn(); openCoop(); }
      }));
    }

    // Grown-Ups Lock (hold 2s!)
    const guRow = el('div', 'setting-row');
    guRow.appendChild(el('span', '', { text: 'Grown-Ups (hold 2s)' }));
    const guGear = el('button', 'gear-btn', {
      type: 'button',
      id: 'btn-grownups-hold',
      'aria-label': 'Hold 2 seconds for Grown-Ups menu',
      text: '🔒'
    });
    if (window.DS_PARENTS) {
      const cleanup = window.DS_PARENTS.attachHoldGear(guGear, () => {
        soundBtn();
        openGate();
      });
      holdCleanups.push(cleanup);
    }
    guRow.appendChild(guGear);
    list.appendChild(guRow);

    card.appendChild(list);
  }

  function openJournal() {
    const save = handlers.getSave ? handlers.getSave() : { quests: {} };
    const card = openModalCard('Quest Journal', 'modal-journal', 'journal');
    const biomes = (window.DS_DATA && window.DS_DATA.BIOMES) || [];
    for (let b = 0; b < biomes.length; b++) {
      const bm = biomes[b];
      const sec = el('div', 'journal-biome');
      sec.appendChild(el('h3', 'journal-biome-title', { text: bm.icon + ' ' + bm.name }));
      const grid = el('div', 'journal-grid');
      const qs = window.DS_DATA.QUESTS.filter((q) => q.biome === bm.id);
      for (let i = 0; i < qs.length; i++) {
        const q = qs[i];
        const st = (save.quests && save.quests[q.id]) || { got: 0, done: false };
        const cell = el('div', 'quest-cell' + (st.done ? ' is-done' : ''), { title: q.name + ' — ' + q.hint });
        cell.appendChild(el('span', 'qc-ico', { text: st.done ? '✅' : q.icon }));
        cell.appendChild(el('span', '', { text: Math.min(q.target, st.got || 0) + '/' + q.target }));
        grid.appendChild(cell);
      }
      sec.appendChild(grid);
      card.appendChild(sec);
    }
    card.appendChild(el('button', 'btn btn-sm btn-ghost', { type: 'button', text: '← Settings', onclick: () => { soundBtn(); openSettings(); } }));
  }

  function openCoop() {
    const card = openModalCard('Play With a Friend', 'modal-coop', 'coop');
    const connected = window.DS_NET && window.DS_NET.isConnected();

    if (connected) {
      card.appendChild(el('p', '', { text: 'You are playing together! (' + (window.DS_NET.isHost() ? 'Host P1' : 'Guest P2') + ')' }));
      card.appendChild(el('div', 'room-code-big', { text: window.DS_NET.getCode() || '----' }));
      card.appendChild(el('button', 'btn btn-coral', {
        type: 'button',
        text: 'Wave Goodbye (Leave Room)',
        onclick: () => {
          soundBtn();
          if (handlers.onCoopLeave) handlers.onCoopLeave();
          coopView = { mode: 'menu', code: '', status: '', error: '' };
          closeModal();
        }
      }));
      return;
    }

    if (coopView.mode === 'hosting') {
      card.appendChild(el('p', '', { text: 'Share this 4-digit code with your friend:' }));
      card.appendChild(el('div', 'room-code-big', { text: coopView.code || '....' }));
      card.appendChild(el('p', '', { text: coopView.status || 'Waiting for friend to join…' }));
      card.appendChild(el('button', 'btn btn-sm btn-ghost', {
        type: 'button',
        text: 'Cancel',
        onclick: () => {
          if (handlers.onCoopLeave) handlers.onCoopLeave();
          coopView = { mode: 'menu', code: '', status: '', error: '' };
          openCoop();
        }
      }));
      return;
    }

    if (coopView.mode === 'joining') {
      card.appendChild(el('p', '', { text: 'Enter your friend’s 4-digit room code:' }));
      const inp = el('input', 'room-code-big', {
        type: 'tel',
        inputmode: 'numeric',
        maxlength: '4',
        placeholder: '1234',
        style: 'width:100%;text-align:center;'
      });
      if (coopView.error) card.appendChild(el('p', '', { style: 'color:var(--coral-deep);font-weight:700;', text: coopView.error }));
      card.appendChild(inp);
      const row = el('div', 'title-actions', { style: 'margin-top:10px;' });
      row.appendChild(el('button', 'btn btn-go', {
        type: 'button',
        text: 'Join Room!',
        onclick: () => {
          soundBtn();
          coopView.error = '';
          if (handlers.onCoopJoin) handlers.onCoopJoin(inp.value);
        }
      }));
      row.appendChild(el('button', 'btn btn-sm btn-ghost', {
        type: 'button',
        text: 'Back',
        onclick: () => { coopView = { mode: 'menu', code: '', status: '', error: '' }; openCoop(); }
      }));
      card.appendChild(row);
      return;
    }

    card.appendChild(el('p', '', { text: 'Sneak eggs together online! Kid-safe emotes only (no chat).' }));
    if (coopView.error) card.appendChild(el('p', '', { style: 'color:var(--coral-deep);font-weight:700;', text: coopView.error }));
    const list = el('div', 'modal-list');
    list.appendChild(el('button', 'btn btn-go', {
      type: 'button',
      text: 'Create Room',
      onclick: () => {
        soundBtn();
        coopView = { mode: 'hosting', code: '....', status: 'Connecting…', error: '' };
        openCoop();
        if (handlers.onCoopCreate) handlers.onCoopCreate();
      }
    }));
    list.appendChild(el('button', 'btn btn-sky', {
      type: 'button',
      text: 'Join Room',
      onclick: () => {
        soundBtn();
        coopView = { mode: 'joining', code: '', status: '', error: '' };
        openCoop();
      }
    }));
    card.appendChild(list);
  }

  function updateCoopView(patch) {
    Object.assign(coopView, patch || {});
    if (modalOpen === 'coop') openCoop();
  }

  function openGate() {
    gateProblem = window.DS_PARENTS ? window.DS_PARENTS.makeMathProblem() : { a: 3, b: 4, answer: 12, text: 'What is 3 × 4?' };
    gateBuffer = '';
    const card = openModalCard('Grown-Ups Check', 'modal-gate', 'gate');
    card.appendChild(el('p', '', { text: gateProblem.text }));
    const disp = el('div', 'gate-display', { id: 'gate-display', text: '?' });
    card.appendChild(disp);

    const kp = el('div', 'keypad');
    const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', '✓'];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      const b = el('button', '', {
        type: 'button',
        text: k,
        onclick: () => {
          soundBtn();
          if (k === '⌫') {
            gateBuffer = gateBuffer.slice(0, -1);
            disp.textContent = gateBuffer || '?';
          } else if (k === '✓') {
            if (window.DS_PARENTS && window.DS_PARENTS.checkAnswer(gateProblem, gateBuffer)) {
              openParentsPanel();
            } else {
              disp.classList.remove('is-wrong');
              void disp.offsetWidth;
              disp.classList.add('is-wrong');
              gateBuffer = '';
              disp.textContent = '?';
            }
          } else if (gateBuffer.length < 3) {
            gateBuffer += k;
            disp.textContent = gateBuffer;
          }
        }
      });
      kp.appendChild(b);
    }
    card.appendChild(kp);
  }

  function openParentsPanel() {
    const save = handlers.getSave ? handlers.getSave() : null;
    const card = openModalCard('Grown-Ups Panel', 'modal-parents', 'parents');
    const list = el('div', 'modal-list');

    const runAction = (action, val) => {
      if (handlers.onParentAction) {
        const res = handlers.onParentAction(action, val);
        if (res && res.message) showToast(res.message, 'is-sun');
        if (res && res.reset) { closeModal(); return; }
      }
      openParentsPanel();
    };

    list.appendChild(el('button', 'btn btn-go', { type: 'button', text: '⏱ +5 min today', onclick: () => { soundBtn(); runAction('add5'); } }));
    list.appendChild(el('button', 'btn btn-sky', { type: 'button', text: '🔄 Reset today’s timer', onclick: () => { soundBtn(); runAction('resetTimer'); } }));

    // Daily limit selector
    const limRow = el('div', 'setting-row', { style: 'flex-direction:column;align-items:stretch;' });
    limRow.appendChild(el('span', '', { text: 'Daily Play Limit' }));
    const seg = el('div', 'seg-group');
    const curLim = save && save.settings ? save.settings.dailyMinutes : 5;
    [{ v: 5, l: '5m' }, { v: 10, l: '10m' }, { v: 15, l: '15m' }, { v: null, l: 'Unlimited' }].forEach((opt) => {
      seg.appendChild(el('button', 'seg-btn' + (curLim === opt.v ? ' is-active' : ''), {
        type: 'button',
        text: opt.l,
        onclick: () => { soundBtn(); runAction('dailyMinutes', opt.v); }
      }));
    });
    limRow.appendChild(seg);
    list.appendChild(limRow);

    // Online Friend Co-op toggle
    const frRow = el('div', 'setting-row');
    frRow.appendChild(el('span', '', { text: 'Online Co-op' }));
    const frOn = !(save && save.settings && save.settings.friends === false);
    frRow.appendChild(el('button', 'btn btn-sm ' + (frOn ? 'btn-go' : 'btn-ghost'), {
      type: 'button',
      text: frOn ? 'On' : 'Off',
      onclick: () => { soundBtn(); runAction('friends', !frOn); }
    }));
    list.appendChild(frRow);

    // Unlock all shortcut
    const uaRow = el('div', 'setting-row');
    uaRow.appendChild(el('span', '', { text: 'Unlock All Dragons' }));
    const uaOn = !!(save && save.settings && save.settings.unlockAll);
    uaRow.appendChild(el('button', 'btn btn-sm ' + (uaOn ? 'btn-sun' : 'btn-ghost'), {
      type: 'button',
      text: uaOn ? 'On' : 'Off',
      onclick: () => { soundBtn(); runAction('unlockAll', !uaOn); }
    }));
    list.appendChild(uaRow);

    // Double-tap reset progress
    list.appendChild(el('button', 'btn btn-coral', {
      type: 'button',
      text: 'Reset Progress (tap twice)',
      onclick: () => { soundBtn(); runAction('reset'); }
    }));

    card.appendChild(list);
  }

  function clearToasts() {
    if (toastBox) toastBox.innerHTML = '';
  }

  function showToast(text, tone) {
    if (!toastBox || !text) return;
    // Deduplicate identical active toast text so rapid portal bumps never spam
    for (let i = 0; i < toastBox.children.length; i++) {
      const existing = toastBox.children[i];
      if (existing.textContent === text) {
        if (existing._dsTimer) clearTimeout(existing._dsTimer);
        existing._dsTimer = setTimeout(() => {
          if (existing.parentNode === toastBox) toastBox.removeChild(existing);
        }, 3000);
        return;
      }
    }
    const t = el('div', 'toast' + (tone ? ' ' + tone : ''), { text: text });
    toastBox.appendChild(t);
    while (toastBox.children.length > 2) toastBox.removeChild(toastBox.firstChild);
    t._dsTimer = setTimeout(() => {
      if (t.parentNode === toastBox) toastBox.removeChild(t);
    }, 3000);
  }

  window.DS_UI = {
    init: init,
    showTitle: showTitle,
    clearScreen: clearScreen,
    setHudVisible: setHudVisible,
    setSneakVisual: setSneakVisual,
    updateHud: updateHud,
    showHatch: showHatch,
    showHighFive: showHighFive,
    showVictoryParade: showVictoryParade,
    showNightCamp: showNightCamp,
    openSettings: openSettings,
    openJournal: openJournal,
    openCoop: openCoop,
    updateCoopView: updateCoopView,
    openGate: openGate,
    openParentsPanel: openParentsPanel,
    closeModal: closeModal,
    isModalOpen: function () { return !!modalOpen; },
    showToast: showToast,
    clearToasts: clearToasts
  };
})();
