(() => {
  'use strict';

  const W = 1440;
  const H = 900;

  const GAME_META = {
    timing: {
      id: 'timing',
      tab: '1. 타이밍 챌린지',
      civil: { title: '내진 벙커 스택', desc: '크레인에서 블록을 투하해 정중앙에 쌓으세요! 5층마다 2.5초 지진 테스트가 시작됩니다.' },
      military: { title: '골든존 요격', desc: '미사일이 초록/노랑 링에 진입할 때 탭/스페이스로 요격하세요! 연속 PERFECT 시 아이언돔 발동!' }
    },
    defense: {
      id: 'defense',
      tab: '2. 웨이브 디펜스',
      civil: { title: '낙석 충격파 방어', desc: '화면 클릭/터치로 내진 충격파를 발사해 낙석을 연쇄 파괴하고 웨이브마다 업그레이드를 선택하세요!' },
      military: { title: '로그라이트 방공망', desc: '화면 클릭/터치로 요격 미사일을 발사해 적 탄두를 격추하고 5웨이브를 돌파하세요!' }
    },
    survive: {
      id: 'survive',
      tab: '3. 30초 극한 버티기',
      civil: { title: '진도 9.0 밸런스', desc: '좌/우 터치 또는 방향키로 지진·돌풍 속 타워 균형을 30초간 유지하세요!' },
      military: { title: '방공망 돌파', desc: '드래그 또는 방향키로 대공포·유도탄을 회피하고 플레어(F/버튼)로 교란해 30초간 생환하세요!' }
    }
  };

  const UPGRADE_POOL = [
    { id: 'radius', name: '폭발 반경 +35%', desc: '충격파/요격 범위가 35% 넓어집니다.', color: '#38bdf8' },
    { id: 'double', name: '2연발 더블 샷', desc: '발사 시 추가 보조 폭발이 함께 발생합니다.', color: '#fbbf24' },
    { id: 'drone', name: '자동 보수 드론', desc: '매 웨이브 내구도 +1 회복 및 자동 요격 지원.', color: '#34d399' },
    { id: 'emp', name: '슬로우 EMP', desc: '모든 적 낙석/미사일 속도가 30% 감소합니다.', color: '#a78bfa' },
    { id: 'shield', name: '내진 방벽 보강', desc: '최대/현재 내구도 +2 증가합니다.', color: '#f472b6' },
    { id: 'rapid', name: '속사 쿨다운 -30%', desc: '발사 재사용 대기시간이 30% 단축됩니다.', color: '#fb7185' }
  ];

  let currentGame = 'timing';
  let mode = 'civil'; function getBuffs() { return (typeof window.getPixelWorldBuffs === 'function') ? window.getPixelWorldBuffs(mode) : {}; }
  let soundEnabled = true;
  let audioCtx = null;

  let canvas = null;
  let ctx = null;
  let rafId = 0;
  let lastTime = 0;

  // Common game state
  let state = 'idle'; // idle | playing | upgrade | over
  let score = 0;
  let combo = 0;
  let maxCombo = 0;
  let hitStop = 0;
  let shakeTime = 0;
  let shakeMag = 0;
  let particles = [];
  let popups = [];
  let keys = {};
  let pointer = { down: false, x: W / 2, y: H / 2 };

  // Game-specific state
  let g1 = {};
  let g2 = {};
  let g3 = {};
  let resultInfo = null;
  let upgradeChoices = [];

  // DOM refs
  let elTabs = {};
  let elTitle, elDesc, elScore, elCombo, elBest, elStatus, elStartBtn, elModeBadge;

  function detectMode() {
    const milBtn = document.getElementById('btnModeMilitary');
    if (milBtn && (milBtn.className.includes('rose') || milBtn.className.includes('red') || milBtn.getAttribute('aria-pressed') === 'true')) {
      return 'military';
    }
    return 'civil';
  }

  function detectSound() {
    const sBtn = document.getElementById('btnSoundToggle');
    if (sBtn) return sBtn.textContent.toUpperCase().includes('ON');
    return true;
  }

  function getBestKey(g, m) {
    return 'pw_arcade_best_' + g + '_' + m;
  }

  function getBest(g, m) {
    try {
      return parseInt(localStorage.getItem(getBestKey(g, m)) || '0', 10) || 0;
    } catch (e) {
      return 0;
    }
  }

  function saveBest(g, m, val) {
    try {
      const prev = getBest(g, m);
      if (val > prev) {
        localStorage.setItem(getBestKey(g, m), String(val));
        return true;
      }
    } catch (e) {}
    return false;
  }

  function ensureAudio() {
    if (!soundEnabled) return null;
    if (!audioCtx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) audioCtx = new AC();
    }
    if (audioCtx && audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return audioCtx;
  }

  function playSfx(type) {
    const ac = ensureAudio();
    if (!ac || !soundEnabled) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.connect(gain);
    gain.connect(ac.destination);

    if (type === 'perfect') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(523.25, now);
      osc.frequency.exponentialRampToValueAtTime(1046.5, now + 0.14);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.start(now);
      osc.stop(now + 0.17);
    } else if (type === 'good' || type === 'drop') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(340, now);
      osc.frequency.exponentialRampToValueAtTime(180, now + 0.1);
      gain.gain.setValueAtTime(0.12, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
      osc.start(now);
      osc.stop(now + 0.12);
    } else if (type === 'slice' || type === 'hit') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(160, now);
      osc.frequency.exponentialRampToValueAtTime(55, now + 0.18);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (type === 'shoot') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(720, now);
      osc.frequency.exponentialRampToValueAtTime(220, now + 0.09);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);
      osc.start(now);
      osc.stop(now + 0.11);
    } else if (type === 'boom') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(130, now);
      osc.frequency.exponentialRampToValueAtTime(36, now + 0.24);
      gain.gain.setValueAtTime(0.15, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.25);
      osc.start(now);
      osc.stop(now + 0.26);
    } else if (type === 'fever' || type === 'upgrade' || type === 'win') {
      osc.type = 'square';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.setValueAtTime(554.37, now + 0.07);
      osc.frequency.setValueAtTime(659.25, now + 0.14);
      osc.frequency.setValueAtTime(880, now + 0.21);
      gain.gain.setValueAtTime(0.11, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.start(now);
      osc.stop(now + 0.35);
    } else if (type === 'flare') {
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(360, now + 0.28);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.29);
      osc.start(now);
      osc.stop(now + 0.3);
    } else if (type === 'quake') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(75, now);
      osc.frequency.linearRampToValueAtTime(52, now + 0.35);
      gain.gain.setValueAtTime(0.13, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
      osc.start(now);
      osc.stop(now + 0.37);
    } else if (type === 'lose') {
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(240, now);
      osc.frequency.exponentialRampToValueAtTime(65, now + 0.45);
      gain.gain.setValueAtTime(0.14, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.46);
      osc.start(now);
      osc.stop(now + 0.47);
    }
  }

  function addShake(mag, time) {
    shakeMag = Math.max(shakeMag, mag);
    shakeTime = Math.max(shakeTime, time);
  }

  function spawnParticles(x, y, color, count, speed, size) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (0.3 + Math.random() * 0.7) * speed;
      particles.push({
        x, y,
        vx: Math.cos(a) * sp,
        vy: Math.sin(a) * sp - speed * 0.2,
        life: 0.4 + Math.random() * 0.45,
        maxLife: 0.85,
        color,
        size: size || (5 + Math.random() * 6),
        gravity: 520
      });
    }
  }

  function addPopup(x, y, text, color, scale) {
    popups.push({
      x, y,
      text,
      color: color || '#ffffff',
      scale: scale || 1,
      life: 0.9,
      maxLife: 0.9
    });
  }

  function addScore(pts) {
    score += Math.round(pts);
    if (combo > maxCombo) maxCombo = combo;
    updateHud();
  }

  function updateHud() {
    if (!elTitle) return;
    const meta = GAME_META[currentGame][mode];
    elTitle.textContent = meta.title;
    elDesc.textContent = meta.desc;
    elScore.textContent = String(score);
    elCombo.textContent = String(combo);
    elBest.textContent = String(Math.max(score, getBest(currentGame, mode)));

    if (elModeBadge) {
      if (mode === 'civil') {
        elModeBadge.textContent = '토목 모드 (CIVIL)';
        elModeBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-black bg-amber-400/20 text-amber-300 border border-amber-400/40';
      } else {
        elModeBadge.textContent = '밀리터리 모드 (MILITARY)';
        elModeBadge.className = 'px-2.5 py-1 rounded-full text-[11px] font-black bg-rose-500/20 text-rose-300 border border-rose-500/40';
      }
    }

    if (elStartBtn) {
      elStartBtn.textContent = state === 'playing' || state === 'upgrade' ? '재시작' : '게임 시작';
    }

    if (elStatus) {
      if (currentGame === 'timing') {
        if (mode === 'civil') {
          elStatus.textContent = '층수: ' + (g1.floor || 0) + 'F' + (g1.quakeTimer > 0 ? ' (지진 테스트!)' : '');
        } else {
          elStatus.textContent = '내구도: ' + (g1.hp ?? 3) + ' | 피버: ' + Math.round(g1.fever || 0) + '%';
        }
      } else if (currentGame === 'defense') {
        elStatus.textContent = '웨이브: ' + (g2.wave || 1) + '/5 | 내구도: ' + (g2.hp ?? 5);
      } else if (currentGame === 'survive') {
        const rem = Math.max(0, 30 - (g3.elapsed || 0)).toFixed(1);
        if (mode === 'civil') {
          elStatus.textContent = '남은시간: ' + rem + 's | 기울기: ' + Math.round(Math.abs(g3.angle || 0)) + '°';
        } else {
          const fl = g3.flareCd > 0 ? Math.ceil(g3.flareCd) + 's' : 'READY';
          elStatus.textContent = '남은시간: ' + rem + 's | 체력: ' + (g3.hp ?? 3) + ' | 플레어: ' + fl;
        }
      }
    }
  }

  function endGame(won, customGrade, customTitle) {
    state = 'over';
    const isNewBest = saveBest(currentGame, mode, score);
    let grade = customGrade || 'C';
    if (!customGrade) {
      if (currentGame === 'timing') {
        if (mode === 'civil') {
          grade = g1.floor >= 15 ? 'S' : g1.floor >= 10 ? 'A' : g1.floor >= 5 ? 'B' : 'C';
        } else {
          grade = score >= 3000 ? 'S' : score >= 1800 ? 'A' : score >= 900 ? 'B' : 'C';
        }
      } else if (currentGame === 'defense') {
        grade = won ? (g2.hp >= 4 ? 'S' : 'A') : g2.wave >= 3 ? 'B' : 'C';
      } else if (currentGame === 'survive') {
        grade = won ? 'S' : g3.elapsed >= 20 ? 'A' : g3.elapsed >= 10 ? 'B' : 'C';
      }
    }
    resultInfo = {
      won,
      grade,
      isNewBest,
      title: customTitle || (won ? '작전 임무 완수!' : '시뮬레이션 종료')
    };
    playSfx(won ? 'win' : 'lose');
    updateHud();
  }

  // ==================== GAME 1: TIMING ====================
  function initGame1() {
    if (mode === 'civil') {
      const baseW = 360;
      g1 = {
        blocks: [{ x: W / 2 - baseW / 2, y: H - 110, w: baseW, h: 44 }],
        falling: [],
        debris: [],
        craneX: W / 2 - baseW / 2,
        craneW: baseW,
        craneDir: 1,
        craneSpeed: 370,
        floor: 0,
        camY: 0,
        targetCamY: 0,
        quakeTimer: 0,
        cleared15: false, domeShield: getBuffs().domeShield ? 1 : 0
      };
    } else {
      g1 = {
        hp: 3,
        fever: 0,
        feverTimer: 0,
        missiles: [],
        lasers: [],
        spawnTimer: 0.4,
        elapsed: 0,
        ringPulse: 0,
        missCd: 0
      };
    }
  }

  function triggerGame1Action() {
    if (state !== 'playing') return;
    if (mode === 'civil') {
      if (g1.falling.length > 0 || g1.quakeTimer > 0) return;
      g1.falling.push({
        x: g1.craneX,
        y: 130 - g1.camY,
        w: g1.craneW,
        h: 44,
        vy: 1450
      });
      playSfx('drop');
    } else {
      if (g1.missCd > 0) return;
      const cx = W / 2;
      const cy = H / 2 + 20;
      let bestIdx = -1;
      let bestDist = Infinity;
      for (let i = 0; i < g1.missiles.length; i++) {
        const m = g1.missiles[i];
        const d = Math.hypot(m.x - cx, m.y - cy);
        if (d >= 70 && d <= 235 && d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      if (bestIdx >= 0) {
        const m = g1.missiles.splice(bestIdx, 1)[0];
        const isPerfect = bestDist >= 85 && bestDist <= 145;
        g1.lasers.push({ x1: cx, y1: cy, x2: m.x, y2: m.y, life: 0.18, color: isPerfect ? '#4ade80' : '#facc15' });
        if (isPerfect) {
          combo++;
          hitStop = 0.04;
          addShake(8, 0.12);
          addScore(150 + combo * 30);
          g1.fever = Math.min(100, g1.fever + 25 * (getBuffs().sam ? 1.2 : 1));
          spawnParticles(m.x, m.y, '#4ade80', 18, 360);
          addPopup(m.x, m.y - 25, 'PERFECT! +' + (150 + combo * 30), '#4ade80', 1.25);
          playSfx('perfect');
          if (g1.fever >= 100 && g1.feverTimer <= 0) {
            g1.fever = 0;
            g1.feverTimer = 4.0;
            addPopup(cx, cy - 170, '아이언돔 일제 요격 발동! (4초)', '#38bdf8', 1.5);
            playSfx('fever');
          }
        } else {
          combo = 0;
          addScore(80);
          g1.fever = Math.min(100, g1.fever + 10 * (getBuffs().sam ? 1.2 : 1));
          spawnParticles(m.x, m.y, '#facc15', 12, 260);
          addPopup(m.x, m.y - 25, 'GOOD +80', '#facc15', 1.0);
          playSfx('good');
        }
      } else {
        combo = 0;
        g1.missCd = 0.22;
        addPopup(cx, cy - 110, 'MISS', '#94a3b8', 0.9);
        playSfx('shoot');
      }
      updateHud();
    }
  }

  function updateGame1(dt) {
    if (mode === 'civil') {
      g1.camY += (g1.targetCamY - g1.camY) * Math.min(1, dt * 8);
      if (g1.quakeTimer > 0) {
        g1.quakeTimer -= dt;
        addShake(11, 0.08);
        if (g1.quakeTimer <= 0) {
          g1.quakeTimer = 0;
          addScore(300);
          addPopup(W / 2, H / 2 - 80, '지진 내진 테스트 통과! +300', '#34d399', 1.35);
          playSfx('upgrade');
        }
      } else {
        g1.craneX += g1.craneDir * g1.craneSpeed * dt;
        const minX = 180;
        const maxX = W - 180 - g1.craneW;
        if (g1.craneX <= minX) { g1.craneX = minX; g1.craneDir = 1; }
        if (g1.craneX >= maxX) { g1.craneX = maxX; g1.craneDir = -1; }
      }

      for (let i = g1.falling.length - 1; i >= 0; i--) {
        const f = g1.falling[i];
        f.y += f.vy * dt;
        const top = g1.blocks[g1.blocks.length - 1];
        const targetY = top.y - f.h;
        if (f.y >= targetY) {
          g1.falling.splice(i, 1);
          const dx = f.x - top.x;
          const absDx = Math.abs(dx);
          if (absDx >= top.w) {
            g1.debris.push({ x: f.x, y: f.y, w: f.w, h: f.h, vx: dx > 0 ? 120 : -120, vy: 200, rot: 0, vr: dx > 0 ? 3 : -3 });
            addShake(18, 0.35);
            if (g1.domeShield > 0) { g1.domeShield--; addPopup(f.x + f.w / 2, f.y, 'DOME SHIELD!', '#38bdf8', 1.4); spawnParticles(f.x + f.w / 2, f.y, '#38bdf8', 22, 300); playSfx('perfect'); continue; } endGame(g1.floor >= 15);
            return;
          }
          g1.floor++;
          if (absDx <= 18) {
            // PERFECT
            combo++;
            hitStop = 0.045;
            addShake(7, 0.12);
            const aligned = { x: top.x, y: targetY, w: top.w, h: f.h, perfect: true };
            g1.blocks.push(aligned);
            g1.craneW = top.w;
            addScore(100 + combo * 25);
            spawnParticles(top.x + top.w / 2, targetY + g1.camY, '#fbbf24', 22, 340);
            addPopup(top.x + top.w / 2, targetY + g1.camY - 30, 'PERFECT! +' + (100 + combo * 25), '#fbbf24', 1.3);
            playSfx('perfect');
          } else {
            // SLICE
            combo = 0;
            const nx = Math.max(f.x, top.x);
            const nw = Math.min(f.x + f.w, top.x + top.w) - nx;
            const cutX = dx < 0 ? f.x : top.x + top.w;
            const cutW = f.w - nw;
            g1.debris.push({ x: cutX, y: targetY, w: cutW, h: f.h, vx: dx < 0 ? -150 : 150, vy: -80, rot: 0, vr: dx < 0 ? -4 : 4 });
            g1.blocks.push({ x: nx, y: targetY, w: nw, h: f.h });
            g1.craneW = nw;
            addScore(50);
            addShake(9, 0.15);
            spawnParticles(cutX + cutW / 2, targetY + g1.camY, '#94a3b8', 14, 260);
            addPopup(nx + nw / 2, targetY + g1.camY - 25, 'SLICE +50', '#38bdf8', 1.0);
            playSfx('slice');
          }
          g1.craneSpeed = Math.min(760, 370 + g1.floor * 18);
          if (g1.blocks.length > 6) {
            g1.targetCamY = (g1.blocks.length - 6) * 44;
          }
          if (g1.floor === 15 && !g1.cleared15) {
            g1.cleared15 = true;
            addScore(500);
            addPopup(W / 2, 220, '15층 완공 달성! 무한 도전 계속! +500', '#34d399', 1.45);
            playSfx('win');
          }
          if (g1.floor % 5 === 0) {
            g1.quakeTimer = 2.5;
            addPopup(W / 2, 290, '지진 흔들림 테스트! (2.5초)', '#f87171', 1.35);
            playSfx('quake');
          }
          updateHud();
        }
      }

      for (let i = g1.debris.length - 1; i >= 0; i--) {
        const d = g1.debris[i];
        d.vy += 1200 * dt;
        d.x += d.vx * dt;
        d.y += d.vy * dt;
        d.rot += d.vr * dt;
        if (d.y + g1.camY > H + 200) g1.debris.splice(i, 1);
      }
    } else {
      // Military Golden Zone
      g1.elapsed += dt;
      g1.ringPulse = (g1.ringPulse + dt * 2.5) % (Math.PI * 2);
      if (g1.missCd > 0) g1.missCd -= dt;
      if (g1.feverTimer > 0) {
        g1.feverTimer -= dt;
        // Auto intercept inside 230px
        const cx = W / 2, cy = H / 2 + 20;
        for (let i = g1.missiles.length - 1; i >= 0; i--) {
          const m = g1.missiles[i];
          if (Math.hypot(m.x - cx, m.y - cy) < 235) {
            g1.missiles.splice(i, 1);
            g1.lasers.push({ x1: cx, y1: cy, x2: m.x, y2: m.y, life: 0.16, color: '#38bdf8' });
            addScore(120);
            spawnParticles(m.x, m.y, '#38bdf8', 12, 300);
            playSfx('shoot');
          }
        }
      }

      g1.spawnTimer -= dt;
      if (g1.spawnTimer <= 0) {
        const angle = Math.random() * Math.PI * 2;
        const dist = 680;
        const cx = W / 2, cy = H / 2 + 20;
        const spd = Math.min(340, 175 + g1.elapsed * 3.5);
        g1.missiles.push({
          x: cx + Math.cos(angle) * dist,
          y: cy + Math.sin(angle) * dist,
          vx: -Math.cos(angle) * spd,
          vy: -Math.sin(angle) * spd,
          ang: angle + Math.PI
        });
        g1.spawnTimer = Math.max(0.45, 1.35 - g1.elapsed * 0.02);
      }

      const cx = W / 2, cy = H / 2 + 20;
      for (let i = g1.missiles.length - 1; i >= 0; i--) {
        const m = g1.missiles[i];
        m.x += m.vx * dt;
        m.y += m.vy * dt;
        if (Math.hypot(m.x - cx, m.y - cy) < 42) {
          g1.missiles.splice(i, 1);
          g1.hp--;
          combo = 0;
          addShake(16, 0.25);
          spawnParticles(cx, cy, '#ef4444', 24, 380);
          addPopup(cx, cy - 60, '피격! 내구도 -1', '#ef4444', 1.2);
          playSfx('hit');
          updateHud();
          if (g1.hp <= 0) {
            endGame(false);
            return;
          }
        }
      }
      for (let i = g1.lasers.length - 1; i >= 0; i--) {
        g1.lasers[i].life -= dt;
        if (g1.lasers[i].life <= 0) g1.lasers.splice(i, 1);
      }
    }
  }

  function drawGame1() {
    if (mode === 'civil') {
      // Sky & blueprint grid
      const grad = ctx.createLinearGradient(0, 0, 0, H);
      grad.addColorStop(0, '#0f172a');
      grad.addColorStop(1, '#1e293b');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = 'rgba(56, 189, 248, 0.08)';
      ctx.lineWidth = 2;
      for (let x = 0; x < W; x += 60) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
      for (let y = 0; y < H; y += 60) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

      ctx.save();
      ctx.translate(0, g1.camY);

      // Ground
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, H - 66, W, 80);
      ctx.fillStyle = '#fbbf24';
      for (let x = 0; x < W; x += 48) {
        ctx.fillRect(x, H - 66, 24, 10);
      }

      // Stacked blocks
      for (let i = 0; i < g1.blocks.length; i++) {
        const b = g1.blocks[i];
        ctx.fillStyle = i === 0 ? '#475569' : (b.perfect ? '#f59e0b' : '#38bdf8');
        ctx.fillRect(b.x, b.y, b.w, b.h);
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.fillRect(b.x + 4, b.y + 4, b.w - 8, 8);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeRect(b.x, b.y, b.w, b.h);
      }

      // Falling block
      for (const f of g1.falling) {
        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(f.x, f.y, f.w, f.h);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.strokeRect(f.x, f.y, f.w, f.h);
      }

      // Debris
      for (const d of g1.debris) {
        ctx.save();
        ctx.translate(d.x + d.w / 2, d.y + d.h / 2);
        ctx.rotate(d.rot);
        ctx.fillStyle = '#64748b';
        ctx.fillRect(-d.w / 2, -d.h / 2, d.w, d.h);
        ctx.restore();
      }
      ctx.restore();

      // Crane at top
      if (g1.quakeTimer <= 0 && g1.falling.length === 0) {
        const cx = g1.craneX + g1.craneW / 2;
        ctx.fillStyle = '#f59e0b';
        ctx.fillRect(0, 36, W, 14);
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(cx - 14, 50, 28, 22);
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 4;
        ctx.beginPath(); ctx.moveTo(cx, 72); ctx.lineTo(cx, 130); ctx.stroke();

        ctx.fillStyle = '#38bdf8';
        ctx.fillRect(g1.craneX, 130, g1.craneW, 44);
        ctx.fillStyle = 'rgba(255,255,255,0.28)';
        ctx.fillRect(g1.craneX + 4, 134, g1.craneW - 8, 8);
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 3;
        ctx.strokeRect(g1.craneX, 130, g1.craneW, 44);
      }

      // Floor indicator & quake bar
      ctx.fillStyle = 'rgba(15,23,42,0.8)';
      ctx.fillRect(28, 70, 250, 74);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 70, 250, 74);
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('현재 층수: ' + g1.floor + ' / 15F', 46, 116);

      if (g1.quakeTimer > 0) {
        ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = '#ef4444';
        ctx.font = 'bold 42px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('지진 내진 테스트! ' + g1.quakeTimer.toFixed(1) + 's', W / 2, 160);
        ctx.textAlign = 'left';
      }
    } else {
      // Military Radar
      ctx.fillStyle = '#071318';
      ctx.fillRect(0, 0, W, H);
      const cx = W / 2, cy = H / 2 + 20;

      // Grid
      ctx.strokeStyle = 'rgba(34, 197, 94, 0.14)';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(cx, 0); ctx.lineTo(cx, H); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(0, cy); ctx.lineTo(W, cy); ctx.stroke();

      // Yellow GOOD ring (85..220)
      ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, 220, 0, Math.PI * 2); ctx.stroke();

      // Green GOLDEN ZONE ring (85..145)
      ctx.fillStyle = 'rgba(74, 222, 128, 0.12)';
      ctx.beginPath(); ctx.arc(cx, cy, 145, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#4ade80';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.arc(cx, cy, 145, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, 85, 0, Math.PI * 2); ctx.stroke();

      // Center Base
      ctx.fillStyle = g1.feverTimer > 0 ? '#38bdf8' : '#22c55e';
      ctx.beginPath(); ctx.arc(cx, cy, 36, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 20px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(g1.feverTimer > 0 ? 'DOME' : 'HQ', cx, cy + 7);
      ctx.textAlign = 'left';

      // Missiles
      for (const m of g1.missiles) {
        ctx.save();
        ctx.translate(m.x, m.y);
        ctx.rotate(m.ang);
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(-18, -7, 30, 14);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-26, -4, 8, 8);
        ctx.restore();
      }

      // Lasers
      for (const l of g1.lasers) {
        ctx.strokeStyle = l.color;
        ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(l.x1, l.y1); ctx.lineTo(l.x2, l.y2); ctx.stroke();
      }

      // Fever bar
      ctx.fillStyle = 'rgba(15,23,42,0.85)';
      ctx.fillRect(40, 32, 360, 44);
      ctx.fillStyle = g1.feverTimer > 0 ? '#38bdf8' : '#4ade80';
      const pct = g1.feverTimer > 0 ? (g1.feverTimer / 4) : (g1.fever / 100);
      ctx.fillRect(46, 38, 348 * Math.max(0, Math.min(1, pct)), 32);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(40, 32, 360, 44);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText(g1.feverTimer > 0 ? '아이언돔 가동중! ' + g1.feverTimer.toFixed(1) + 's' : '피버 게이지: ' + Math.round(g1.fever) + '%', 56, 61);
    }
  }

  // ==================== GAME 2: ROGUELITE WAVE DEFENSE ====================
  function initGame2() {
    g2 = {
      wave: 1,
      waveTime: 15,
      hp: 5 + ((mode === 'civil' && getBuffs().eco) ? 1 : 0),
      maxHp: 5 + ((mode === 'civil' && getBuffs().eco) ? 1 : 0), domeShield: (mode === 'civil' && getBuffs().domeShield) ? 1 : 0,
      enemies: [],
      blasts: [],
      spawnTimer: 0.7,
      fireCd: 0,
      droneTimer: 2.0,
      upgrades: { radius: 1, double: 0, drone: 0, emp: 1, rapid: 1 }
    };
  }

  function fireDefenseAt(x, y, fromDrone) {
    const r = 115 * g2.upgrades.radius;
    g2.blasts.push({ x, y, r: 10, maxR: r, life: 0.35, maxLife: 0.35, color: mode === 'civil' ? '#38bdf8' : '#fbbf24' });
    if (!fromDrone && g2.upgrades.double > 0) {
      const ox = x + (Math.random() > 0.5 ? 95 : -95);
      const oy = y - 45;
      g2.blasts.push({ x: ox, y: oy, r: 10, maxR: r * 0.85, life: 0.35, maxLife: 0.35, color: '#a78bfa' });
    }
    playSfx('boom');

    const checkList = g2.blasts.slice(-2);
    let hits = 0;
    for (const b of checkList) {
      for (let i = g2.enemies.length - 1; i >= 0; i--) {
        const e = g2.enemies[i];
        if (Math.hypot(e.x - b.x, e.y - b.y) <= b.maxR + e.r) {
          g2.enemies.splice(i, 1);
          hits++;
          combo++;
          addScore(100 + combo * 15);
          spawnParticles(e.x, e.y, mode === 'civil' ? '#94a3b8' : '#f97316', 14, 300);
        }
      }
    }
    if (hits > 1) {
      addPopup(x, y - 35, hits + '연쇄 격추!', '#fbbf24', 1.25);
      hitStop = 0.03;
      addShake(8, 0.12);
    } else if (hits === 1) {
      addShake(4, 0.08);
    } else if (!fromDrone) {
      combo = 0;
    }
    updateHud();
  }

  function pickUpgradeChoices() {
    const shuffled = UPGRADE_POOL.slice().sort(() => Math.random() - 0.5);
    upgradeChoices = shuffled.slice(0, 3);
  }

  function applyUpgrade(idx) {
    const up = upgradeChoices[idx];
    if (!up) return;
    if (up.id === 'radius') g2.upgrades.radius *= 1.35;
    if (up.id === 'double') g2.upgrades.double += 1;
    if (up.id === 'drone') g2.upgrades.drone += 1;
    if (up.id === 'emp') g2.upgrades.emp *= 0.7;
    if (up.id === 'shield') { g2.maxHp += 2; g2.hp = Math.min(g2.maxHp, g2.hp + 2); }
    if (up.id === 'rapid') g2.upgrades.rapid *= 0.7;
    playSfx('upgrade');
    g2.wave++;
    g2.waveTime = 15;
    g2.enemies = [];
    if (g2.upgrades.drone > 0) g2.hp = Math.min(g2.maxHp, g2.hp + 1);
    state = 'playing';
    addPopup(W / 2, H / 2 - 80, 'WAVE ' + g2.wave + ' 시작!', '#38bdf8', 1.45);
    updateHud();
  }

  function updateGame2(dt) {
    if (g2.fireCd > 0) g2.fireCd -= dt;
    g2.waveTime -= dt;

    if (g2.upgrades.drone > 0) {
      g2.droneTimer -= dt;
      if (g2.droneTimer <= 0 && g2.enemies.length > 0) {
        const target = g2.enemies[0];
        fireDefenseAt(target.x, target.y, true);
        g2.droneTimer = Math.max(0.9, 2.2 - g2.upgrades.drone * 0.4);
      }
    }

    g2.spawnTimer -= dt;
    if (g2.spawnTimer <= 0) {
      const baseSpd = (125 + g2.wave * 34) * g2.upgrades.emp;
      g2.enemies.push({
        x: 90 + Math.random() * (W - 180),
        y: -30,
        vx: (Math.random() - 0.5) * 70,
        vy: baseSpd + Math.random() * 45,
        r: 24 + Math.random() * 10
      });
      g2.spawnTimer = Math.max(0.32, 1.25 - g2.wave * 0.16);
    }

    for (let i = g2.enemies.length - 1; i >= 0; i--) {
      const e = g2.enemies[i];
      e.x += e.vx * dt;
      e.y += e.vy * dt;
      if (e.x < 40 || e.x > W - 40) e.vx *= -1;
      if (e.y >= H - 75) {
        g2.enemies.splice(i, 1);
        if (mode === 'civil' && g2.domeShield > 0) { g2.domeShield--; addPopup(e.x, H - 120, 'DOME SHIELD!', '#38bdf8', 1.4); spawnParticles(e.x, H - 90, '#38bdf8', 22, 300); addShake(8, 0.2); playSfx('perfect'); continue; } g2.hp--;
        combo = 0;
        addShake(14, 0.22);
        spawnParticles(e.x, H - 75, '#ef4444', 18, 320);
        playSfx('hit');
        updateHud();
        if (g2.hp <= 0) {
          endGame(false);
          return;
        }
      }
    }

    for (let i = g2.blasts.length - 1; i >= 0; i--) {
      const b = g2.blasts[i];
      b.life -= dt;
      b.r = b.maxR * (1 - b.life / b.maxLife);
      if (b.life <= 0) g2.blasts.splice(i, 1);
    }

    if (g2.waveTime <= 0) {
      if (g2.wave >= 5) {
        addScore(1000);
        endGame(true, g2.hp >= 4 ? 'S' : 'A', '5웨이브 방어 완수!');
      } else {
        state = 'upgrade';
        pickUpgradeChoices();
        playSfx('upgrade');
        updateHud();
      }
    }
  }

  function drawGame2() {
    ctx.fillStyle = mode === 'civil' ? '#0f172a' : '#090d16';
    ctx.fillRect(0, 0, W, H);

    // Ground / Bunker line
    ctx.fillStyle = mode === 'civil' ? '#334155' : '#1e293b';
    ctx.fillRect(0, H - 75, W, 75);
    ctx.fillStyle = mode === 'civil' ? '#fbbf24' : '#ef4444';
    ctx.fillRect(0, H - 75, W, 6);

    // Enemies
    for (const e of g2.enemies) { if (mode === 'military' && getBuffs().radar) { ctx.save(); ctx.strokeStyle = 'rgba(34, 211, 238, 0.55)'; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.beginPath(); ctx.moveTo(e.x, e.y); ctx.lineTo(e.x + e.vx * 0.9, e.y + e.vy * 0.9); ctx.stroke(); ctx.restore(); }
      if (mode === 'civil') {
        ctx.fillStyle = '#94a3b8';
        ctx.beginPath(); ctx.arc(e.x, e.y, e.r, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#475569';
        ctx.beginPath(); ctx.arc(e.x - 6, e.y - 6, e.r * 0.45, 0, Math.PI * 2); ctx.fill();
      } else {
        ctx.fillStyle = '#ef4444';
        ctx.fillRect(e.x - 10, e.y - 24, 20, 44);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(e.x - 6, e.y - 34, 12, 12);
      }
    }

    // Blasts
    for (const b of g2.blasts) {
      ctx.strokeStyle = b.color;
      ctx.lineWidth = 6;
      ctx.globalAlpha = Math.max(0, b.life / b.maxLife);
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = b.color;
      ctx.globalAlpha = Math.max(0, (b.life / b.maxLife) * 0.2);
      ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
      ctx.globalAlpha = 1;
    }

    // Wave HUD
    ctx.fillStyle = 'rgba(15,23,42,0.82)';
    ctx.fillRect(32, 24, 420, 56);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.strokeRect(32, 24, 420, 56);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText('WAVE ' + g2.wave + '/5   남은시간: ' + Math.max(0, g2.waveTime).toFixed(1) + 's', 50, 61);

    // Upgrade Overlay
    if (state === 'upgrade') {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#fbbf24';
      ctx.font = 'bold 48px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('WAVE ' + g2.wave + ' 클리어! 업그레이드 선택 (1장 클릭)', W / 2, 175);

      for (let i = 0; i < upgradeChoices.length; i++) {
        const c = upgradeChoices[i];
        const cx = 150 + i * 400;
        const cy = 260;
        const cw = 340;
        const ch = 410;
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(cx, cy, cw, ch);
        ctx.strokeStyle = c.color;
        ctx.lineWidth = 5;
        ctx.strokeRect(cx, cy, cw, ch);

        ctx.fillStyle = c.color;
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('[' + (i + 1) + '번 카드]', cx + cw / 2, cy + 70);

        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 32px sans-serif';
        ctx.fillText(c.name, cx + cw / 2, cy + 170);

        ctx.fillStyle = '#cbd5e1';
        ctx.font = '22px sans-serif';
        const words = c.desc.split(' ');
        let line = '';
        let ly = cy + 250;
        for (const w of words) {
          if ((line + w).length > 14) {
            ctx.fillText(line, cx + cw / 2, ly);
            ly += 34;
            line = w + ' ';
          } else {
            line += w + ' ';
          }
        }
        ctx.fillText(line, cx + cw / 2, ly);

        ctx.fillStyle = c.color;
        ctx.fillRect(cx + 50, cy + 330, cw - 100, 50);
        ctx.fillStyle = '#0f172a';
        ctx.font = 'bold 24px sans-serif';
        ctx.fillText('선택하기', cx + cw / 2, cy + 363);
      }
      ctx.textAlign = 'left';
    }
  }

  // ==================== GAME 3: 30S SURVIVAL ====================
  function initGame3() {
    if (mode === 'civil') {
      g3 = {
        elapsed: 0,
        angle: 0,
        angVel: 0,
        gust: 0,
        nextQuake: 3.5,
        warnTimer: 0,
        quakeDir: 1, domeShield: getBuffs().domeShield ? 1 : 0
      };
    } else {
      g3 = {
        elapsed: 0,
        hp: 3,
        invuln: 0, shield: getBuffs().tripleDome ? 1 : 0,
        px: W / 2,
        py: H - 170,
        flaks: [],
        homing: [],
        flares: [],
        flareCd: 0,
        flakTimer: 0.8,
        homingTimer: 1.6
      };
    }
  }

  function triggerFlare() {
    if (state !== 'playing' || mode !== 'military' || g3.flareCd > 0) return;
    g3.flareCd = 6.0;
    playSfx('flare');
    addPopup(g3.px, g3.py - 50, '플레어 사출!', '#fbbf24', 1.3);
    for (let i = 0; i < 6; i++) {
      g3.flares.push({
        x: g3.px + (Math.random() - 0.5) * 60,
        y: g3.py + 20,
        vx: (i - 2.5) * 90,
        vy: 140 + Math.random() * 80,
        life: 2.2
      });
    }
    // Distract all homing missiles
    for (const m of g3.homing) {
      m.decoyed = true;
    }
    updateHud();
  }

  function updateGame3(dt) {
    g3.elapsed += dt;
    addScore(dt * 100);

    if (mode === 'civil') {
      // Controls
      let inputDir = 0;
      if (keys['ArrowLeft'] || keys['KeyA']) inputDir -= 1;
      if (keys['ArrowRight'] || keys['KeyD']) inputDir += 1;
      if (pointer.down) {
        inputDir = pointer.x < W / 2 ? -1 : 1;
      }

      g3.nextQuake -= dt;
      if (g3.nextQuake <= 1.0 && g3.nextQuake > 0) {
        g3.warnTimer = g3.nextQuake;
      }
      if (g3.nextQuake <= 0) {
        g3.quakeDir = Math.random() > 0.5 ? 1 : -1;
        const force = (16 + g3.elapsed * 0.55) * g3.quakeDir * (getBuffs().hBeam ? 0.85 : 1);
        g3.angVel += force;
        g3.gust = (Math.random() - 0.5) * 26 * (getBuffs().hBeam ? 0.85 : 1);
        g3.nextQuake = Math.max(1.8, 3.6 - g3.elapsed * 0.04);
        g3.warnTimer = 0;
        addShake(12, 0.35);
        playSfx('quake');
      }

      const gravityPull = g3.angle * 1.15;
      const playerTorque = inputDir * 64;
      g3.angVel += (gravityPull + g3.gust * 0.6 + playerTorque) * dt;
      g3.angVel *= Math.pow(0.86, dt * 10);
      g3.angle += g3.angVel * dt;

      if (Math.abs(g3.angle) >= 42) { if (g3.domeShield > 0) { g3.domeShield--; g3.angle = 0; g3.angVel = 0; addPopup(W / 2, H / 2 - 120, 'DOME SHIELD!', '#38bdf8', 1.4); spawnParticles(W / 2, H / 2, '#38bdf8', 26, 340); addShake(12, 0.25); playSfx('perfect'); return; }
        addShake(20, 0.4);
        endGame(false);
        return;
      }
      if (g3.elapsed >= 30) {
        addScore(1500);
        endGame(true, 'S', '특급 구조기술사 인증!');
        return;
      }
    } else {
      // Military Jet Dodge
      if (g3.invuln > 0) g3.invuln -= dt;
      if (g3.flareCd > 0) g3.flareCd = Math.max(0, g3.flareCd - dt);

      const spd = 620;
      if (keys['ArrowLeft'] || keys['KeyA']) g3.px -= spd * dt;
      if (keys['ArrowRight'] || keys['KeyD']) g3.px += spd * dt;
      if (keys['ArrowUp'] || keys['KeyW']) g3.py -= spd * dt;
      if (keys['ArrowDown'] || keys['KeyS']) g3.py += spd * dt;
      if (pointer.down) {
        g3.px += (pointer.x - g3.px) * Math.min(1, dt * 11);
        g3.py += (pointer.y - g3.py) * Math.min(1, dt * 11);
      }
      g3.px = Math.max(45, Math.min(W - 45, g3.px));
      g3.py = Math.max(65, Math.min(H - 65, g3.py));

      // Spawn AA Flak
      g3.flakTimer -= dt;
      if (g3.flakTimer <= 0) {
        g3.flaks.push({
          x: 100 + Math.random() * (W - 200),
          y: 90 + Math.random() * (H - 180),
          r: 82,
          timer: 0.95,
          exploded: false
        });
        g3.flakTimer = Math.max(0.32, 0.85 - g3.elapsed * 0.015);
      }

      // Spawn Homing
      g3.homingTimer -= dt;
      if (g3.homingTimer <= 0) {
        const side = Math.random() > 0.5;
        g3.homing.push({
          x: side ? 20 : W - 20,
          y: 120 + Math.random() * 350,
          vx: side ? 240 : -240,
          vy: 100,
          life: 6.0,
          decoyed: false
        });
        g3.homingTimer = Math.max(0.85, 1.8 - g3.elapsed * 0.025);
      }

      // Update Flaks
      for (let i = g3.flaks.length - 1; i >= 0; i--) {
        const f = g3.flaks[i];
        f.timer -= dt;
        if (f.timer <= 0 && !f.exploded) {
          f.exploded = true;
          f.life = 0.22;
          spawnParticles(f.x, f.y, '#fb923c', 16, 260);
          if (g3.invuln <= 0 && Math.hypot(g3.px - f.x, g3.py - f.y) < f.r) {
            if (g3.shield > 0) { g3.shield--; addPopup(g3.px, g3.py - 45, '3-LAYER DOME!', '#38bdf8', 1.4); spawnParticles(g3.px, g3.py, '#38bdf8', 22, 320); } else { g3.hp--; }
            g3.invuln = 1.2;
            addShake(15, 0.25);
            playSfx('hit');
            if (g3.hp <= 0) { endGame(false); return; }
          }
        } else if (f.exploded) {
          f.life -= dt;
          if (f.life <= 0) g3.flaks.splice(i, 1);
        }
      }

      // Update Homing
      for (let i = g3.homing.length - 1; i >= 0; i--) {
        const m = g3.homing[i];
        m.life -= dt;
        if (!m.decoyed) {
          const ang = Math.atan2(g3.py - m.y, g3.px - m.x);
          const curSpd = 320 + g3.elapsed * 5;
          m.vx += (Math.cos(ang) * curSpd - m.vx) * Math.min(1, dt * 3.2);
          m.vy += (Math.sin(ang) * curSpd - m.vy) * Math.min(1, dt * 3.2);
        } else {
          m.vy += 380 * dt;
        }
        m.x += m.vx * dt;
        m.y += m.vy * dt;

        if (!m.decoyed && g3.invuln <= 0 && Math.hypot(g3.px - m.x, g3.py - m.y) < 34) {
          g3.homing.splice(i, 1);
          if (g3.shield > 0) { g3.shield--; addPopup(g3.px, g3.py - 45, '3-LAYER DOME!', '#38bdf8', 1.4); spawnParticles(g3.px, g3.py, '#38bdf8', 22, 320); } else { g3.hp--; }
          g3.invuln = 1.2;
          addShake(16, 0.28);
          spawnParticles(m.x, m.y, '#ef4444', 20, 320);
          playSfx('hit');
          if (g3.hp <= 0) { endGame(false); return; }
          continue;
        }
        if (m.life <= 0 || m.y > H + 60) g3.homing.splice(i, 1);
      }

      for (let i = g3.flares.length - 1; i >= 0; i--) {
        const fl = g3.flares[i];
        fl.x += fl.vx * dt;
        fl.y += fl.vy * dt;
        fl.life -= dt;
        if (fl.life <= 0) g3.flares.splice(i, 1);
      }

      if (g3.elapsed >= 30) {
        addScore(1500);
        endGame(true, 'S', '에이스 파일럿 생환 성공!');
        return;
      }
    }
    updateHud();
  }

  function drawGame3() {
    if (mode === 'civil') {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, W, H);
      ctx.fillStyle = '#334155';
      ctx.fillRect(0, H - 90, W, 90);

      // Tower
      ctx.save();
      ctx.translate(W / 2, H - 90);
      ctx.rotate((g3.angle * Math.PI) / 180);
      for (let i = 0; i < 8; i++) {
        const y = -64 * (i + 1);
        const w = 150 - i * 8;
        ctx.fillStyle = i % 2 === 0 ? '#38bdf8' : '#0284c7';
        ctx.fillRect(-w / 2, y, w, 58);
        ctx.fillStyle = '#fbbf24';
        ctx.fillRect(-w / 2 + 16, y + 14, 22, 22);
        ctx.fillRect(w / 2 - 38, y + 14, 22, 22);
      }
      ctx.restore();

      // Top Tilt Gauge
      const gx = W / 2 - 260, gy = 36, gw = 520, gh = 36;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(gx, gy, gw, gh);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(gx, gy, 90, gh);
      ctx.fillRect(gx + gw - 90, gy, 90, gh);
      ctx.fillStyle = '#22c55e';
      ctx.fillRect(W / 2 - 70, gy, 140, gh);
      const markerX = W / 2 + (g3.angle / 42) * (gw / 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(markerX - 5, gy - 6, 10, gh + 12);

      // Timer & Aftershock warning
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('생존 목표: ' + Math.max(0, 30 - g3.elapsed).toFixed(1) + 's', W / 2, 125);
      if (g3.warnTimer > 0) {
        ctx.fillStyle = '#f87171';
        ctx.font = 'bold 36px sans-serif';
        ctx.fillText('여진 경고! 균형을 잡으세요!', W / 2, 185);
      }
      ctx.fillStyle = 'rgba(148,163,184,0.65)';
      ctx.font = 'bold 22px sans-serif';
      ctx.fillText('← 왼쪽 터치 / 방향키', 240, H - 36);
      ctx.fillText('오른쪽 터치 / 방향키 →', W - 240, H - 36);
      ctx.textAlign = 'left';
    } else {
      ctx.fillStyle = '#040b14';
      ctx.fillRect(0, 0, W, H);

      // Flak zones
      for (const f of g3.flaks) {
        if (!f.exploded) {
          ctx.strokeStyle = '#ef4444';
          ctx.lineWidth = 4;
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.stroke();
          ctx.fillStyle = 'rgba(239, 68, 68, 0.18)';
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r * (1 - f.timer), 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.fillStyle = 'rgba(251, 146, 60, 0.55)';
          ctx.beginPath(); ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2); ctx.fill();
        }
      }

      // Flares
      for (const fl of g3.flares) {
        ctx.fillStyle = '#fde047';
        ctx.beginPath(); ctx.arc(fl.x, fl.y, 10, 0, Math.PI * 2); ctx.fill();
      }

      // Homing missiles
      for (const m of g3.homing) {
        ctx.fillStyle = m.decoyed ? '#64748b' : '#f43f5e';
        ctx.beginPath(); ctx.arc(m.x, m.y, 12, 0, Math.PI * 2); ctx.fill();
      }

      // Fighter Jet
      if (g3.invuln <= 0 || Math.floor(g3.invuln * 15) % 2 === 0) {
        ctx.save();
        ctx.translate(g3.px, g3.py);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.moveTo(0, -34);
        ctx.lineTo(30, 24);
        ctx.lineTo(8, 18);
        ctx.lineTo(0, 28);
        ctx.lineTo(-8, 18);
        ctx.lineTo(-30, 24);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#fde047';
        ctx.fillRect(-5, 22, 10, 12);
        ctx.restore();
      }

      // Top timer
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('방공망 돌파: ' + Math.max(0, 30 - g3.elapsed).toFixed(1) + 's', W / 2, 58);
      ctx.textAlign = 'left';

      // Flare Button on Canvas bottom-right
      const bx = W - 260, by = H - 105, bw = 225, bh = 72;
      ctx.fillStyle = g3.flareCd > 0 ? '#334155' : '#f59e0b';
      ctx.fillRect(bx, by, bw, bh);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.strokeRect(bx, by, bw, bh);
      ctx.fillStyle = g3.flareCd > 0 ? '#94a3b8' : '#0f172a';
      ctx.font = 'bold 24px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(g3.flareCd > 0 ? '플레어 ' + g3.flareCd.toFixed(1) + 's' : '플레어 [F/Space]', bx + bw / 2, by + 44);
      ctx.textAlign = 'left';
    }
  }

  // ==================== COMMON LOOP & OVERLAYS ====================
  function startCurrentGame() {
    score = 0;
    combo = 0;
    maxCombo = 0;
    particles = [];
    popups = [];
    resultInfo = null;
    state = 'playing';
    if (currentGame === 'timing') initGame1();
    else if (currentGame === 'defense') initGame2();
    else if (currentGame === 'survive') initGame3();
    ensureAudio();
    updateHud();
  }

  function step(ts) {
    if (!lastTime) lastTime = ts;
    const rawDt = Math.min(0.05, (ts - lastTime) / 1000);
    lastTime = ts;

    let dt = rawDt;
    if (hitStop > 0) {
      hitStop -= rawDt;
      dt = 0;
    }

    if (shakeTime > 0) {
      shakeTime -= rawDt;
      if (shakeTime <= 0) shakeMag = 0;
    }

    if (state === 'playing' && dt > 0) {
      if (currentGame === 'timing') updateGame1(dt);
      else if (currentGame === 'defense') updateGame2(dt);
      else if (currentGame === 'survive') updateGame3(dt);
    }

    // Update particles & popups
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.vy += p.gravity * rawDt;
      p.x += p.vx * rawDt;
      p.y += p.vy * rawDt;
      p.life -= rawDt;
      if (p.life <= 0) particles.splice(i, 1);
    }
    for (let i = popups.length - 1; i >= 0; i--) {
      const p = popups[i];
      p.y -= 55 * rawDt;
      p.life -= rawDt;
      if (p.life <= 0) popups.splice(i, 1);
    }

    // Draw
    ctx.save();
    if (shakeTime > 0) {
      ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    }

    if (currentGame === 'timing') drawGame1();
    else if (currentGame === 'defense') drawGame2();
    else if (currentGame === 'survive') drawGame3();

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
    }
    ctx.globalAlpha = 1;

    // Popups
    ctx.textAlign = 'center';
    for (const p of popups) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.font = 'bold ' + Math.round(28 * p.scale) + 'px sans-serif';
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'left';

    // Idle Overlay
    if (state === 'idle') {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.72)';
      ctx.fillRect(0, 0, W, H);
      ctx.textAlign = 'center';
      ctx.fillStyle = '#38bdf8';
      ctx.font = 'bold 54px sans-serif';
      ctx.fillText(GAME_META[currentGame][mode].title, W / 2, H / 2 - 70);
      ctx.fillStyle = '#cbd5e1';
      ctx.font = '28px sans-serif';
      ctx.fillText(GAME_META[currentGame][mode].desc, W / 2, H / 2 - 5);

      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(W / 2 - 160, H / 2 + 55, 320, 76);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 32px sans-serif';
      ctx.fillText('게임 시작 (클릭)', W / 2, H / 2 + 104);
      ctx.textAlign = 'left';
    }

    // Result Card Overlay
    if (state === 'over' && resultInfo) {
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(0, 0, W, H);

      const cw = 640, ch = 500;
      const cx = W / 2 - cw / 2, cy = H / 2 - ch / 2;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(cx, cy, cw, ch);
      ctx.strokeStyle = resultInfo.grade === 'S' ? '#fbbf24' : '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(cx, cy, cw, ch);

      ctx.textAlign = 'center';
      ctx.fillStyle = resultInfo.won ? '#34d399' : '#f87171';
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(resultInfo.title, W / 2, cy + 70);

      const gCol = resultInfo.grade === 'S' ? '#fbbf24' : resultInfo.grade === 'A' ? '#38bdf8' : resultInfo.grade === 'B' ? '#34d399' : '#94a3b8';
      ctx.fillStyle = gCol;
      ctx.font = 'bold 116px sans-serif';
      ctx.fillText(resultInfo.grade + ' 등급', W / 2, cy + 205);

      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('최종 점수: ' + score + '   |   최대 콤보: ' + maxCombo, W / 2, cy + 290);

      if (resultInfo.isNewBest) {
        ctx.fillStyle = '#fbbf24';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText('★ NEW HIGH SCORE! ★', W / 2, cy + 338);
      }

      // Retry button
      ctx.fillStyle = '#22d3ee';
      ctx.fillRect(W / 2 - 170, cy + 380, 340, 74);
      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 30px sans-serif';
      ctx.fillText('즉시 재도전', W / 2, cy + 428);
      ctx.textAlign = 'left';
    }

    ctx.restore();
    rafId = requestAnimationFrame(step);
  }

  function toCanvasCoords(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * W,
      y: ((e.clientY - rect.top) / rect.height) * H
    };
  }

  function switchGame(id) {
    currentGame = id;
    state = 'idle';
    score = 0;
    combo = 0;
    particles = [];
    popups = [];
    resultInfo = null;
    if (id === 'timing') initGame1();
    else if (id === 'defense') initGame2();
    else if (id === 'survive') initGame3();

    Object.keys(elTabs).forEach(k => {
      const btn = elTabs[k];
      if (k === id) {
        btn.className = 'px-3.5 py-2 rounded-xl text-xs font-black bg-cyan-400 text-slate-950 shadow transition';
      } else {
        btn.className = 'px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-800 text-slate-300 hover:bg-slate-700 transition';
      }
    });
    updateHud();
  }

  function buildUI() {
    const view = document.getElementById('viewGame');
    if (!view) return;
    mode = detectMode();
    soundEnabled = detectSound();

    view.innerHTML = '' +
      '<canvas id="gameCanvas" class="hidden" width="480" height="300"></canvas>' +
      '<div class="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-3">' +
        '<div class="flex flex-wrap items-center justify-between gap-2">' +
          '<div class="flex flex-wrap items-center gap-2" id="pwGameTabs"></div>' +
          '<span id="pwModeBadge"></span>' +
        '</div>' +
        '<div class="flex flex-wrap items-center justify-between gap-3 bg-slate-950/70 border border-slate-800 rounded-xl px-4 py-2.5">' +
          '<div>' +
            '<h2 id="pwTitle" class="text-base font-black text-white"></h2>' +
            '<p id="pwDesc" class="text-xs text-slate-400"></p>' +
          '</div>' +
          '<div class="flex flex-wrap items-center gap-3">' +
            '<div class="text-xs font-extrabold text-amber-400">점수: <span id="pwScore">0</span></div>' +
            '<div class="text-xs font-extrabold text-cyan-400">콤보: <span id="pwCombo">0</span></div>' +
            '<div class="text-xs font-extrabold text-emerald-400">최고기록: <span id="pwBest">0</span></div>' +
            '<div id="pwStatus" class="text-xs font-bold text-slate-300 bg-slate-800 px-2.5 py-1 rounded-lg"></div>' +
            '<button id="pwStartBtn" type="button" class="px-3.5 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs transition">게임 시작</button>' +
          '</div>' +
        '</div>' +
        '<div class="relative w-full aspect-[16/10] bg-slate-950 rounded-xl overflow-hidden border border-slate-800">' +
          '<canvas id="pwArcadeCanvas" width="1440" height="900" class="w-full h-full block cursor-crosshair select-none touch-none"></canvas>' +
        '</div>' +
      '</div>';

    const tabsWrap = document.getElementById('pwGameTabs');
    ['timing', 'defense', 'survive'].forEach(id => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = GAME_META[id].tab;
      btn.addEventListener('click', () => switchGame(id));
      tabsWrap.appendChild(btn);
      elTabs[id] = btn;
    });

    elTitle = document.getElementById('pwTitle');
    elDesc = document.getElementById('pwDesc');
    elScore = document.getElementById('pwScore');
    elCombo = document.getElementById('pwCombo');
    elBest = document.getElementById('pwBest');
    elStatus = document.getElementById('pwStatus');
    elStartBtn = document.getElementById('pwStartBtn');
    elModeBadge = document.getElementById('pwModeBadge');
    canvas = document.getElementById('pwArcadeCanvas');
    ctx = canvas.getContext('2d');

    elStartBtn.addEventListener('click', startCurrentGame);

    canvas.addEventListener('pointerdown', (e) => {
      const pt = toCanvasCoords(e);
      pointer.down = true;
      pointer.x = pt.x;
      pointer.y = pt.y;
      ensureAudio();

      if (state === 'idle' || state === 'over') {
        startCurrentGame();
        return;
      }
      if (state === 'upgrade' && currentGame === 'defense') {
        for (let i = 0; i < 3; i++) {
          const cx = 150 + i * 400;
          if (pt.x >= cx && pt.x <= cx + 340 && pt.y >= 260 && pt.y <= 670) {
            applyUpgrade(i);
            return;
          }
        }
        return;
      }
      if (state === 'playing') {
        if (currentGame === 'timing') {
          triggerGame1Action();
        } else if (currentGame === 'defense') {
          if (g2.fireCd <= 0) {
            fireDefenseAt(pt.x, pt.y, false);
            g2.fireCd = 0.28 * g2.upgrades.rapid;
          }
        } else if (currentGame === 'survive' && mode === 'military') {
          if (pt.x >= W - 260 && pt.x <= W - 35 && pt.y >= H - 105 && pt.y <= H - 33) {
            triggerFlare();
          }
        }
      }
    });

    canvas.addEventListener('pointermove', (e) => {
      if (!pointer.down) return;
      const pt = toCanvasCoords(e);
      pointer.x = pt.x;
      pointer.y = pt.y;
    });

    window.addEventListener('pointerup', () => { pointer.down = false; });

    window.addEventListener('keydown', (e) => {
      keys[e.code] = true;
      if (view.classList.contains('hidden')) return;
      if (e.code === 'Space') {
        e.preventDefault();
        if (state === 'idle' || state === 'over') startCurrentGame();
        else if (currentGame === 'timing') triggerGame1Action();
        else if (currentGame === 'survive' && mode === 'military') triggerFlare();
      } else if (e.code === 'KeyF' && currentGame === 'survive' && mode === 'military') {
        triggerFlare();
      } else if (state === 'upgrade' && (e.code === 'Digit1' || e.code === 'Digit2' || e.code === 'Digit3')) {
        applyUpgrade(parseInt(e.code.replace('Digit', ''), 10) - 1);
      }
    });

    window.addEventListener('keyup', (e) => { keys[e.code] = false; });

    // Sync with index.html mode & sound buttons
    const btnCivil = document.getElementById('btnModeCivil');
    const btnMil = document.getElementById('btnModeMilitary');
    const btnSfx = document.getElementById('btnSoundToggle');
    if (btnCivil) btnCivil.addEventListener('click', () => { mode = 'civil'; switchGame(currentGame); });
    if (btnMil) btnMil.addEventListener('click', () => { mode = 'military'; switchGame(currentGame); });
    if (btnSfx) btnSfx.addEventListener('click', () => { setTimeout(() => { soundEnabled = detectSound(); }, 20); });

    switchGame('timing');
    if (!rafId) rafId = requestAnimationFrame(step);
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', buildUI);
  } else {
    buildUI();
  }
})();
