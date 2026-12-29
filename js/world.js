/* ==========================================================================
   Dragon Sneak — js/world.js (window.DS_WORLD)
   Lush painterly Canvas 2D maps for Dragon Meadow Camp + all 5 Biomes
   (earth, water, fire, wind, star) with ALL 25 quests, elemental obstacles,
   friendly dragon-icon signposts, stealth cover, Momma Nest clearings
   (always reachable on foot!), and glowing Biome Exit Arches.
   ========================================================================== */
(function () {
  'use strict';

  const WORLD_W = 1600;
  const WORLD_H = 1040;
  const CAMP_W = 1280;
  const CAMP_H = 880;

  const ELEMENT_META = {
    earth: { color: '#78b65b', accent: '#b67b4b', icon: '🪨', name: 'Pebble' },
    water: { color: '#38bdf8', accent: '#0284c7', icon: '💧', name: 'Splash' },
    fire:  { color: '#ff7849', accent: '#e11d48', icon: '🔥', name: 'Ember' },
    wind:  { color: '#a5b4fc', accent: '#6ee7b7', icon: '🌬️', name: 'Gust' },
    star:  { color: '#9b6bff', accent: '#fde047', icon: '✨', name: 'Twinkle' }
  };

  const OBSTACLE_REQ = {
    boulder: 'earth',
    mound: 'earth',
    wind_tunnel: 'earth',
    deep_water: 'water',
    steam_vent: 'water',
    spout: 'water',
    ice_block: 'fire',
    dark_lantern: 'fire',
    fog_torch: 'fire',
    cloud_gap: 'wind',
    leaf_pile: 'wind',
    pinwheel: 'wind',
    star_curtain: 'star'
  };

  const bgCache = {};

  function seededRand(seed) {
    let s = seed % 2147483647;
    if (s <= 0) s += 2147483646;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }

  function circleOverlap(ax, ay, ar, bx, by, br) {
    const dx = ax - bx;
    const dy = ay - by;
    return dx * dx + dy * dy < (ar + br) * (ar + br);
  }

  function buildCampMap() {
    return {
      id: 'camp',
      name: 'Dragon Meadow Camp',
      shortName: 'Camp',
      w: CAMP_W,
      h: CAMP_H,
      spawn: { x: 640, y: 540 },
      pedestal: { x: 640, y: 440, r: 62 },
      campfire: { x: 640, y: 635, r: 34 },
      signpost: { x: 470, y: 465, r: 28 },
      lairGate: { x: 640, y: 120, r: 68 },
      portals: [
        { biome: 'earth', code: 'b1', x: 245, y: 315, r: 58, label: 'Pebble Canyon', color: '#78b65b', icon: '🪨' },
        { biome: 'water', code: 'b2', x: 430, y: 240, r: 58, label: 'Splashy Lagoon', color: '#38bdf8', icon: '💧' },
        { biome: 'fire',  code: 'b3', x: 850, y: 240, r: 58, label: 'Ember Hollow', color: '#ff7849', icon: '🔥' },
        { biome: 'wind',  code: 'b4', x: 1035, y: 315, r: 58, label: 'Breezy Peaks', color: '#a5b4fc', icon: '🌬️' },
        { biome: 'star',  code: 'b5', x: 640, y: 255, r: 60, label: 'Starlight Isles', color: '#9b6bff', icon: '✨', requiresFour: true }
      ],
      solids: [
        { x: 120, y: 140, r: 54, kind: 'tree' },
        { x: 1160, y: 140, r: 54, kind: 'tree' },
        { x: 110, y: 690, r: 58, kind: 'tree' },
        { x: 1170, y: 690, r: 58, kind: 'tree' },
        { x: 260, y: 740, r: 44, kind: 'tree' },
        { x: 1020, y: 740, r: 44, kind: 'tree' },
        { x: 140, y: 490, r: 36, kind: 'rock' },
        { x: 1140, y: 490, r: 36, kind: 'rock' }
      ],
      covers: [],
      obstacles: [],
      pickups: [],
      decor: [
        { x: 350, y: 540, kind: 'flower', c: '#ffc93c' },
        { x: 920, y: 540, kind: 'flower', c: '#ff6fae' },
        { x: 520, y: 720, kind: 'flower', c: '#a5b4fc' },
        { x: 760, y: 720, kind: 'flower', c: '#ffc93c' },
        { x: 320, y: 410, kind: 'flower', c: '#fff8ea' },
        { x: 960, y: 410, kind: 'flower', c: '#ff8a4c' }
      ],
      exitArch: null,
      nest: null,
      eggPos: null,
      mercyPath: []
    };
  }

  function makeQuestLookup() {
    const map = {};
    const list = (window.DS_DATA && window.DS_DATA.QUESTS) || [];
    for (let i = 0; i < list.length; i++) map[list[i].id] = list[i];
    return map;
  }

  function buildBiomeMap(id, save) {
    if (id === 'camp') return buildCampMap();
    const qs = makeQuestLookup();
    const isDone = (qid) => !!(save && save.quests && save.quests[qid] && save.quests[qid].done);
    const gotOf = (qid) => (save && save.quests && save.quests[qid] ? (save.quests[qid].got || 0) : 0);

    // Helper: create remaining pickups for a quest (skip already collected count)
    function addPickups(arr, qid, coords, reqObstacleId) {
      const q = qs[qid];
      const icon = q ? q.icon : '⭐';
      const got = gotOf(qid);
      const done = isDone(qid);
      for (let i = 0; i < coords.length; i++) {
        const c = coords[i];
        if (done || i < got) continue;
        arr.push({
          id: qid + '_' + i,
          questId: qid,
          x: c.x,
          y: c.y,
          r: 26,
          icon: icon,
          color: q && q.tier === 'synergy' ? '#fde047' : '#fff8ea',
          lockedBy: c.lockedBy || reqObstacleId || null,
          collected: false,
          bobOffset: i * 1.15
        });
      }
    }

    const base = {
      id: id,
      w: WORLD_W,
      h: WORLD_H,
      spawn: { x: 220, y: 800 },
      exitArch: { x: 210, y: 820, r: 62 },
      nestEntrance: { x: 1090, y: 500 },
      nest: { x: 1320, y: 260, baseAngle: Math.PI * 0.72, sweepHalf: 0.78, coneRange: 270, coneHalfWidth: 0.43 },
      eggPos: { x: 1245, y: 315 },
      mercyPath: [
        { x: 1245, y: 315 },
        { x: 1120, y: 400 },
        { x: 960, y: 520 },
        { x: 740, y: 650 },
        { x: 460, y: 740 },
        { x: 210, y: 820 }
      ],
      solids: [],
      covers: [],
      obstacles: [],
      pickups: [],
      zones: [], // walkable/blocking terrain patches (water pools, cloud gaps, wind tunnels)
      decor: []
    };

    // Common cozy stealth cover bushes placed right near Momma's nest and escape lane!
    base.covers = [
      { x: 1120, y: 375, r: 46, kind: id === 'water' ? 'lily' : (id === 'wind' ? 'cloud' : 'bush') },
      { x: 1030, y: 495, r: 48, kind: id === 'earth' ? 'boulder_cover' : (id === 'water' ? 'lily' : 'bush') },
      { x: 1335, y: 455, r: 44, kind: id === 'fire' ? 'lantern_bush' : 'bush' },
      { x: 890,  y: 575, r: 46, kind: id === 'wind' ? 'cloud' : 'bush' },
      { x: 660,  y: 675, r: 46, kind: id === 'water' ? 'lily' : 'bush' },
      { x: 450,  y: 740, r: 44, kind: 'bush' }
    ];

    if (id === 'earth') {
      base.name = 'Pebble Canyon';
      base.shortName = 'Canyon';
      base.palette = { ground: '#d5b278', edge: '#b57b4c', path: '#f5e1bc', bush: '#5da652', rock: '#9b6b46' };
      base.solids = [
        { x: 100, y: 120, r: 58, kind: 'cliff' }, { x: 1500, y: 900, r: 62, kind: 'cliff' },
        { x: 800, y: 110, r: 48, kind: 'cliff' }, { x: 1500, y: 140, r: 50, kind: 'cliff' }
      ];
      // Zones: stream for Splash canyon honey, breezy gap for Gust wind-chime
      base.zones = [
        { id: 'e_stream', kind: 'deep_water', req: 'water', x: 520, y: 215, w: 150, h: 175, label: 'Swim!' },
        { id: 'e_gap',    kind: 'cloud_gap',  req: 'wind',  x: 1120, y: 740, w: 170, h: 115, label: 'Glide!' }
      ];
      // Native & cross obstacles
      base.obstacles = [
        { id: 'b1_m1', kind: 'mound',   req: 'earth', x: 430, y: 540, r: 36, cleared: isDone('b1_q2') },
        { id: 'b1_m2', kind: 'mound',   req: 'earth', x: 590, y: 490, r: 36, cleared: isDone('b1_q2') },
        { id: 'b1_m3', kind: 'mound',   req: 'earth', x: 740, y: 560, r: 36, cleared: isDone('b1_q2') },
        { id: 'b1_b1', kind: 'boulder', req: 'earth', x: 885, y: 295, r: 44, cleared: isDone('b1_q3'), blocksPickup: true }
      ];
      // Q1 On foot: Glow Pebbles (4)
      addPickups(base.pickups, 'b1_q1', [
        { x: 320, y: 720 }, { x: 480, y: 660 }, { x: 650, y: 580 }, { x: 820, y: 460 }
      ]);
      // Q2 Pebble Dig: Crunchy Carrots (3)
      addPickups(base.pickups, 'b1_q2', [
        { x: 430, y: 540, lockedBy: 'b1_m1' },
        { x: 590, y: 490, lockedBy: 'b1_m2' },
        { x: 740, y: 560, lockedBy: 'b1_m3' }
      ]);
      // Q3 Pebble Smash: Lost Spectacles (1)
      addPickups(base.pickups, 'b1_q3', [
        { x: 885, y: 295, lockedBy: 'b1_b1' }
      ]);
      // Q4 Splash Swim: Canyon Honey (3)
      addPickups(base.pickups, 'b1_q4', [
        { x: 595, y: 185 }, { x: 640, y: 255 }, { x: 550, y: 310 }
      ]);
      // Q5 Gust Glide: Amber Wind-Chime (1)
      addPickups(base.pickups, 'b1_q5', [
        { x: 1370, y: 795 }
      ]);
    } else if (id === 'water') {
      base.name = 'Splashy Lagoon';
      base.shortName = 'Lagoon';
      base.palette = { ground: '#eddca8', edge: '#1e96b3', path: '#fff4cf', bush: '#36b59f', rock: '#3b8ea5' };
      base.solids = [
        { x: 120, y: 150, r: 52, kind: 'coral' }, { x: 1480, y: 880, r: 58, kind: 'coral' },
        { x: 90, y: 500, r: 46, kind: 'coral' }
      ];
      base.zones = [
        { id: 'w_cove', kind: 'deep_water', req: 'water', x: 350, y: 150, w: 320, h: 215, label: 'Swim!' }
      ];
      base.obstacles = [
        { id: 'b2_sp1', kind: 'spout',     req: 'water', x: 760, y: 520, r: 38, cleared: isDone('b2_q3') },
        { id: 'b2_sp2', kind: 'spout',     req: 'water', x: 890, y: 455, r: 38, cleared: isDone('b2_q3') },
        { id: 'b2_sp3', kind: 'spout',     req: 'water', x: 980, y: 635, r: 38, cleared: isDone('b2_q3') },
        { id: 'b2_b1',  kind: 'boulder',   req: 'earth', x: 550, y: 560, r: 44, cleared: isDone('b2_q4') },
        { id: 'b2_ft1', kind: 'fog_torch', req: 'fire',  x: 1180, y: 760, r: 38, cleared: isDone('b2_q5') },
        { id: 'b2_ft2', kind: 'fog_torch', req: 'fire',  x: 1340, y: 700, r: 38, cleared: isDone('b2_q5') }
      ];
      addPickups(base.pickups, 'b2_q1', [
        { x: 300, y: 690 }, { x: 430, y: 635 }, { x: 640, y: 740 }, { x: 780, y: 760 }
      ]);
      addPickups(base.pickups, 'b2_q2', [
        { x: 425, y: 220 }, { x: 515, y: 265 }, { x: 605, y: 205 }
      ]);
      addPickups(base.pickups, 'b2_q3', [
        { x: 760, y: 520, lockedBy: 'b2_sp1' },
        { x: 890, y: 455, lockedBy: 'b2_sp2' },
        { x: 980, y: 635, lockedBy: 'b2_sp3' }
      ]);
      addPickups(base.pickups, 'b2_q4', [
        { x: 550, y: 560, lockedBy: 'b2_b1' }
      ]);
      addPickups(base.pickups, 'b2_q5', [
        { x: 1180, y: 760, lockedBy: 'b2_ft1' },
        { x: 1340, y: 700, lockedBy: 'b2_ft2' }
      ]);
    } else if (id === 'fire') {
      base.name = 'Ember Hollow';
      base.shortName = 'Hollow';
      base.palette = { ground: '#b56c57', edge: '#6d3948', path: '#f4cba6', bush: '#e07a5f', rock: '#5c3c48' };
      base.solids = [
        { x: 110, y: 120, r: 54, kind: 'basalt' }, { x: 1500, y: 890, r: 56, kind: 'basalt' }
      ];
      base.zones = [];
      base.obstacles = [
        { id: 'b3_ice1', kind: 'ice_block',    req: 'fire',  x: 410, y: 310, r: 40, cleared: isDone('b3_q2') },
        { id: 'b3_ice2', kind: 'ice_block',    req: 'fire',  x: 560, y: 255, r: 40, cleared: isDone('b3_q2') },
        { id: 'b3_ice3', kind: 'ice_block',    req: 'fire',  x: 710, y: 300, r: 40, cleared: isDone('b3_q2') },
        { id: 'b3_ln1',  kind: 'dark_lantern', req: 'fire',  x: 520, y: 575, r: 36, cleared: isDone('b3_q3') },
        { id: 'b3_ln2',  kind: 'dark_lantern', req: 'fire',  x: 685, y: 520, r: 36, cleared: isDone('b3_q3') },
        { id: 'b3_ln3',  kind: 'dark_lantern', req: 'fire',  x: 840, y: 585, r: 36, cleared: isDone('b3_q3') },
        { id: 'b3_st1',  kind: 'steam_vent',   req: 'water', x: 1080, y: 760, r: 38, cleared: isDone('b3_q4') },
        { id: 'b3_st2',  kind: 'steam_vent',   req: 'water', x: 1220, y: 710, r: 38, cleared: isDone('b3_q4') },
        { id: 'b3_st3',  kind: 'steam_vent',   req: 'water', x: 1365, y: 765, r: 38, cleared: isDone('b3_q4') },
        { id: 'b3_b1',   kind: 'boulder',      req: 'earth', x: 925, y: 255, r: 44, cleared: isDone('b3_q5') }
      ];
      addPickups(base.pickups, 'b3_q1', [
        { x: 315, y: 705 }, { x: 465, y: 690 }, { x: 640, y: 790 }, { x: 860, y: 775 }
      ]);
      addPickups(base.pickups, 'b3_q2', [
        { x: 410, y: 310, lockedBy: 'b3_ice1' },
        { x: 560, y: 255, lockedBy: 'b3_ice2' },
        { x: 710, y: 300, lockedBy: 'b3_ice3' }
      ]);
      addPickups(base.pickups, 'b3_q3', [
        { x: 520, y: 575, lockedBy: 'b3_ln1' },
        { x: 685, y: 520, lockedBy: 'b3_ln2' },
        { x: 840, y: 585, lockedBy: 'b3_ln3' }
      ]);
      addPickups(base.pickups, 'b3_q4', [
        { x: 1080, y: 760, lockedBy: 'b3_st1' },
        { x: 1220, y: 710, lockedBy: 'b3_st2' },
        { x: 1365, y: 765, lockedBy: 'b3_st3' }
      ]);
      addPickups(base.pickups, 'b3_q5', [
        { x: 925, y: 255, lockedBy: 'b3_b1' }
      ]);
    } else if (id === 'wind') {
      base.name = 'Breezy Peaks';
      base.shortName = 'Peaks';
      base.palette = { ground: '#dce9ff', edge: '#7ab3e8', path: '#ffffff', bush: '#7ce3be', rock: '#94a3f5' };
      base.solids = [
        { x: 120, y: 120, r: 52, kind: 'cloud_pillar' }, { x: 1490, y: 890, r: 54, kind: 'cloud_pillar' }
      ];
      base.zones = [
        { id: 'wi_gap1', kind: 'cloud_gap',   req: 'wind',  x: 420, y: 215, w: 140, h: 170, label: 'Glide!' },
        { id: 'wi_tun',  kind: 'wind_tunnel', req: 'earth', x: 1060, y: 690, w: 220, h: 125, label: 'Anchor!' }
      ];
      base.obstacles = [
        { id: 'b4_lf1', kind: 'leaf_pile', req: 'wind', x: 520, y: 550, r: 38, cleared: isDone('b4_q3') },
        { id: 'b4_lf2', kind: 'leaf_pile', req: 'wind', x: 685, y: 500, r: 38, cleared: isDone('b4_q3') },
        { id: 'b4_lf3', kind: 'leaf_pile', req: 'wind', x: 830, y: 590, r: 38, cleared: isDone('b4_q3') },
        { id: 'b4_ic1', kind: 'ice_block', req: 'fire', x: 925, y: 260, r: 42, cleared: isDone('b4_q4') }
      ];
      addPickups(base.pickups, 'b4_q1', [
        { x: 300, y: 710 }, { x: 460, y: 775 }, { x: 650, y: 790 }, { x: 840, y: 760 }
      ]);
      addPickups(base.pickups, 'b4_q2', [
        { x: 615, y: 235 }, { x: 695, y: 185 }, { x: 755, y: 280 }
      ]);
      addPickups(base.pickups, 'b4_q3', [
        { x: 520, y: 550, lockedBy: 'b4_lf1' },
        { x: 685, y: 500, lockedBy: 'b4_lf2' },
        { x: 830, y: 590, lockedBy: 'b4_lf3' }
      ]);
      addPickups(base.pickups, 'b4_q4', [
        { x: 925, y: 260, lockedBy: 'b4_ic1' }
      ]);
      addPickups(base.pickups, 'b4_q5', [
        { x: 1380, y: 750 }
      ]);
    } else if (id === 'star') {
      base.name = 'Starlight Sky-Isles';
      base.shortName = 'Sky-Isles';
      base.palette = { ground: '#4e468f', edge: '#232d52', path: '#dfd3ff', bush: '#7c67cc', rock: '#6953b8' };
      base.solids = [
        { x: 120, y: 120, r: 52, kind: 'star_pillar' }, { x: 1490, y: 890, r: 54, kind: 'star_pillar' }
      ];
      base.zones = [];
      // Starlight Curtain Watcher guarding Baron's Dropped Map (Q25)
      base.starWatcher = {
        x: 1320,
        y: 770,
        angle: Math.PI,
        range: 195,
        halfWidth: 0.42
      };
      base.obstacles = [
        // Q22 Earth-Fire Sunstone (2-step synergy: earth smash -> fire light!)
        { id: 'b5_sun', kind: 'sunstone',   req: 'earth', step2Req: 'fire', step: 0, x: 515, y: 295, r: 46, cleared: isDone('b5_q2') },
        // Q23 Water-Wind Cloud Vial (2-step synergy: water spritz -> wind blow!)
        { id: 'b5_vil', kind: 'cloud_vial', req: 'water', step2Req: 'wind', step: 0, x: 860, y: 270, r: 46, cleared: isDone('b5_q3') },
        // Q24 Four-Element Key Shards (one per elemental dragon in Star Courtyard!)
        { id: 'b5_k1', kind: 'boulder',   req: 'earth', x: 560, y: 555, r: 38, cleared: isDone('b5_q4') || gotOf('b5_q4') > 0 },
        { id: 'b5_k2', kind: 'spout',     req: 'water', x: 700, y: 505, r: 38, cleared: isDone('b5_q4') || gotOf('b5_q4') > 1 },
        { id: 'b5_k3', kind: 'ice_block', req: 'fire',  x: 840, y: 555, r: 38, cleared: isDone('b5_q4') || gotOf('b5_q4') > 2 },
        { id: 'b5_k4', kind: 'leaf_pile', req: 'wind',  x: 700, y: 635, r: 38, cleared: isDone('b5_q4') || gotOf('b5_q4') > 3 }
      ];
      // Q21 Falling Star-Drops (5) across Rainbow Bridge
      addPickups(base.pickups, 'b5_q1', [
        { x: 265, y: 690 }, { x: 350, y: 580 }, { x: 435, y: 470 }, { x: 345, y: 360 }, { x: 275, y: 250 }
      ]);
      // Q22 Sunstone
      addPickups(base.pickups, 'b5_q2', [{ x: 515, y: 295, lockedBy: 'b5_sun' }]);
      // Q23 Cloud Vial
      addPickups(base.pickups, 'b5_q3', [{ x: 860, y: 270, lockedBy: 'b5_vil' }]);
      // Q24 Key Shards (4)
      addPickups(base.pickups, 'b5_q4', [
        { x: 560, y: 555, lockedBy: 'b5_k1' },
        { x: 700, y: 505, lockedBy: 'b5_k2' },
        { x: 840, y: 555, lockedBy: 'b5_k3' },
        { x: 700, y: 635, lockedBy: 'b5_k4' }
      ]);
      // Q25 Baron's Dropped Map behind Star Curtain Watcher
      addPickups(base.pickups, 'b5_q5', [{ x: 1185, y: 780 }]);
    }

    // Populate charming deterministic flowers/pebbles/stars
    const rng = seededRand(id.charCodeAt(0) * 997 + id.charCodeAt(1) * 131);
    for (let i = 0; i < 36; i++) {
      base.decor.push({
        x: 90 + rng() * (WORLD_W - 180),
        y: 90 + rng() * (WORLD_H - 180),
        kind: id === 'star' ? 'star_dot' : (id === 'water' ? 'shell_dot' : (id === 'wind' ? 'petal' : 'flower')),
        c: ['#ffc93c', '#fff8ea', '#ff6fae', '#a5b4fc', '#6ee7b7'][Math.floor(rng() * 5)],
        s: 0.7 + rng() * 0.8
      });
    }

    return base;
  }

  // Pre-render rich painterly terrain onto an offscreen canvas (cached for 60 FPS!)
  function getBgCanvas(map) {
    if (bgCache[map.id]) return bgCache[map.id];
    const c = document.createElement('canvas');
    c.width = map.w;
    c.height = map.h;
    const ctx = c.getContext('2d');
    const rng = seededRand(map.id.length * 733 + map.id.charCodeAt(0) * 53);

    if (map.id === 'camp') {
      // Sunlit meadow base
      const g = ctx.createRadialGradient(map.w * 0.5, map.h * 0.48, 80, map.w * 0.5, map.h * 0.5, map.w * 0.62);
      g.addColorStop(0, '#9bd46b');
      g.addColorStop(0.65, '#72b859');
      g.addColorStop(1, '#529648');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, map.w, map.h);

      // Soft painterly grass patches
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(179, 232, 120, 0.28)' : 'rgba(65, 132, 62, 0.16)';
        ctx.beginPath();
        ctx.ellipse(rng() * map.w, rng() * map.h, 35 + rng() * 70, 22 + rng() * 44, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // Cobblestone plaza connecting portals, hatch pedestal & campfire
      ctx.strokeStyle = '#ecd5a4';
      ctx.lineWidth = 76;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(640, 120); ctx.lineTo(640, 660);
      ctx.moveTo(245, 315); ctx.quadraticCurveTo(440, 440, 640, 440);
      ctx.moveTo(430, 240); ctx.lineTo(640, 440);
      ctx.moveTo(850, 240); ctx.lineTo(640, 440);
      ctx.moveTo(1035, 315); ctx.quadraticCurveTo(840, 440, 640, 440);
      ctx.stroke();

      ctx.strokeStyle = '#f8ecd0';
      ctx.lineWidth = 54;
      ctx.stroke();

      // Central circular cobblestone heart
      ctx.fillStyle = '#f6e8c7';
      ctx.strokeStyle = '#d4b47e';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(640, 440, 118, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Cute picket fence border along bottom corners
      ctx.fillStyle = '#b9773f';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.5;
      for (let x = 60; x < map.w - 40; x += 48) {
        if (x > 260 && x < 1020) continue;
        ctx.fillRect(x, 30, 14, 38);
        ctx.strokeRect(x, 30, 14, 38);
      }
    } else {
      const p = map.palette;
      const g = ctx.createLinearGradient(0, 0, map.w, map.h);
      g.addColorStop(0, p.ground);
      g.addColorStop(1, p.edge);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, map.w, map.h);

      // Painterly ground texture blobs
      for (let i = 0; i < 90; i++) {
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(0,0,0,0.08)';
        ctx.beginPath();
        ctx.ellipse(rng() * map.w, rng() * map.h, 40 + rng() * 90, 26 + rng() * 55, rng() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }

      // Main curving footpath ALWAYS linking Exit Arch -> Center -> Momma Nest Clearing!
      ctx.strokeStyle = p.path;
      ctx.globalAlpha = 0.65;
      ctx.lineWidth = 104;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(210, 820);
      ctx.bezierCurveTo(480, 740, 760, 640, 1090, 490);
      ctx.quadraticCurveTo(1220, 410, 1265, 305);
      ctx.stroke();

      // Secondary cozy loop through top-left quest area
      ctx.lineWidth = 72;
      ctx.beginPath();
      ctx.moveTo(260, 780);
      ctx.quadraticCurveTo(320, 460, 560, 285);
      ctx.quadraticCurveTo(860, 220, 1140, 315);
      ctx.stroke();

      ctx.globalAlpha = 1;

      // Biome 5 special Rainbow Bridge!
      if (map.id === 'star') {
        const rb = ['#ff7849', '#ffc93c', '#78b65b', '#38bdf8', '#9b6bff'];
        for (let r = 0; r < rb.length; r++) {
          ctx.strokeStyle = rb[r];
          ctx.lineWidth = 14;
          ctx.beginPath();
          ctx.moveTo(210 + r * 6, 760);
          ctx.quadraticCurveTo(480, 480, 255 + r * 6, 200);
          ctx.stroke();
        }
        // Twinkling painted star dust
        for (let s = 0; s < 120; s++) {
          ctx.fillStyle = s % 3 === 0 ? '#fde047' : '#fff8ea';
          ctx.globalAlpha = 0.35 + rng() * 0.55;
          ctx.beginPath();
          ctx.arc(rng() * map.w, rng() * map.h, 1.5 + rng() * 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      // Soft round Momma Nest Clearing aura
      ctx.fillStyle = map.id === 'star' ? 'rgba(155, 107, 255, 0.25)' : 'rgba(255, 248, 234, 0.32)';
      ctx.beginPath();
      ctx.ellipse(map.nest.x - 30, map.nest.y + 45, 230, 165, 0, 0, Math.PI * 2);
      ctx.fill();

      // Friendly border trim
      ctx.strokeStyle = 'rgba(43, 29, 20, 0.22)';
      ctx.lineWidth = 24;
      ctx.strokeRect(12, 12, map.w - 24, map.h - 24);
    }

    bgCache[map.id] = c;
    return c;
  }

  function isInZone(zone, x, y, pad) {
    pad = pad || 0;
    return x >= zone.x - pad && x <= zone.x + zone.w + pad && y >= zone.y - pad && y <= zone.y + zone.h + pad;
  }

  function isInCover(map, x, y) {
    if (!map || !map.covers) return false;
    for (let i = 0; i < map.covers.length; i++) {
      const c = map.covers[i];
      if (circleOverlap(x, y, 16, c.x, c.y, c.r * 0.92)) return true;
    }
    return false;
  }

  function resolveMove(map, x, y, r, activeDragon, isAbilityActive) {
    let nx = Math.max(46, Math.min(map.w - 46, x));
    let ny = Math.max(76, Math.min(map.h - 46, y));

    // Solid scenery
    for (let i = 0; i < (map.solids || []).length; i++) {
      const s = map.solids[i];
      const dx = nx - s.x;
      const dy = ny - s.y;
      const minD = r + s.r * 0.72;
      const d = Math.hypot(dx, dy);
      if (d < minD && d > 0.001) {
        nx = s.x + (dx / d) * minD;
        ny = s.y + (dy / d) * minD;
      }
    }

    // Active elemental zones: deep_water (Splash swims!), cloud_gap (Gust glides!), wind_tunnel (Pebble anchors!)
    let gliding = false;
    let swimming = false;
    let zoneBlocked = null;

    for (let i = 0; i < (map.zones || []).length; i++) {
      const z = map.zones[i];
      if (isInZone(z, nx, ny, 0)) {
        if (activeDragon === z.req) {
          if (z.kind === 'deep_water') swimming = true;
          if (z.kind === 'cloud_gap') gliding = true;
          // wind_tunnel lets Pebble anchor-walk straight through!
        } else {
          zoneBlocked = z;
          // Gently push back outside the zone edge
          const dLeft = Math.abs(nx - z.x);
          const dRight = Math.abs(nx - (z.x + z.w));
          const dTop = Math.abs(ny - z.y);
          const dBot = Math.abs(ny - (z.y + z.h));
          const m = Math.min(dLeft, dRight, dTop, dBot);
          if (m === dLeft) nx = z.x - 4;
          else if (m === dRight) nx = z.x + z.w + 4;
          else if (m === dTop) ny = z.y - 4;
          else ny = z.y + z.h + 4;
        }
      }
    }

    return { x: nx, y: ny, gliding: gliding, swimming: swimming, zoneBlocked: zoneBlocked };
  }

  function triggerAbility(map, x, y, dragonId) {
    const results = { cleared: [], hinted: null, synergyStep: false };
    if (!map || !map.obstacles) return results;
    const REACH = 112;

    for (let i = 0; i < map.obstacles.length; i++) {
      const o = map.obstacles[i];
      if (o.cleared) continue;
      if (Math.hypot(x - o.x, y - o.y) > REACH + o.r * 0.4) continue;

      // Two-step synergy obstacles (Biome 5 Sunstone & Cloud Vial!)
      if (o.step2Req) {
        if (o.step === 0 && dragonId === o.req) {
          o.step = 1;
          results.synergyStep = true;
          results.cleared.push(o);
          continue;
        }
        if (o.step === 1 && dragonId === o.step2Req) {
          o.cleared = true;
          o.step = 2;
          results.cleared.push(o);
          continue;
        }
        results.hinted = o.step === 0 ? o.req : o.step2Req;
        continue;
      }

      if (dragonId === o.req) {
        o.cleared = true;
        results.cleared.push(o);
      } else {
        results.hinted = o.req;
      }
    }
    return results;
  }

  function isPickupUnlocked(map, p) {
    if (!p.lockedBy) return true;
    const obs = (map.obstacles || []).find((o) => o.id === p.lockedBy);
    return !obs || obs.cleared;
  }

  function checkPickups(map, x, y, r) {
    const got = [];
    for (let i = 0; i < (map.pickups || []).length; i++) {
      const p = map.pickups[i];
      if (p.collected) continue;
      if (!isPickupUnlocked(map, p)) continue;
      if (circleOverlap(x, y, r + 10, p.x, p.y, p.r)) {
        p.collected = true;
        got.push(p);
      }
    }
    return got;
  }

  // Drawing helpers
  function drawSignpostBadge(ctx, x, y, reqEl, label, time) {
    const meta = ELEMENT_META[reqEl] || ELEMENT_META.earth;
    const text = label || meta.name;
    const bob = Math.sin(time * 4 + x * 0.02) * 3;
    ctx.save();
    ctx.translate(x, y - 48 + bob);
    ctx.font = '700 11px Fredoka, sans-serif';
    const textW = ctx.measureText(text).width;
    const pillW = Math.max(76, Math.ceil(textW + 38));
    const leftX = -pillW / 2;

    ctx.fillStyle = '#fff8ea';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.4;
    window.DS_DRAGONS.roundRect(ctx, leftX, -16, pillW, 26, 13);
    ctx.fill();
    ctx.stroke();

    const icoX = leftX + 14;
    ctx.fillStyle = meta.color;
    ctx.beginPath();
    ctx.arc(icoX, -3, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.font = '12px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(meta.icon, icoX, -2);

    ctx.fillStyle = '#2b1d14';
    ctx.font = '700 11px Fredoka, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, leftX + 27, -2.5);
    ctx.restore();
  }

  function drawPortal(ctx, p, unlocked, time, labelOverride) {
    const pulse = 1 + Math.sin(time * 3.5 + p.x) * 0.05;
    ctx.save();
    ctx.translate(p.x, p.y);

    // Pedestal ring shadow
    window.DS_DRAGONS.drawShadow(ctx, 0, 12, 56, 22, 0.25);

    // Outer stone arch
    ctx.fillStyle = unlocked ? '#fff8ea' : '#cbd5e1';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(0, 0, 50, Math.PI, 0);
    ctx.lineTo(50, 18);
    ctx.lineTo(32, 18);
    ctx.lineTo(32, 0);
    ctx.arc(0, 0, 32, 0, Math.PI, true);
    ctx.lineTo(-32, 18);
    ctx.lineTo(-50, 18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Swirl inside portal
    const grad = ctx.createRadialGradient(0, -4, 4, 0, -4, 34 * pulse);
    if (unlocked) {
      grad.addColorStop(0, '#fff8ea');
      grad.addColorStop(0.55, p.color);
      grad.addColorStop(1, '#2b1d14');
    } else {
      grad.addColorStop(0, '#64748b');
      grad.addColorStop(1, '#334155');
    }
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, 31, Math.PI, 0);
    ctx.lineTo(31, 16);
    ctx.lineTo(-31, 16);
    ctx.closePath();
    ctx.fill();

    // Icon center
    ctx.font = '26px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(unlocked ? p.icon : '🔒', 0, -4);

    // Label pill
    ctx.fillStyle = unlocked ? '#fff8ea' : '#e2e8f0';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.4;
    const lbl = labelOverride || p.label;
    ctx.font = '700 13px Fredoka, sans-serif';
    const tw = Math.max(78, ctx.measureText(lbl).width + 20);
    window.DS_DRAGONS.roundRect(ctx, -tw / 2, 22, tw, 24, 12);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#2b1d14';
    ctx.fillText(lbl, 0, 34.5);

    ctx.restore();
  }

  function drawWorld(ctx, map, opts) {
    opts = opts || {};
    const time = opts.time || 0;
    const save = opts.save;
    const night = !!opts.night;
    const carryingEgg = !!opts.carryingEgg;

    // 1. Cached painterly terrain background
    ctx.drawImage(getBgCanvas(map), 0, 0);

    // 2. Ambient ground decor
    for (let i = 0; i < (map.decor || []).length; i++) {
      const d = map.decor[i];
      ctx.save();
      ctx.translate(d.x, d.y);
      ctx.fillStyle = d.c;
      if (d.kind === 'star_dot') {
        ctx.globalAlpha = 0.65 + Math.sin(time * 4 + i) * 0.3;
        window.DS_DRAGONS.drawMiniStar(ctx, 0, 0, 6 * (d.s || 1));
      } else {
        ctx.beginPath();
        ctx.arc(0, 0, 6 * (d.s || 1), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fff8ea';
        ctx.beginPath();
        ctx.arc(0, 0, 2.5 * (d.s || 1), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // 3. Special Elemental Zones (water pools, cloud gaps, wind tunnels)
    for (let i = 0; i < (map.zones || []).length; i++) {
      const z = map.zones[i];
      ctx.save();
      window.DS_DRAGONS.roundRect(ctx, z.x, z.y, z.w, z.h, 28);
      if (z.kind === 'deep_water') {
        ctx.fillStyle = '#1490c7';
        ctx.fill();
        ctx.strokeStyle = '#7dd3fc';
        ctx.lineWidth = 6;
        ctx.stroke();
        // Animated water shimmer lines
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 3;
        for (let r = 0; r < 3; r++) {
          const wy = z.y + 34 + r * (z.h - 68) / 2;
          const wx = z.x + 28 + Math.sin(time * 2.5 + r) * 14;
          ctx.beginPath();
          ctx.moveTo(wx, wy);
          ctx.lineTo(wx + 48, wy);
          ctx.stroke();
        }
      } else if (z.kind === 'cloud_gap') {
        ctx.fillStyle = 'rgba(186, 210, 255, 0.55)';
        ctx.fill();
        ctx.strokeStyle = '#fff8ea';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 8]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (z.kind === 'wind_tunnel') {
        ctx.fillStyle = 'rgba(165, 180, 252, 0.35)';
        ctx.fill();
        ctx.strokeStyle = '#6ee7b7';
        ctx.lineWidth = 4;
        ctx.stroke();
        ctx.strokeStyle = '#fff8ea';
        ctx.lineWidth = 3;
        for (let s = 0; s < 4; s++) {
          const p = ((time * 1.6 + s * 0.25) % 1);
          const lx = z.x + z.w - p * z.w;
          const ly = z.y + 24 + s * 26;
          ctx.beginPath();
          ctx.moveTo(lx, ly);
          ctx.lineTo(lx - 26, ly);
          ctx.stroke();
        }
      }
      ctx.restore();
      drawSignpostBadge(ctx, z.x + z.w / 2, z.y + 26, z.req, z.label, time);
    }

    // 4. Camp Landmarks (Portals, Hatch Pedestal, Lair Gate, Campfire)
    if (map.id === 'camp') {
      const hasFour = window.DS_SAVE ? (['earth', 'water', 'fire', 'wind'].every((e) => (save.dragons || []).includes(e)) || (save.settings && save.settings.unlockAll)) : false;
      const hasFive = window.DS_SAVE ? window.DS_SAVE.isUnlocked(save, 'lair') : false;

      // Starlight Lair Gate (top center)
      drawPortal(ctx, { x: map.lairGate.x, y: map.lairGate.y, color: '#5b235d', icon: hasFive ? '🎪' : '👑' }, hasFive, time, hasFive ? 'Secret Lair!' : 'Lair (5 Dragons)');

      // 5 Biome Portals
      for (let i = 0; i < map.portals.length; i++) {
        const pt = map.portals[i];
        const unlocked = pt.requiresFour ? hasFour : true;
        drawPortal(ctx, pt, unlocked, time, pt.requiresFour && !hasFour ? '4 Dragons Needed' : pt.label);
      }

      // Hatch Pedestal — cozy woven stone & twig dragon nest!
      const ped = map.pedestal;
      const glow = carryingEgg ? (0.55 + Math.sin(time * 8) * 0.35) : 0.22;
      ctx.save();
      ctx.translate(ped.x, ped.y);
      ctx.fillStyle = 'rgba(255, 201, 60, ' + glow + ')';
      ctx.beginPath();
      ctx.ellipse(0, 0, ped.r + 18, (ped.r + 18) * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();

      // Stone base rim
      ctx.fillStyle = '#c8b8a4';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 2, ped.r, ped.r * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Woven twig nest ring
      ctx.fillStyle = '#a67446';
      ctx.beginPath();
      ctx.ellipse(0, -2, ped.r * 0.84, ped.r * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#d49d5d';
      ctx.lineWidth = 3;
      ctx.beginPath();
      for (let t = 0; t < 10; t++) {
        const a = (t / 10) * Math.PI * 2;
        ctx.moveTo(Math.cos(a) * ped.r * 0.58, -2 + Math.sin(a) * ped.r * 0.32);
        ctx.lineTo(Math.cos(a + 0.35) * ped.r * 0.84, -2 + Math.sin(a + 0.35) * ped.r * 0.48);
      }
      ctx.stroke();

      // Warm golden straw hollow inside nest
      ctx.fillStyle = '#f5d27a';
      ctx.strokeStyle = '#8a5228';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.ellipse(0, -5, ped.r * 0.56, ped.r * 0.30, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Clean cream label pill positioned above/below nest clear of Camp spawn spot
      const nestLabel = carryingEgg ? 'HATCH HERE!' : 'Hatch Nest';
      ctx.font = '700 12px Fredoka, sans-serif';
      const nw = Math.max(84, Math.ceil(ctx.measureText(nestLabel).width + 20));
      window.DS_DRAGONS.roundRect(ctx, -nw / 2, -ped.r * 0.58 - 28, nw, 22, 11);
      ctx.fillStyle = carryingEgg ? '#ffc93c' : '#fff8ea';
      ctx.fill();
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.fillStyle = '#2b1d14';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(nestLabel, 0, -ped.r * 0.58 - 17);
      ctx.restore();

      // Cozy Campfire
      drawCampfire(ctx, map.campfire.x, map.campfire.y, time, night);

      // Quest Signpost
      ctx.save();
      ctx.translate(map.signpost.x, map.signpost.y);
      window.DS_DRAGONS.drawShadow(ctx, 0, 8, 22, 8, 0.22);
      ctx.fillStyle = '#b9773f';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.5;
      ctx.fillRect(-5, -26, 10, 34);
      ctx.strokeRect(-5, -26, 10, 34);
      window.DS_DRAGONS.roundRect(ctx, -28, -46, 56, 26, 7);
      ctx.fillStyle = '#fde68a';
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#2b1d14';
      ctx.font = '700 11px Fredoka, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('Quests', 0, -29);
      ctx.restore();
    }

    // 5. Biome Exit Arch
    if (map.exitArch) {
      drawExitArch(ctx, map.exitArch.x, map.exitArch.y, time, carryingEgg);
    }

    // 6. Solid scenery (trees, cliffs, coral, basalt, pillars)
    for (let i = 0; i < (map.solids || []).length; i++) {
      drawSolid(ctx, map.solids[i], time);
    }

    // 7. Stealth Cover Bushes / Lily Pads / Clouds
    for (let i = 0; i < (map.covers || []).length; i++) {
      drawCoverSpot(ctx, map.covers[i], map.id, time);
    }

    // 8. Obstacles with friendly dragon-icon signposts
    for (let i = 0; i < (map.obstacles || []).length; i++) {
      const o = map.obstacles[i];
      if (o.cleared) continue;
      drawObstacle(ctx, o, time);
      const reqNow = (o.step2Req && o.step === 1) ? o.step2Req : o.req;
      const lbl = o.step2Req ? (o.step === 0 ? '1st: ' + ELEMENT_META[reqNow].name : '2nd: ' + ELEMENT_META[reqNow].name) : ELEMENT_META[reqNow].name;
      drawSignpostBadge(ctx, o.x, o.y - 2, reqNow, lbl, time);
    }

    // 9. Quest Pickups
    for (let i = 0; i < (map.pickups || []).length; i++) {
      const p = map.pickups[i];
      if (p.collected) continue;
      const unlocked = isPickupUnlocked(map, p);
      if (!unlocked) continue;
      const bob = Math.sin(time * 4.5 + p.bobOffset) * 5;
      ctx.save();
      ctx.translate(p.x, p.y + bob);
      const gr = ctx.createRadialGradient(0, -10, 3, 0, -10, 28);
      gr.addColorStop(0, 'rgba(255, 240, 140, 0.85)');
      gr.addColorStop(1, 'rgba(255, 240, 140, 0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(0, -10, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = p.color;
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, -10, 19, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.font = '20px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(p.icon, 0, -9);
      ctx.restore();
    }

    // 10. Biome 5 Star Curtain Watcher beam
    if (map.starWatcher) {
      const sw = map.starWatcher;
      const sweep = sw.angle + Math.sin(time * 1.1) * 0.52;
      sw.currentAngle = sweep;
      window.DS_STEALTH.drawSearchCone(ctx, sw.x, sw.y - 16, sweep, sw.range, sw.halfWidth, {
        time: time,
        color: '155, 107, 255',
        alpha: 0.30
      });
      ctx.save();
      ctx.translate(sw.x, sw.y);
      ctx.fillStyle = '#9b6bff';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, -24, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fde047';
      window.DS_DRAGONS.drawMiniStar(ctx, 0, -24, 12);
      ctx.restore();
    }
  }

  function drawCampfire(ctx, x, y, time, night) {
    ctx.save();
    ctx.translate(x, y);
    // Warm glow pool
    const gr = ctx.createRadialGradient(0, -6, 6, 0, -6, night ? 150 : 78);
    gr.addColorStop(0, night ? 'rgba(255, 180, 60, 0.55)' : 'rgba(255, 180, 60, 0.25)');
    gr.addColorStop(1, 'rgba(255, 120, 40, 0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(0, -6, night ? 150 : 78, 0, Math.PI * 2);
    ctx.fill();

    // Logs
    ctx.fillStyle = '#8a5228';
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 2.4;
    ctx.save(); ctx.rotate(0.4); ctx.fillRect(-20, -4, 40, 10); ctx.strokeRect(-20, -4, 40, 10); ctx.restore();
    ctx.save(); ctx.rotate(-0.4); ctx.fillRect(-20, -4, 40, 10); ctx.strokeRect(-20, -4, 40, 10); ctx.restore();

    // Cozy dancing flame
    const f = 1 + Math.sin(time * 11) * 0.12;
    ctx.fillStyle = '#ff7849';
    ctx.beginPath();
    ctx.moveTo(-14, 0);
    ctx.quadraticCurveTo(-16, -24 * f, 0, -34 * f);
    ctx.quadraticCurveTo(16, -24 * f, 14, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#ffc93c';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.quadraticCurveTo(-8, -14 * f, 0, -22 * f);
    ctx.quadraticCurveTo(8, -14 * f, 7, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawExitArch(ctx, x, y, time, carryingEgg) {
    const pulse = 1 + Math.sin(time * (carryingEgg ? 8 : 3)) * 0.06;
    ctx.save();
    ctx.translate(x, y);
    if (carryingEgg) {
      ctx.fillStyle = 'rgba(253, 224, 71, 0.35)';
      ctx.beginPath();
      ctx.arc(0, -10, 74 * pulse, 0, Math.PI * 2);
      ctx.fill();
    }
    drawPortal(ctx, { x: 0, y: 0, color: '#36c48c', icon: '🏡' }, true, time, carryingEgg ? 'ZIP TO CAMP!' : 'Camp Exit');
    ctx.restore();
  }

  function drawSolid(ctx, s, time) {
    ctx.save();
    ctx.translate(s.x, s.y);
    window.DS_DRAGONS.drawShadow(ctx, 0, 10, s.r * 0.9, s.r * 0.36, 0.2);
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 3;

    if (s.kind === 'tree') {
      ctx.fillStyle = '#8a5228';
      ctx.fillRect(-10, -22, 20, 34);
      ctx.strokeRect(-10, -22, 20, 34);
      ctx.fillStyle = '#4ea14b';
      ctx.beginPath(); ctx.arc(0, -40, s.r * 0.72, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#78c962';
      ctx.beginPath(); ctx.arc(-10, -48, s.r * 0.48, 0, Math.PI * 2); ctx.fill();
    } else if (s.kind === 'coral') {
      ctx.fillStyle = '#ff6fae';
      ctx.beginPath(); ctx.arc(0, -16, s.r * 0.65, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (s.kind === 'cloud_pillar' || s.kind === 'star_pillar') {
      ctx.fillStyle = s.kind === 'star_pillar' ? '#6d54c7' : '#ffffff';
      ctx.beginPath(); ctx.ellipse(0, -18, s.r * 0.85, s.r * 0.56, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = s.kind === 'basalt' ? '#4a2f3e' : '#a6744c';
      ctx.beginPath(); ctx.ellipse(0, -14, s.r * 0.82, s.r * 0.62, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawCoverSpot(ctx, c, biomeId, time) {
    ctx.save();
    ctx.translate(c.x, c.y);
    const sway = Math.sin(time * 2.2 + c.x * 0.01) * 2;
    if (c.kind === 'lily') {
      ctx.fillStyle = '#36c48c';
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(0, 0, c.r * 0.85, 0.25, Math.PI * 2 - 0.25);
      ctx.lineTo(0, 0);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#ff8cc6';
      ctx.beginPath(); ctx.arc(-10, -8, 9, 0, Math.PI * 2); ctx.fill();
    } else if (c.kind === 'cloud') {
      ctx.fillStyle = 'rgba(255,255,255,0.92)';
      ctx.strokeStyle = '#818cf8';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.arc(-16 + sway, 0, 22, 0, Math.PI * 2);
      ctx.arc(16 + sway, 2, 21, 0, Math.PI * 2);
      ctx.arc(sway, -12, 25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else {
      ctx.fillStyle = biomeId === 'star' ? '#634eb0' : (biomeId === 'fire' ? '#d96b4e' : '#53a653');
      ctx.strokeStyle = '#2b1d14';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(-15 + sway, -2, 22, 0, Math.PI * 2);
      ctx.arc(15 + sway, -1, 20, 0, Math.PI * 2);
      ctx.arc(sway, -14, 24, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    // Crisp high-contrast hiding marker
    window.DS_DRAGONS.roundRect(ctx, -20, c.r * 0.56 - 9, 40, 16, 8);
    ctx.fillStyle = 'rgba(43, 29, 20, 0.8)';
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

  function drawObstacle(ctx, o, time) {
    ctx.save();
    ctx.translate(o.x, o.y);
    window.DS_DRAGONS.drawShadow(ctx, 0, 8, o.r * 0.85, o.r * 0.34, 0.24);
    ctx.strokeStyle = '#2b1d14';
    ctx.lineWidth = 3;

    if (o.kind === 'boulder') {
      ctx.fillStyle = '#8b7355';
      ctx.beginPath(); ctx.ellipse(0, -14, 34, 28, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#2b1d14'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.moveTo(-12, -32); ctx.lineTo(-2, -14); ctx.lineTo(10, -2); ctx.stroke();
    } else if (o.kind === 'mound') {
      ctx.fillStyle = '#a06a3e';
      ctx.beginPath(); ctx.ellipse(0, -4, 34, 20, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#ff7849';
      ctx.fillRect(-5, -24, 10, 16);
    } else if (o.kind === 'spout' || o.kind === 'steam_vent') {
      ctx.fillStyle = o.kind === 'spout' ? '#0284c7' : '#e2e8f0';
      ctx.beginPath(); ctx.ellipse(0, -12, 26, 22, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      const h = 14 + Math.sin(time * 9) * 6;
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.beginPath(); ctx.ellipse(0, -28 - h * 0.5, 16, h, 0, 0, Math.PI * 2); ctx.fill();
    } else if (o.kind === 'ice_block') {
      ctx.fillStyle = 'rgba(186, 230, 253, 0.9)';
      window.DS_DRAGONS.roundRect(ctx, -28, -42, 56, 48, 12);
      ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.75)';
      ctx.fillRect(-16, -34, 10, 28);
    } else if (o.kind === 'dark_lantern' || o.kind === 'fog_torch') {
      ctx.fillStyle = '#475569';
      ctx.fillRect(-7, -36, 14, 38); ctx.strokeRect(-7, -36, 14, 38);
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath(); ctx.arc(0, -40, 16, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (o.kind === 'leaf_pile') {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.ellipse(-10, -8, 22, 16, -0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#84cc16';
      ctx.beginPath(); ctx.ellipse(12, -12, 20, 15, 0.3, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    } else if (o.kind === 'sunstone') {
      ctx.fillStyle = o.step === 0 ? '#5b4b6b' : '#f59e0b';
      ctx.beginPath(); ctx.arc(0, -18, 30, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = o.step === 0 ? '#ff7849' : '#fde047';
      window.DS_DRAGONS.drawMiniStar(ctx, 0, -18, 14);
    } else if (o.kind === 'cloud_vial') {
      ctx.fillStyle = o.step === 0 ? '#7dd3fc' : '#c4b5fd';
      ctx.beginPath(); ctx.arc(0, -18, 28, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.font = '24px sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText(o.step === 0 ? '💦' : '🌀', 0, -17);
    }
    ctx.restore();
  }

  window.DS_WORLD = {
    WORLD_W: WORLD_W,
    WORLD_H: WORLD_H,
    CAMP_W: CAMP_W,
    CAMP_H: CAMP_H,
    ELEMENT_META: ELEMENT_META,
    OBSTACLE_REQ: OBSTACLE_REQ,
    buildCampMap: buildCampMap,
    buildBiomeMap: buildBiomeMap,
    isInCover: isInCover,
    resolveMove: resolveMove,
    triggerAbility: triggerAbility,
    checkPickups: checkPickups,
    isPickupUnlocked: isPickupUnlocked,
    drawWorld: drawWorld,
    drawCampfire: drawCampfire,
    drawPortal: drawPortal,
    drawSignpostBadge: drawSignpostBadge
  };
})();
