/* ==========================================================================
   Dragon Sneak — js/stealth.js (window.DS_STEALTH)
   3-state Momma Dragon stealth cycle (snooze -> wake -> look + happy),
   translucent pastel search cones, cover/freeze/Star-Cloak safety checks,
   Adaptive Kid Mercy (+25% snooze & glowing dotted paw-prints after 2 bonks),
   plus Baron's Lair robotic ducks & rotating spotlight cones.
   ========================================================================== */
(function () {
  'use strict';

  const DEFAULT_SNOOZE_SEC = 5.0;
  const DEFAULT_WAKE_SEC = 1.4;
  const DEFAULT_LOOK_SEC = 3.0;

  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  function createMommaController(nest, opts) {
    opts = opts || {};
    return {
      x: nest.x,
      y: nest.y,
      element: opts.element || 'earth',
      state: opts.happy ? 'happy' : 'snooze', // snooze | wake | look | happy
      timer: 0,
      snoozeDur: opts.snoozeDur || DEFAULT_SNOOZE_SEC,
      wakeDur: opts.wakeDur || DEFAULT_WAKE_SEC,
      lookDur: opts.lookDur || DEFAULT_LOOK_SEC,
      baseAngle: nest.baseAngle != null ? nest.baseAngle : Math.PI * 0.5,
      sweepHalf: nest.sweepHalf != null ? nest.sweepHalf : 0.85,
      coneAngle: nest.baseAngle != null ? nest.baseAngle : Math.PI * 0.5,
      coneRange: nest.coneRange || 280,
      coneHalfWidth: nest.coneHalfWidth || 0.42,
      bonks: 0,
      mercyActive: false,
      distractedBy: null,
      distractTimer: 0,
      lastCueState: 'snooze'
    };
  }

  function resetMommaBonks(m) {
    if (!m) return;
    m.bonks = 0;
    m.mercyActive = false;
  }

  function registerMommaBonk(m) {
    if (!m) return false;
    m.bonks = (m.bonks || 0) + 1;
    // Mercy kicks in after 2 bonks in a row on the same nest!
    if (m.bonks >= 2) {
      m.mercyActive = true;
    }
    // Give player a moment to catch breath back at nest entrance
    m.state = 'snooze';
    m.timer = 0;
    return m.mercyActive;
  }

  function updateMomma(m, dt, opts) {
    if (!m) return null;
    opts = opts || {};
    if (opts.forceHappy || m.state === 'happy') {
      m.state = 'happy';
      return null;
    }

    // Co-op distraction: if P2 waves outside the nest edge, Momma giggles at them!
    if (m.distractTimer > 0) {
      m.distractTimer = Math.max(0, m.distractTimer - dt);
      if (m.distractedBy) {
        m.coneAngle = Math.atan2(m.distractedBy.y - m.y, m.distractedBy.x - m.x);
      }
    }

    const mercyMult = m.mercyActive ? 1.25 : 1.0;
    const snoozeTarget = m.snoozeDur * mercyMult;
    m.timer += dt;

    let transition = null;
    if (m.state === 'snooze') {
      if (m.timer >= snoozeTarget) {
        m.state = 'wake';
        m.timer = 0;
        transition = 'wake';
      }
    } else if (m.state === 'wake') {
      if (m.timer >= m.wakeDur) {
        m.state = 'look';
        m.timer = 0;
        transition = 'look';
      }
    } else if (m.state === 'look') {
      // Smoothly sweep search cone across the clearing
      const p = m.timer / m.lookDur;
      if (m.distractTimer <= 0) {
        const wave = Math.sin(p * Math.PI * 2 - Math.PI * 0.5);
        m.coneAngle = m.baseAngle + wave * m.sweepHalf;
      }
      if (m.timer >= m.lookDur) {
        m.state = 'snooze';
        m.timer = 0;
        transition = 'snooze';
      }
    }

    m.lastCueState = m.state;
    return transition;
  }

  function isPointInCone(px, py, ox, oy, angle, range, halfWidth) {
    const dx = px - ox;
    const dy = py - oy;
    const dist = Math.hypot(dx, dy);
    if (dist > range || dist < 12) return false;
    const a = Math.atan2(dy, dx);
    return Math.abs(normAngle(a - angle)) <= halfWidth;
  }

  function checkMommaSpotsPlayer(m, player, inCover) {
    if (!m || m.state !== 'look') return false;
    if (player.cloaked) return false;         // Twinkle's Star-Cloak makes her invisible!
    if (inCover) return false;                // Tucked behind rock/bush/lily-pad!
    if (player.hiding && !player.moving) return false; // Freeze disguise fooled Momma!
    if (player.bonkTimer > 0) return false;   // Currently recovering from boop-sneeze
    return isPointInCone(
      player.x, player.y - 12,
      m.x, m.y - 24,
      m.coneAngle, m.coneRange, m.coneHalfWidth
    );
  }

  function drawSearchCone(ctx, ox, oy, angle, range, halfWidth, opts) {
    opts = opts || {};
    const time = opts.time || 0;
    const color = opts.color || '255, 107, 107'; // Coral pastel RGB
    const alpha = opts.alpha != null ? opts.alpha : 0.28;
    const pulse = 1 + Math.sin(time * 8) * 0.03;

    ctx.save();
    ctx.translate(ox, oy);

    // Outer translucent pastel wedge
    const grad = ctx.createRadialGradient(0, 0, 18, 0, 0, range * pulse);
    grad.addColorStop(0, 'rgba(' + color + ', ' + (alpha + 0.16) + ')');
    grad.addColorStop(0.75, 'rgba(' + color + ', ' + alpha + ')');
    grad.addColorStop(1, 'rgba(' + color + ', 0.02)');

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, range * pulse, angle - halfWidth, angle + halfWidth);
    ctx.closePath();
    ctx.fillStyle = grad;
    ctx.fill();

    // Soft dashed border so colorblind kids also read the cone clearly!
    ctx.strokeStyle = 'rgba(' + color + ', 0.68)';
    ctx.lineWidth = 3;
    ctx.setLineDash([10, 8]);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, range * pulse, angle - halfWidth, angle + halfWidth);
    ctx.closePath();
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.restore();
  }

  function drawMommaCone(ctx, m, time) {
    if (!m) return;
    if (m.state === 'look') {
      drawSearchCone(ctx, m.x, m.y - 24, m.coneAngle, m.coneRange, m.coneHalfWidth, {
        time: time,
        color: '255, 107, 107',
        alpha: 0.28
      });
    } else if (m.state === 'wake') {
      // Soft yellow dotted warning halo previewing wake-up
      const p = Math.min(1, m.timer / m.wakeDur);
      ctx.save();
      ctx.translate(m.x, m.y - 16);
      ctx.strokeStyle = 'rgba(255, 201, 60, ' + (0.45 + p * 0.45) + ')';
      ctx.lineWidth = 4;
      ctx.setLineDash([8, 8]);
      ctx.beginPath();
      ctx.arc(0, 0, 72 + p * 28, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }
  }

  // Soft glowing dotted paw-prints illuminating the safest bush path (Adaptive Kid Mercy!)
  function drawMercyTrail(ctx, points, time) {
    if (!points || points.length < 2) return;
    ctx.save();
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i];
      const b = points[i + 1];
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(2, Math.floor(dist / 36));
      for (let s = 0; s < steps; s++) {
        const t = s / steps;
        const px = a.x + (b.x - a.x) * t;
        const py = a.y + (b.y - a.y) * t;
        const phase = Math.sin(time * 5 - (i * 4 + s) * 0.6);
        const alpha = 0.45 + phase * 0.35;
        ctx.fillStyle = 'rgba(253, 224, 71, ' + alpha + ')';
        ctx.strokeStyle = 'rgba(43, 29, 20, ' + (alpha * 0.65) + ')';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px, py, 6 + (phase > 0.3 ? 1.5 : 0), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Tiny toe dots
        const ang = Math.atan2(b.y - a.y, b.x - a.x);
        for (let k = -1; k <= 1; k++) {
          ctx.beginPath();
          ctx.arc(
            px + Math.cos(ang + k * 0.6) * 8,
            py + Math.sin(ang + k * 0.6) * 8,
            2.4, 0, Math.PI * 2
          );
          ctx.fill();
        }
      }
    }
    ctx.restore();
  }

  // Wind-up robotic duck guard for Baron Nabbers' Secret Lair
  function updateDuck(duck, dt) {
    if (!duck) return;
    const target = duck.points[duck.idx];
    const dx = target.x - duck.x;
    const dy = target.y - duck.y;
    const dist = Math.hypot(dx, dy);
    const spd = duck.speed || 95;
    if (dist < 6) {
      duck.idx = (duck.idx + 1) % duck.points.length;
    } else {
      duck.x += (dx / dist) * spd * dt;
      duck.y += (dy / dist) * spd * dt;
      duck.dir = dx >= 0 ? 1 : -1;
    }
    duck.wobble = (duck.wobble || 0) + dt * 11;
  }

  function checkDuckHitsPlayer(duck, player, inCover) {
    if (!duck || player.cloaked || inCover || player.bonkTimer > 0) return false;
    // Standing totally frozen disguises you from silly wind-up ducks too!
    if (player.hiding && !player.moving) return false;
    return Math.hypot(player.x - duck.x, player.y - duck.y) < (duck.hitR || 34);
  }

  function drawDuck(ctx, duck, time) {
    const bob = Math.abs(Math.sin(duck.wobble || time * 9)) * 4;
    ctx.save();
    ctx.translate(duck.x, duck.y - bob);

    // Shadow
    ctx.fillStyle = 'rgba(43,29,20,0.22)';
    ctx.beginPath();
    ctx.ellipse(0, bob + 4, 20, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    // Soft danger ring
    ctx.strokeStyle = 'rgba(255, 201, 60, 0.45)';
    ctx.lineWidth = 2;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.ellipse(0, bob + 2, 32, 18, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.scale(duck.dir < 0 ? -1 : 1, 1);

    // Spinning wind-up brass key on back
    ctx.save();
    ctx.translate(-17, -18);
    ctx.rotate((time * 5) % (Math.PI * 2));
    ctx.strokeStyle = '#2b1d14';
    ctx.fillStyle = '#f4d35e';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(-4, 0, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.ellipse(4, 0, 5, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Yellow metallic duck body
    ctx.fillStyle = '#ffd43b';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(0, -14, 18, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Head
    ctx.beginPath();
    ctx.arc(11, -28, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Goofy orange beak
    ctx.fillStyle = '#ff7849';
    ctx.beginPath();
    ctx.moveTo(20, -29);
    ctx.lineTo(30, -26);
    ctx.lineTo(20, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Tiny wind-up eye + rivet
    ctx.fillStyle = '#2b1d14';
    ctx.beginPath();
    ctx.arc(14, -30, 2.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fff8ea';
    ctx.beginPath();
    ctx.arc(15, -31, 1, 0, Math.PI * 2);
    ctx.fill();

    // Rivet wing line
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(-2, -14, 9, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // Cute bow-tie (Baron style!)
    ctx.fillStyle = '#7e22ce';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(8, -19);
    ctx.lineTo(2, -23);
    ctx.lineTo(2, -15);
    ctx.closePath();
    ctx.moveTo(8, -19);
    ctx.lineTo(14, -23);
    ctx.lineTo(14, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  window.DS_STEALTH = {
    createMommaController: createMommaController,
    resetMommaBonks: resetMommaBonks,
    registerMommaBonk: registerMommaBonk,
    updateMomma: updateMomma,
    isPointInCone: isPointInCone,
    checkMommaSpotsPlayer: checkMommaSpotsPlayer,
    drawSearchCone: drawSearchCone,
    drawMommaCone: drawMommaCone,
    drawMercyTrail: drawMercyTrail,
    updateDuck: updateDuck,
    checkDuckHitsPlayer: checkDuckHitsPlayer,
    drawDuck: drawDuck
  };
})();
