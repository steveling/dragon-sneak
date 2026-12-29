// Grown-Ups Gate helpers: 2s press-and-hold gear ring, 3-9 x 4-9 times-table check,
// and safe parent setting actions (bonus time, daily limit, friends toggle, unlockAll, reset).
(function (global) {
  'use strict';

  const HOLD_MS = 2000;
  const MOVE_CANCEL_PX = 18;
  let resetArmedAt = 0;

  function attachHoldGear(el, onOpen) {
    if (!el || typeof onOpen !== 'function') return () => {};

    let timer = 0;
    let raf = 0;
    let started = 0;
    let activePointerId = null;
    let captured = false;
    let startX = 0;
    let startY = 0;

    const end = () => {
      if (timer) { clearTimeout(timer); timer = 0; }
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      if (captured && activePointerId !== null && typeof el.releasePointerCapture === 'function') {
        try { el.releasePointerCapture(activePointerId); } catch (_) {}
      }
      activePointerId = null;
      captured = false;
      el.classList.remove('is-holding');
      el.style.setProperty('--p', '0deg');
    };

    const begin = (e) => {
      if (e && typeof e.preventDefault === 'function' && e.type === 'pointerdown') e.preventDefault();
      end();
      if (e && e.pointerId !== undefined) {
        activePointerId = e.pointerId;
        startX = Number(e.clientX) || 0;
        startY = Number(e.clientY) || 0;
        if (typeof el.setPointerCapture === 'function') {
          try {
            el.setPointerCapture(e.pointerId);
            captured = true;
          } catch (_) {
            captured = false;
          }
        }
      }
      started = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      el.classList.add('is-holding');
      const tick = () => {
        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const k = Math.min(1, (now - started) / HOLD_MS);
        el.style.setProperty('--p', `${(k * 360).toFixed(1)}deg`);
        if (k < 1) raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      timer = setTimeout(() => {
        end();
        onOpen();
      }, HOLD_MS);
    };

    const onMove = (e) => {
      if (!timer) return;
      if (activePointerId !== null && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
      const dx = (Number(e.clientX) || 0) - startX;
      const dy = (Number(e.clientY) || 0) - startY;
      if (dx * dx + dy * dy > MOVE_CANCEL_PX * MOVE_CANCEL_PX) end();
    };

    const onUp = (e) => {
      if (activePointerId !== null && e && e.pointerId !== undefined && e.pointerId !== activePointerId) return;
      end();
    };

    const onLeave = (e) => {
      if (captured) return;
      onUp(e);
    };

    const onContext = (e) => e.preventDefault();
    const onKey = (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen();
      }
    };

    el.addEventListener('pointerdown', begin);
    el.addEventListener('pointermove', onMove);
    el.addEventListener('pointerup', onUp);
    el.addEventListener('pointerleave', onLeave);
    el.addEventListener('pointercancel', onUp);
    el.addEventListener('contextmenu', onContext);
    el.addEventListener('keydown', onKey);

    return () => {
      end();
      el.removeEventListener('pointerdown', begin);
      el.removeEventListener('pointermove', onMove);
      el.removeEventListener('pointerup', onUp);
      el.removeEventListener('pointerleave', onLeave);
      el.removeEventListener('pointercancel', onUp);
      el.removeEventListener('contextmenu', onContext);
      el.removeEventListener('keydown', onKey);
    };
  }

  function makeMathProblem() {
    const a = 3 + Math.floor(Math.random() * 7); // 3..9
    const b = 4 + Math.floor(Math.random() * 6); // 4..9
    return { a, b, answer: a * b, text: `What is ${a} × ${b}?` };
  }

  function checkAnswer(prob, val) {
    if (!prob || typeof prob.answer !== 'number') return false;
    const raw = String(val ?? '').trim();
    if (!raw || !/^\d+$/.test(raw)) return false;
    return Number(raw) === prob.answer;
  }

  function applyAction(save, action, val) {
    const DS_SAVE = global.DS_SAVE;
    if (!save || typeof save !== 'object') return { save, message: 'No save loaded.', confirmed: false };
    if (!save.settings) save.settings = { sound: true, dailyMinutes: 5, friends: true, unlockAll: false };
    if (!save.timer) save.timer = { dayKey: DS_SAVE ? DS_SAVE.getDayKey() : '', usedSec: 0, bonusSec: 0 };

    let message = '';
    let confirmed = true;

    switch (action) {
      case 'add5': {
        save.timer.bonusSec = (Number(save.timer.bonusSec) || 0) + 300;
        if (DS_SAVE) DS_SAVE.save(save);
        message = 'Added +5 minutes for today!';
        break;
      }
      case 'resetTimer': {
        save.timer.usedSec = 0;
        save.timer.bonusSec = 0;
        if (DS_SAVE) DS_SAVE.save(save);
        message = "Today's timer has been reset.";
        break;
      }
      case 'dailyMinutes': {
        const clean = (val === null || val === 'null' || val === 'unlimited')
          ? null
          : ([5, 10, 15].includes(Number(val)) ? Number(val) : 5);
        save.settings.dailyMinutes = clean;
        if (DS_SAVE) DS_SAVE.save(save);
        message = clean === null ? 'Daily limit set to Unlimited.' : `Daily limit set to ${clean} min.`;
        break;
      }
      case 'friends': {
        save.settings.friends = Boolean(val);
        if (DS_SAVE) DS_SAVE.save(save);
        message = save.settings.friends ? 'Online Co-op enabled.' : 'Online Co-op hidden.';
        break;
      }
      case 'sound': {
        save.settings.sound = Boolean(val);
        if (global.DS_SOUND) global.DS_SOUND.setMuted(!save.settings.sound);
        if (DS_SAVE) DS_SAVE.save(save);
        message = save.settings.sound ? 'Sound turned on.' : 'Sound muted.';
        break;
      }
      case 'unlockAll': {
        const next = val === undefined ? true : Boolean(val);
        save.settings.unlockAll = next;
        if (next) {
          save.dragons = ['earth', 'water', 'fire', 'wind', 'star'];
          if (!save.starter) save.starter = 'fire';
          if (!save.activeDragon) save.activeDragon = save.starter;
        }
        if (DS_SAVE) DS_SAVE.save(save);
        message = next ? 'All 5 dragons & biomes unlocked!' : 'Unlock-all switched off.';
        break;
      }
      case 'reset': {
        const now = Date.now();
        // Require a second tap within 3 seconds (unless caller passes val === true to force).
        if (val !== true && now - resetArmedAt > 3000) {
          resetArmedAt = now;
          return { save, message: 'Tap again within 3 seconds to erase progress.', confirmed: false, armed: true };
        }
        resetArmedAt = 0;
        const fresh = DS_SAVE ? DS_SAVE.reset(true) : save;
        return { save: fresh, message: 'Progress erased. Ready for a fresh adventure!', confirmed: true, reset: true };
      }
      default:
        return { save, message: '', confirmed: false };
    }

    return { save, message, confirmed };
  }

  global.DS_PARENTS = {
    HOLD_MS,
    attachHoldGear,
    makeMathProblem,
    checkAnswer,
    applyAction,
  };
})(typeof window !== 'undefined' ? window : globalThis);
