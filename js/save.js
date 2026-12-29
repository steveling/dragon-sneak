// Client-side save state (`ds:save`), 4:00 AM local daily timer reset, 5s auto-flush,
// visibilitychange/pagehide safety, and multi-tab storage sync via Math.max.
(function (global) {
  'use strict';

  const KEY = 'ds:save';
  const FLUSH_MS = 5000;
  const ELEMENT_ORDER = ['earth', 'water', 'fire', 'wind'];
  const ALL_DRAGONS = ['earth', 'water', 'fire', 'wind', 'star'];

  let _latest = null;
  let _dirty = false;
  let _flushTimer = 0;
  let _lifecycleBound = false;

  function pad2(n) {
    return n < 10 ? '0' + n : String(n);
  }

  // Day resets each morning at 4:00 AM local time so early risers start fresh.
  function getDayKey(date) {
    const d = date instanceof Date ? date : new Date(date || Date.now());
    const shifted = new Date(d.getTime() - 4 * 3600 * 1000);
    return `${shifted.getFullYear()}-${pad2(shifted.getMonth() + 1)}-${pad2(shifted.getDate())}`;
  }

  function defaultSave(nowDate) {
    return {
      v: 1,
      starter: null,
      dragons: [],
      activeDragon: null,
      crown: false,
      quests: {},
      eggsHatched: [],
      lair: { room: 0, cleared: false, bestSec: null },
      timer: {
        dayKey: getDayKey(nowDate),
        usedSec: 0,
        bonusSec: 0,
      },
      today: { questsDone: 0, eggs: 0, pickups: 0 },
      settings: {
        sound: true,
        dailyMinutes: 5, // 5 | 10 | 15 | null (Unlimited)
        friends: true,
        unlockAll: false,
      },
    };
  }

  function getStorage() {
    try {
      return global.localStorage || null;
    } catch (_) {
      return null;
    }
  }

  function sanitizeDailyMinutes(val) {
    if (val === null || val === 'unlimited') return null;
    const n = Number(val);
    if (n === 5 || n === 10 || n === 15) return n;
    return 5;
  }

  function normalize(raw, nowDate) {
    const base = defaultSave(nowDate);
    if (!raw || typeof raw !== 'object') return base;

    const todayKey = base.timer.dayKey;
    const validDragon = (id) => ALL_DRAGONS.includes(id);

    const starter = validDragon(raw.starter) ? raw.starter : null;
    const dragonsSet = new Set(Array.isArray(raw.dragons) ? raw.dragons.filter(validDragon) : []);
    if (starter) dragonsSet.add(starter);
    const dragons = Array.from(dragonsSet);

    const eggsSet = new Set(Array.isArray(raw.eggsHatched) ? raw.eggsHatched.filter(validDragon) : []);
    const activeDragon = validDragon(raw.activeDragon) && (dragonsSet.has(raw.activeDragon) || raw.settings?.unlockAll)
      ? raw.activeDragon
      : (dragons[0] || starter || null);

    const quests = {};
    if (raw.quests && typeof raw.quests === 'object') {
      for (const [qid, entry] of Object.entries(raw.quests)) {
        if (!entry || typeof entry !== 'object') continue;
        const got = Math.max(0, Math.floor(Number(entry.got) || 0));
        quests[qid] = { got, done: Boolean(entry.done) };
      }
    }

    const lairRaw = raw.lair && typeof raw.lair === 'object' ? raw.lair : {};
    const lair = {
      room: Math.max(0, Math.min(2, Math.floor(Number(lairRaw.room) || 0))),
      cleared: Boolean(lairRaw.cleared),
      bestSec: (typeof lairRaw.bestSec === 'number' && Number.isFinite(lairRaw.bestSec) && lairRaw.bestSec > 0)
        ? Math.round(lairRaw.bestSec * 10) / 10
        : null,
    };

    const timerRaw = raw.timer && typeof raw.timer === 'object' ? raw.timer : {};
    const sameDay = timerRaw.dayKey === todayKey;
    const timer = {
      dayKey: todayKey,
      usedSec: sameDay ? Math.max(0, Number(timerRaw.usedSec) || 0) : 0,
      bonusSec: sameDay ? Math.max(0, Number(timerRaw.bonusSec) || 0) : 0,
    };

    const todayRaw = raw.today && typeof raw.today === 'object' ? raw.today : {};
    const today = sameDay
      ? {
          questsDone: Math.max(0, Math.floor(Number(todayRaw.questsDone) || 0)),
          eggs: Math.max(0, Math.floor(Number(todayRaw.eggs) || 0)),
          pickups: Math.max(0, Math.floor(Number(todayRaw.pickups) || 0)),
        }
      : { questsDone: 0, eggs: 0, pickups: 0 };

    const setRaw = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
    const settings = {
      sound: setRaw.sound !== false,
      dailyMinutes: setRaw.dailyMinutes === undefined ? 5 : sanitizeDailyMinutes(setRaw.dailyMinutes),
      friends: setRaw.friends !== false,
      unlockAll: Boolean(setRaw.unlockAll),
    };

    return {
      v: 1,
      starter,
      dragons,
      activeDragon,
      crown: Boolean(raw.crown),
      quests,
      eggsHatched: Array.from(eggsSet),
      lair,
      timer,
      today,
      settings,
    };
  }

  function ensureDayRollover(s) {
    const todayKey = getDayKey();
    if (!s.timer) s.timer = { dayKey: todayKey, usedSec: 0, bonusSec: 0 };
    if (s.timer.dayKey !== todayKey) {
      s.timer.dayKey = todayKey;
      s.timer.usedSec = 0;
      s.timer.bonusSec = 0;
      s.today = { questsDone: 0, eggs: 0, pickups: 0 };
      _dirty = true;
    }
    return s;
  }

  function readRaw() {
    const ls = getStorage();
    if (!ls) return null;
    try {
      const txt = ls.getItem(KEY);
      return txt ? JSON.parse(txt) : null;
    } catch (_) {
      return null;
    }
  }

  function writeRaw(s) {
    const ls = getStorage();
    if (!ls || !s) return false;
    try {
      ls.setItem(KEY, JSON.stringify(s));
      return true;
    } catch (_) {
      return false;
    }
  }

  function bindLifecycle() {
    if (_lifecycleBound || typeof global.addEventListener !== 'function') return;
    _lifecycleBound = true;
    const onHide = () => flush();
    global.addEventListener('pagehide', onHide);
    if (typeof global.document !== 'undefined' && global.document.addEventListener) {
      global.document.addEventListener('visibilitychange', () => {
        if (global.document.hidden) flush();
      });
    }
  }

  function startFlushInterval() {
    if (_flushTimer || typeof global.setInterval !== 'function') return;
    _flushTimer = global.setInterval(() => {
      if (_dirty && _latest) flush();
    }, FLUSH_MS);
    if (_flushTimer && typeof _flushTimer.unref === 'function') _flushTimer.unref();
  }

  function load() {
    bindLifecycle();
    startFlushInterval();
    const s = normalize(readRaw());
    _latest = s;
    _dirty = false;
    return s;
  }

  function save(s) {
    if (!s || typeof s !== 'object') return _latest || load();
    ensureDayRollover(s);
    // Merge timer monotonically with whatever another tab may have just flushed for the same day.
    const remote = readRaw();
    if (remote && remote.timer && remote.timer.dayKey === s.timer.dayKey) {
      s.timer.usedSec = Math.max(Number(s.timer.usedSec) || 0, Number(remote.timer.usedSec) || 0);
      s.timer.bonusSec = Math.max(Number(s.timer.bonusSec) || 0, Number(remote.timer.bonusSec) || 0);
    }
    _latest = s;
    _dirty = false;
    writeRaw(s);
    return s;
  }

  function flush() {
    if (!_latest) return false;
    if (!_dirty) return writeRaw(_latest);
    save(_latest);
    return true;
  }

  function reset(keepSettings) {
    const prevSettings = (keepSettings && _latest && _latest.settings) ? { ..._latest.settings } : null;
    const fresh = defaultSave();
    if (prevSettings) fresh.settings = prevSettings;
    _latest = fresh;
    _dirty = false;
    writeRaw(fresh);
    return fresh;
  }

  function getRemainingSec(s) {
    if (!s) return 300;
    ensureDayRollover(s);
    const limitMin = s.settings ? s.settings.dailyMinutes : 5;
    if (limitMin === null) return Infinity;
    const cap = Math.max(0, Number(limitMin) * 60) + Math.max(0, Number(s.timer.bonusSec) || 0);
    return Math.max(0, cap - Math.max(0, Number(s.timer.usedSec) || 0));
  }

  function addUsedSec(s, dt) {
    if (!s) return 0;
    ensureDayRollover(s);
    const inc = Number(dt);
    if (Number.isFinite(inc) && inc > 0) {
      s.timer.usedSec = Math.max(0, (Number(s.timer.usedSec) || 0) + inc);
      _latest = s;
      _dirty = true;
    }
    return getRemainingSec(s);
  }

  function isExpired(s) {
    if (!s) return false;
    if (s.settings && s.settings.dailyMinutes === null) return false;
    return getRemainingSec(s) <= 0;
  }

  function hasAllFourElements(s) {
    const have = new Set(Array.isArray(s?.dragons) ? s.dragons : []);
    return ELEMENT_ORDER.every((el) => have.has(el));
  }

  function hasAllFiveDragons(s) {
    const have = new Set(Array.isArray(s?.dragons) ? s.dragons : []);
    return ALL_DRAGONS.every((el) => have.has(el));
  }

  function isUnlocked(s, id) {
    if (!s) return false;
    if (s.settings && s.settings.unlockAll) return true;
    if (id === 'camp' || id === 'b1' || id === 'b2' || id === 'b3' || id === 'b4') return true;
    if (id === 'b5') return hasAllFourElements(s);
    if (id === 'lair' || id === 'room1' || id === 'room2' || id === 'room3') return hasAllFiveDragons(s);
    if (id === 'star') return hasAllFourElements(s) || (Array.isArray(s.dragons) && s.dragons.includes('star'));
    if (ELEMENT_ORDER.includes(id)) return Array.isArray(s.dragons) && s.dragons.includes(id);
    return false;
  }

  function findQuestTarget(qid) {
    const quests = global.DS_DATA && Array.isArray(global.DS_DATA.QUESTS) ? global.DS_DATA.QUESTS : [];
    const found = quests.find((q) => q.id === qid);
    return found ? found.target : 1;
  }

  function markQuestPickup(s, qid, amt) {
    if (!s || !qid) return { got: 0, target: 1, done: false, justDone: false };
    ensureDayRollover(s);
    const inc = Math.max(1, Math.floor(Number(amt) || 1));
    const target = findQuestTarget(qid);
    if (!s.quests || typeof s.quests !== 'object') s.quests = {};
    const cur = s.quests[qid] || { got: 0, done: false };
    const wasDone = Boolean(cur.done);
    const got = Math.min(target, (Number(cur.got) || 0) + inc);
    const done = wasDone || got >= target;
    s.quests[qid] = { got, done };
    const gained = got - (Number(cur.got) || 0);
    if (gained > 0) s.today.pickups = (Number(s.today.pickups) || 0) + gained;
    const justDone = !wasDone && done;
    if (justDone) s.today.questsDone = (Number(s.today.questsDone) || 0) + 1;
    save(s);
    return { got, target, done, justDone };
  }

  function markEggHatched(s, el) {
    if (!s || !ALL_DRAGONS.includes(el)) {
      return { isNew: false, el, allElementsHatched: false, allDragonsHatched: false };
    }
    ensureDayRollover(s);
    if (!Array.isArray(s.eggsHatched)) s.eggsHatched = [];
    if (!Array.isArray(s.dragons)) s.dragons = [];
    const isNew = !s.dragons.includes(el) || !s.eggsHatched.includes(el);
    if (!s.eggsHatched.includes(el)) s.eggsHatched.push(el);
    if (!s.dragons.includes(el)) s.dragons.push(el);
    if (isNew) s.today.eggs = (Number(s.today.eggs) || 0) + 1;
    save(s);
    return {
      isNew,
      el,
      allElementsHatched: hasAllFourElements(s),
      allDragonsHatched: hasAllFiveDragons(s),
    };
  }

  // Multi-tab sync: keep the higher usedSec & bonusSec for the same dayKey so extra tabs
  // cannot bypass the daily play limit, and notify the active game loop.
  function listenMultiTab(cb) {
    if (typeof global.addEventListener !== 'function') return () => {};
    const handler = (ev) => {
      if (ev.key !== KEY || !ev.newValue) return;
      let parsed;
      try {
        parsed = JSON.parse(ev.newValue);
      } catch (_) {
        return;
      }
      const remote = normalize(parsed);
      if (!_latest) {
        _latest = remote;
      } else {
        ensureDayRollover(_latest);
        if (remote.timer.dayKey === _latest.timer.dayKey) {
          _latest.timer.usedSec = Math.max(_latest.timer.usedSec, remote.timer.usedSec);
          _latest.timer.bonusSec = Math.max(_latest.timer.bonusSec, remote.timer.bonusSec);
        }
        // Also adopt settings changes from another tab (e.g. parent adjusted dailyMinutes).
        if (remote.settings) _latest.settings = { ..._latest.settings, ...remote.settings };
      }
      if (typeof cb === 'function') cb(_latest);
    };
    global.addEventListener('storage', handler);
    return () => global.removeEventListener('storage', handler);
  }

  global.DS_SAVE = {
    KEY,
    load,
    save,
    flush,
    reset,
    getDayKey,
    getRemainingSec,
    addUsedSec,
    isExpired,
    isUnlocked,
    markQuestPickup,
    markEggHatched,
    listenMultiTab,
  };
})(typeof window !== 'undefined' ? window : globalThis);
