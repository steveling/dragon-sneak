// Online 2-player co-op WebSocket client talking to /room/<code> on the Dragon Sneak Worker.
// Gracefully handles offline/local-only play, room errors, 4001 host-leave, and guest-leave.
(function (global) {
  'use strict';

  const CONNECT_MS = 9000;
  const PING_MS = 20000;
  const MAX_MSG = 2048;

  let ws = null;
  let role = null; // 'host' | 'guest' | null
  let code = null;
  let paired = false;
  let callbacks = {};
  let timer = 0;
  let pinger = 0;
  let gen = 0;

  function makeCode() {
    const a = new Uint32Array(1);
    if (global.crypto && typeof global.crypto.getRandomValues === 'function') {
      global.crypto.getRandomValues(a);
    } else {
      a[0] = Math.floor(Math.random() * 1e9);
    }
    return String(1000 + (a[0] % 9000));
  }

  function roomUrl(c, r) {
    const loc = global.location;
    if (!loc || (loc.protocol !== 'http:' && loc.protocol !== 'https:')) return null;
    const proto = loc.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${loc.host}/room/${c}?role=${r}`;
  }

  function stopTimers() {
    if (timer) { clearTimeout(timer); timer = 0; }
    if (pinger) { clearInterval(pinger); pinger = 0; }
  }

  function call(name, arg) {
    const fn = callbacks && callbacks[name];
    if (typeof fn === 'function') {
      try { fn(arg); } catch (_) {}
    }
  }

  function drop(keepRole) {
    stopTimers();
    gen++;
    const s = ws;
    ws = null;
    paired = false;
    if (!keepRole) {
      role = null;
      code = null;
    }
    try { if (s && s.readyState < 2) s.close(1000, 'bye'); } catch (_) {}
  }

  function open(targetCode, r, onServer) {
    const my = ++gen;
    const url = roomUrl(targetCode, r);
    if (!url || typeof global.WebSocket !== 'function') {
      setTimeout(() => {
        if (my !== gen) return;
        drop();
        call('onError', 'offline');
      }, 0);
      return;
    }
    let sock;
    try {
      sock = new global.WebSocket(url);
    } catch (_) {
      setTimeout(() => {
        if (my !== gen) return;
        drop();
        call('onError', 'offline');
      }, 0);
      return;
    }
    ws = sock;
    code = targetCode;

    timer = setTimeout(() => {
      if (my !== gen || paired || (r === 'host' && sock.readyState === 1)) return;
      drop();
      call('onError', r === 'guest' ? 'notfound' : 'net');
    }, CONNECT_MS);

    sock.onopen = () => {
      if (my !== gen) return;
      if (pinger) clearInterval(pinger);
      pinger = setInterval(() => {
        try { if (sock.readyState === 1) sock.send('ping'); } catch (_) {}
      }, PING_MS);
    };

    sock.onmessage = (ev) => {
      if (my !== gen || typeof ev.data !== 'string' || ev.data === 'pong') return;
      let m;
      try { m = JSON.parse(ev.data); } catch (_) { return; }
      if (!m || typeof m.k !== 'string') return;
      onServer(m);
    };

    sock.onclose = (ev) => {
      if (my !== gen) return;
      const wasPaired = paired;
      const closeCode = ev && ev.code;
      drop();
      if (wasPaired) {
        call('onPeerLeft', closeCode === 4001 ? 'host_left' : 'left');
      } else {
        call('onError', closeCode === 4001 ? 'host_left' : 'net');
      }
    };

    sock.onerror = () => {};
  }

  function handleCommon(m) {
    if (m.k === 'paired') {
      paired = true;
      if (timer) { clearTimeout(timer); timer = 0; }
      call('onPaired', { role, code });
    } else if (m.k === 'left') {
      if (!paired) return;
      drop();
      call('onPeerLeft', role === 'guest' ? 'host_left' : 'guest_left');
    } else {
      call('onMessage', m);
    }
  }

  function createRoom(cb) {
    leave();
    callbacks = cb || {};
    role = 'host';
    let tries = 0;

    const attempt = () => {
      const c = makeCode();
      open(c, 'host', (m) => {
        if (m.k === 'ready') {
          if (timer) { clearTimeout(timer); timer = 0; }
          code = c;
          call('onCode', c);
        } else if (m.k === 'taken') {
          if (++tries > 8) {
            drop();
            call('onError', 'net');
            return;
          }
          drop(true);
          attempt();
        } else {
          handleCommon(m);
        }
      });
    };
    attempt();
  }

  function joinRoom(inputCode, cb) {
    leave();
    callbacks = cb || {};
    const cleaned = String(inputCode || '').replace(/\D/g, '').slice(0, 4);
    if (cleaned.length !== 4) {
      call('onError', 'badcode');
      return;
    }
    role = 'guest';
    open(cleaned, 'guest', (m) => {
      if (m.k === 'nohost') {
        drop();
        call('onError', 'notfound');
      } else if (m.k === 'full') {
        drop();
        call('onError', 'full');
      } else {
        handleCommon(m);
      }
    });
  }

  function send(msg) {
    if (!ws || !paired || ws.readyState !== 1) return false;
    try {
      const str = JSON.stringify(msg);
      if (str.length > MAX_MSG) return false;
      ws.send(str);
      return true;
    } catch (_) {
      return false;
    }
  }

  function leave() {
    if (ws && paired && ws.readyState === 1) {
      try { ws.send(JSON.stringify({ k: 'bye' })); } catch (_) {}
    }
    drop();
    callbacks = {};
  }

  global.DS_NET = {
    createRoom,
    joinRoom,
    send,
    leave,
    isConnected: () => paired && !!ws && ws.readyState === 1,
    isHost: () => role === 'host',
    getCode: () => code,
    getRole: () => role,
  };
})(typeof window !== 'undefined' ? window : globalThis);
