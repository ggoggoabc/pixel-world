// PIXEL WORLD — Great Plains 5 One-Tap Arcade Mini-Games
// ES Module imported dynamically by explore3d.js

const TITLE_STORAGE_KEY = 'pw_plains_title_v1';
const SCORES_STORAGE_KEY = 'pw_plains_mg_scores_v1';

const GAME_META = {
  baseball: {
    title: '⚾ 홈런 더비 5구',
    sub: '공이 홈플레이트 스위트스팟에 올 때 탭하거나 Space!',
    badge: '⚾ 홈런왕',
    goalLabel: '200m',
    unit: 'm',
    actionLabel: '⚾ 스윙! (Space)',
    clearScore: 200,
  },
  fishing: {
    title: '🎣 강가 황금 찌낚시',
    sub: '찌가 출렁이며 [!] 신호가 뜨면 0.65초 안에 챔질!',
    badge: '🎣 강태공',
    goalLabel: '250pt',
    unit: 'pt',
    actionLabel: '🎣 챔질! (Space)',
    clearScore: 250,
  },
  observatory: {
    title: '🔭 천문대 별똥별 포착',
    sub: '별똥별이 중앙 타겟 링 안에 들어올 때 탭!',
    badge: '🔭 별지기',
    goalLabel: '300pt',
    unit: 'pt',
    actionLabel: '🔭 촬영! (Space)',
    clearScore: 300,
  },
  gundam: {
    title: '🤖 건담 출격 시퀀스',
    sub: '움직이는 게이지가 녹색 크리티컬 존에 있을 때 3회 점화!',
    badge: '🤖 파일럿',
    goalLabel: '3/3 점화',
    unit: '회',
    actionLabel: '⚡ 점화! (Space)',
    clearScore: 3,
  },
  harvest: {
    title: '🌾 황금 수확 & 꿀 러시',
    sub: '황금 밀·꿀단지를 탭(+100)! 말벌은 피하세요(-80)',
    badge: '🌾 수확왕',
    goalLabel: '400pt',
    unit: 'pt',
    actionLabel: '🌾 빠른 수확! (터치)',
    clearScore: 400,
  },
  airport: {
    title: '✈️ 벙커 국제공항 이륙 시퀀스',
    sub: '연타해 가속 후 녹색 ROTATE! 구간에서 탭해 이륙하세요!',
    badge: '✈️ 파일럿 에이스',
    goalLabel: '300m',
    unit: 'm',
    actionLabel: '🚀 가속 / ROTATE! (Space)',
    clearScore: 300,
  },
};

let activeSession = null;

export function getEquippedPlainsTitle() {
  try {
    return localStorage.getItem(TITLE_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function getPlainsMiniGameScores() {
  try {
    const raw = localStorage.getItem(SCORES_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveBestScore(gameKey, score) {
  const scores = getPlainsMiniGameScores();
  const prev = Number(scores[gameKey] || 0);
  const isNew = score > prev;
  if (isNew) {
    scores[gameKey] = score;
    try {
      localStorage.setItem(SCORES_STORAGE_KEY, JSON.stringify(scores));
    } catch {}
  }
  return { best: Math.max(prev, score), isNew };
}

function saveEquippedTitle(badge) {
  try {
    localStorage.setItem(TITLE_STORAGE_KEY, badge);
  } catch {}
}

function el(id) {
  return document.getElementById(id);
}

function cleanupSession() {
  if (!activeSession) return;
  const s = activeSession;
  activeSession = null;
  if (s.rafId != null) cancelAnimationFrame(s.rafId);
  s.timers.forEach((id) => clearTimeout(id));
  s.intervals.forEach((id) => clearInterval(id));
  s.listeners.forEach(([target, evt, fn, opts]) => {
    try {
      target.removeEventListener(evt, fn, opts);
    } catch {}
  });
}

function makeCanvas(stage, width = 360, height = 225) {
  stage.innerHTML = '';
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  canvas.style.cssText = 'width:100%;height:100%;max-height:260px;display:block;border-radius:10px;touch-action:manipulation;background:#0f172a;user-select:none;';
  stage.appendChild(canvas);
  return { canvas, ctx: canvas.getContext('2d') };
}

function setScoreBar(scoreBar, items) {
  if (!scoreBar) return;
  scoreBar.innerHTML = items
    .map(
      ([label, val, color]) =>
        `<span style="display:inline-flex;align-items:center;gap:4px;padding:3px 8px;border-radius:6px;background:rgba(15,23,42,0.85);border:1px solid #334155;font-size:12px;font-weight:800;color:#cbd5e1;">${label} <b style="color:${color || '#facc15'};">${val}</b></span>`
    )
    .join(' ');
}

export function openPlainsMiniGame(gameKey, opts = {}) {
  const key = GAME_META[gameKey] ? gameKey : 'baseball';
  const meta = GAME_META[key];
  const modal = el('plainsMiniGameModal');
  const titleEl = el('pmgTitle');
  const subEl = el('pmgSub');
  const scoreBar = el('pmgScoreBar');
  const stage = el('pmgStage');
  const actionBtn = el('pmgActionBtn');
  const resultBox = el('pmgResultBox');
  const closeBtn = el('btnClosePmgModal');

  if (!modal || !stage) {
    console.warn('[plains-minigames] Modal DOM missing');
    return;
  }

  cleanupSession();

  const playSfx = typeof opts.playSfx === 'function' ? opts.playSfx : () => {};
  const session = {
    gameKey: key,
    ended: false,
    rafId: null,
    timers: [],
    intervals: [],
    listeners: [],
    onAction: null,
  };
  activeSession = session;

  const listen = (target, evt, fn, listenOpts) => {
    target.addEventListener(evt, fn, listenOpts);
    session.listeners.push([target, evt, fn, listenOpts]);
  };
  const setTimer = (fn, ms) => {
    const id = setTimeout(() => {
      if (activeSession === session) fn();
    }, ms);
    session.timers.push(id);
    return id;
  };
  const setEvery = (fn, ms) => {
    const id = setInterval(() => {
      if (activeSession === session) fn();
    }, ms);
    session.intervals.push(id);
    return id;
  };

  modal.classList.remove('hidden');
  if (titleEl) titleEl.textContent = meta.title;
  if (subEl) subEl.textContent = meta.sub;
  if (resultBox) {
    resultBox.classList.add('hidden');
    resultBox.style.display = 'none';
    resultBox.innerHTML = '';
  }
  if (actionBtn) {
    actionBtn.textContent = meta.actionLabel;
    actionBtn.disabled = false;
    actionBtn.style.opacity = '1';
    actionBtn.style.display = '';
  }

  const closeModal = () => {
    cleanupSession();
    modal.classList.add('hidden');
    opts.onClose?.();
  };

  if (closeBtn) {
    listen(closeBtn, 'click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeModal();
    });
  }

  const finishRound = (finalScore, summaryLine) => {
    if (session.ended || activeSession !== session) return;
    session.ended = true;
    if (session.rafId != null) {
      cancelAnimationFrame(session.rafId);
      session.rafId = null;
    }
    session.timers.forEach((id) => clearTimeout(id));
    session.intervals.forEach((id) => clearInterval(id));
    session.timers = [];
    session.intervals = [];

    const cleared = finalScore >= meta.clearScore;
    const { best, isNew } = saveBestScore(key, finalScore);

    if (cleared) {
      saveEquippedTitle(meta.badge);
      playSfx('enter');
      try {
        opts.onTitleUnlocked?.(meta.badge);
      } catch {}
    } else {
      playSfx('lock');
    }

    if (actionBtn) {
      actionBtn.disabled = true;
      actionBtn.style.opacity = '0.45';
    }

    if (resultBox) {
      resultBox.classList.remove('hidden');
      resultBox.style.display = 'block';
      resultBox.innerHTML = `
        <div style="text-align:center;padding:12px;border-radius:10px;background:${cleared ? 'rgba(16,185,129,0.16)' : 'rgba(245,158,11,0.14)'};border:1px solid ${cleared ? '#10b981' : '#f59e0b'};">
          <div style="font-size:16px;font-weight:900;color:${cleared ? '#6ee7b7' : '#fcd34d'};margin-bottom:4px;">
            ${cleared ? `🎉 클리어! 칭호 획득: ${meta.badge}` : `😅 아쉬워요! 목표 ${meta.goalLabel}`}
          </div>
          <div style="font-size:13px;color:#e2e8f0;font-weight:700;margin-bottom:6px;">
            ${summaryLine || `기록: ${finalScore}${meta.unit}`} · 최고 ${best}${meta.unit}${isNew ? ' <span style="color:#facc15;">NEW!</span>' : ''}
          </div>
          ${cleared ? `<div style="font-size:11px;color:#93c5fd;margin-bottom:8px;">아바타 머리 위에 [${meta.badge}] 칭호가 장착되었습니다!</div>` : ''}
          <div style="display:flex;gap:8px;justify-content:center;flex-wrap:wrap;margin-top:8px;">
            <button type="button" id="pmgReplayBtn" style="padding:8px 16px;border-radius:8px;border:1px solid #38bdf8;background:#0284c7;color:#fff;font-weight:800;font-size:13px;cursor:pointer;">🔄 다시 도전</button>
            <button type="button" id="pmgDoneCloseBtn" style="padding:8px 16px;border-radius:8px;border:1px solid #475569;background:#1e293b;color:#e2e8f0;font-weight:800;font-size:13px;cursor:pointer;">닫기</button>
          </div>
        </div>
      `;
      const replayBtn = el('pmgReplayBtn');
      const doneCloseBtn = el('pmgDoneCloseBtn');
      if (replayBtn) listen(replayBtn, 'click', () => openPlainsMiniGame(key, opts));
      if (doneCloseBtn) listen(doneCloseBtn, 'click', closeModal);
    }
  };

  const triggerAction = () => {
    if (session.ended || activeSession !== session) return;
    if (typeof session.onAction === 'function') session.onAction();
  };

  if (actionBtn) {
    listen(actionBtn, 'click', (e) => {
      e.preventDefault();
      triggerAction();
    });
  }

  listen(window, 'keydown', (e) => {
    if (activeSession !== session) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      triggerAction();
    } else if (e.key === 'Escape') {
      closeModal();
    }
  });

  const bestNow = Number(getPlainsMiniGameScores()[key] || 0);

  // =========================================================================
  // 1) BASEBALL — ⚾ 홈런 더비 5구
  // =========================================================================
  if (key === 'baseball') {
    const { canvas, ctx } = makeCanvas(stage, 360, 225);
    let pitch = 0;
    const totalPitches = 5;
    let totalDist = 0;
    let ballX = 48;
    let ballY = 122;
    let speed = 3.6;
    let curve = 0;
    let pitchType = '직구';
    let phase = 'pitching'; // pitching | feedback
    let feedbackText = '';
    let feedbackColor = '#facc15';
    let swingAnim = 0;

    const sweetX = 286;
    const startNextPitch = () => {
      if (pitch >= totalPitches) {
        finishRound(totalDist, `총 비거리 ${totalDist}m`);
        return;
      }
      pitch++;
      ballX = 42;
      const isCurve = Math.random() < 0.45;
      pitchType = isCurve ? '커브' : '강속구';
      speed = isCurve ? 3.2 + Math.random() * 1.1 : 4.2 + Math.random() * 1.5;
      curve = isCurve ? (Math.random() < 0.5 ? 24 : -20) : 0;
      phase = 'pitching';
      setScoreBar(scoreBar, [
        ['구수', `${pitch}/${totalPitches}`, '#38bdf8'],
        ['총 비거리', `${totalDist}m`, '#facc15'],
        ['목표', meta.goalLabel, '#34d399'],
        ['최고', `${bestNow}m`, '#c4b5fd'],
      ]);
    };

    const swing = () => {
      if (phase !== 'pitching') return;
      phase = 'feedback';
      swingAnim = 1.0;
      const diff = Math.abs(ballX - sweetX);
      if (diff <= 16) {
        const dist = 120 + Math.round(Math.random() * 28);
        totalDist += dist;
        feedbackText = `💥 홈런! ${dist}m!`;
        feedbackColor = '#4ade80';
        playSfx('enter');
      } else if (diff <= 34) {
        const dist = 58 + Math.round(Math.random() * 32);
        totalDist += dist;
        feedbackText = `🔥 안타! ${dist}m`;
        feedbackColor = '#facc15';
        playSfx('blip');
      } else if (diff <= 56) {
        const dist = 18 + Math.round(Math.random() * 20);
        totalDist += dist;
        feedbackText = `⚡ 파울성 타구 ${dist}m`;
        feedbackColor = '#fb923c';
        playSfx('blip');
      } else {
        feedbackText = '❌ 헛스윙!';
        feedbackColor = '#f87171';
        playSfx('lock');
      }
      setScoreBar(scoreBar, [
        ['구수', `${pitch}/${totalPitches}`, '#38bdf8'],
        ['총 비거리', `${totalDist}m`, '#facc15'],
        ['목표', meta.goalLabel, '#34d399'],
        ['최고', `${bestNow}m`, '#c4b5fd'],
      ]);
      setTimer(startNextPitch, 780);
    };

    session.onAction = swing;
    listen(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      swing();
    });

    const loop = () => {
      if (session.ended || activeSession !== session) return;
      // Field background
      ctx.fillStyle = '#0b192c';
      ctx.fillRect(0, 0, 360, 145);
      ctx.fillStyle = '#14532d';
      ctx.fillRect(0, 145, 360, 80);
      // Lane stripe
      ctx.fillStyle = 'rgba(255,255,255,0.06)';
      ctx.fillRect(30, 96, 300, 52);

      // Sweet spot zone
      ctx.fillStyle = 'rgba(52,211,153,0.22)';
      ctx.fillRect(sweetX - 24, 86, 48, 72);
      ctx.strokeStyle = '#34d399';
      ctx.lineWidth = 2;
      ctx.strokeRect(sweetX - 24, 86, 48, 72);
      ctx.fillStyle = '#a7f3d0';
      ctx.font = 'bold 11px monospace';
      ctx.textAlign = 'center';
      ctx.fillText('HIT ZONE', sweetX, 80);

      // Home plate
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(sweetX - 10, 156, 20, 8);

      // Pitcher icon
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(28, 108, 16, 34);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(30, 94, 12, 12);

      // Batter & bat
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(sweetX + 26, 102, 18, 42);
      ctx.fillStyle = '#fde68a';
      ctx.fillRect(sweetX + 28, 88, 14, 12);
      ctx.save();
      ctx.translate(sweetX + 24, 118);
      ctx.rotate(swingAnim > 0 ? -0.9 : 0.7);
      ctx.fillStyle = '#d97706';
      ctx.fillRect(-38, -4, 40, 8);
      ctx.restore();
      if (swingAnim > 0) swingAnim = Math.max(0, swingAnim - 0.08);

      // Ball physics
      if (phase === 'pitching') {
        ballX += speed;
        const p = Math.min(1, Math.max(0, (ballX - 42) / (sweetX - 42)));
        ballY = 122 + Math.sin(p * Math.PI) * curve;
        if (ballX > 338) {
          phase = 'feedback';
          feedbackText = '💨 놓쳤다! 스트라이크!';
          feedbackColor = '#f87171';
          playSfx('lock');
          setTimer(startNextPitch, 700);
        }
      }

      // Draw baseball
      ctx.beginPath();
      ctx.arc(ballX, ballY, 10, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Pitch label
      ctx.fillStyle = '#7dd3fc';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(`구종: ${pitchType}`, 14, 24);

      if (phase === 'feedback' && feedbackText) {
        ctx.fillStyle = 'rgba(2,6,23,0.72)';
        ctx.fillRect(60, 26, 240, 34);
        ctx.fillStyle = feedbackColor;
        ctx.font = 'bold 18px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(feedbackText, 180, 49);
      }

      session.rafId = requestAnimationFrame(loop);
    };

    startNextPitch();
    loop();
    return;
  }

  // =========================================================================
  // 2) FISHING — 🎣 강가 황금 찌낚시
  // =========================================================================
  if (key === 'fishing') {
    const { canvas, ctx } = makeCanvas(stage, 360, 225);
    let cast = 0;
    const totalCasts = 3;
    let totalPt = 0;
    let state = 'waiting'; // waiting | bite | feedback
    let biteAt = 0;
    let lastMsg = '찌를 지켜보세요...';
    let lastColor = '#93c5fd';
    let ripple = 0;

    const refreshBar = () =>
      setScoreBar(scoreBar, [
        ['캐스팅', `${cast}/${totalCasts}`, '#38bdf8'],
        ['점수', `${totalPt}pt`, '#facc15'],
        ['목표', meta.goalLabel, '#34d399'],
        ['최고', `${bestNow}pt`, '#c4b5fd'],
      ]);

    const nextCast = () => {
      if (cast >= totalCasts) {
        finishRound(totalPt, `총 획득 ${totalPt}pt`);
        return;
      }
      cast++;
      state = 'waiting';
      lastMsg = '입질 대기 중...';
      lastColor = '#93c5fd';
      refreshBar();
      const delay = 1200 + Math.random() * 2000;
      setTimer(() => {
        if (state !== 'waiting') return;
        state = 'bite';
        biteAt = performance.now();
        lastMsg = '❗ 지금 당겨라! (!)';
        lastColor = '#facc15';
        playSfx('alert');
        setTimer(() => {
          if (state === 'bite') {
            state = 'feedback';
            lastMsg = '💨 물고기가 도망갔다...';
            lastColor = '#f87171';
            playSfx('lock');
            setTimer(nextCast, 800);
          }
        }, 650);
      }, delay);
    };

    const pull = () => {
      if (state === 'waiting') {
        state = 'feedback';
        lastMsg = '⚠️ 너무 빨랐어요!';
        lastColor = '#fb923c';
        playSfx('lock');
        setTimer(nextCast, 800);
        return;
      }
      if (state !== 'bite') return;
      state = 'feedback';
      const reactMs = Math.max(80, Math.round(performance.now() - biteAt));
      const r = Math.random();
      let catchName = '잉어';
      let pts = 100;
      if (r < 0.18 || reactMs < 210) {
        catchName = '고대 유물';
        pts = 500;
      } else if (r < 0.56) {
        catchName = '황금붕어';
        pts = 250;
      }
      totalPt += pts;
      lastMsg = `🎉 ${catchName} (+${pts}pt · ${reactMs}ms)`;
      lastColor = pts >= 250 ? '#4ade80' : '#facc15';
      playSfx('enter');
      refreshBar();
      setTimer(nextCast, 950);
    };

    session.onAction = pull;
    listen(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      pull();
    });

    const loop = (ts) => {
      if (session.ended || activeSession !== session) return;
      const t = ts * 0.001;
      // Sky & river
      ctx.fillStyle = '#0c192c';
      ctx.fillRect(0, 0, 360, 108);
      ctx.fillStyle = '#0369a1';
      ctx.fillRect(0, 108, 360, 117);
      // Pier deck
      ctx.fillStyle = '#78350f';
      ctx.fillRect(0, 96, 86, 16);
      ctx.fillStyle = '#92400e';
      ctx.fillRect(68, 106, 12, 34);
      // Rod & line
      ctx.strokeStyle = '#fde68a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(58, 92);
      ctx.lineTo(156, state === 'bite' ? 68 : 54);
      ctx.stroke();

      const bobY = state === 'bite' ? 148 + Math.sin(t * 28) * 9 : 138 + Math.sin(t * 3.2) * 3;
      ctx.strokeStyle = 'rgba(248,250,252,0.7)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(156, state === 'bite' ? 68 : 54);
      ctx.lineTo(205, bobY - 12);
      ctx.stroke();

      // Ripple rings
      if (state === 'bite') {
        ripple = (ripple + 2.4) % 44;
        ctx.strokeStyle = `rgba(250,204,21,${Math.max(0, 1 - ripple / 44)})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.ellipse(205, 144, 14 + ripple, 6 + ripple * 0.35, 0, 0, Math.PI * 2);
        ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(186,230,253,0.45)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(205, 144, 16 + Math.sin(t * 3) * 4, 5, 0, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Bobber
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(198, bobY - 14, 14, 10);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(198, bobY - 4, 14, 8);

      if (state === 'bite') {
        ctx.fillStyle = '#facc15';
        ctx.font = '900 34px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('!', 205, 108);
      }

      // Status banner
      ctx.fillStyle = 'rgba(2,6,23,0.72)';
      ctx.fillRect(28, 16, 304, 34);
      ctx.fillStyle = lastColor;
      ctx.font = 'bold 16px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(lastMsg, 180, 39);

      session.rafId = requestAnimationFrame(loop);
    };

    nextCast();
    session.rafId = requestAnimationFrame(loop);
    return;
  }

  // =========================================================================
  // 3) OBSERVATORY — 🔭 천문대 별똥별 포착
  // =========================================================================
  if (key === 'observatory') {
    const { canvas, ctx } = makeCanvas(stage, 360, 225);
    const cx = 180;
    const cy = 112;
    const targetR = 38;
    let timeLeft = 15.0;
    let score = 0;
    let combo = 0;
    let flashMsg = '';
    let flashTimer = 0;
    const stars = Array.from({ length: 34 }, () => ({
      x: Math.random() * 360,
      y: Math.random() * 225,
      r: 0.8 + Math.random() * 1.6,
    }));
    let meteors = [];

    const spawnMeteor = () => {
      const fromLeft = Math.random() < 0.5;
      meteors.push({
        x: fromLeft ? -18 : 378,
        y: cy + (Math.random() - 0.5) * 44,
        vx: (fromLeft ? 1 : -1) * (2.9 + Math.random() * 2.1),
        vy: (Math.random() - 0.5) * 0.9,
        hit: false,
      });
    };

    const refreshBar = () =>
      setScoreBar(scoreBar, [
        ['남은시간', `${Math.max(0, timeLeft).toFixed(1)}s`, '#38bdf8'],
        ['점수', `${score}pt`, '#facc15'],
        ['콤보', `${combo}x`, '#4ade80'],
        ['최고', `${bestNow}pt`, '#c4b5fd'],
      ]);

    const capture = () => {
      const hit = meteors.find((m) => !m.hit && Math.hypot(m.x - cx, m.y - cy) <= targetR + 12);
      if (hit) {
        hit.hit = true;
        combo++;
        const pts = 70 + combo * 20;
        score += pts;
        flashMsg = `✨ 포착! +${pts}pt (${combo}콤보)`;
        flashTimer = 0.65;
        playSfx('enter');
      } else {
        combo = 0;
        flashMsg = '빗나감!';
        flashTimer = 0.45;
        playSfx('blip');
      }
      refreshBar();
    };

    session.onAction = capture;
    listen(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      capture();
    });

    spawnMeteor();
    setEvery(spawnMeteor, 1450);

    let lastTs = performance.now();
    const loop = (ts) => {
      if (session.ended || activeSession !== session) return;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      timeLeft -= dt;
      if (flashTimer > 0) flashTimer -= dt;
      if (timeLeft <= 0) {
        refreshBar();
        finishRound(score, `별똥별 점수 ${score}pt`);
        return;
      }

      ctx.fillStyle = '#020617';
      ctx.fillRect(0, 0, 360, 225);

      // Background stars
      ctx.fillStyle = '#e2e8f0';
      stars.forEach((st) => {
        ctx.fillRect(st.x, st.y, st.r, st.r);
      });

      // Telescope reticle
      ctx.strokeStyle = 'rgba(56,189,248,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(cx, cy, 82, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(cx, cy, targetR, 0, Math.PI * 2);
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(cx - 56, cy);
      ctx.lineTo(cx + 56, cy);
      ctx.moveTo(cx, cy - 56);
      ctx.lineTo(cx, cy + 56);
      ctx.stroke();

      // Meteors
      meteors.forEach((m) => {
        m.x += m.vx;
        m.y += m.vy;
        if (m.hit) return;
        ctx.strokeStyle = 'rgba(250,204,21,0.7)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(m.x, m.y);
        ctx.lineTo(m.x - m.vx * 8, m.y - m.vy * 8);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(m.x, m.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = '#fef08a';
        ctx.fill();
      });
      meteors = meteors.filter((m) => !m.hit && m.x > -40 && m.x < 400);

      if (flashTimer > 0 && flashMsg) {
        ctx.fillStyle = '#4ade80';
        ctx.font = 'bold 16px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(flashMsg, cx, 32);
      }

      refreshBar();
      session.rafId = requestAnimationFrame(loop);
    };
    session.rafId = requestAnimationFrame(loop);
    return;
  }

  // =========================================================================
  // 4) GUNDAM — 🤖 건담 출격 시퀀스 (3-stage reactor ignition)
  // =========================================================================
  if (key === 'gundam') {
    const { canvas, ctx } = makeCanvas(stage, 360, 225);
    let stageNum = 1;
    let clearedCount = 0;
    let pos = 0.08;
    let dir = 1;
    let gaugeSpeed = 0.018;
    let zoneStart = 0.38;
    let zoneWidth = 0.24;
    let msg = 'STAGE 1 점화 준비!';
    let msgColor = '#7dd3fc';
    let locked = false;

    const refreshBar = () =>
      setScoreBar(scoreBar, [
        ['점화 단계', `${clearedCount}/3`, '#4ade80'],
        ['현재', `STAGE ${stageNum}`, '#facc15'],
        ['목표', meta.goalLabel, '#38bdf8'],
        ['최고', `${bestNow}/3`, '#c4b5fd'],
      ]);

    const ignite = () => {
      if (locked) return;
      const inZone = pos >= zoneStart && pos <= zoneStart + zoneWidth;
      if (inZone) {
        clearedCount++;
        playSfx('enter');
        if (clearedCount >= 3) {
          refreshBar();
          finishRound(3, '건담 리액터 3/3 점화 완료! 출격 승인!');
          return;
        }
        stageNum++;
        gaugeSpeed += 0.009;
        zoneWidth = Math.max(0.14, zoneWidth - 0.045);
        zoneStart = 0.18 + Math.random() * (0.64 - zoneWidth);
        msg = `🔥 점화 성공! STAGE ${stageNum} 가속!`;
        msgColor = '#4ade80';
        locked = true;
        refreshBar();
        setTimer(() => {
          locked = false;
        }, 420);
      } else {
        playSfx('lock');
        msg = '⚠️ 출력 불일치! 리액터 재시동 실패';
        msgColor = '#f87171';
        refreshBar();
        finishRound(clearedCount, `${clearedCount}/3 점화 성공 (재도전 가능)`);
      }
    };

    session.onAction = ignite;
    listen(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      ignite();
    });

    const loop = () => {
      if (session.ended || activeSession !== session) return;
      if (!locked) {
        pos += dir * gaugeSpeed;
        if (pos >= 1) {
          pos = 1;
          dir = -1;
        } else if (pos <= 0) {
          pos = 0;
          dir = 1;
        }
      }

      ctx.fillStyle = '#090f1d';
      ctx.fillRect(0, 0, 360, 225);

      // Reactor core visual
      const glowColor = clearedCount === 0 ? '#38bdf8' : clearedCount === 1 ? '#facc15' : '#4ade80';
      ctx.fillStyle = glowColor;
      ctx.beginPath();
      ctx.arc(180, 74, 28 + clearedCount * 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#0f172a';
      ctx.beginPath();
      ctx.arc(180, 74, 16, 0, Math.PI * 2);
      ctx.fill();

      // Status text
      ctx.fillStyle = msgColor;
      ctx.font = 'bold 15px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(msg, 180, 128);

      // Gauge bar
      const bx = 30;
      const by = 148;
      const bw = 300;
      const bh = 32;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(bx + zoneStart * bw, by, zoneWidth * bw, bh);
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 2;
      ctx.strokeRect(bx, by, bw, bh);

      // Indicator needle
      const nx = bx + pos * bw;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(nx - 4, by - 6, 8, bh + 12);

      // Stage lamps
      [0, 1, 2].forEach((idx) => {
        ctx.fillStyle = idx < clearedCount ? '#4ade80' : '#334155';
        ctx.fillRect(126 + idx * 42, 194, 28, 12);
      });

      session.rafId = requestAnimationFrame(loop);
    };

    refreshBar();
    session.rafId = requestAnimationFrame(loop);
    return;
  }

  // =========================================================================
  // 5) HARVEST — 🌾 황금 수확 & 꿀 러시 (3x3 grid pop-up)
  // =========================================================================
  if (key === 'airport') {
    // 6) AIRPORT — ✈️ 벙커 국제공항 이륙 시퀀스 (15s accelerate -> V1/ROTATE!)
    const { canvas, ctx } = makeCanvas(stage, 360, 225);
    let timeLeft = 15.0;
    let speedKt = 0; // 0 .. 310 kt
    let runwayPct = 0; // 0 .. 1
    let phase = 'accel'; // accel | rotate | climb
    let altitude = 0;
    let pitch = 0;
    let scrollX = 0;
    let banner = '연타해서 속도를 올리세요!';
    let bannerColor = '#7dd3fc';

    const refreshBar = () =>
      setScoreBar(scoreBar, [
        ['남은시간', `${Math.max(0, timeLeft).toFixed(1)}s`, '#38bdf8'],
        ['속도', `${Math.round(speedKt)}kt`, speedKt >= 195 && speedKt <= 265 ? '#4ade80' : '#facc15'],
        ['활주로', `${Math.round(runwayPct * 100)}%`, runwayPct > 0.8 ? '#f87171' : '#93c5fd'],
        ['최고', `${bestNow}m`, '#c4b5fd'],
      ]);

    const handleTakeoffTap = () => {
      if (phase === 'accel') {
        speedKt = Math.min(310, speedKt + 24);
        playSfx('blip');
        if (speedKt >= 195) {
          phase = 'rotate';
          banner = '🟢 V1! ROTATE! 지금 한 번 더 탭!';
          bannerColor = '#4ade80';
          if (actionBtn) actionBtn.textContent = '✈️ ROTATE! 기수 들기! (Space)';
          playSfx('alert');
        }
        refreshBar();
      } else if (phase === 'rotate') {
        // Sweet spot centered around speed 235kt & runway 0.55..0.88
        const sweetSpeed = Math.max(0, 1 - Math.abs(speedKt - 235) / 85);
        const runwayBonus = runwayPct >= 0.45 && runwayPct <= 0.92 ? 1.0 : 0.72;
        altitude = Math.round(Math.min(500, (190 + sweetSpeed * 280) * runwayBonus + Math.random() * 25));
        phase = 'climb';
        banner = altitude >= 300 ? `✈️ 완벽 이륙! 고도 ${altitude}m` : `⚠️ 저고도 이륙! ${altitude}m`;
        bannerColor = altitude >= 300 ? '#4ade80' : '#facc15';
        playSfx(altitude >= 300 ? 'enter' : 'lock');
        setTimer(() => finishRound(altitude, `이륙 고도 ${altitude}m`), 850);
      }
    };

    session.onAction = handleTakeoffTap;
    listen(canvas, 'pointerdown', (e) => {
      e.preventDefault();
      handleTakeoffTap();
    });

    let lastTs = performance.now();
    const loop = (ts) => {
      if (session.ended || activeSession !== session) return;
      const dt = Math.min(0.05, (ts - lastTs) / 1000);
      lastTs = ts;
      timeLeft -= dt;

      if (phase === 'accel' || phase === 'rotate') {
        // Natural gentle drag + runway progression
        speedKt = Math.max(0, speedKt - dt * 14);
        runwayPct = Math.min(1, runwayPct + dt * (0.045 + (speedKt / 280) * 0.14));
        scrollX = (scrollX + dt * (80 + speedKt * 1.4)) % 60;
        if (phase === 'rotate') {
          speedKt = Math.min(310, speedKt + dt * 26);
        }
        if (runwayPct >= 1) {
          altitude = Math.round(Math.min(220, speedKt * 0.65));
          phase = 'climb';
          banner = '❌ 활주로 끝 도달! 오버런!';
          bannerColor = '#f87171';
          playSfx('lock');
          setTimer(() => finishRound(altitude, `활주로 이탈 · 고도 ${altitude}m`), 700);
        } else if (timeLeft <= 0) {
          altitude = Math.round(Math.min(200, speedKt * 0.6));
          finishRound(altitude, `시간 종료 · 고도 ${altitude}m`);
          return;
        }
      } else if (phase === 'climb') {
        pitch = Math.min(0.45, pitch + dt * 1.1);
        scrollX = (scrollX + dt * 260) % 60;
      }

      // Sky & horizon
      ctx.fillStyle = '#071426';
      ctx.fillRect(0, 0, 360, 140);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, 140, 360, 85);

      // Runway stripes & edge lights
      for (let x = -scrollX; x < 380; x += 60) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(x, 178, 32, 6);
        ctx.fillStyle = phase === 'rotate' ? '#4ade80' : '#38bdf8';
        ctx.fillRect(x + 12, 144, 8, 5);
        ctx.fillStyle = '#facc15';
        ctx.fillRect(x + 12, 214, 8, 5);
      }

      // ROTATE speed gauge
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(28, 16, 304, 18);
      ctx.fillStyle = '#10b981';
      ctx.fillRect(28 + (195 / 310) * 304, 16, ((265 - 195) / 310) * 304, 18);
      ctx.fillStyle = phase === 'rotate' ? '#4ade80' : '#38bdf8';
      ctx.fillRect(28, 16, Math.min(1, speedKt / 310) * 304, 18);
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2;
      ctx.strokeRect(28, 16, 304, 18);

      // Voxel Jet
      const jetY = phase === 'climb' ? 148 - pitch * 175 : 150;
      ctx.save();
      ctx.translate(108, jetY);
      ctx.rotate(-pitch);
      // Fuselage
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(-34, -10, 66, 16);
      // Cyan stripe & cockpit
      ctx.fillStyle = '#0ea5e9';
      ctx.fillRect(-30, -2, 58, 5);
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(16, -9, 12, 7);
      // Tail fin
      ctx.fillStyle = '#0284c7';
      ctx.fillRect(-34, -26, 14, 16);
      // Wing & engine glow
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-6, 4, 22, 6);
      if (speedKt > 60) {
        ctx.fillStyle = speedKt >= 195 ? '#4ade80' : '#f59e0b';
        ctx.fillRect(-46 - Math.random() * 8, -4, 12, 6);
      }
      ctx.restore();

      // Banner
      ctx.fillStyle = 'rgba(2,6,23,0.72)';
      ctx.fillRect(36, 46, 288, 30);
      ctx.fillStyle = bannerColor;
      ctx.font = 'bold 14px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(banner, 180, 66);

      refreshBar();
      session.rafId = requestAnimationFrame(loop);
    };

    refreshBar();
    session.rafId = requestAnimationFrame(loop);
    return;
  }

  // =========================================================================
  // 5) HARVEST — 🌾 황금 수확 & 꿀 러시 (3x3 grid pop-up)
  // =========================================================================
  stage.innerHTML = '';
  if (actionBtn) {
    actionBtn.textContent = '🌾 칸을 직접 탭해 수확하세요!';
  }
  const grid = document.createElement('div');
  grid.style.cssText = 'display:grid;grid-template-columns:repeat(3,1fr);gap:8px;width:100%;max-width:340px;margin:0 auto;padding:8px;';
  stage.appendChild(grid);

  const cells = [];
  const slots = Array(9).fill(null); // null | 'wheat' | 'honey' | 'wasp'
  let score = 0;
  let timeLeft = 15.0;

  const refreshBar = () =>
    setScoreBar(scoreBar, [
      ['남은시간', `${Math.max(0, timeLeft).toFixed(1)}s`, '#38bdf8'],
      ['점수', `${score}pt`, '#facc15'],
      ['목표', meta.goalLabel, '#34d399'],
      ['최고', `${bestNow}pt`, '#c4b5fd'],
    ]);

  const paintCell = (idx) => {
    const btn = cells[idx];
    const kind = slots[idx];
    if (!btn) return;
    if (kind === 'wheat') {
      btn.textContent = '🌾';
      btn.style.background = 'rgba(234,179,8,0.28)';
      btn.style.borderColor = '#facc15';
    } else if (kind === 'honey') {
      btn.textContent = '🍯';
      btn.style.background = 'rgba(249,115,22,0.28)';
      btn.style.borderColor = '#fb923c';
    } else if (kind === 'wasp') {
      btn.textContent = '🐝';
      btn.style.background = 'rgba(239,68,68,0.28)';
      btn.style.borderColor = '#ef4444';
    } else {
      btn.textContent = '·';
      btn.style.background = '#0f172a';
      btn.style.borderColor = '#334155';
    }
  };

  const hitCell = (idx) => {
    if (session.ended || activeSession !== session) return;
    const kind = slots[idx];
    if (!kind) return;
    slots[idx] = null;
    if (kind === 'wasp') {
      score = Math.max(0, score - 80);
      playSfx('lock');
    } else {
      score += 100;
      playSfx('blip');
    }
    paintCell(idx);
    refreshBar();
  };

  for (let i = 0; i < 9; i++) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.style.cssText = 'height:68px;border-radius:10px;border:2px solid #334155;background:#0f172a;color:#e2e8f0;font-size:28px;cursor:pointer;touch-action:manipulation;user-select:none;';
    btn.textContent = '·';
    listen(btn, 'pointerdown', (e) => {
      e.preventDefault();
      hitCell(i);
    });
    cells.push(btn);
    grid.appendChild(btn);
  }

  session.onAction = () => {
    // Allow Space / big button to harvest any visible safe crop
    const safeIdx = slots.findIndex((k) => k === 'wheat' || k === 'honey');
    if (safeIdx >= 0) hitCell(safeIdx);
  };

  const spawnTick = () => {
    const empties = [];
    for (let i = 0; i < 9; i++) if (!slots[i]) empties.push(i);
    if (!empties.length) return;
    const pick = empties[Math.floor(Math.random() * empties.length)];
    const r = Math.random();
    slots[pick] = r < 0.25 ? 'wasp' : r < 0.62 ? 'wheat' : 'honey';
    paintCell(pick);
    setTimer(() => {
      if (slots[pick]) {
        slots[pick] = null;
        paintCell(pick);
      }
    }, 1150);
  };

  spawnTick();
  setEvery(spawnTick, 520);
  setEvery(() => {
    timeLeft = Math.max(0, timeLeft - 0.1);
    refreshBar();
    if (timeLeft <= 0) {
      finishRound(score, `수확 점수 ${score}pt`);
    }
  }, 100);
  refreshBar();
}

if (typeof window !== 'undefined') {
  window.openPlainsMiniGame = openPlainsMiniGame;
}
