// pixel-world/explore3d.js — 100% Client-side 3rd-Person 3D Exploration Mode ("직접 걷기")

export function createExploreController(ctx) {
  const {
    THREE, scene, camera, renderer, controls, container, worldGroup,
    ambientLight, sun, rim, getState, makeVoxelPerson, makeVoxelCat,
    makeSprite, showSpeechBubble, playSfx, buildInterior, rebuildScene,
    resetCam, ZONES_BY_MODE, getHandle, getSlotLabel, isApproved,
    getWalkers, getGymAnimators, getZoneItems, clusterRoster, FACILITY_REGISTRY
  } = ctx;

  let active = false;
  let floor = 'surface'; // 'surface' | 'b1f' | 'c0' | 'c2' | 'c3' | 'c4' | 'c5' | 'sonar_b3f'
  let photoMode = false;
  let nickname = sessionStorage.getItem('pw_walk_nick') || '@방문자';

  let player = null;
  let yaw = 0;
  let pitch = 0.34;
  let vy = 0;
  let grounded = true;
  let walkPhase = 0;
  let velX = 0;
  let velZ = 0;

  let colliders = [];
  let interactables = [];
  let heartParticles = [];
  let ambientAnimators = [];
  let emojiPopups = [];
  let neonTrails = [];
  let sonarWaves = [];
  let cyanParticles = [];
  let mapBounds = { minX: -39, maxX: 39, minZ: -39, maxZ: 39 };
  let nearestInteract = null;
  let minimapFrame = 0;

  // Zone Buffs & Vehicle State
  let gymZones = [];
  let rollerZones = [];
  let gymBuffEnd = 0;
  let gymLastTriggerAt = 0;
  let rollerGraceEnd = 0;
  let rollerActive = false;
  let lastTrailAt = 0;
  let jeepMounted = false;
  let jeepMesh = null;
  let titleSprite = null;
  let equippedTitle = '';
  try { equippedTitle = localStorage.getItem('pw_plains_title_v1') || ''; } catch (_) {}
  let plainsMiniGamesMod = null;
  let jeepGates = [];
  let jeepGateState = { nextIdx: 0, startTime: 0, active: false };
  let parkourPlatforms = [];
  let parkourState = { active: false, startTime: 0, checkpoint: 0, completed: false };
  let bouncePads = [];
  let lastBounceAt = 0;
  let goldenCoins = [];
  let collectedCoinIds = new Set();
  try {
    const rawCoins = JSON.parse(localStorage.getItem('pw_plains_coins_v1') || '[]');
    if (Array.isArray(rawCoins)) collectedCoinIds = new Set(rawCoins);
  } catch (_) {}

  // Emotes
  let emoteState = null; // { type: 'wave' | 'dance', endAt }
  const EMOJI_LIST = ['🔥', '❤️', '🫡', '🐱'];
  let emojiCycleIdx = 0;

  // B1F Reactor & B2F Blast Door
  let reactorAlertEnd = 0;
  let reactorAlertLight = null;
  let savedLighting = null;
  let b2fEyesGroup = null;
  let b2fEyesUntil = 0;
  let b2fDoorMesh = null;

  // Sonar Observatory Light & Contour Reveal
  let sonarPulseLight = null;
  let sonarRevealMeshes = [];
  let sonarRevealLabels = [];
  let sonarRevealUntil = 0;

  const keys = { w: false, a: false, s: false, d: false };
  let joyX = 0;
  let joyY = 0;
  let joyPointerId = null;
  let camPointerId = null;
  let camLastX = 0;
  let camLastY = 0;
  let toastTimer = null;

  const BASE_MOVE_SPEED = 7.4;

  const $ = (id) => document.getElementById(id);

  function normalizeNick(raw) {
    const s = String(raw || '').trim().replace(/\s+/g, '');
    if (!s) return '@방문자';
    return s.startsWith('@') ? s : '@' + s;
  }

  function showToast(msg, variant = 'warn', durationMs = 3000) {
    const el = $('walkToastBanner');
    if (!el) return;
    el.textContent = msg;
    if (variant === 'alert') {
      el.style.background = 'rgba(153,27,27,0.95)';
      el.style.borderColor = '#f87171';
      el.style.color = '#fef2f2';
    } else if (variant === 'sonar') {
      el.style.background = 'rgba(8,51,68,0.95)';
      el.style.borderColor = '#22d3ee';
      el.style.color = '#cffafe';
    } else if (variant === 'buff') {
      el.style.background = 'rgba(113,63,18,0.95)';
      el.style.borderColor = '#facc15';
      el.style.color = '#fef08a';
    } else {
      el.style.background = 'rgba(15,23,42,0.94)';
      el.style.borderColor = '#38bdf8';
      el.style.color = '#e0f2fe';
    }
    el.classList.remove('hidden');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, durationMs);
  }

  function clearWorldGroup() {
    while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
    const wList = getWalkers ? getWalkers() : [];
    const gList = getGymAnimators ? getGymAnimators() : [];
    if (Array.isArray(wList)) wList.length = 0;
    if (Array.isArray(gList)) gList.length = 0;
    colliders = [];
    interactables = [];
    heartParticles = [];
    ambientAnimators = [];
    emojiPopups = [];
    neonTrails = [];
    sonarWaves = [];
    cyanParticles = [];
    gymZones = [];
    rollerZones = [];
    nearestInteract = null;
    reactorAlertLight = null;
    b2fEyesGroup = null;
    b2fDoorMesh = null;
    sonarPulseLight = null;
    sonarRevealMeshes = [];
    sonarRevealLabels = [];
    sonarRevealUntil = 0;
    jeepMesh = null;
    jeepGates = [];
    jeepGateState = { nextIdx: 0, startTime: 0, active: false };
    parkourPlatforms = [];
    parkourState = { active: false, startTime: 0, checkpoint: 0, completed: false };
    bouncePads = [];
    goldenCoins = [];
    titleSprite = null;
  }

  function addCollider(cx, cz, w, d) {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5
    });
  }

  // 지상 1F 대평원 지형 높이 계산 (계단, 언덕, 다리, 발사대, 부두, 점프맵 공중 발판)
  function getSurfaceHeight(x, z, curY = null) {
    if (floor !== 'surface') return 0;

    // 0. 하늘 점프맵 공중 발판 (curY가 발판 상단 근처/위일 때만 착지 허용 -> 아래로 자유롭게 통과 가능)
    let bestPlatY = -1;
    if (curY !== null && parkourPlatforms.length) {
      for (let i = 0; i < parkourPlatforms.length; i++) {
        const p = parkourPlatforms[i];
        const hw = p.w * 0.5 + 0.25;
        const hd = p.d * 0.5 + 0.25;
        if (Math.abs(x - p.x) <= hw && Math.abs(z - p.z) <= hd && curY >= p.y - 0.55) {
          if (p.y > bestPlatY) bestPlatY = p.y;
        }
      }
      if (bestPlatY >= 0) return bestPlatY;
    }

    // 1. 중앙 벙커 해치 외곽 계단/단상
    if (Math.abs(x) <= 3.3 && Math.abs(z) <= 3.3) {
      return 0.28;
    }

    // 2. 원목 강 다리 (x = -24.8 .. -16.2, z = -2.3 .. 2.3)
    if (x >= -24.8 && x <= -16.2 && z >= -2.3 && z <= 2.3) {
      const dx = Math.abs(x + 20.5);
      if (dx > 3.6) return Math.max(0.05, 0.36 * (1 - (dx - 3.6) / 0.85));
      return 0.36;
    }

    // 3. 천문대 3단 테라스 언덕 + 전면 나무 계단 (-22, -24)
    if (x >= -23.4 && x <= -20.6 && z >= -18.5 && z <= -15.6) {
      // 앞쪽 계단 슬로프 (z: -15.6 -> -18.5 에서 높이 0 -> 2.0)
      const prog = Math.max(0, Math.min(1, (-15.6 - z) / 2.9));
      return prog * 2.0;
    }
    const hdx = Math.abs(x + 22);
    const hdz = Math.abs(z + 24);
    if (hdx <= 3.2 && hdz <= 3.2) return 2.0;
    if (hdx <= 4.4 && hdz <= 4.4) return 1.4;
    if (hdx <= 5.6 && hdz <= 5.6) return 0.7;

    // 4. 대형냉각탑 수조 기단
    if (x >= -11.7 && x <= -0.3 && z >= -30.7 && z <= -25.3) return 0.35;

    // 5. 건담 발사대 콘크리트 패드 (24, -12, 9x9)
    if (x >= 19.5 && x <= 28.5 && z >= -16.5 && z <= -7.5) return 0.34;

    // 6. 강가 낚시터 원목 부두 (x = -19..-14.5, z = 16.5..19.5)
    if (x >= -19.0 && x <= -14.5 && z >= 16.5 && z <= 19.5) return 0.26;

    return 0;
  }

  function makeFollowPowerSign(scaleW = 5.4) {
    const winCfg = typeof window !== 'undefined' ? window.FOLLOW_POWER_CONFIG : null;
    const liveMembers = Number(
      getState?.()?.members ??
      (typeof window !== 'undefined' && window.ADMIN_CONFIG?.civil?.members) ??
      winCfg?.current ??
      161
    );
    const cfg = {
      current: liveMembers,
      target: Number(winCfg?.target || (liveMembers < 300 ? 300 : 500)),
      dDayLabel: winCfg?.dDayLabel || `D-${Math.max(0, (liveMembers < 300 ? 300 : 500) - liveMembers)}`,
      nextUnlockTitle: winCfg?.nextUnlockTitle || '300명: 지진 테스트 · 500명: B3F 확장 구역 개방'
    };
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 148;
    const g = c.getContext('2d');
    g.fillStyle = '#091120';
    g.fillRect(0, 0, 512, 148);
    g.strokeStyle = '#facc15';
    g.lineWidth = 6;
    g.strokeRect(4, 4, 504, 140);
    g.fillStyle = '#fde047';
    g.font = 'bold 26px sans-serif';
    g.textAlign = 'center';
    g.fillText(`⚡ 팔로우 전력선 · ${cfg.current} / ${cfg.target} (${cfg.dDayLabel})`, 256, 40);

    // 게이지 바
    const pct = cfg.target > 0 ? Math.min(1, Math.max(0, cfg.current / cfg.target)) : 0;
    g.fillStyle = '#1e293b';
    g.fillRect(36, 58, 440, 22);
    g.fillStyle = '#10b981';
    g.fillRect(36, 58, Math.round(440 * pct), 22);
    g.strokeStyle = '#38bdf8';
    g.lineWidth = 2;
    g.strokeRect(36, 58, 440, 22);

    g.fillStyle = '#a7f3d0';
    g.font = 'bold 20px sans-serif';
    g.fillText('팔로우 전력선으로 방에 불이 켜집니다', 256, 108);
    g.fillStyle = '#bae6fd';
    g.font = 'bold 17px sans-serif';
    g.fillText(`🎯 ${String(cfg.nextUnlockTitle || '').slice(0, 34)}`, 256, 134);

    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(scaleW, scaleW * (148 / 512), 1);
    return sp;
  }

  function buildJeepModel() {
    const jg = new THREE.Group();
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55, metalness: 0.2 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const bumperMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.7 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const tailMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });

    const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.48, 2.35), oliveMat);
    chassis.position.set(0, 0.42, 0);
    jg.add(chassis);
    const hood = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.36, 0.85), oliveMat);
    hood.position.set(0, 0.76, 0.68);
    jg.add(hood);
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.18, 0.18), bumperMat);
    bumper.position.set(0, 0.38, 1.22);
    jg.add(bumper);
    const windshield = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.54, 0.08), glassMat);
    windshield.position.set(0, 1.05, 0.34);
    windshield.rotation.x = -0.22;
    jg.add(windshield);
    // 롤바
    [-0.64, 0.64].forEach((rx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.78, 0.1), darkMat);
      post.position.set(rx, 1.02, -0.75);
      jg.add(post);
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.1, 0.1), darkMat);
    topBar.position.set(0, 1.4, -0.75);
    jg.add(topBar);
    // 전조등 & 후미등
    [-0.46, 0.46].forEach((lx) => {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), lightMat);
      hl.position.set(lx, 0.68, 1.12);
      jg.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), tailMat);
      tl.position.set(lx, 0.56, -1.18);
      jg.add(tl);
    });
    // 바퀴 4개
    const wheels = [];
    [[-0.78, 0.72], [0.78, 0.72], [-0.78, -0.72], [0.78, -0.72]].forEach(([wx, wz]) => {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 10), darkMat);
      w.rotation.z = Math.PI / 2;
      w.position.set(wx, 0.32, wz);
      jg.add(w);
      wheels.push(w);
    });
    jg.userData.wheels = wheels;
    return jg;
  }

  function setJeepMounted(mounted) {
    const canMount = mounted && floor === 'surface';
    jeepMounted = canMount;
    if (player) {
      if (canMount) {
        if (!jeepMesh) jeepMesh = buildJeepModel();
        if (!jeepMesh.parent) player.add(jeepMesh);
        player.userData.isRidingJeep = true;
      } else {
        if (jeepMesh && jeepMesh.parent) jeepMesh.parent.remove(jeepMesh);
        player.userData.isRidingJeep = false;
      }
    }
    const btn = $('btnWalkJeep');
    if (btn) {
      btn.classList.toggle('hidden', floor !== 'surface');
      btn.textContent = jeepMounted ? '🚶 지프 하차' : '🚙 지프 탑승';
      btn.style.borderColor = jeepMounted ? '#facc15' : '#34d399';
      btn.style.color = jeepMounted ? '#fef08a' : '#a7f3d0';
    }
  }

  function toggleJeep() {
    if (!active) return false;
    if (floor !== 'surface') {
      showToast('🚙 지프는 지상 대평원에서만 탑승할 수 있습니다!', 'warn', 2200);
      return false;
    }
    setJeepMounted(!jeepMounted);
    playSfx(jeepMounted ? 'enter' : 'blip');
    showToast(jeepMounted ? '🚙 지프 탑승 완료! 대평원을 질주해 보세요! (이속 1.9x)' : '🚶 지프에서 하차했습니다.', jeepMounted ? 'buff' : 'info', 2200);
    window.trackPWEvent?.('jeep_toggle', { mounted: jeepMounted });
    return jeepMounted;
  }

  function isMiniGameModalOpen() {
    const modal = $('plainsMiniGameModal');
    return !!(modal && !modal.classList.contains('hidden'));
  }

  function updatePlayerTitleBadge(badge) {
    const clean = String(badge || '').trim();
    equippedTitle = clean;
    if (!player) return;
    if (titleSprite && titleSprite.parent) {
      titleSprite.parent.remove(titleSprite);
      if (titleSprite.material?.map) titleSprite.material.map.dispose();
      titleSprite.material?.dispose();
    }
    titleSprite = null;
    if (!clean) return;
    titleSprite = makeSprite(clean, '#fde047', 'rgba(113,63,18,0.92)', 2.55);
    titleSprite.position.set(0, 2.75, 0);
    player.add(titleSprite);
  }

  async function launchMiniGame(gameKey) {
    if (!gameKey) return false;
    keys.w = keys.a = keys.s = keys.d = false;
    joyX = joyY = 0;
    try {
      if (!plainsMiniGamesMod) {
        plainsMiniGamesMod = await import('./plains-minigames.js?v=20261226_v42');
      }
      if (typeof plainsMiniGamesMod.openPlainsMiniGame === 'function') {
        plainsMiniGamesMod.openPlainsMiniGame(gameKey, {
          nickname,
          playSfx,
          onTitleUnlocked: (badge) => {
            updatePlayerTitleBadge(badge);
            if (badge) {
              showToast(`🏆 칭호 획득 & 장착: ${badge}`, 'buff', 3200);
            }
          }
        });
        window.trackPWEvent?.('plains_minigame_open', { gameKey });
        return true;
      }
    } catch (err) {
      console.warn('[launchMiniGame] failed:', err);
      showToast('⚠️ 미니게임을 불러오지 못했습니다. 잠시 후 다시 시도해 주세요.', 'alert', 3000);
    }
    return false;
  }

  function spawnPlayer(x, z, faceYaw = Math.PI) {
    if (player && player.parent) player.parent.remove(player);
    player = makeVoxelPerson(nickname, 'civil', {
      tag: nickname,
      topColor: 0x38bdf8,
      bottomColor: 0x0f172a,
      accentColor: 0xfacc15,
      sporty: true
    });
    const baseH = floor === 'surface' ? getSurfaceHeight(x, z) : 0;
    player.position.set(x, baseH, z);
    player.rotation.y = faceYaw;
    worldGroup.add(player);

    try {
      const saved = localStorage.getItem('pw_plains_title_v1') || '';
      equippedTitle = saved;
    } catch (_) {}
    if (equippedTitle) {
      updatePlayerTitleBadge(equippedTitle);
    }

    if (jeepMounted && floor === 'surface') {
      setJeepMounted(true);
    } else {
      setJeepMounted(false);
    }

    yaw = 0;
    vy = 0;
    velX = 0;
    velZ = 0;
    grounded = true;
    const dist = floor === 'surface' ? 8.2 : 6.6;
    camera.position.set(
      x + Math.sin(yaw) * Math.cos(pitch) * dist,
      baseH + 1.5 + Math.sin(pitch) * dist,
      z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    camera.lookAt(x, baseH + 1.35, z);
  }

  function makeGrassTexture() {
    const c = document.createElement('canvas');
    c.width = 256;
    c.height = 256;
    const g = c.getContext('2d');
    g.fillStyle = '#22c55e';
    g.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 16; y++) {
      for (let x = 0; x < 16; x++) {
        const idx = (x * 7 + y * 13) % 5;
        g.fillStyle = idx === 0 ? '#16a34a' : idx === 1 ? '#4ade80' : '#22c55e';
        g.fillRect(x * 16, y * 16, 15, 15);
      }
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(14, 14);
    tex.magFilter = THREE.NearestFilter;
    return tex;
  }

  function updateContextualHudButtons() {
    const btnJeep = $('btnWalkJeep');
    const btnSonar = $('btnSonarScan3D');
    if (btnJeep) {
      btnJeep.classList.toggle('hidden', floor !== 'surface' || !active);
    }
    if (btnSonar) {
      const showSonar = floor === 'sonar_b3f' && !photoMode;
      btnSonar.classList.toggle('hidden', !showSonar);
      if (active) {
        btnSonar.style.top = '68px';
        btnSonar.style.right = '6px';
        btnSonar.style.bottom = 'auto';
        btnSonar.style.left = 'auto';
        btnSonar.style.transform = 'none';
      } else {
        btnSonar.style.top = 'auto';
        btnSonar.style.right = 'auto';
        btnSonar.style.bottom = '42px';
        btnSonar.style.left = '50%';
        btnSonar.style.transform = 'translateX(-50%)';
      }
    }
  }

  function buildSurfaceWorld(spawnAt = [0, 4.6]) {
    clearWorldGroup();
    floor = 'surface';
    const badge = $('walkFloorBadge');
    if (badge) badge.textContent = '🌿 지상 1F 대평원';

    camera.fov = 60;
    camera.updateProjectionMatrix();
    scene.background = new THREE.Color(0x7dd3fc);
    scene.fog = new THREE.FogExp2(0xbae6fd, 0.008);
    ambientLight.color.setHex(0xffffff);
    ambientLight.intensity = 1.05;
    sun.color.setHex(0xfffbeb);
    sun.intensity = 1.45;
    rim.intensity = 0.5;

    mapBounds = { minX: -39, maxX: 39, minZ: -39, maxZ: 39 };

    // 1. 84x84 로우폴리 픽셀 초원 지반
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(84, 84),
      new THREE.MeshStandardMaterial({ map: makeGrassTexture(), roughness: 0.92 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = false;
    worldGroup.add(ground);

    // 3D 팔로우 전력선 전광판 (광장 우측 전방)
    const pBoardGroup = new THREE.Group();
    pBoardGroup.position.set(7.6, 0, -2.5);
    const pPole1 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    pPole1.position.set(-1.6, 1.1, 0);
    const pPole2 = new THREE.Mesh(new THREE.BoxGeometry(0.22, 2.2, 0.22), new THREE.MeshStandardMaterial({ color: 0x334155 }));
    pPole2.position.set(1.6, 1.1, 0);
    pBoardGroup.add(pPole1, pPole2);
    const pSprite = makeFollowPowerSign(5.4);
    pSprite.position.set(0, 2.65, 0);
    pBoardGroup.add(pSprite);
    worldGroup.add(pBoardGroup);
    addCollider(7.6, -2.5, 3.6, 0.8);

    // 구름 6개 (하늘 위 천천히 부유)
    const cloudMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.88 });
    [[-26, 22, -28], [-6, 24, -14], [18, 23, -24], [28, 25, 8], [-16, 23, 22], [6, 22, 26]].forEach(([cx, cy, cz], ci) => {
      const cg = new THREE.Group();
      cg.position.set(cx, cy, cz);
      const b1 = new THREE.Mesh(new THREE.BoxGeometry(5.6, 1.3, 2.8), cloudMat);
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.1, 2.2), cloudMat);
      b2.position.set(0.6, 0.9, 0);
      cg.add(b1, b2);
      worldGroup.add(cg);
      ambientAnimators.push({ type: 'cloud', mesh: cg, baseX: cx, speed: 0.45 + (ci % 3) * 0.15, phase: ci * 1.3 });
    });

    // 방사형 돌길 포장 + 픽셀 가로등
    const pathMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.88 });
    const makePath = (x1, z1, x2, z2, w = 2.4) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, len), pathMat);
      m.position.set((x1 + x2) * 0.5, 0.03, (z1 + z2) * 0.5);
      m.rotation.y = Math.atan2(dx, dz);
      worldGroup.add(m);
    };
    makePath(0, 0, -24, 0, 2.6);
    makePath(-24, 0, -30, 8, 2.2);
    makePath(-24, 0, -30, -9, 2.2);
    makePath(0, 0, -21, -16, 2.4);
    makePath(0, 0, -6, -24, 2.2);
    makePath(0, 0, 20, -10, 2.5);

    const lampWood = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 });
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.1 });
    [[-6, 1.8], [-14, 1.8], [8, 1.6], [15, -6.5], [-8, -11]].forEach(([lx, lz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 2.6, 0.24), lampWood);
      post.position.set(lx, 1.3, lz);
      worldGroup.add(post);
      const bulb = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.46, 0.46), lampGlow);
      bulb.position.set(lx, 2.7, lz);
      worldGroup.add(bulb);
    });

    // 2. 모래 강둑 + 반짝이는 강 (x = -24 .. -17) + 아치형 원목 다리 (z = 0)
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd6b88a, roughness: 0.92 });
    [-24.4, -16.6].forEach((sx) => {
      const bank = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.16, 84), sandMat);
      bank.position.set(sx, 0.08, 0);
      worldGroup.add(bank);
    });
    const river = new THREE.Mesh(
      new THREE.BoxGeometry(7, 0.14, 84),
      new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.28, roughness: 0.18 })
    );
    river.position.set(-20.5, 0.03, 0);
    worldGroup.add(river);
    for (let wi = -32; wi <= 32; wi += 8) {
      const wave = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 2.8), new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 }));
      wave.position.set(-20.5 + ((wi % 16 === 0) ? 1.2 : -1.2), 0.12, wi);
      worldGroup.add(wave);
    }
    addCollider(-20.5, -23.2, 6.4, 41.6);
    // 남쪽 강 충돌체를 낚시터 원목 부두 (z = 16.5..19.5) 기준으로 분할하여 부두 위로 걸어갈 수 있게 함
    addCollider(-20.5, 9.4, 6.4, 14.0);
    addCollider(-20.5, 31.8, 6.4, 24.4);
    addCollider(-21.5, 18.0, 4.4, 3.2);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.28, 4.6), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 }));
    bridge.position.set(-20.5, 0.22, 0);
    worldGroup.add(bridge);
    [-2.1, 2.1].forEach((bz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.55, 0.22), lampWood);
      rail.position.set(-20.5, 0.62, bz);
      worldGroup.add(rail);
      [-4.1, 4.1].forEach((px) => {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.34, 1.15, 0.34), lampWood);
        post.position.set(-20.5 + px, 0.72, bz);
        worldGroup.add(post);
        const lan = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), lampGlow);
        lan.position.set(-20.5 + px, 1.38, bz);
        worldGroup.add(lan);
      });
    });

    // 3. 중앙 벙커 해치 / 엘리베이터 (0, 0)
    const hatchCollar = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.6, 0.28, 8), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.45 }));
    hatchCollar.position.set(0, 0.14, 0);
    worldGroup.add(hatchCollar);
    const hatchTrim = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, 3.4), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
    hatchTrim.position.set(0, 0.28, 0);
    worldGroup.add(hatchTrim);
    const hatchDoorL = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 2.9), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 }));
    hatchDoorL.position.set(-0.75, 0.35, 0);
    worldGroup.add(hatchDoorL);
    const hatchDoorR = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.18, 2.9), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.65, roughness: 0.35 }));
    hatchDoorR.position.set(0.75, 0.35, 0);
    worldGroup.add(hatchDoorR);
    [[-1.85, -1.85], [1.85, -1.85], [-1.85, 1.85], [1.85, 1.85]].forEach(([bx, bz], bi) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.72, 0.24), new THREE.MeshStandardMaterial({ color: 0x475569 }));
      post.position.set(bx, 0.36, bz);
      worldGroup.add(post);
      const bcn = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.26), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.9 }));
      bcn.position.set(bx, 0.82, bz);
      worldGroup.add(bcn);
      ambientAnimators.push({ type: 'beacon', mesh: bcn, phase: bi * 0.8 });
    });
    const hatchSign = makeSprite('⬇️ 지하 B1F 벙커 해치 [E]', '#fde047', 'rgba(15,23,42,0.92)', 4.2);
    hatchSign.position.set(0, 2.55, 0);
    worldGroup.add(hatchSign);
    addCollider(0, 0, 2.6, 2.6);
    interactables.push({ id: 'surface_hatch', type: 'hatch', x: 0, z: 0, radius: 4.2, label: '⬇️ 지하 B1F 벙커로 내려가기' });

    // 4. 3단 테라스 언덕 위 천문대 돔 (-22, -24) + 걸어 올라갈 수 있는 계단!
    const hillColors = [0x15803d, 0x16a34a, 0x22c55e];
    [[11.2, 0.7, 11.2, 0.35], [8.8, 0.7, 8.8, 1.05], [6.4, 0.6, 6.4, 1.7]].forEach(([w, h, d, y], hi) => {
      const tier = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshStandardMaterial({ color: hillColors[hi], roughness: 0.9 }));
      tier.position.set(-22, y, -24);
      worldGroup.add(tier);
    });
    for (let si = 0; si < 5; si++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.38, 0.72), lampWood);
      step.position.set(-22, 0.22 + si * 0.42, -16.0 - si * 0.62);
      worldGroup.add(step);
    }
    const obsBase = new THREE.Mesh(new THREE.CylinderGeometry(2.2, 2.4, 2.4, 14), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
    obsBase.position.set(-22, 3.2, -24);
    worldGroup.add(obsBase);
    const obsWin = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.7, 0.12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.8 }));
    obsWin.position.set(-22, 3.2, -21.75);
    worldGroup.add(obsWin);
    const obsTurret = new THREE.Group();
    obsTurret.position.set(-22, 4.4, -24);
    const obsDome = new THREE.Mesh(new THREE.SphereGeometry(2.25, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 }));
    obsTurret.add(obsDome);
    const obsSlit = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.5, 2.2), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    obsSlit.position.set(1.05, 0.9, 0);
    obsTurret.add(obsSlit);
    const obsScope = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.36, 2.6, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75 }));
    obsScope.rotation.z = -0.65;
    obsScope.position.set(1.55, 1.25, 0);
    obsTurret.add(obsScope);
    worldGroup.add(obsTurret);
    ambientAnimators.push({ type: 'obsTurret', mesh: obsTurret });
    const obsLbl = makeSprite('🔭 천문대 돔 (@minjun_325_)', '#7dd3fc', 'rgba(15,23,42,0.88)', 4.2);
    obsLbl.position.set(-22, 7.2, -24);
    worldGroup.add(obsLbl);
    // 건물 본체에만 충돌 적용 -> 언덕 테라스/계단은 직접 밟고 올라갈 수 있음!
    addCollider(-22, -24, 4.5, 4.5);

    const npcObs = makeVoxelPerson('@minjun_325_', 'civil', { role: '천문대장', tag: '@minjun_325_' });
    npcObs.position.set(-15.5, 0, -21);
    npcObs.rotation.y = 0.4;
    worldGroup.add(npcObs);
    interactables.push({ id: 'npc_obs', type: 'npc', x: -15.5, z: -21, radius: 3.1, label: '💬 @minjun_325_와 대화', data: { mesh: npcObs, handle: '@minjun_325_', facility: '천문대' } });

    // 5. 쌍둥이 대형냉각탑 (-6, -28)
    const ctBasin = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.35, 5.4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
    ctBasin.position.set(-6, 0.175, -28);
    worldGroup.add(ctBasin);
    const ctWater = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.08, 4.6), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.3 }));
    ctWater.position.set(-6, 0.36, -28);
    worldGroup.add(ctWater);
    [-9.2, -2.8].forEach((cx, ti) => {
      const lower = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 2.3, 3.2, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 }));
      lower.position.set(cx, 1.9, -28);
      worldGroup.add(lower);
      const upper = new THREE.Mesh(new THREE.CylinderGeometry(1.85, 1.5, 2.2, 12), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 }));
      upper.position.set(cx, 4.6, -28);
      worldGroup.add(upper);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(1.88, 1.82, 0.45, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));
      stripe.position.set(cx, 5.45, -28);
      worldGroup.add(stripe);
      for (let si = 0; si < 3; si++) {
        const puff = new THREE.Mesh(new THREE.BoxGeometry(1.3 - si * 0.15, 0.9, 1.3 - si * 0.15), new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72 }));
        puff.position.set(cx, 6.2 + si * 1.1, -28);
        worldGroup.add(puff);
        ambientAnimators.push({ type: 'steam', mesh: puff, baseX: cx, baseY: 6.0, span: 3.4, speed: 0.9, phase: ti * 1.5 + si * 1.1 });
      }
    });
    const ctLbl = makeSprite('❄️ 대형냉각탑 (@se.ri.thy_)', '#bae6fd', 'rgba(15,23,42,0.88)', 4.2);
    ctLbl.position.set(-6, 9.6, -28);
    worldGroup.add(ctLbl);
    addCollider(-9.2, -28, 3.8, 3.8);
    addCollider(-2.8, -28, 3.8, 3.8);

    const npcCool = makeVoxelPerson('@se.ri.thy_', 'civil', { role: '냉각탑 엔지니어', tag: '@se.ri.thy_' });
    npcCool.position.set(-6, 0, -23.6);
    npcCool.rotation.y = 0;
    worldGroup.add(npcCool);
    interactables.push({ id: 'npc_cool', type: 'npc', x: -6, z: -23.6, radius: 3.0, label: '💬 @se.ri.thy_와 대화', data: { mesh: npcCool, handle: '@se.ri.thy_', facility: '대형냉각탑' } });

    // 6. 강가 대농장 (-30, 10) & 꽃밭 양봉장 (-30, -10)
    const farmSoil = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.14, 9.2), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 }));
    farmSoil.position.set(-30, 0.07, 10);
    worldGroup.add(farmSoil);
    for (let r = -1; r <= 1; r++) {
      const cropCol = r === -1 ? 0x4ade80 : r === 0 ? 0xfacc15 : 0xf97316;
      for (let c = -3; c <= 3; c++) {
        const plant = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.62, 0.65), new THREE.MeshStandardMaterial({ color: cropCol, roughness: 0.78 }));
        plant.position.set(-30 + c * 1.1, 0.42, 10 + r * 2.4);
        worldGroup.add(plant);
      }
    }
    const barn = new THREE.Mesh(new THREE.BoxGeometry(3.8, 2.5, 3.4), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }));
    barn.position.set(-33.5, 1.25, 16.2);
    worldGroup.add(barn);
    const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(2.8, 1.6, 4), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.75 }));
    barnRoof.rotation.y = Math.PI * 0.25;
    barnRoof.position.set(-33.5, 3.3, 16.2);
    worldGroup.add(barnRoof);
    const barnDoor = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.6, 0.12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.6 }));
    barnDoor.position.set(-33.5, 0.85, 14.48);
    worldGroup.add(barnDoor);
    const wmTower = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, 4.2, 8), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 }));
    wmTower.position.set(-26.5, 2.1, 16.2);
    worldGroup.add(wmTower);
    const wmBlades = new THREE.Group();
    wmBlades.position.set(-26.5, 3.9, 15.5);
    [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5].forEach((ang) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.35, 1.85, 0.08), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      blade.position.set(Math.sin(ang) * 0.95, Math.cos(ang) * 0.95, 0);
      blade.rotation.z = -ang;
      wmBlades.add(blade);
    });
    worldGroup.add(wmBlades);
    ambientAnimators.push({ type: 'windmill', mesh: wmBlades });
    const trBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 2.0), new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.5 }));
    trBody.position.set(-26.5, 0.75, 5.2);
    worldGroup.add(trBody);
    const trCab = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.9, 1.0), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75 }));
    trCab.position.set(-26.5, 1.6, 5.5);
    worldGroup.add(trCab);
    const farmLbl = makeSprite('🌾 강가 대농장 (@jeongseoyong490)', '#fde047', 'rgba(20,83,45,0.9)', 4.2);
    farmLbl.position.set(-30, 4.4, 12);
    worldGroup.add(farmLbl);
    addCollider(-33.5, 16.2, 4.0, 3.6);
    addCollider(-26.5, 16.2, 2.0, 2.0);
    addCollider(-26.5, 5.2, 1.8, 2.2);

    const npcFarmer = makeVoxelPerson('@jeongseoyong490', 'civil', { role: '농부', tag: '@jeongseoyong490' });
    npcFarmer.position.set(-25.8, 0, 9.5);
    npcFarmer.rotation.y = 1.2;
    worldGroup.add(npcFarmer);
    interactables.push({ id: 'npc_farmer', type: 'npc', x: -25.8, z: 9.5, radius: 3.0, label: '💬 @jeongseoyong490와 대화', data: { mesh: npcFarmer, handle: '@jeongseoyong490', facility: '농장' } });

    [[-30, -11.5], [-30, -8.5], [-32, -11.5], [-32, -8.5]].forEach(([hx, hz]) => {
      const hive = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.35, 1.05), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
      hive.position.set(hx, 0.68, hz);
      worldGroup.add(hive);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.2, 1.2), new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.6 }));
      roof.position.set(hx, 1.42, hz);
      worldGroup.add(roof);
    });
    const flowerColors = [0xf472b6, 0xfacc15, 0x38bdf8, 0xfb7185];
    for (let fi = 0; fi < 16; fi++) {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.36, 0.42), new THREE.MeshStandardMaterial({ color: flowerColors[fi % flowerColors.length] }));
      fl.position.set(-27.2 - (fi % 4) * 1.35, 0.18, -13.2 + Math.floor(fi / 4) * 1.6);
      worldGroup.add(fl);
    }
    for (let bi = 0; bi < 4; bi++) {
      const bee = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.2, 0.32), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
      bee.position.set(-30, 1.8, -10);
      worldGroup.add(bee);
      ambientAnimators.push({ type: 'bee', mesh: bee, cx: -30, cz: -10, radius: 1.6 + bi * 0.4, speed: 2.2 + bi * 0.35, phase: bi * 1.5 });
    }
    const apiLbl = makeSprite('🍯 꽃밭 양봉장 (@lji.an0925)', '#fde68a', 'rgba(120,53,15,0.9)', 4.0);
    apiLbl.position.set(-30, 3.0, -10);
    worldGroup.add(apiLbl);
    addCollider(-31, -10, 3.6, 4.4);

    const npcBee = makeVoxelPerson('@lji.an0925', 'civil', { role: '양봉업자', tag: '@lji.an0925' });
    npcBee.position.set(-26.2, 0, -9.8);
    npcBee.rotation.y = 1.4;
    worldGroup.add(npcBee);
    interactables.push({ id: 'npc_bee', type: 'npc', x: -26.2, z: -9.8, radius: 3.0, label: '💬 @lji.an0925와 대화', data: { mesh: npcBee, handle: '@lji.an0925', facility: '양봉장' } });

    // 7. 건담 지상 발사대 구역 (24, -12)
    const gPad = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.34, 9.0), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }));
    gPad.position.set(24, 0.17, -12);
    worldGroup.add(gPad);
    const gTrim = new THREE.Mesh(new THREE.BoxGeometry(9.2, 0.12, 9.2), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }));
    gTrim.position.set(24, 0.1, -12);
    worldGroup.add(gTrim);
    [[21.0, -14.8], [27.0, -14.8]].forEach(([gx, gz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.95, 8.2, 0.95), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65 }));
      col.position.set(gx, 4.1, gz);
      worldGroup.add(col);
      const bcn = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.0 }));
      bcn.position.set(gx, 8.4, gz);
      worldGroup.add(bcn);
    });
    const topBridge = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.65, 1.4), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
    topBridge.position.set(24, 7.8, -14.8);
    worldGroup.add(topBridge);

    const gWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.38 });
    const gBlue = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 });
    const gRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const gGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35 });
    const gGray = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.5 });
    const gPinkSaber = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.3 });
    [-0.9, 0.9].forEach((lx) => {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.5, 1.5), gRed);
      foot.position.set(24 + lx, 0.6, -11.8); worldGroup.add(foot);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.4, 0.95), gWhite);
      leg.position.set(24 + lx, 2.0, -12.0); worldGroup.add(leg);
      const knee = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.55, 0.35), gGray);
      knee.position.set(24 + lx, 2.2, -11.45); worldGroup.add(knee);
    });
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.75, 1.4), gWhite);
    skirt.position.set(24, 3.5, -12.0); worldGroup.add(skirt);
    const waistV = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.25), gGold);
    waistV.position.set(24, 3.5, -11.2); worldGroup.add(waistV);
    const chest = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.65, 1.45), gBlue);
    chest.position.set(24, 4.7, -12.0); worldGroup.add(chest);
    const coreCockpit = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.85, 1.55), gRed);
    coreCockpit.position.set(24, 4.4, -11.95); worldGroup.add(coreCockpit);
    [-0.75, 0.75].forEach((vx) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.2), gGold);
      vent.position.set(24 + vx, 4.95, -11.22); worldGroup.add(vent);
    });
    const backpack = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.4, 0.75), gGray);
    backpack.position.set(24, 4.85, -13.0); worldGroup.add(backpack);
    [-1.75, 1.75].forEach((ax) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.95, 1.05), gWhite);
      sh.position.set(24 + ax, 5.2, -12.0); worldGroup.add(sh);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.75, 0.8), gWhite);
      arm.position.set(24 + ax, 3.9, -12.0); worldGroup.add(arm);
    });
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.28, 2.5, 1.45), gRed);
    shield.position.set(24 - 2.28, 4.0, -11.8); worldGroup.add(shield);
    const shieldCross = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.85, 0.85), gGold);
    shieldCross.position.set(24 - 2.28, 4.0, -11.8); worldGroup.add(shieldCross);
    const saber = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.8, 0.18), gPinkSaber);
    saber.rotation.x = 0.55;
    saber.position.set(24 + 1.8, 3.8, -10.5); worldGroup.add(saber);
    const gHead = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 1.05), gWhite);
    gHead.position.set(24, 6.1, -12.0); worldGroup.add(gHead);
    const gCrest = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 1.1), gRed);
    gCrest.position.set(24, 6.72, -12.0); worldGroup.add(gCrest);
    const gEye = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.12), new THREE.MeshBasicMaterial({ color: 0x4ade80 }));
    gEye.position.set(24, 6.1, -11.45); worldGroup.add(gEye);
    const gVfin = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.28, 0.18), gGold);
    gVfin.position.set(24, 6.6, -11.42); worldGroup.add(gVfin);

    const gLbl = makeSprite('🤖 건담 지상 발사대 (@is_this_gyu)', '#93c5fd', 'rgba(15,23,42,0.9)', 4.2);
    gLbl.position.set(24, 8.8, -12);
    worldGroup.add(gLbl);
    addCollider(24, -12, 4.6, 4.6);

    const npcGundam = makeVoxelPerson('@is_this_gyu', 'civil', { role: '격납고 정비관', tag: '@is_this_gyu' });
    npcGundam.position.set(18.5, 0, -9.5);
    npcGundam.rotation.y = -0.5;
    worldGroup.add(npcGundam);
    interactables.push({ id: 'npc_gundam', type: 'npc', x: 18.5, z: -9.5, radius: 3.1, label: '💬 @is_this_gyu와 대화', data: { mesh: npcGundam, handle: '@is_this_gyu', facility: '건담 지상 발사대' } });

    // 8. 다단 픽셀 나무 숲 + 야생 바위
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafColors = [0x15803d, 0x16a34a, 0x22c55e];
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9 });
    const treeCoords = [
      [15, 10], [28, 10], [32, 22], [36, -18], [36, -24],
      [-12, 24], [-11, 31], [16, 31], [-34, -28], [-34, 28], [33, -2], [26, 28], [-14, -32]
    ];
    treeCoords.forEach(([tx, tz], ti) => {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.8, 0.65), trunkMat);
      tr.position.set(tx, 0.9, tz); worldGroup.add(tr);
      const lMat = new THREE.MeshStandardMaterial({ color: leafColors[ti % leafColors.length], roughness: 0.85 });
      const lf1 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.4, 2.5), lMat);
      lf1.position.set(tx, 2.3, tz); worldGroup.add(lf1);
      const lf2 = new THREE.Mesh(new THREE.BoxGeometry(1.7, 1.1, 1.7), lMat);
      lf2.position.set(tx, 3.45, tz); worldGroup.add(lf2);
      addCollider(tx, tz, 1.3, 1.3);
    });
    [[9, 6], [-11, 12], [16, -2], [-27, -20]].forEach(([rx, rz]) => {
      const rock = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.65, 0.95), rockMat);
      rock.position.set(rx, 0.32, rz);
      worldGroup.add(rock);
    });

    // 9. 지상 1F 귀여운 고양이
    const surfCat = makeVoxelCat(0xf59e0b, 0xfbbf24);
    surfCat.scale.setScalar(1.35);
    surfCat.position.set(4.5, 0, 3.8);
    worldGroup.add(surfCat);
    const catLbl = makeSprite('🐱 대평원 고양이', '#f9a8d4', 'rgba(15,23,42,0.85)', 2.4);
    catLbl.position.set(4.5, 1.5, 3.8);
    worldGroup.add(catLbl);
    interactables.push({ id: 'cat_surface', type: 'cat', x: 4.5, z: 3.8, radius: 2.9, label: '🐾 고양이 쓰다듬기', data: { mesh: surfCat } });

    // 10. ⚾ 야외 야구 타격장 (@_kia__tigers_) at (20, 16)
    const bbX = 20, bbZ = 16;
    const bbTurf = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.1, 8.6),
      new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.88 })
    );
    bbTurf.position.set(bbX, 0.05, bbZ);
    worldGroup.add(bbTurf);
    const bbDirt = new THREE.Mesh(
      new THREE.CylinderGeometry(1.8, 1.8, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: 0xc28a52, roughness: 0.92 })
    );
    bbDirt.position.set(bbX, 0.06, bbZ + 1.6);
    worldGroup.add(bbDirt);
    const homePlate = new THREE.Mesh(
      new THREE.BoxGeometry(0.65, 0.06, 0.65),
      new THREE.MeshBasicMaterial({ color: 0xf8fafc })
    );
    homePlate.rotation.y = Math.PI * 0.25;
    homePlate.position.set(bbX, 0.13, bbZ + 1.6);
    worldGroup.add(homePlate);
    const cageMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.4 });
    const netMat = new THREE.MeshBasicMaterial({ color: 0x94a3b8, wireframe: true, transparent: true, opacity: 0.45 });
    [[-3.8, -3.8], [3.8, -3.8], [-3.8, 3.8], [3.8, 3.8]].forEach(([px, pz]) => {
      const pole = new THREE.Mesh(new THREE.BoxGeometry(0.18, 3.6, 0.18), cageMat);
      pole.position.set(bbX + px, 1.8, bbZ + pz);
      worldGroup.add(pole);
    });
    const topRailFront = new THREE.Mesh(new THREE.BoxGeometry(7.8, 0.16, 0.16), cageMat);
    topRailFront.position.set(bbX, 3.55, bbZ - 3.8);
    worldGroup.add(topRailFront);
    const backstop = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.4), netMat);
    backstop.position.set(bbX, 1.8, bbZ - 3.8);
    worldGroup.add(backstop);
    [-3.8, 3.8].forEach((sx) => {
      const sideNet = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 3.4), netMat);
      sideNet.rotation.y = Math.PI / 2;
      sideNet.position.set(bbX + sx, 1.8, bbZ);
      worldGroup.add(sideNet);
    });
    const sbPole = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.4, 0.22), cageMat);
    sbPole.position.set(bbX + 3.2, 1.7, bbZ - 4.1);
    worldGroup.add(sbPole);
    const sbBoard = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.35, 0.18), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    sbBoard.position.set(bbX + 3.2, 3.6, bbZ - 4.1);
    worldGroup.add(sbBoard);
    const sbText = makeSprite('⚾ 홈런 더비', '#fde047', 'rgba(15,23,42,0.92)', 2.4);
    sbText.position.set(bbX + 3.2, 3.65, bbZ - 3.92);
    worldGroup.add(sbText);
    const bbLbl = makeSprite('⚾ 야외 야구 타격장 (@_kia__tigers_)', '#fde047', 'rgba(20,83,45,0.92)', 4.2);
    bbLbl.position.set(bbX, 4.9, bbZ - 1.5);
    worldGroup.add(bbLbl);
    addCollider(bbX, bbZ - 3.8, 7.8, 0.6);

    const npcBaseball = makeVoxelPerson('@_kia__tigers_', 'civil', { role: '야구 코치', tag: '@_kia__tigers_' });
    npcBaseball.position.set(bbX - 2.6, 0, bbZ + 2.8);
    npcBaseball.rotation.y = 0.7;
    worldGroup.add(npcBaseball);
    interactables.push({ id: 'npc_baseball', type: 'npc', x: bbX - 2.6, z: bbZ + 2.8, radius: 2.8, label: '💬 @_kia__tigers_와 대화', data: { mesh: npcBaseball, handle: '@_kia__tigers_', facility: '야외 야구 타격장' } });
    interactables.push({ id: 'mg_baseball', type: 'minigame', gameKey: 'baseball', x: bbX, z: bbZ, radius: 3.4, label: '⚾ 홈런 더비 미니게임' });

    // 11. 🎣 강가 낚시터 & 원목 부두 at (-16.5, 18) (x = -19..-14.5, z = 16.5..19.5)
    const pierDeck = new THREE.Mesh(
      new THREE.BoxGeometry(4.5, 0.28, 3.0),
      new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 })
    );
    pierDeck.position.set(-16.75, 0.12, 18.0);
    worldGroup.add(pierDeck);
    [[-18.8, 16.7], [-18.8, 19.3], [-14.7, 16.7], [-14.7, 19.3]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.95, 0.28), lampWood);
      post.position.set(px, 0.35, pz);
      worldGroup.add(post);
    });
    const pierLampPost = new THREE.Mesh(new THREE.BoxGeometry(0.2, 2.3, 0.2), lampWood);
    pierLampPost.position.set(-15.0, 1.15, 16.8);
    worldGroup.add(pierLampPost);
    const pierLampBulb = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.38, 0.38), lampGlow);
    pierLampBulb.position.set(-15.0, 2.4, 16.8);
    worldGroup.add(pierLampBulb);
    const rodPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 2.8, 6), new THREE.MeshStandardMaterial({ color: 0x451a03 }));
    rodPole.rotation.z = 0.95;
    rodPole.position.set(-19.5, 1.3, 18.0);
    worldGroup.add(rodPole);
    const bobber = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 10),
      new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xfacc15, emissiveIntensity: 0.65 })
    );
    bobber.position.set(-20.8, 0.18, 18.0);
    worldGroup.add(bobber);
    ambientAnimators.push({ type: 'bobber', mesh: bobber, baseY: 0.16 });
    const fishLbl = makeSprite('🎣 강가 낚시터 & 부두', '#67e8f9', 'rgba(8,51,68,0.92)', 3.6);
    fishLbl.position.set(-16.5, 3.0, 18.0);
    worldGroup.add(fishLbl);
    interactables.push({ id: 'mg_fishing', type: 'minigame', gameKey: 'fishing', x: -16.5, z: 18.0, radius: 3.3, label: '🎣 황금 찌낚시 미니게임' });

    // 12. 🛡️ 전차 제1사단 야외 훈련장 (@cho_yeongj_0224) at (4, 24)
    const tkX = 4, tkZ = 24;
    const tkPad = new THREE.Mesh(
      new THREE.BoxGeometry(9.2, 0.1, 7.6),
      new THREE.MeshStandardMaterial({ color: 0x785a3a, roughness: 0.94 })
    );
    tkPad.position.set(tkX, 0.05, tkZ);
    worldGroup.add(tkPad);
    // Voxel green main battle tank
    const tankGreen = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.62, metalness: 0.2 });
    const tankDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
    const tankHull = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.9, 4.4), tankGreen);
    tankHull.position.set(tkX, 0.8, tkZ);
    worldGroup.add(tankHull);
    [-1.45, 1.45].forEach((tx) => {
      const tread = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.65, 4.6), tankDark);
      tread.position.set(tkX + tx, 0.35, tkZ);
      worldGroup.add(tread);
    });
    const tankTurret = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.75, 2.2), tankGreen);
    tankTurret.position.set(tkX, 1.6, tkZ - 0.1);
    worldGroup.add(tankTurret);
    const tankBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.2, 8), tankDark);
    tankBarrel.rotation.x = Math.PI * 0.5;
    tankBarrel.position.set(tkX, 1.62, tkZ + 2.4);
    worldGroup.add(tankBarrel);
    // Sandbag bunker wall
    const bagMat = new THREE.MeshStandardMaterial({ color: 0xa1887f, roughness: 0.95 });
    for (let bi = -2; bi <= 2; bi++) {
      const bag1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.58), bagMat);
      bag1.position.set(tkX + bi * 1.0, 0.21, tkZ - 3.3);
      worldGroup.add(bag1);
      if (Math.abs(bi) <= 1) {
        const bag2 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 0.58), bagMat);
        bag2.position.set(tkX + bi * 1.0, 0.62, tkZ - 3.3);
        worldGroup.add(bag2);
      }
    }
    // Shooting target boards
    [-3.2, 3.2].forEach((tx) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.4, 0.18), lampWood);
      post.position.set(tkX + tx, 0.7, tkZ + 2.9);
      worldGroup.add(post);
      const tgt = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.1, 0.14), new THREE.MeshStandardMaterial({ color: 0xef4444 }));
      tgt.position.set(tkX + tx, 1.5, tkZ + 2.9);
      worldGroup.add(tgt);
      const bull = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.18), new THREE.MeshBasicMaterial({ color: 0xfef08a }));
      bull.position.set(tkX + tx, 1.5, tkZ + 2.9);
      worldGroup.add(bull);
    });
    const tkLbl = makeSprite('🛡️ 전차 제1사단 훈련장 (@cho_yeongj_0224)', '#86efac', 'rgba(20,83,45,0.92)', 4.4);
    tkLbl.position.set(tkX, 3.3, tkZ);
    worldGroup.add(tkLbl);
    addCollider(tkX, tkZ, 3.5, 4.6);

    const npcTank = makeVoxelPerson('@cho_yeongj_0224', 'civil', { role: '전차 소대장', tag: '@cho_yeongj_0224' });
    npcTank.position.set(tkX - 3.2, 0, tkZ - 1.2);
    npcTank.rotation.y = 1.1;
    worldGroup.add(npcTank);
    interactables.push({ id: 'npc_tank', type: 'npc', x: tkX - 3.2, z: tkZ - 1.2, radius: 3.0, label: '💬 @cho_yeongj_0224와 대화', data: { mesh: npcTank, handle: '@cho_yeongj_0224', facility: '전차 제1사단 훈련장' } });

    // 13. 🚙 지프 타임어택 게이트 (4 Checkpoints)
    const gateCoords = [[12, 6], [12, 26], [-8, 28], [-10, 6]];
    gateCoords.forEach(([gx, gz], gi) => {
      const gg = new THREE.Group();
      gg.position.set(gx, 0, gz);
      const gMat = new THREE.MeshStandardMaterial({
        color: gi === 0 ? 0xfacc15 : 0x22d3ee,
        emissive: gi === 0 ? 0xeab308 : 0x06b6d4,
        emissiveIntensity: gi === 0 ? 1.25 : 0.6,
        roughness: 0.25
      });
      const arch = new THREE.Mesh(new THREE.TorusGeometry(2.35, 0.18, 8, 24, Math.PI), gMat);
      arch.position.y = 0.2;
      if (gi === 1 || gi === 3) arch.rotation.y = Math.PI * 0.5;
      gg.add(arch);
      const glbl = makeSprite(`🏁 게이트 ${gi + 1}/4`, gi === 0 ? '#fde047' : '#67e8f9', 'rgba(15,23,42,0.88)', 2.3);
      glbl.position.y = 3.2;
      gg.add(glbl);
      worldGroup.add(gg);
      jeepGates.push({ idx: gi, x: gx, z: gz, radius: 3.6, arch, mat: gMat });
    });

    // 14. 나머지 3개 시설 미니게임 상호작용 등록 (천문대, 건담, 농장/양봉장)
    interactables.push({ id: 'mg_observatory', type: 'minigame', gameKey: 'observatory', x: -18.5, z: -19.5, radius: 3.4, label: '🔭 별똥별 포착 미니게임' });
    interactables.push({ id: 'mg_gundam', type: 'minigame', gameKey: 'gundam', x: 20.5, z: -13.5, radius: 3.5, label: '🤖 건담 출격 미니게임' });
    interactables.push({ id: 'mg_harvest', type: 'minigame', gameKey: 'harvest', x: -25.5, z: 4.5, radius: 3.4, label: '🌾 황금 수확 러시 미니게임' });

    // 15. ✈️ 벙커 국제공항 (PIXEL AIRPORT) at North-East (x = 9..35, z = -34..-22)
    const runway = new THREE.Mesh(
      new THREE.BoxGeometry(26, 0.08, 6.0),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 })
    );
    runway.position.set(22, 0.04, -29);
    worldGroup.add(runway);
    // White dashed centerline & threshold stripes
    const stripeMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
    for (let sx = 11.5; sx <= 32.5; sx += 3.0) {
      const dash = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.02, 0.22), stripeMat);
      dash.position.set(sx, 0.09, -29);
      worldGroup.add(dash);
    }
    [-1.8, -0.6, 0.6, 1.8].forEach((sz) => {
      const thrL = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.42), stripeMat);
      thrL.position.set(10.0, 0.09, -29 + sz);
      worldGroup.add(thrL);
      const thrR = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.42), stripeMat);
      thrR.position.set(34.0, 0.09, -29 + sz);
      worldGroup.add(thrR);
    });
    // Pulsing cyan/amber runway edge lights
    for (let lx = 10; lx <= 34; lx += 4) {
      [-31.9, -26.1].forEach((lz, side) => {
        const isAmber = lx >= 30;
        const rMat = new THREE.MeshStandardMaterial({
          color: isAmber ? 0xfacc15 : 0x22d3ee,
          emissive: isAmber ? 0xeab308 : 0x06b6d4,
          emissiveIntensity: 1.0
        });
        const rl = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.24, 0.28), rMat);
        rl.position.set(lx, 0.16, lz);
        worldGroup.add(rl);
        ambientAnimators.push({ type: 'runwayLight', mesh: rl, phase: lx * 0.3 + side * 0.5 });
      });
    }
    // Control Tower at (12, -23.5)
    const ctTower = new THREE.Mesh(
      new THREE.BoxGeometry(2.2, 6.2, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 })
    );
    ctTower.position.set(12, 3.1, -23.5);
    worldGroup.add(ctTower);
    const ctCab = new THREE.Mesh(
      new THREE.BoxGeometry(3.1, 1.5, 3.1),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.72, emissive: 0x0284c7, emissiveIntensity: 0.35 })
    );
    ctCab.position.set(12, 6.95, -23.5);
    worldGroup.add(ctCab);
    const ctRoof = new THREE.Mesh(
      new THREE.BoxGeometry(3.3, 0.35, 3.3),
      new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })
    );
    ctRoof.position.set(12, 7.85, -23.5);
    worldGroup.add(ctRoof);
    const radarDish = new THREE.Group();
    radarDish.position.set(12, 8.6, -23.5);
    const radarBar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.32, 0.35), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.5 }));
    radarDish.add(radarBar);
    worldGroup.add(radarDish);
    ambientAnimators.push({ type: 'radarDish', mesh: radarDish });
    addCollider(12, -23.5, 2.6, 2.6);

    // Airport Terminal at (22, -23.5)
    const termBody = new THREE.Mesh(
      new THREE.BoxGeometry(7.2, 2.8, 3.0),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
    );
    termBody.position.set(22, 1.4, -23.5);
    worldGroup.add(termBody);
    const termGlass = new THREE.Mesh(
      new THREE.BoxGeometry(6.4, 1.2, 0.14),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.55 })
    );
    termGlass.position.set(22, 1.45, -21.95);
    worldGroup.add(termGlass);
    const termRoof = new THREE.Mesh(
      new THREE.BoxGeometry(7.8, 0.36, 3.6),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.4 })
    );
    termRoof.position.set(22, 2.95, -23.5);
    worldGroup.add(termRoof);
    const airLbl = makeSprite('✈️ PIXEL AIRPORT · 벙커 국제공항', '#7dd3fc', 'rgba(8,33,66,0.92)', 5.0);
    airLbl.position.set(22, 4.6, -23.5);
    worldGroup.add(airLbl);
    addCollider(22, -23.5, 7.6, 3.4);

    // Voxel airplane helper
    const makeVoxelPlane = (col = 0xf8fafc, stripe = 0x0ea5e9) => {
      const pg = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.35 });
      const stMat = new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.4 });
      const fuse = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.9, 1.0), bodyMat);
      pg.add(fuse);
      const wing = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.16, 4.6), stMat);
      wing.position.set(0.2, -0.05, 0);
      pg.add(wing);
      const tailWing = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 1.9), stMat);
      tailWing.position.set(-1.75, 0.15, 0);
      pg.add(tailWing);
      const fin = new THREE.Mesh(new THREE.BoxGeometry(0.75, 1.05, 0.16), stMat);
      fin.position.set(-1.75, 0.72, 0);
      pg.add(fin);
      const nose = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.62, 0.72), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 }));
      nose.position.set(2.2, 0.1, 0);
      pg.add(nose);
      return pg;
    };
    const parkedPlane = makeVoxelPlane(0xf8fafc, 0x0ea5e9);
    parkedPlane.position.set(28, 0.65, -29);
    parkedPlane.rotation.y = Math.PI;
    worldGroup.add(parkedPlane);
    addCollider(28, -29, 4.2, 1.8);

    const skyPlane = makeVoxelPlane(0xfef08a, 0xf97316);
    skyPlane.scale.setScalar(1.15);
    skyPlane.position.set(16, 14, -22);
    worldGroup.add(skyPlane);
    ambientAnimators.push({ type: 'circlingPlane', mesh: skyPlane, cx: 18, cz: -18, radius: 18, y: 14.5, speed: 0.45 });

    interactables.push({ id: 'mg_airport', type: 'minigame', gameKey: 'airport', x: 18, z: -24.5, radius: 3.4, label: '✈️ 공항 이륙 시뮬레이터' });

    // 16. 🏃 하늘 점프맵 (SKY PARKOUR — 10 Floating Platforms)
    const pkStart = new THREE.Mesh(
      new THREE.RingGeometry(1.1, 1.4, 24),
      new THREE.MeshBasicMaterial({ color: 0x4ade80, side: THREE.DoubleSide, transparent: true, opacity: 0.85 })
    );
    pkStart.rotation.x = -Math.PI / 2;
    pkStart.position.set(8, 0.06, -4);
    worldGroup.add(pkStart);
    const pkStartLbl = makeSprite('🏃 하늘 점프맵 START', '#86efac', 'rgba(20,83,45,0.92)', 3.2);
    pkStartLbl.position.set(8, 1.9, -4);
    worldGroup.add(pkStartLbl);
    interactables.push({ id: 'pk_checkpoint_pad', type: 'parkour_cp', x: 8, z: -4, radius: 2.3, label: '🔄 점프맵 체크포인트 복귀' });

    // 10 platforms: horizontal center-to-center <= 2.6m (size 2.2x2.2), vertical step 0.85m (player jump peak ~1.60m!)
    const pkColors = [0x38bdf8, 0x22d3ee, 0x34d399, 0xa3e635, 0xfacc15, 0xfb923c, 0xf472b6, 0xc084fc, 0x60a5fa, 0xfde047];
    const pkCoords = [
      [8.0, -1.6], [10.4, -1.2], [12.8, -0.4], [14.0, 1.8], [13.2, 4.0],
      [10.8, 4.8], [8.8, 3.6], [8.6, 1.2], [10.8, 0.6], [12.4, 2.2]
    ];
    pkCoords.forEach(([px, pz], pi) => {
      const py = 0.85 + pi * 0.85;
      const isCp = pi === 4;
      const isTop = pi === 9;
      const pW = isTop || isCp ? 2.6 : 2.2;
      const pD = isTop || isCp ? 2.6 : 2.2;
      const pMesh = new THREE.Mesh(
        new THREE.BoxGeometry(pW, 0.36, pD),
        new THREE.MeshStandardMaterial({
          color: pkColors[pi],
          emissive: pkColors[pi],
          emissiveIntensity: isTop ? 0.85 : isCp ? 0.6 : 0.32,
          roughness: 0.35
        })
      );
      pMesh.position.set(px, py - 0.18, pz);
      worldGroup.add(pMesh);
      if (isCp) {
        const cpLbl = makeSprite('🚩 체크포인트 #5', '#fde047', 'rgba(113,63,18,0.92)', 2.8);
        cpLbl.position.set(px, py + 1.9, pz);
        worldGroup.add(cpLbl);
      } else if (isTop) {
        const trophy = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.45, 0),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 1.2 })
        );
        trophy.position.set(px, py + 1.1, pz);
        worldGroup.add(trophy);
        ambientAnimators.push({ type: 'coinSpin', mesh: trophy, baseY: py + 1.1 });
        const topLbl = makeSprite('🏆 정상 GOAL! (#10)', '#fef08a', 'rgba(113,63,18,0.95)', 3.0);
        topLbl.position.set(px, py + 2.35, pz);
        worldGroup.add(topLbl);
      }
      parkourPlatforms.push({ idx: pi + 1, x: px, y: py, z: pz, w: pW, d: pD });
    });

    // 17. 🎈 트램펄린 점프 패드 3개
    [[6, 4], [-10, -10], [25, 2]].forEach(([bx, bz]) => {
      const padBase = new THREE.Mesh(
        new THREE.CylinderGeometry(1.15, 1.3, 0.22, 14),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5 })
      );
      padBase.position.set(bx, 0.11, bz);
      worldGroup.add(padBase);
      const padTop = new THREE.Mesh(
        new THREE.CylinderGeometry(0.92, 0.92, 0.12, 14),
        new THREE.MeshStandardMaterial({ color: 0xf43f5e, emissive: 0xe11d48, emissiveIntensity: 0.95 })
      );
      padTop.position.set(bx, 0.24, bz);
      worldGroup.add(padTop);
      const bLbl = makeSprite('🎈 점프!', '#fda4af', 'rgba(136,19,55,0.9)', 1.9);
      bLbl.position.set(bx, 1.45, bz);
      worldGroup.add(bLbl);
      bouncePads.push({ x: bx, z: bz, radius: 1.25 });
    });

    // 18. 🪙 황금 픽셀 코인 10개 보물찾기
    const cp5 = parkourPlatforms[4] || { x: 13.2, y: 4.25, z: 4.0 };
    const top10 = parkourPlatforms[9] || { x: 12.4, y: 8.5, z: 2.2 };
    const coinDefs = [
      { id: 'coin_airport', x: 24.0, y: 0.95, z: -29.0 },
      { id: 'coin_pk5', x: cp5.x, y: cp5.y + 0.95, z: cp5.z },
      { id: 'coin_pk10', x: top10.x, y: top10.y + 0.95, z: top10.z },
      { id: 'coin_pier', x: -16.5, y: 1.15, z: 18.0 },
      { id: 'coin_obs', x: -22.0, y: 2.9, z: -20.5 },
      { id: 'coin_tank', x: 4.0, y: 0.95, z: 20.5 },
      { id: 'coin_gundam', x: 24.0, y: 1.25, z: -9.0 },
      { id: 'coin_bridge', x: -20.5, y: 1.25, z: 0.0 },
      { id: 'coin_apiary', x: -29.0, y: 1.0, z: -10.0 },
      { id: 'coin_farm', x: -30.0, y: 1.0, z: 10.0 }
    ];
    const coinMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.95, metalness: 0.85, roughness: 0.2 });
    coinDefs.forEach((cd) => {
      if (collectedCoinIds.has(cd.id)) return;
      const cm = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.12, 12), coinMat);
      cm.rotation.x = Math.PI * 0.5;
      cm.position.set(cd.x, cd.y, cd.z);
      worldGroup.add(cm);
      ambientAnimators.push({ type: 'coinSpin', mesh: cm, baseY: cd.y });
      goldenCoins.push({ id: cd.id, x: cd.x, y: cd.y, z: cd.z, mesh: cm, collected: false });
    });

    spawnPlayer(spawnAt[0], spawnAt[1], Math.PI);
    updateContextualHudButtons();
  }

  // 🌊 B3F 소나 전망대 (미개방 미리보기 구역: 유리 전망대 + 지하 대공동 + 지하 바다 실루엣 + [소나 스캔] 파동)
  function buildSonarB3FWorld(spawnAt = [0, 2.2]) {
    clearWorldGroup();
    setJeepMounted(false);
    floor = 'sonar_b3f';
    const badge = $('walkFloorBadge');
    if (badge) badge.textContent = '🌊 B3F 소나 전망대 (미리보기)';

    camera.fov = 58;
    camera.updateProjectionMatrix();
    scene.background = new THREE.Color(0x020a14);
    scene.fog = new THREE.FogExp2(0x020a14, 0.015);
    ambientLight.color.setHex(0x38bdf8);
    ambientLight.intensity = 0.72;
    sun.color.setHex(0x0ea5e9);
    sun.intensity = 0.65;
    rim.intensity = 1.4;

    mapBounds = { minX: -8.2, maxX: 8.2, minZ: -4.1, maxZ: 4.1 };

    // 1. 유리 전망대 갑판 (y = 0, 18 x 10)
    const deckFloor = new THREE.Mesh(
      new THREE.BoxGeometry(18, 0.4, 10),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.65 })
    );
    deckFloor.position.set(0, -0.2, 0);
    worldGroup.add(deckFloor);
    const deckGrid = new THREE.Mesh(
      new THREE.BoxGeometry(17.2, 0.04, 9.2),
      new THREE.MeshStandardMaterial({ color: 0x083344, emissive: 0x06b6d4, emissiveIntensity: 0.18 })
    );
    deckGrid.position.set(0, 0.02, 0);
    worldGroup.add(deckGrid);

    // 전면 파노라마 강화 유리 난간 (지하 대공동·바다 내려다보기)
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.25, roughness: 0.08, metalness: 0.3, depthWrite: false });
    const frontGlass = new THREE.Mesh(new THREE.BoxGeometry(17.8, 1.5, 0.12), glassMat);
    frontGlass.position.set(0, 0.75, -4.85);
    worldGroup.add(frontGlass);
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(18, 0.12, 0.18), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x0891b2, emissiveIntensity: 0.9 }));
    topRail.position.set(0, 1.52, -4.85);
    worldGroup.add(topRail);
    [-8.8, -4.4, 0, 4.4, 8.8].forEach((px) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.18, 1.6, 0.18), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7 }));
      post.position.set(px, 0.8, -4.85);
      worldGroup.add(post);
    });

    // 소나 제어 콘솔
    const consolePed = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, 0.9), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6 }));
    consolePed.position.set(0, 0.52, -3.5);
    worldGroup.add(consolePed);
    const consoleScreen = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 0.12), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
    consoleScreen.position.set(0, 1.2, -3.55);
    consoleScreen.rotation.x = -0.35;
    worldGroup.add(consoleScreen);
    const sLbl = makeSprite('🌊 B3F 소나 전망대 [소나 스캔]', '#67e8f9', 'rgba(8,51,68,0.94)', 4.4);
    sLbl.position.set(0, 2.35, -3.5);
    worldGroup.add(sLbl);
    addCollider(0, -3.5, 2.0, 1.1);
    interactables.push({ id: 'sonar_console', type: 'sonar', x: 0, z: -3.5, radius: 3.1, label: '📡 소나 스캔 실행하기' });

    // 2. B1F/1F 복귀 엘리베이터 (0, 3.6)
    const elevPad = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.16, 2.0), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.5 }));
    elevPad.position.set(0, 0.08, 3.6);
    worldGroup.add(elevPad);
    const elevGlow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, 1.4), new THREE.MeshBasicMaterial({ color: 0xfacc15 }));
    elevGlow.position.set(0, 0.18, 3.6);
    worldGroup.add(elevGlow);
    const elevLbl = makeSprite('⬆️ B1F 벙커로 복귀 [E]', '#fde047', 'rgba(15,23,42,0.92)', 3.6);
    elevLbl.position.set(0, 1.9, 3.6);
    worldGroup.add(elevLbl);
    interactables.push({ id: 'sonar_elev', type: 'hatch', x: 0, z: 3.6, radius: 2.8, label: '⬆️ 지하 B1F 벙커로 이동' });

    // 3. 아래쪽 어두운 지하 대공동 & 푸른 지하 바다 실루엣 (y = -8)
    const seaPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(110, 80),
      new THREE.MeshStandardMaterial({ color: 0x062c43, emissive: 0x031b2b, emissiveIntensity: 0.85, roughness: 0.25, metalness: 0.4 })
    );
    seaPlane.rotation.x = -Math.PI / 2;
    seaPlane.position.set(0, -8.2, -26);
    worldGroup.add(seaPlane);

    // 대공동 암석 기둥 & 미지의 심해 실루엣
    const rockDark = new THREE.MeshStandardMaterial({ color: 0x0b1322, roughness: 0.95 });
    [[-22, -20, 4.5, 28], [24, -24, 5.2, 30], [-12, -38, 6.0, 26], [14, -42, 4.8, 25]].forEach(([rx, rz, rw, rh]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rw), rockDark);
      pillar.position.set(rx, -8 + rh * 0.4, rz);
      worldGroup.add(pillar);
    });
    // 심해 물결 빛 띠
    for (let wi = 0; wi < 8; wi++) {
      const rimGlow = new THREE.Mesh(
        new THREE.BoxGeometry(8 + (wi % 3) * 4, 0.08, 0.5),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.28 })
      );
      rimGlow.position.set(-22 + wi * 6.5, -8.05, -14 - (wi % 4) * 7);
      worldGroup.add(rimGlow);
    }
    // 소나 조명 (스캔 시 번쩍임)
    sonarPulseLight = new THREE.PointLight(0x22d3ee, 0.9, 75);
    sonarPulseLight.position.set(0, -3.5, -18);
    worldGroup.add(sonarPulseLight);

    // 4. [100명 돌파 업그레이드] 소나 스캔 시 윤곽이 드러나는 심해 구조물 & 거대 개체
    const addSonarWire = (geom, x, y, z, col = 0x22d3ee, parent = worldGroup) => {
      const mat = new THREE.MeshBasicMaterial({ color: col, wireframe: true, transparent: true, opacity: 0.14 });
      const m = new THREE.Mesh(geom, mat);
      m.position.set(x, y, z);
      parent.add(m);
      sonarRevealMeshes.push({ mat, baseOp: 0.14, peakOp: 0.88 });
      return m;
    };
    const addSonarTag = (text, x, y, z, col = '#67e8f9') => {
      const sp = makeSprite(text, col, 'rgba(8,51,68,0.88)', 4.2);
      sp.position.set(x, y, z);
      sp.material.opacity = 0.0;
      worldGroup.add(sp);
      sonarRevealLabels.push(sp);
      return sp;
    };

    // (A) 좌측: 고대 수중 아치 & 오벨리스크 (-15, -8, -24)
    addSonarWire(new THREE.BoxGeometry(2.2, 10.5, 2.2), -18.5, -3.0, -24, 0x22d3ee);
    addSonarWire(new THREE.BoxGeometry(2.2, 10.5, 2.2), -11.5, -3.0, -24, 0x22d3ee);
    addSonarWire(new THREE.BoxGeometry(10.5, 2.0, 2.6), -15.0, 2.8, -24, 0x38bdf8);
    addSonarTag('🏛️ [고대 수중 아치 윤곽]', -15.0, 5.2, -24, '#7dd3fc');

    // (B) 중앙: B3F 심해 파워 코어 & 수중 돔 (0, -8, -30)
    addSonarWire(new THREE.SphereGeometry(5.8, 14, 10, 0, Math.PI * 2, 0, Math.PI / 2), 0, -8.0, -30, 0x10b981);
    addSonarWire(new THREE.OctahedronGeometry(2.6, 0), 0, -4.5, -30, 0x34d399);
    addSonarWire(new THREE.CylinderGeometry(1.1, 1.4, 14, 10), 0, -1.0, -30, 0x22d3ee);
    addSonarTag('⚡ [B3F 심해 파워 코어]', 0, 5.8, -30, '#6ee7b7');

    // (C) 우측: 수몰 지하 철도 교각 (16, -8, -24)
    addSonarWire(new THREE.BoxGeometry(11.0, 1.2, 3.2), 16, -2.2, -24, 0x38bdf8);
    [12.5, 19.5].forEach((px) => addSonarWire(new THREE.BoxGeometry(1.8, 6.2, 2.6), px, -5.2, -24, 0x0ea5e9));
    addSonarTag('🚄 [수몰 지하 철도 교각]', 16, 1.2, -24, '#bae6fd');

    // (D) 심해를 유영하는 미확인 거대 레비아탄 실루엣
    const levGroup = new THREE.Group();
    levGroup.position.set(0, -5.2, -20);
    for (let si = 0; si < 5; si++) {
      const segSize = 2.1 - si * 0.28;
      const seg = addSonarWire(new THREE.OctahedronGeometry(segSize, 0), -si * 2.4, Math.sin(si * 0.8) * 0.4, 0, 0xf59e0b, levGroup);
      seg.scale.set(1.3, 0.75, 0.85);
    }
    const levEyeMat = new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.25 });
    [-0.45, 0.45].forEach((ez) => {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), levEyeMat);
      eye.position.set(1.6, 0.25, ez);
      levGroup.add(eye);
    });
    sonarRevealMeshes.push({ mat: levEyeMat, baseOp: 0.25, peakOp: 1.0 });
    worldGroup.add(levGroup);
    const levTag = addSonarTag('⚠️ [미확인 거대 생체 반응]', 0, -1.8, -20, '#fde047');
    ambientAnimators.push({ type: 'leviathan', mesh: levGroup, tag: levTag });

    spawnPlayer(spawnAt[0], spawnAt[1], Math.PI);
    updateContextualHudButtons();
    showToast('🌊 100명 돌파 소나 업그레이드! [📡 소나 스캔]으로 심해 윤곽을 포착해 보세요!', 'sonar', 3500);
  }

  function triggerSonarScan() {
    if (!active && floor !== 'sonar_b3f') return false;
    const waveGroupY = -7.6;
    const originZ = -18;
    for (let i = 0; i < 3; i++) {
      const mat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.92, side: THREE.DoubleSide });
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.9, 1.45, 36), mat);
      ring.rotation.x = -Math.PI / 2;
      ring.position.set(0, waveGroupY, originZ);
      ring.visible = false;
      worldGroup.add(ring);
      sonarWaves.push({
        mesh: ring,
        delay: i * 0.28,
        elapsed: 0,
        duration: 2.3
      });
    }
    sonarRevealUntil = performance.now() + 6500;
    if (sonarPulseLight) sonarPulseLight.intensity = 4.8;
    playSfx('sonar');
    showToast('📡 [소나 정밀 탐지] 고대 수중 아치 · 심해 파워 코어 · 거대 생체 윤곽 포착! (500명 달성 시 B3F 개방)', 'sonar', 4200);
    window.trackPWEvent?.('sonar_scan');
    return true;
  }

  function buildUndergroundZone(zoneId = 'c1', spawnAt = null) {
    clearWorldGroup();
    setJeepMounted(false);
    const normId = zoneId === 'b1f' ? 'c1' : zoneId;
    floor = normId === 'c1' ? 'b1f' : normId;

    const state = getState();
    const zones = ZONES_BY_MODE.civil || [];
    const targetZone = zones.find((z) => z.id === normId) || zones.find((z) => z.id === 'c1') || zones[0];

    const badge = $('walkFloorBadge');
    if (badge) badge.textContent = targetZone.isFieldCamp ? '🚧 지상 임시 작업장' : `🏗️ ${targetZone.name}`;

    camera.fov = 54;
    camera.updateProjectionMatrix();
    scene.background = new THREE.Color(targetZone.isFieldCamp ? 0x0b1628 : 0x070b14);
    scene.fog = new THREE.FogExp2(targetZone.isFieldCamp ? 0x0b1628 : 0x070b14, 0.009);
    ambientLight.color.setHex(0xdbeafe);
    ambientLight.intensity = 0.85;
    sun.color.setHex(0xfffbeb);
    sun.intensity = 1.2;
    rim.intensity = 1.1;

    buildInterior(targetZone, state);

    const cols = targetZone.cols || 4;
    const rows = targetZone._dynRows || Math.max(targetZone.rows || 2, 2);
    const hallW = Math.max(24, cols * 5 + 6);
    const hallD = Math.max(16, rows * 4.6 + 6);
    const hw = hallW / 2;
    const hd = hallD / 2;
    mapBounds = { minX: -hw + 1.2, maxX: hw - 1.2, minZ: -hd + 1.2, maxZ: hd - 1.2 };

    // 입구 전력선 미니 전광판
    const pSign = makeFollowPowerSign(4.2);
    pSign.position.set(hw - 3.6, 2.5, hd - 2.2);
    worldGroup.add(pSign);

    // 슬롯 기단 AABB 충돌 + 구역 버프 트리거 등록 (헬스장 / 롤러장)
    const zoneItems = getZoneItems ? getZoneItems(targetZone, state) : [];
    const clusters = clusterRoster ? clusterRoster(zoneItems, state.mode, FACILITY_REGISTRY) : [];
    let hasRollerRink = false;
    for (let i = 0; i < cols * rows; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const sx = (c - (cols - 1) / 2) * 5;
      const sz = (r - (rows - 1) / 2) * 4.6;
      const grp = clusters[i];
      const lbl = grp ? `${grp.label || ''} ${grp.primary?.role || ''}` : '';
      const isRoller = /롤러|스케이트|roller/i.test(lbl);
      const isGym = /헬스|PT|피트니스|짐|gym/i.test(lbl);
      if (isGym) {
        gymZones.push({ x: sx, z: sz, radius: 3.4 });
      }
      if (isRoller) {
        hasRollerRink = true;
        rollerZones.push({ x: sx, z: sz, radius: 3.6 });
        // 롤러장은 트랙 위로 직접 미끄러질 수 있게 뒤쪽 DJ부스만 소형 충돌 적용
        addCollider(sx, sz - 0.85, 1.3, 0.7);
      } else if (grp || i < clusters.length) {
        addCollider(sx, sz - 0.35, 2.6, 1.75);
      }
    }

    // B1F에는 헬스장 옆 우측 보행로에도 미니 네온 롤러 트랙을 비치해 롤러스케이트 글라이딩 즉시 체험 가능!
    if (floor === 'b1f' && !hasRollerRink) {
      const rx = hw - 2.4;
      const rz = 0.2;
      const trackMat = new THREE.MeshStandardMaterial({ color: 0x311042, emissive: 0xec4899, emissiveIntensity: 0.45 });
      const strip = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.05, Math.max(6, hallD - 7)), trackMat);
      strip.position.set(rx, 0.03, rz);
      worldGroup.add(strip);
      const nLbl = makeSprite('🛼 네온 롤러 존', '#f472b6', 'rgba(30,27,75,0.9)', 2.4);
      nLbl.position.set(rx, 1.9, rz - 1.5);
      worldGroup.add(nLbl);
      rollerZones.push({ x: rx, z: rz, radius: Math.max(3.6, (hallD - 6) * 0.52) });
    }

    // 중앙 엘리베이터 / 해치 -> 1F 대평원 (B2F에서는 B1F로 복귀)
    const elevX = 0;
    const elevZ = hd - 1.65;
    const elevPad = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.16, 2.4),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.5 })
    );
    elevPad.position.set(elevX, 0.08, elevZ);
    worldGroup.add(elevPad);
    const elevGlow = new THREE.Mesh(
      new THREE.BoxGeometry(2.4, 0.08, 1.7),
      new THREE.MeshStandardMaterial({ color: floor === 'c2' ? 0x34d399 : 0x38bdf8, emissive: floor === 'c2' ? 0x059669 : 0x0284c7, emissiveIntensity: 0.9 })
    );
    elevGlow.position.set(elevX, 0.17, elevZ);
    worldGroup.add(elevGlow);
    const elevText = floor === 'c2' ? '⬆️ B1F 벙커로 복귀 [E]' : '⬆️ 지상 1F 대평원 엘리베이터 [E]';
    const elevLbl = makeSprite(elevText, floor === 'c2' ? '#6ee7b7' : '#7dd3fc', 'rgba(15,23,42,0.94)', 3.8);
    elevLbl.position.set(elevX, 2.2, elevZ);
    worldGroup.add(elevLbl);
    interactables.push({
      id: floor === 'c2' ? 'c2_return_b1f' : 'b1f_hatch',
      type: 'hatch',
      targetFloor: floor === 'c2' ? 'b1f' : (floor === 'surface' ? 'b1f' : 'surface'),
      x: elevX,
      z: elevZ,
      radius: 3.1,
      label: floor === 'c2' ? '⬆️ 지하 B1F 벙커로 올라가기' : '⬆️ 지상 1F 대평원으로 올라가기'
    });

    // NPC 및 고양이 상호작용 등록
    const curWalkers = getWalkers ? getWalkers() : [];
    if (Array.isArray(curWalkers)) {
      curWalkers.forEach((w, wi) => {
        if (!w || !w.group) return;
        const it = w.group.userData && w.group.userData.interiorTarget;
        if (w.isCat) {
          interactables.push({
            id: `cat_b1f_${wi}`,
            type: 'cat',
            x: w.group.position.x,
            z: w.group.position.z,
            radius: 2.8,
            label: '🐾 고양이 쓰다듬기',
            data: { mesh: w.group, walker: w }
          });
        } else if (it && it.handle) {
          interactables.push({
            id: `npc_b1f_${wi}`,
            type: 'npc',
            x: w.group.position.x,
            z: w.group.position.z,
            radius: 3.0,
            label: `💬 ${it.handle}와 대화`,
            data: { mesh: w.group, walker: w, handle: it.handle, facility: it.facility || '시설' }
          });
        }
      });
    }

    const curGyms = getGymAnimators ? getGymAnimators() : [];
    if (Array.isArray(curGyms)) {
      curGyms.forEach((ga, gi) => {
        if (ga && ga.type === 'ventCatRoam' && ga.mesh) {
          interactables.push({
            id: `vent_cat_${gi}`,
            type: 'cat',
            x: ga.mesh.position.x,
            z: ga.mesh.position.z,
            radius: 3.0,
            label: '🐾 환기구 고양이 쓰다듬기',
            data: { mesh: ga.mesh, trackMesh: true }
          });
        }
      });
    }

    if (floor === 'b1f') {
      // @eintergen 원자로 앞 빨간 비상 스위치
      let nucX = -5.5;
      let nucZ = -1.0;
      const nucNpc = interactables.find((it) => it.type === 'npc' && /eintergen/i.test(it.data?.handle || ''));
      if (nucNpc) {
        nucX = nucNpc.x + 1.55;
        nucZ = nucNpc.z + 0.55;
      }
      const ped = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.05, 0.46), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 }));
      ped.position.set(nucX, 0.525, nucZ);
      worldGroup.add(ped);
      const redBtn = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.16, 0.12, 12),
        new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.25 })
      );
      redBtn.position.set(nucX, 1.10, nucZ);
      worldGroup.add(redBtn);
      const btnLbl = makeSprite('🚨 비상 스위치 [E]', '#fca5a5', 'rgba(127,29,29,0.92)', 2.4);
      btnLbl.position.set(nucX, 1.75, nucZ);
      worldGroup.add(btnLbl);
      addCollider(nucX, nucZ, 0.6, 0.6);
      interactables.push({ id: 'reactor_switch', type: 'reactor_switch', x: nucX, z: nucZ, radius: 2.8, label: '🚨 원자로 비상 스위치 누르기' });

      // B2F 방폭문 (팔로워 100명 돌파 시 자동 해금!)
      const b2fUnlocked = ((getState?.()?.members ?? (typeof window !== 'undefined' && window.FOLLOW_POWER_CONFIG?.current) ?? 161) >= 100);
      const doorX = -hw + 2.4;
      const doorZ = -hd + 0.55;
      const doorGroup = new THREE.Group();
      doorGroup.position.set(doorX, 0, doorZ);
      const doorFrame = new THREE.Mesh(
        new THREE.BoxGeometry(2.9, 3.3, 0.35),
        new THREE.MeshStandardMaterial({ color: b2fUnlocked ? 0x10b981 : 0xfacc15, metalness: 0.45, roughness: 0.45 })
      );
      doorFrame.position.y = 1.65;
      doorGroup.add(doorFrame);
      const doorSlab = new THREE.Mesh(
        new THREE.BoxGeometry(2.3, 2.9, 0.42),
        new THREE.MeshStandardMaterial({
          color: b2fUnlocked ? 0x064e3b : 0x1e293b,
          emissive: b2fUnlocked ? 0x0891b2 : 0x000000,
          emissiveIntensity: b2fUnlocked ? 0.55 : 0,
          metalness: 0.72,
          roughness: 0.35
        })
      );
      doorSlab.position.y = 1.48;
      doorGroup.add(doorSlab);
      if (b2fUnlocked) {
        const portal = new THREE.Mesh(
          new THREE.BoxGeometry(1.75, 2.35, 0.46),
          new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.42 })
        );
        portal.position.y = 1.32;
        doorGroup.add(portal);
      } else {
        const wheel = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.06, 8, 14), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 }));
        wheel.position.set(0.55, 1.25, 0.25);
        doorGroup.add(wheel);
      }
      const lockStrip = new THREE.Mesh(
        new THREE.BoxGeometry(1.1, 0.14, 0.46),
        new THREE.MeshBasicMaterial({ color: b2fUnlocked ? 0x34d399 : 0xef4444 })
      );
      lockStrip.position.set(0, 2.55, 0.04);
      doorGroup.add(lockStrip);
      const slit = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.46), new THREE.MeshBasicMaterial({ color: 0x020617 }));
      slit.position.set(0, 1.85, 0.04);
      doorGroup.add(slit);
      b2fEyesGroup = new THREE.Group();
      b2fEyesGroup.position.set(0, 1.85, 0.28);
      [-0.18, 0.18].forEach((ex) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: 0xef4444 }));
        eye.position.x = ex;
        b2fEyesGroup.add(eye);
      });
      b2fEyesGroup.visible = false;
      doorGroup.add(b2fEyesGroup);
      const doorLbl = makeSprite(
        b2fUnlocked ? '🔓 지하 B2F (고대드론 유적) 입장 [E]' : '🔒 잠긴 B2F 방폭문 [E]',
        b2fUnlocked ? '#6ee7b7' : '#fca5a5',
        b2fUnlocked ? 'rgba(6,78,59,0.94)' : 'rgba(15,23,42,0.94)',
        b2fUnlocked ? 4.0 : 3.2
      );
      doorLbl.position.set(0, 3.6, 0.2);
      doorGroup.add(doorLbl);
      worldGroup.add(doorGroup);
      b2fDoorMesh = doorGroup;
      interactables.push({
        id: 'b2f_door',
        type: 'b2f_door',
        x: doorX,
        z: doorZ + 0.8,
        radius: 3.2,
        label: b2fUnlocked ? '🔓 지하 B2F (고대드론 유적) 입장하기' : '🚪 잠긴 B2F 방폭문 노크하기'
      });
    }

    if (floor === 'c2') {
      // B2F 고대드론 통신 해독 비콘 (중앙 통로 0, 0)
      const beaconX = 0;
      const beaconZ = 0;
      const beaconGroup = new THREE.Group();
      beaconGroup.position.set(beaconX, 0, beaconZ);

      const bBase = new THREE.Mesh(
        new THREE.CylinderGeometry(0.68, 0.85, 0.32, 8),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.75, roughness: 0.35 })
      );
      bBase.position.y = 0.16;
      beaconGroup.add(bBase);

      const bRing = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.38, 28),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.65, side: THREE.DoubleSide })
      );
      bRing.rotation.x = -Math.PI / 2;
      bRing.position.y = 0.04;
      beaconGroup.add(bRing);

      const bPillar = new THREE.Mesh(
        new THREE.BoxGeometry(0.36, 0.92, 0.36),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 })
      );
      bPillar.position.y = 0.66;
      beaconGroup.add(bPillar);

      const bCore = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        new THREE.MeshStandardMaterial({ color: 0x67e8f9, emissive: 0x06b6d4, emissiveIntensity: 1.45, roughness: 0.18 })
      );
      bCore.position.y = 1.62;
      beaconGroup.add(bCore);

      const bHalo = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.04, 8, 24),
        new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.85 })
      );
      bHalo.rotation.x = Math.PI / 2.6;
      bHalo.position.y = 1.62;
      beaconGroup.add(bHalo);

      const bLbl = makeSprite('🛰️ 고대드론 통신 비콘 [E]', '#67e8f9', 'rgba(8,51,68,0.94)', 3.6);
      bLbl.position.y = 2.65;
      beaconGroup.add(bLbl);

      worldGroup.add(beaconGroup);
      addCollider(beaconX, beaconZ, 1.05, 1.05);
      ambientAnimators.push({ type: 'droneBeacon', mesh: bCore, halo: bHalo, ring: bRing, baseY: 1.62 });
      interactables.push({
        id: 'c2_drone_beacon',
        type: 'drone_beacon',
        x: beaconX,
        z: beaconZ,
        radius: 3.4,
        label: '🛰️ 고대드론 통신 해독하기',
        data: { mesh: beaconGroup }
      });

      // B3F 심해 방폭문 (소나 전망대 미리보기)
      const b3X = -hw + 2.4;
      const b3Z = -hd + 0.55;
      const b3Group = new THREE.Group();
      b3Group.position.set(b3X, 0, b3Z);
      const b3Frame = new THREE.Mesh(new THREE.BoxGeometry(2.9, 3.3, 0.35), new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.55, roughness: 0.38 }));
      b3Frame.position.y = 1.65;
      b3Group.add(b3Frame);
      const b3Slab = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.9, 0.42), new THREE.MeshStandardMaterial({ color: 0x082f49, metalness: 0.72, roughness: 0.32 }));
      b3Slab.position.y = 1.48;
      b3Group.add(b3Slab);
      const b3Strip = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 0.46), new THREE.MeshBasicMaterial({ color: 0x22d3ee }));
      b3Strip.position.set(0, 2.55, 0.04);
      b3Group.add(b3Strip);
      const b3Slit = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.24, 0.46), new THREE.MeshBasicMaterial({ color: 0x020617 }));
      b3Slit.position.set(0, 1.85, 0.04);
      b3Group.add(b3Slit);
      b2fEyesGroup = new THREE.Group();
      b2fEyesGroup.position.set(0, 1.85, 0.28);
      [-0.18, 0.18].forEach((ex, ei) => {
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.08, 0.05), new THREE.MeshBasicMaterial({ color: ei === 0 ? 0x22d3ee : 0xef4444 }));
        eye.position.x = ex;
        b2fEyesGroup.add(eye);
      });
      b2fEyesGroup.visible = true;
      b2fEyesUntil = performance.now() + 999999999;
      b3Group.add(b2fEyesGroup);
      const b3Lbl = makeSprite('🔒 B3F 심해 방폭문 · 소나 전망대 미리보기 [E]', '#67e8f9', 'rgba(8,51,68,0.94)', 4.2);
      b3Lbl.position.set(0, 3.6, 0.2);
      b3Group.add(b3Lbl);
      worldGroup.add(b3Group);
      interactables.push({
        id: 'b3f_door',
        type: 'b3f_door',
        x: b3X,
        z: b3Z + 0.8,
        radius: 3.3,
        label: '🌊 B3F 심해 소나 전망대 미리보기'
      });
    }

    const sx = spawnAt ? spawnAt[0] : 0;
    const sz = spawnAt ? spawnAt[1] : (elevZ - 2.6);
    spawnPlayer(sx, sz, Math.PI);
    updateContextualHudButtons();
  }

  function findResidentRoom(rawNick) {
    const clean = String(rawNick || '').trim().replace(/^@+/, '').toLowerCase();
    if (!clean || clean === '방문자' || clean === 'tester' || clean === 'visitor') return null;

    const state = getState();
    const zones = (ZONES_BY_MODE.civil || []).filter((z) => (state.members || 0) >= (z.req || 0));

    // 1. 시트에 등록된 입주자 슬롯 위치 검색
    if (getZoneItems && clusterRoster) {
      for (const z of zones) {
        const items = getZoneItems(z, state);
        const clusters = clusterRoster(items, state.mode, FACILITY_REGISTRY);
        const cols = z.cols || 4;
        const baseSlots = z.isFieldCamp ? Math.max(10, clusters.length) : Math.max(z.cap || 8, clusters.length);
        const rows = Math.max(z.rows || 2, Math.ceil(baseSlots / cols));
        for (let i = 0; i < clusters.length; i++) {
          const grp = clusters[i];
          const hit = grp.members.find((m, mi) => String(getHandle(m, mi)).replace(/^@+/, '').toLowerCase() === clean);
          if (hit) {
            const r = Math.floor(i / cols);
            const c = i % cols;
            const sx = (c - (cols - 1) / 2) * 5;
            const sz = (r - (rows - 1) / 2) * 4.6;
            const floorId = z.id === 'c1' ? 'b1f' : z.id;
            return { floor: floorId, x: sx, z: sz + 2.0, facility: grp.label || getSlotLabel(hit, state.mode) };
          }
        }
      }
      // 예외 특별 입주자 (yoon_kkon99, kimhyunseo185, eintergen 계측기)
      const exHit = (state.roster || []).find((r, ri) => r && r.isException && String(getHandle(r, ri)).replace(/^@+/, '').toLowerCase() === clean);
      if (exHit) {
        return { floor: 'b1f', x: 0, z: 1.5, facility: getSlotLabel(exHit, state.mode) };
      }
    }

    // 2. 1F 대평원 랜드마크 매핑
    const surfaceMap = {
      'minjun_325_': { floor: 'surface', x: -15.5, z: -18.5, facility: '천문대' },
      'se.ri.thy_': { floor: 'surface', x: -6.0, z: -21.2, facility: '대형냉각탑' },
      'jeongseoyong490': { floor: 'surface', x: -24.2, z: 9.5, facility: '강가 대농장' },
      'lji.an0925': { floor: 'surface', x: -24.6, z: -9.8, facility: '꽃밭 양봉장' },
      'is_this_gyu': { floor: 'surface', x: 18.0, z: -8.2, facility: '건담 지상 발사대' }
    };
    return surfaceMap[clean] || null;
  }

  function loadFloor(targetFloor, spawnAt = null) {
    if (targetFloor === 'surface') {
      buildSurfaceWorld(spawnAt || [0, 4.6]);
    } else if (targetFloor === 'sonar_b3f') {
      buildSonarB3FWorld(spawnAt || [0, 2.2]);
    } else {
      buildUndergroundZone(targetFloor || 'c1', spawnAt);
    }
    minimapFrame = 0;
    drawMinimap(performance.now() * 0.001);
  }

  function switchFloorWithFade(nextFloor, spawnAt = null) {
    const fade = $('walkFadeOverlay');
    if (fade) fade.style.opacity = '1';
    playSfx('blip');
    setTimeout(() => {
      if (!active) return;
      loadFloor(nextFloor, spawnAt);
      if (fade) fade.style.opacity = '0';
    }, 260);
  }

  function jumpToZone(zoneId) {
    if (!zoneId || zoneId === 'overview') {
      if (active) exitWalkMode();
      return;
    }
    const targetFloor = zoneId === 'c1' ? 'b1f' : zoneId;
    if (!active) {
      enterWalkMode(sessionStorage.getItem('pw_walk_nick') || '@방문자', targetFloor);
    } else {
      switchFloorWithFade(targetFloor);
    }
  }

  function teleportToMyRoom() {
    if (!active) return false;
    const room = findResidentRoom(nickname);
    if (room) {
      showToast(`🏠 ${nickname}님의 [${room.facility}] 앞으로 순간이동합니다!`, 'buff', 2600);
      if (floor === room.floor && player) {
        player.position.set(room.x, getSurfaceHeight(room.x, room.z), room.z);
        playSfx('enter');
      } else {
        switchFloorWithFade(room.floor, [room.x, room.z]);
      }
      window.trackPWEvent?.('teleport_my_room', { found: true, floor: room.floor });
      return true;
    }
    showToast('✨ 메인 광장으로 이동! 댓글로 나만의 방을 신청해 보세요!', 'info', 2600);
    if (floor !== 'surface') {
      switchFloorWithFade('surface', [0, 4.8]);
    } else if (player) {
      player.position.set(0, getSurfaceHeight(0, 4.8), 4.8);
      playSfx('blip');
    }
    window.trackPWEvent?.('teleport_my_room', { found: false });
    return false;
  }

  function triggerEmote(type) {
    if (!active || !player) return false;
    const now = performance.now();
    if (type === 'jump') {
      jump();
      return true;
    }
    if (type === 'wave') {
      emoteState = { type: 'wave', endAt: now + 2200 };
      playSfx('blip');
      return true;
    }
    if (type === 'dance') {
      if (emoteState && emoteState.type === 'dance') {
        emoteState = null;
      } else {
        emoteState = { type: 'dance', endAt: Infinity };
      }
      playSfx('blip');
      return true;
    }
    if (type === 'emoji') {
      const em = EMOJI_LIST[emojiCycleIdx % EMOJI_LIST.length];
      emojiCycleIdx++;
      const sp = makeSprite(em, '#ffffff', 'rgba(15,23,42,0.75)', 1.25);
      sp.position.set(player.position.x, player.position.y + 2.8, player.position.z);
      worldGroup.add(sp);
      emojiPopups.push({ mesh: sp, life: 0, maxLife: 1.75 });
      const btn = $('btnEmoteEmoji');
      if (btn) btn.textContent = EMOJI_LIST[emojiCycleIdx % EMOJI_LIST.length];
      playSfx('jump');
      window.trackPWEvent?.('emote_emoji', { emoji: em });
      return true;
    }
    return false;
  }

  function spawnCyanParticles(cx, cz) {
    const colors = [0x22d3ee, 0x67e8f9, 0x38bdf8, 0xa5f3fc];
    for (let i = 0; i < 16; i++) {
      const ang = (Math.PI * 2 * i) / 16 + Math.random() * 0.25;
      const spd = 0.8 + Math.random() * 1.4;
      const p = new THREE.Mesh(
        new THREE.BoxGeometry(0.14, 0.14, 0.14),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 })
      );
      p.position.set(cx + Math.cos(ang) * 0.35, 1.45 + Math.random() * 0.3, cz + Math.sin(ang) * 0.35);
      worldGroup.add(p);
      cyanParticles.push({
        mesh: p,
        vx: Math.cos(ang) * spd,
        vy: 1.1 + Math.random() * 1.3,
        vz: Math.sin(ang) * spd,
        life: 0,
        maxLife: 1.35 + Math.random() * 0.35
      });
    }
  }

  function getFloorDisplayName() {
    const badgeText = $('walkFloorBadge')?.textContent?.trim();
    if (badgeText) return badgeText;
    const map = {
      surface: '🌿 지상 1F 대평원',
      b1f: '🏗️ 지하 B1F 벙커',
      c0: '🚧 지상 임시 작업장',
      c2: '🛰️ 지하 B2F 구역',
      c3: '🏗️ 지하 B3F 구역',
      c4: '🏗️ 지하 B4F 구역',
      c5: '🏗️ 지하 B5F 구역',
      sonar_b3f: '🌊 B3F 소나 전망대'
    };
    return map[floor] || floor;
  }

  function drawMinimap(t = 0) {
    if (!active || photoMode || !player) return;
    const canvas = $('walkMinimapCanvas');
    if (!canvas) return;
    const g = canvas.getContext('2d');
    if (!g) return;

    const w = canvas.width || 108;
    const h = canvas.height || 108;
    const cx = w * 0.5;
    const cy = h * 0.5;
    const rad = Math.min(cx, cy) - 3;

    g.clearRect(0, 0, w, h);

    // Clip to radar circle
    g.save();
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.clip();

    // Dark sci-fi radar background
    const bg = g.createRadialGradient(cx, cy, 4, cx, cy, rad);
    bg.addColorStop(0, 'rgba(8, 38, 62, 0.90)');
    bg.addColorStop(1, 'rgba(2, 8, 18, 0.94)');
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    // Subtle concentric grid rings & crosshair
    g.strokeStyle = 'rgba(34, 211, 238, 0.22)';
    g.lineWidth = 1;
    [0.33, 0.66].forEach((k) => {
      g.beginPath();
      g.arc(cx, cy, rad * k, 0, Math.PI * 2);
      g.stroke();
    });
    g.beginPath();
    g.moveTo(cx - rad, cy);
    g.lineTo(cx + rad, cy);
    g.moveTo(cx, cy - rad);
    g.lineTo(cx, cy + rad);
    g.stroke();

    // Rotating radar sweep line & wedge
    const sweepAng = (t * 1.65) % (Math.PI * 2);
    g.beginPath();
    g.moveTo(cx, cy);
    g.arc(cx, cy, rad, sweepAng - 0.55, sweepAng);
    g.closePath();
    g.fillStyle = 'rgba(34, 211, 238, 0.16)';
    g.fill();

    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx + Math.cos(sweepAng) * rad, cy + Math.sin(sweepAng) * rad);
    g.strokeStyle = 'rgba(103, 232, 249, 0.72)';
    g.lineWidth = 1.4;
    g.stroke();

    // Map world bounds proportionally into radar disc
    const spanX = Math.max(1, mapBounds.maxX - mapBounds.minX);
    const spanZ = Math.max(1, mapBounds.maxZ - mapBounds.minZ);
    const maxSpan = Math.max(spanX, spanZ);
    const scale = (rad * 1.56) / maxSpan;
    const midX = (mapBounds.minX + mapBounds.maxX) * 0.5;
    const midZ = (mapBounds.minZ + mapBounds.maxZ) * 0.5;
    const toMap = (wx, wz) => ({
      mx: cx + (wx - midX) * scale,
      my: cy + (wz - midZ) * scale
    });

    // Floor bounds rectangle
    const bx = cx - (spanX * scale) * 0.5;
    const by = cy - (spanZ * scale) * 0.5;
    g.strokeStyle = 'rgba(56, 189, 248, 0.45)';
    g.lineWidth = 1.2;
    g.strokeRect(bx, by, spanX * scale, spanZ * scale);

    // Key landmarks / facilities (interactables)
    for (let i = 0; i < interactables.length; i++) {
      const it = interactables[i];
      const { mx, my } = toMap(it.x, it.z);
      let col = '#38bdf8';
      let r = 2.4;
      if (it.type === 'hatch' || it.type === 'b2f_door') {
        col = '#facc15';
        r = 3.2;
      } else if (it.type === 'drone_beacon' || it.type === 'sonar') {
        col = '#22d3ee';
        r = 3.4 + 0.7 * Math.sin(t * 5);
      } else if (it.gameKey === 'airport') {
        col = '#7dd3fc';
        r = 3.8 + 0.5 * Math.sin(t * 4);
      } else if (it.type === 'parkour_cp') {
        col = '#4ade80';
        r = 2.8;
      } else if (it.type === 'reactor_switch') {
        col = '#f87171';
        r = 2.9;
      } else if (it.type === 'cat') {
        col = '#f9a8d4';
        r = 2.1;
      } else if (it.type === 'npc') {
        col = '#fde047';
        r = 2.3;
      }
      g.beginPath();
      g.arc(mx, my, r, 0, Math.PI * 2);
      g.fillStyle = col;
      g.fill();
    }

    // Player directional arrow (yaw forward vector: -sin(yaw), -cos(yaw))
    const { mx: px, my: py } = toMap(player.position.x, player.position.z);
    const arrowAng = Math.atan2(-Math.cos(yaw), -Math.sin(yaw));
    g.save();
    g.translate(px, py);
    g.rotate(arrowAng);
    g.beginPath();
    g.moveTo(6.2, 0);
    g.lineTo(-4.2, -3.8);
    g.lineTo(-2.2, 0);
    g.lineTo(-4.2, 3.8);
    g.closePath();
    g.fillStyle = '#4ade80';
    g.fill();
    g.strokeStyle = '#ecfdf5';
    g.lineWidth = 1.1;
    g.stroke();
    g.restore();

    g.restore();

    // Outer glowing bezel ring
    g.beginPath();
    g.arc(cx, cy, rad, 0, Math.PI * 2);
    g.strokeStyle = 'rgba(56, 189, 248, 0.78)';
    g.lineWidth = 1.8;
    g.stroke();

    // Tiny N indicator at top
    g.fillStyle = '#bae6fd';
    g.font = 'bold 8px sans-serif';
    g.textAlign = 'center';
    g.fillText('N', cx, 11);
  }

  function captureWalkStorySnap() {
    try {
      // Force fresh frame so WebGL canvas is never blank
      if (typeof window.__pwRenderNow === 'function') {
        window.__pwRenderNow();
      } else if (renderer && scene && camera) {
        renderer.render(scene, camera);
      }

      const glCanvas = renderer.domElement;
      if (!glCanvas) throw new Error('WebGL canvas not available');

      // Validate WebGL read access via toDataURL
      const srcDataUrl = glCanvas.toDataURL('image/png');
      if (!srcDataUrl || srcDataUrl.length < 100) {
        throw new Error('Empty WebGL snapshot');
      }

      const W = 1080;
      const H = 1920;
      const off = document.createElement('canvas');
      off.width = W;
      off.height = H;
      const g = off.getContext('2d');
      if (!g) throw new Error('2D context unavailable');

      g.fillStyle = '#020617';
      g.fillRect(0, 0, W, H);

      // Center-cropped cover fit from WebGL canvas
      const srcW = glCanvas.width || glCanvas.clientWidth || W;
      const srcH = glCanvas.height || glCanvas.clientHeight || H;
      const srcAspect = srcW / Math.max(1, srcH);
      const dstAspect = W / H;
      let sx = 0, sy = 0, sw = srcW, sh = srcH;
      if (srcAspect > dstAspect) {
        sw = srcH * dstAspect;
        sx = (srcW - sw) * 0.5;
      } else {
        sh = srcW / dstAspect;
        sy = (srcH - sh) * 0.5;
      }
      g.drawImage(glCanvas, sx, sy, sw, sh, 0, 0, W, H);

      // Subtle top & bottom vignettes for readability
      const topGrad = g.createLinearGradient(0, 0, 0, 290);
      topGrad.addColorStop(0, 'rgba(2, 6, 23, 0.72)');
      topGrad.addColorStop(1, 'rgba(2, 6, 23, 0)');
      g.fillStyle = topGrad;
      g.fillRect(0, 0, W, 290);

      const botGrad = g.createLinearGradient(0, H - 300, 0, H);
      botGrad.addColorStop(0, 'rgba(2, 6, 23, 0)');
      botGrad.addColorStop(1, 'rgba(2, 6, 23, 0.80)');
      g.fillStyle = botGrad;
      g.fillRect(0, H - 300, W, 300);

      // Helper for rounded pill
      const drawPill = (x, y, pw, ph, r, fill, stroke) => {
        g.beginPath();
        g.moveTo(x + r, y);
        g.lineTo(x + pw - r, y);
        g.quadraticCurveTo(x + pw, y, x + pw, y + r);
        g.lineTo(x + pw, y + ph - r);
        g.quadraticCurveTo(x + pw, y + ph, x + pw - r, y + ph);
        g.lineTo(x + r, y + ph);
        g.quadraticCurveTo(x, y + ph, x, y + ph - r);
        g.lineTo(x, y + r);
        g.quadraticCurveTo(x, y, x + r, y);
        g.closePath();
        g.fillStyle = fill;
        g.fill();
        g.strokeStyle = stroke;
        g.lineWidth = 3;
        g.stroke();
      };

      // Sleek top badge: PIXEL WORLD · BUNKER-100 + floor name
      const floorName = getFloorDisplayName();
      drawPill(110, 108, 860, 128, 36, 'rgba(8, 22, 42, 0.84)', 'rgba(56, 189, 248, 0.82)');
      g.textAlign = 'center';
      g.fillStyle = '#38bdf8';
      g.font = 'bold 34px sans-serif';
      g.fillText('PIXEL WORLD · BUNKER-100', W * 0.5, 160);
      g.fillStyle = '#e0f2fe';
      g.font = 'bold 30px sans-serif';
      g.fillText(floorName, W * 0.5, 208);

      // Sleek bottom watermark: <nickname> · @civil_pix
      const nickLabel = `${nickname || '@방문자'} · @civil_pix`;
      drawPill(160, H - 208, 760, 96, 48, 'rgba(8, 22, 42, 0.84)', 'rgba(250, 204, 21, 0.82)');
      g.fillStyle = '#fef08a';
      g.font = 'bold 36px sans-serif';
      g.fillText(nickLabel, W * 0.5, H - 148);

      const finalUrl = off.toDataURL('image/png');
      const safeNick = String(nickname || 'visitor').replace(/^@+/, '').replace(/[^a-zA-Z0-9._-]/g, '_') || 'visitor';
      const a = document.createElement('a');
      a.href = finalUrl;
      a.download = `bunker100-snap-${safeNick}.png`;
      document.body.appendChild(a);
      a.click();
      a.remove();

      playSfx('enter');
      showToast('📸 9:16 인스타 인증샷 저장 완료! 스토리에 @civil_pix 태그해 공유해보세요!', 'buff', 3800);
      window.trackPWEvent?.('story_snap_916', { floor });
      return true;
    } catch (err) {
      console.warn('[captureWalkStorySnap] failed:', err);
      showToast('⚠️ 인증샷 캡처에 실패했습니다. 잠시 후 다시 시도하거나 기기 스크린샷을 이용해 주세요.', 'alert', 3800);
      return false;
    }
  }

  function spawnHeartParticles(cx, cz) {
    const colors = [0xf472b6, 0xef4444, 0xfb7185];
    for (let i = 0; i < 8; i++) {
      const heart = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 0.16, 0.08),
        new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 })
      );
      heart.position.set(
        cx + (Math.random() - 0.5) * 0.9,
        0.95 + Math.random() * 0.35,
        cz + (Math.random() - 0.5) * 0.9
      );
      worldGroup.add(heart);
      heartParticles.push({
        mesh: heart,
        vy: 1.2 + Math.random() * 0.8,
        vx: (Math.random() - 0.5) * 0.4,
        life: 0,
        maxLife: 1.45
      });
    }
  }

  function getNpcLine(handle, facility) {
    const h = String(handle || '').toLowerCase();
    if (h.includes('ehdbs._.2')) return '내 50kg 덤벨 못 보셨나요?';
    if (h.includes('eintergen')) return '빨간 버튼 절대 누르지 마세요';
    if (h.includes('xx_hyuun.xx')) return 'PC방 자리 있습니다';
    return `${facility || '이 구역'}에 오신 걸 환영합니다!`;
  }

  function triggerInteraction(target = nearestInteract) {
    if (!active || !target) return false;
    if (!target.data && target.id) {
      target = interactables.find((it) => it.id === target.id) || target;
    }
    if (target.type === 'hatch') {
      const nextFloor = target.targetFloor || (floor === 'surface' ? 'b1f' : (floor === 'sonar_b3f' || floor === 'c2' ? 'b1f' : 'surface'));
      switchFloorWithFade(nextFloor);
      return true;
    }
    if (target.type === 'sonar') {
      return triggerSonarScan();
    }
    if (target.type === 'npc') {
      const { mesh, handle, facility } = target.data || {};
      const line = getNpcLine(handle, facility);
      if (mesh) showSpeechBubble(mesh, line, '#fde047');
      showToast(`💬 ${handle}: "${line}"`, 'info', 2800);
      playSfx('blip');
      return true;
    }
    if (target.type === 'cat') {
      const { mesh } = target.data || {};
      const wp = new THREE.Vector3();
      if (mesh) {
        mesh.getWorldPosition(wp);
        showSpeechBubble(mesh, '야옹! ♥', '#f9a8d4');
      } else {
        wp.set(target.x, 0, target.z);
      }
      spawnHeartParticles(wp.x, wp.z);
      playSfx('jump');
      return true;
    }
    if (target.type === 'reactor_switch') {
      if (!savedLighting) {
        savedLighting = {
          ambCol: ambientLight.color.getHex(),
          ambInt: ambientLight.intensity,
          sunCol: sun.color.getHex(),
          sunInt: sun.intensity,
          bgCol: scene.background ? scene.background.getHex() : 0x070b14
        };
      }
      if (!reactorAlertLight) {
        reactorAlertLight = new THREE.PointLight(0xef4444, 3.0, 28);
        reactorAlertLight.position.set(target.x, 3.5, target.z);
        worldGroup.add(reactorAlertLight);
      }
      reactorAlertEnd = performance.now() + 3000;
      showToast('🚨 [경고] 원자로 비상 스위치 작동! 3초 후 자동 복구됩니다!', 'alert', 3100);
      playSfx('alarm');
      return true;
    }
    if (target.type === 'b2f_door') {
      const b2fUnlocked = ((getState?.()?.members ?? (typeof window !== 'undefined' && window.FOLLOW_POWER_CONFIG?.current) ?? 161) >= 100);
      if (b2fUnlocked) {
        playSfx('elev');
        showToast('🛰️ 지하 B2F 고대드론 유적에 입장했습니다!', 'sonar', 3200);
        switchFloorWithFade('c2');
        return true;
      }
      b2fEyesUntil = performance.now() + 2600;
      if (b2fEyesGroup) b2fEyesGroup.visible = true;
      const msg = '…위층 좀 조용히 해주세요 (팔로워 100명 돌파 시 해금 예정)';
      if (b2fDoorMesh) showSpeechBubble(b2fDoorMesh, msg, '#f87171');
      showToast(`🚪 ${msg}`, 'alert', 3200);
      playSfx('blip');
      return true;
    }
    if (target.type === 'b3f_door') {
      playSfx('sonar');
      showToast('🌊 B3F 소나 전망대로 이동합니다! (500명 달성 시 정식 개방)', 'sonar', 3400);
      switchFloorWithFade('sonar_b3f');
      return true;
    }
    if (target.type === 'drone_beacon') {
      const msg = '🛰️ [고대드론 통신 해독] B3F 심해 유적 에너지 파동 상승 중... 팔로워 500명 도달 시 봉인 해제';
      spawnCyanParticles(target.x, target.z);
      if (target.data?.mesh) showSpeechBubble(target.data.mesh, '신호 해독 중… B3F 봉인 반응 ↑', '#67e8f9');
      showToast(msg, 'sonar', 4400);
      playSfx('sonar');
      window.trackPWEvent?.('b2f_drone_decode');
      return true;
    }
    if (target.type === 'minigame' && target.gameKey) {
      launchMiniGame(target.gameKey);
      return true;
    }
    if (target.type === 'parkour_cp' && player) {
      if (parkourState.checkpoint >= 5 && parkourPlatforms[4]) {
        const cp = parkourPlatforms[4];
        player.position.set(cp.x, cp.y, cp.z);
        vy = 0;
        grounded = true;
        playSfx('enter');
        showToast('🚩 체크포인트 #5로 복귀했습니다!', 'buff', 2200);
      } else {
        showToast('🏃 발판 1번부터 올라가 #5 체크포인트를 활성화해 보세요!', 'info', 2400);
      }
      return true;
    }
    return false;
  }

  function moveWithCollision(dx, dz) {
    if (!player) return;
    const rad = jeepMounted ? 0.82 : 0.48;
    let nx = Math.max(mapBounds.minX, Math.min(mapBounds.maxX, player.position.x + dx));
    let pz = player.position.z;
    let hitX = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (nx + rad > c.minX && nx - rad < c.maxX &&
          pz + rad > c.minZ && pz - rad < c.maxZ) {
        hitX = true;
        break;
      }
    }
    if (!hitX) player.position.x = nx;

    let nz = Math.max(mapBounds.minZ, Math.min(mapBounds.maxZ, player.position.z + dz));
    const px = player.position.x;
    let hitZ = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (px + rad > c.minX && px - rad < c.maxX &&
          nz + rad > c.minZ && nz - rad < c.maxZ) {
        hitZ = true;
        break;
      }
    }
    if (!hitZ) player.position.z = nz;
  }

  function jump() {
    if (!active || !grounded) return;
    vy = jeepMounted ? 6.8 : 8.4;
    grounded = false;
    playSfx('jump');
  }

  function enterWalkMode(rawNick, forcedFloor = null) {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
    keys.w = keys.a = keys.s = keys.d = false;
    joyX = joyY = 0;
    nickname = normalizeNick(rawNick);
    sessionStorage.setItem('pw_walk_nick', nickname);
    active = true;
    photoMode = false;
    controls.enabled = false;

    document.querySelectorAll('.w3d-toolbar').forEach((el) => el.classList.add('hidden'));
    const exitBtn = $('btnExitInterior3D');
    if (exitBtn) exitBtn.classList.add('hidden');
    const hint = $('w3dOrbitHint');
    if (hint) hint.classList.add('hidden');

    const hud = $('walkHudOverlay');
    if (hud) hud.classList.remove('hidden');
    const photoBtn = $('btnPhotoMode3D');
    if (photoBtn) {
      photoBtn.classList.remove('hidden');
      photoBtn.textContent = '📸 UI 숨기기';
    }
    $('btnModeOrbit')?.classList.remove('is-active');
    $('btnModeWalk')?.classList.add('is-active');

    if (forcedFloor) {
      loadFloor(forcedFloor);
    } else {
      const room = findResidentRoom(nickname);
      if (room) {
        loadFloor(room.floor, [room.x, room.z]);
        showToast(`🏠 ${nickname}님의 [${room.facility}] 앞으로 스폰되었습니다!`, 'buff', 2800);
      } else {
        loadFloor('surface', [0, 4.6]);
      }
      window.trackPWEvent?.('walk_mode_enter', { has_room: !!room });
    }
  }

  function exitWalkMode() {
    active = false;
    photoMode = false;
    reactorAlertEnd = 0;
    savedLighting = null;
    gymBuffEnd = 0;
    rollerGraceEnd = 0;
    rollerActive = false;
    emoteState = null;
    setJeepMounted(false);
    keys.w = keys.a = keys.s = keys.d = false;
    joyX = joyY = 0;

    camera.fov = 45;
    camera.updateProjectionMatrix();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.0085);
    ambientLight.color.setHex(0xdbeafe);
    ambientLight.intensity = 0.85;
    sun.color.setHex(0xfffbeb);
    sun.intensity = 1.35;
    rim.intensity = 1.2;

    controls.enabled = true;
    document.querySelectorAll('.w3d-toolbar').forEach((el) => el.classList.remove('hidden'));
    const hint = $('w3dOrbitHint');
    if (hint) hint.classList.remove('hidden');
    $('walkHudOverlay')?.classList.add('hidden');
    $('btnPhotoMode3D')?.classList.add('hidden');
    $('btnSonarScan3D')?.classList.add('hidden');
    $('walkBuffBadge')?.classList.add('hidden');
    $('w3dModeToggle')?.classList.remove('hidden');
    $('btnModeWalk')?.classList.remove('is-active');
    $('btnModeOrbit')?.classList.add('is-active');

    rebuildScene();
    resetCam();
  }

  function togglePhotoMode() {
    if (!active) return;
    photoMode = !photoMode;
    const hud = $('walkHudOverlay');
    const modeToggle = $('w3dModeToggle');
    const btn = $('btnPhotoMode3D');
    if (photoMode) {
      hud?.classList.add('hidden');
      modeToggle?.classList.add('hidden');
      if (btn) btn.textContent = '📸 UI 복구';
    } else {
      hud?.classList.remove('hidden');
      modeToggle?.classList.remove('hidden');
      if (btn) btn.textContent = '📸 UI 숨기기';
    }
    updateContextualHudButtons();
    playSfx('blip');
  }

  function getSpeedMultiplier(now) {
    let mult = 1.0;
    if (jeepMounted && floor === 'surface') mult = 1.9;
    else if (now < gymBuffEnd) mult = 1.5;
    else if (rollerActive) mult = 1.35;
    return mult;
  }

  function update(dt, t) {
    if (!active || !player) return;
    const now = performance.now();

    // 0. 구역 미니 버프 체크 (헬스장 / 롤러장)
    for (let i = 0; i < gymZones.length; i++) {
      const gz = gymZones[i];
      if (Math.hypot(player.position.x - gz.x, player.position.z - gz.z) <= gz.radius) {
        const wasActive = now < gymBuffEnd;
        gymBuffEnd = now + 30000;
        if (!wasActive && now - gymLastTriggerAt > 2000) {
          gymLastTriggerAt = now;
          showToast('💪 헬스장 펌핑 발동! 30초간 이동속도 1.5배!', 'buff', 2600);
          playSfx('enter');
        }
      }
    }

    let inRoller = false;
    for (let i = 0; i < rollerZones.length; i++) {
      const rz = rollerZones[i];
      if (Math.hypot(player.position.x - rz.x, player.position.z - rz.z) <= rz.radius) {
        inRoller = true;
        break;
      }
    }
    if (inRoller) {
      if (!rollerActive) {
        showToast('🛼 네온 롤러스케이트 글라이딩 ON!', 'info', 2000);
        playSfx('blip');
      }
      rollerGraceEnd = now + 1800;
    }
    rollerActive = now < rollerGraceEnd;

    // 상단 미니 버프/타이머 배지 갱신
    const buffBadge = $('walkBuffBadge');
    if (buffBadge) {
      if (jeepMounted && floor === 'surface') {
        buffBadge.textContent = '🚙 지프 드라이브 ON (1.9x)';
        buffBadge.style.borderColor = '#34d399';
        buffBadge.style.color = '#a7f3d0';
        buffBadge.style.background = 'rgba(6,78,59,0.9)';
        buffBadge.classList.remove('hidden');
      } else if (now < gymBuffEnd) {
        const sec = Math.max(1, Math.ceil((gymBuffEnd - now) / 1000));
        buffBadge.textContent = `💪 헬스장 펌핑 1.5x · ${sec}s`;
        buffBadge.style.borderColor = '#facc15';
        buffBadge.style.color = '#fef08a';
        buffBadge.style.background = 'rgba(113,63,18,0.9)';
        buffBadge.classList.remove('hidden');
      } else if (rollerActive) {
        buffBadge.textContent = '🛼 롤러 글라이딩 ON';
        buffBadge.style.borderColor = '#f472b6';
        buffBadge.style.color = '#fbcfe8';
        buffBadge.style.background = 'rgba(88,28,135,0.9)';
        buffBadge.classList.remove('hidden');
      } else {
        buffBadge.classList.add('hidden');
      }
    }

    // 1. 이동 벡터 계산 (키보드 + 가상 조이스틱 + 버프 속도)
    let inX = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joyX;
    let inY = (keys.s ? 1 : 0) - (keys.w ? 1 : 0) + joyY;
    const mag = Math.hypot(inX, inY);
    if (mag > 1) {
      inX /= mag;
      inY /= mag;
    }

    const spd = BASE_MOVE_SPEED * getSpeedMultiplier(now);
    const fwdX = -Math.sin(yaw);
    const fwdZ = -Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    if (!photoMode && !isMiniGameModalOpen() && mag > 0.05) {
      if (emoteState && emoteState.type === 'dance') emoteState = null;
      const targetVx = (rightX * inX - fwdX * inY) * spd;
      const targetVz = (rightZ * inX - fwdZ * inY) * spd;
      if (rollerActive) {
        velX += (targetVx - velX) * Math.min(1, dt * 5.2);
        velZ += (targetVz - velZ) * Math.min(1, dt * 5.2);
      } else {
        velX = targetVx;
        velZ = targetVz;
      }
    } else if (rollerActive) {
      velX *= Math.max(0, 1 - dt * 2.6);
      velZ *= Math.max(0, 1 - dt * 2.6);
    } else {
      velX = 0;
      velZ = 0;
    }

    const moveMag = Math.hypot(velX, velZ);
    if (moveMag > 0.15) {
      moveWithCollision(velX * dt, velZ * dt);

      const moveHeading = Math.atan2(velX, velZ);
      let diff = moveHeading - player.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.rotation.y += diff * Math.min(1, dt * 12);

      if (jeepMounted && jeepMesh && jeepMesh.userData.wheels) {
        jeepMesh.userData.wheels.forEach((w) => { w.rotation.x += moveMag * dt * 1.4; });
      }

      if (rollerActive && now - lastTrailAt > 55) {
        lastTrailAt = now;
        const tCol = (Math.floor(now / 120) % 2 === 0) ? 0xf472b6 : 0x22d3ee;
        const tr = new THREE.Mesh(
          new THREE.BoxGeometry(0.28, 0.05, 0.28),
          new THREE.MeshBasicMaterial({ color: tCol, transparent: true, opacity: 0.9 })
        );
        tr.position.set(player.position.x, player.position.y + 0.05, player.position.z);
        worldGroup.add(tr);
        neonTrails.push({ mesh: tr, life: 0, maxLife: 0.72 });
      }

      walkPhase += dt * (rollerActive ? 7.5 : 11);
      const ud = player.userData || {};
      if (jeepMounted) {
        if (ud.leftLegPivot) ud.leftLegPivot.rotation.x = -0.8;
        if (ud.rightLegPivot) ud.rightLegPivot.rotation.x = -0.8;
      } else {
        const swing = Math.sin(walkPhase) * 0.55;
        if (ud.leftLegPivot) ud.leftLegPivot.rotation.x = swing;
        if (ud.rightLegPivot) ud.rightLegPivot.rotation.x = -swing;
        if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -swing * 0.8;
        if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = swing * 0.8;
      }
      player.rotation.z = rollerActive ? Math.sin(walkPhase * 0.6) * 0.08 : 0;
    } else if (player.userData) {
      player.rotation.z = 0;
      const ud = player.userData;
      if (ud.leftLegPivot) ud.leftLegPivot.rotation.x *= 0.8;
      if (ud.rightLegPivot) ud.rightLegPivot.rotation.x *= 0.8;
      if (ud.leftArmPivot) ud.leftArmPivot.rotation.x *= 0.8;
      if (ud.rightArmPivot) ud.rightArmPivot.rotation.x *= 0.8;
    }

    // 1.5 이모션 모션 (손흔들기 / 앉기-춤)
    if (emoteState) {
      if (now >= emoteState.endAt) {
        emoteState = null;
      } else if (player.userData) {
        const ud = player.userData;
        if (emoteState.type === 'wave' && ud.rightArmPivot) {
          ud.rightArmPivot.rotation.z = -2.5 + Math.sin(t * 14) * 0.35;
          ud.rightArmPivot.rotation.x = 0;
        } else if (emoteState.type === 'dance') {
          if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -1.1 + Math.sin(t * 10) * 0.65;
          if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = -1.1 - Math.sin(t * 10) * 0.65;
          if (ud.leftLegPivot) ud.leftLegPivot.rotation.x = -0.35 - Math.abs(Math.sin(t * 10)) * 0.25;
          if (ud.rightLegPivot) ud.rightLegPivot.rotation.x = -0.35 - Math.abs(Math.cos(t * 10)) * 0.25;
        }
      }
    } else if (player.userData && player.userData.rightArmPivot) {
      player.userData.rightArmPivot.rotation.z *= 0.8;
    }

    // 2. 점프, 중력 & 지형 높이 접지 보정 (curY 전달로 하늘 점프맵 공중 발판 아래 통과 & 위 착지 지원)
    const terrainY = getSurfaceHeight(player.position.x, player.position.z, player.position.y);
    const baseFootY = terrainY + (jeepMounted ? 0.32 : 0) + (emoteState && emoteState.type === 'dance' ? Math.abs(Math.sin(t * 10)) * 0.16 : 0);
    if (!grounded) {
      vy -= 22 * dt;
      player.position.y += vy * dt;
      if (player.position.y <= baseFootY) {
        player.position.y = baseFootY;
        vy = 0;
        grounded = true;
      }
    } else if (player.position.y > baseFootY + 0.35) {
      grounded = false;
      vy = 0;
    } else {
      player.position.y += (baseFootY - player.position.y) * Math.min(1, dt * 16);
    }

    // 2.5 트램펄린 점프 패드, 하늘 점프맵 체크포인트/완주 & 황금 코인 수집
    if (floor === 'surface' && !isMiniGameModalOpen()) {
      // Bounce pads
      if (now - lastBounceAt > 450 && (grounded || vy <= 0.5)) {
        for (let i = 0; i < bouncePads.length; i++) {
          const bp = bouncePads[i];
          if (player.position.y < 0.8 && Math.hypot(player.position.x - bp.x, player.position.z - bp.z) <= bp.radius) {
            vy = 13.5;
            grounded = false;
            lastBounceAt = now;
            playSfx('jump');
            showToast('🎈 점프 패드 발사!', 'buff', 1800);
            break;
          }
        }
      }
      // Parkour platform triggers
      if (grounded && parkourPlatforms.length === 10) {
        for (let i = 0; i < parkourPlatforms.length; i++) {
          const p = parkourPlatforms[i];
          if (Math.abs(player.position.y - p.y) < 0.45 && Math.hypot(player.position.x - p.x, player.position.z - p.z) <= p.w * 0.55) {
            if (p.idx === 1 && !parkourState.active) {
              parkourState.active = true;
              parkourState.startTime = now;
              parkourState.completed = false;
            } else if (p.idx === 5 && parkourState.checkpoint < 5) {
              parkourState.checkpoint = 5;
              playSfx('blip');
              showToast('🚩 체크포인트 도달! (#5/10)', 'sonar', 2500);
            } else if (p.idx === 10 && !parkourState.completed) {
              parkourState.completed = true;
              const elapsed = parkourState.active ? ((now - parkourState.startTime) / 1000).toFixed(1) : '0.0';
              parkourState.active = false;
              const badge = '🏃 파쿠르 마스터';
              try { localStorage.setItem('pw_plains_title_v1', badge); } catch (_) {}
              updatePlayerTitleBadge(badge);
              playSfx('enter');
              showToast(`🏆 하늘 점프맵 완주: ${elapsed}초! [${badge}] 칭호 장착!`, 'buff', 4500);
              window.trackPWEvent?.('parkour_finish', { sec: Number(elapsed) });
            }
            break;
          }
        }
      }
      // Golden coins
      for (let i = 0; i < goldenCoins.length; i++) {
        const c = goldenCoins[i];
        if (c.collected) continue;
        const d3 = Math.hypot(player.position.x - c.x, (player.position.y + 0.9) - c.y, player.position.z - c.z);
        if (d3 <= 1.55) {
          c.collected = true;
          if (c.mesh?.parent) c.mesh.parent.remove(c.mesh);
          collectedCoinIds.add(c.id);
          try { localStorage.setItem('pw_plains_coins_v1', JSON.stringify(Array.from(collectedCoinIds))); } catch (_) {}
          playSfx('enter');
          const count = collectedCoinIds.size;
          if (count >= 10) {
            const badge = '👑 대평원 탐험왕';
            try { localStorage.setItem('pw_plains_title_v1', badge); } catch (_) {}
            updatePlayerTitleBadge(badge);
            showToast(`👑 황금 코인 10/10 올클리어! [${badge}] 칭호 장착!`, 'buff', 5000);
            window.trackPWEvent?.('coins_all_collected');
          } else {
            showToast(`🪙 황금 코인 ${count}/10 발견!`, 'buff', 2400);
          }
        }
      }
    }

    // 3. 카메라 추적 (일반 3인칭 vs UI 숨기기 정면 촬영 모드)
    if (photoMode) {
      const faceX = Math.sin(player.rotation.y);
      const faceZ = Math.cos(player.rotation.y);
      const targetCam = new THREE.Vector3(
        player.position.x + faceX * 4.2,
        player.position.y + 1.85,
        player.position.z + faceZ * 4.2
      );
      camera.position.lerp(targetCam, 0.16);
      camera.lookAt(player.position.x, player.position.y + 1.35, player.position.z);
    } else {
      const dist = floor === 'surface' ? (jeepMounted ? 9.6 : 8.2) : (floor === 'sonar_b3f' ? 7.6 : 6.6);
      const cx = player.position.x + Math.sin(yaw) * Math.cos(pitch) * dist;
      const cy = player.position.y + 1.5 + Math.sin(pitch) * dist;
      const cz = player.position.z + Math.cos(yaw) * Math.cos(pitch) * dist;
      camera.position.lerp(new THREE.Vector3(cx, cy, cz), 0.22);
      camera.lookAt(player.position.x, player.position.y + 1.35, player.position.z);
    }

    // 4. 동적 NPC 위치 갱신 & 가장 가까운 상호작용 탐색
    let best = null;
    let bestDist = Infinity;
    for (let i = 0; i < interactables.length; i++) {
      const it = interactables[i];
      if (it.data && it.data.mesh && (it.data.walker || it.data.trackMesh)) {
        it.x = it.data.mesh.position.x;
        it.z = it.data.mesh.position.z;
      }
      const d = Math.hypot(player.position.x - it.x, player.position.z - it.z);
      if (d <= it.radius && d < bestDist) {
        best = it;
        bestDist = d;
      }
    }
    nearestInteract = best;
    const promptEl = $('walkInteractPrompt');
    const btnInteract = $('btnWalkInteract');
    if (best) {
      if (promptEl) {
        promptEl.textContent = `[E / 탭] ${best.label}`;
        promptEl.classList.remove('hidden');
      }
      if (btnInteract) {
        btnInteract.style.borderColor = '#facc15';
        btnInteract.style.color = '#fef08a';
        btnInteract.style.background = 'rgba(113,63,18,0.85)';
      }
    } else {
      if (promptEl) promptEl.classList.add('hidden');
      if (btnInteract) {
        btnInteract.style.borderColor = 'rgba(148,163,184,0.65)';
        btnInteract.style.color = '#cbd5e1';
        btnInteract.style.background = 'rgba(15,23,42,0.72)';
      }
    }

    // 5. 하트 & 이모지 & 네온 트레일 & 소나 링 파티클
    for (let i = heartParticles.length - 1; i >= 0; i--) {
      const hp = heartParticles[i];
      hp.life += dt;
      hp.mesh.position.y += hp.vy * dt;
      hp.mesh.position.x += hp.vx * dt;
      hp.mesh.rotation.y += dt * 4;
      hp.mesh.material.opacity = Math.max(0, 1 - hp.life / hp.maxLife);
      if (hp.life >= hp.maxLife) {
        if (hp.mesh.parent) hp.mesh.parent.remove(hp.mesh);
        heartParticles.splice(i, 1);
      }
    }

    for (let i = emojiPopups.length - 1; i >= 0; i--) {
      const ep = emojiPopups[i];
      ep.life += dt;
      ep.mesh.position.y += 1.05 * dt;
      ep.mesh.position.x = player.position.x;
      ep.mesh.position.z = player.position.z;
      ep.mesh.material.opacity = Math.max(0, 1 - ep.life / ep.maxLife);
      if (ep.life >= ep.maxLife) {
        if (ep.mesh.parent) ep.mesh.parent.remove(ep.mesh);
        emojiPopups.splice(i, 1);
      }
    }

    for (let i = neonTrails.length - 1; i >= 0; i--) {
      const nt = neonTrails[i];
      nt.life += dt;
      const p = nt.life / nt.maxLife;
      nt.mesh.scale.setScalar(Math.max(0.1, 1 - p * 0.8));
      nt.mesh.material.opacity = Math.max(0, 0.9 * (1 - p));
      if (nt.life >= nt.maxLife) {
        if (nt.mesh.parent) nt.mesh.parent.remove(nt.mesh);
        neonTrails.splice(i, 1);
      }
    }

    for (let i = cyanParticles.length - 1; i >= 0; i--) {
      const cp = cyanParticles[i];
      cp.life += dt;
      cp.mesh.position.x += cp.vx * dt;
      cp.mesh.position.y += cp.vy * dt;
      cp.mesh.position.z += cp.vz * dt;
      cp.mesh.rotation.y += dt * 5;
      cp.mesh.material.opacity = Math.max(0, 1 - cp.life / cp.maxLife);
      if (cp.life >= cp.maxLife) {
        if (cp.mesh.parent) cp.mesh.parent.remove(cp.mesh);
        cyanParticles.splice(i, 1);
      }
    }

    for (let i = sonarWaves.length - 1; i >= 0; i--) {
      const sw = sonarWaves[i];
      if (sw.delay > 0) {
        sw.delay -= dt;
        continue;
      }
      sw.mesh.visible = true;
      sw.elapsed += dt;
      const p = sw.elapsed / sw.duration;
      sw.mesh.scale.setScalar(1 + p * 26);
      sw.mesh.material.opacity = Math.max(0, 0.92 * (1 - p));
      if (sw.elapsed >= sw.duration) {
        if (sw.mesh.parent) sw.mesh.parent.remove(sw.mesh);
        sonarWaves.splice(i, 1);
      }
    }
    if (sonarPulseLight && sonarPulseLight.intensity > 0.9) {
      sonarPulseLight.intensity = Math.max(0.9, sonarPulseLight.intensity - dt * 1.4);
    }
    if (sonarRevealMeshes.length) {
      const rem = Math.max(0, sonarRevealUntil - now);
      const factor = rem > 0 ? Math.min(1, rem / 1600) : 0;
      for (let i = 0; i < sonarRevealMeshes.length; i++) {
        const s = sonarRevealMeshes[i];
        s.mat.opacity = s.baseOp + (s.peakOp - s.baseOp) * factor;
      }
      for (let i = 0; i < sonarRevealLabels.length; i++) {
        sonarRevealLabels[i].material.opacity = factor;
      }
    }

    // 6. 원자로 3초 적색 비상 경보 & 자동 복구
    if (reactorAlertEnd > 0) {
      if (now < reactorAlertEnd) {
        const pulse = 0.5 + 0.5 * Math.sin(t * 14);
        ambientLight.color.setHex(0xef4444);
        ambientLight.intensity = 0.55 + pulse * 0.85;
        sun.color.setHex(0xdc2626);
        sun.intensity = 0.6 + pulse * 1.1;
        if (reactorAlertLight) reactorAlertLight.intensity = 1.5 + pulse * 3.0;
      } else {
        reactorAlertEnd = 0;
        if (savedLighting) {
          ambientLight.color.setHex(savedLighting.ambCol);
          ambientLight.intensity = savedLighting.ambInt;
          sun.color.setHex(savedLighting.sunCol);
          sun.intensity = savedLighting.sunInt;
          savedLighting = null;
        }
        if (reactorAlertLight) reactorAlertLight.intensity = 0;
      }
    }

    // 7. 잠긴 B2F 방폭문 붉은 눈 깜빡임 타이머
    if (b2fEyesGroup && b2fEyesUntil > 0) {
      if (now < b2fEyesUntil) {
        const blink = Math.sin(t * 10) > -0.75;
        b2fEyesGroup.visible = blink;
      } else {
        b2fEyesGroup.visible = false;
        b2fEyesUntil = 0;
      }
    }

    // 8. 1F 대평원 환경 애니메이션
    for (let i = 0; i < ambientAnimators.length; i++) {
      const a = ambientAnimators[i];
      if (!a || !a.mesh) continue;
      if (a.type === 'cloud') {
        a.mesh.position.x = ((a.baseX + t * a.speed + 44) % 88) - 44;
      } else if (a.type === 'steam') {
        const k = (t * a.speed + a.phase) % 1;
        a.mesh.position.y = a.baseY + k * a.span;
        a.mesh.position.x = a.baseX + Math.sin(t * 2 + a.phase) * 0.25;
        a.mesh.scale.setScalar(0.85 + k * 0.65);
        a.mesh.material.opacity = 0.75 * (1 - k * 0.85);
      } else if (a.type === 'windmill') {
        a.mesh.rotation.z = t * 1.4;
      } else if (a.type === 'obsTurret') {
        a.mesh.rotation.y = Math.sin(t * 0.45) * 0.75;
      } else if (a.type === 'bee') {
        const ang = t * a.speed + a.phase;
        a.mesh.position.set(a.cx + Math.cos(ang) * a.radius, 1.65 + Math.sin(t * 4 + a.phase) * 0.3, a.cz + Math.sin(ang) * a.radius);
      } else if (a.type === 'beacon' && a.mesh.material) {
        a.mesh.material.emissiveIntensity = 0.4 + 0.9 * (0.5 + 0.5 * Math.sin(t * 4 + a.phase));
      } else if (a.type === 'leviathan') {
        const lx = Math.sin(t * 0.28) * 16;
        const lz = -21 + Math.cos(t * 0.22) * 5;
        a.mesh.position.set(lx, -5.2 + Math.sin(t * 1.4) * 0.45, lz);
        a.mesh.rotation.y = Math.cos(t * 0.28) >= 0 ? 0 : Math.PI;
        if (a.tag) a.tag.position.set(lx, -2.0, lz);
      } else if (a.type === 'droneBeacon') {
        a.mesh.position.y = a.baseY + Math.sin(t * 2.8) * 0.12;
        a.mesh.rotation.y = t * 1.4;
        if (a.halo) {
          a.halo.position.y = a.mesh.position.y;
          a.halo.rotation.z = -t * 1.9;
        }
        if (a.ring && a.ring.material) {
          a.ring.material.opacity = 0.35 + 0.4 * (0.5 + 0.5 * Math.sin(t * 3.5));
        }
      } else if (a.type === 'bobber') {
        a.mesh.position.y = a.baseY + Math.sin(t * 3.2) * 0.05;
      } else if (a.type === 'runwayLight' && a.mesh.material) {
        a.mesh.material.emissiveIntensity = 0.3 + 1.1 * (0.5 + 0.5 * Math.sin(t * 5 + a.phase));
      } else if (a.type === 'radarDish') {
        a.mesh.rotation.y = t * 1.8;
      } else if (a.type === 'circlingPlane') {
        const ang = t * a.speed;
        const px = a.cx + Math.cos(ang) * a.radius;
        const pz = a.cz + Math.sin(ang) * a.radius;
        a.mesh.position.set(px, a.y + Math.sin(t * 0.9) * 0.4, pz);
        a.mesh.rotation.y = -ang + Math.PI * 0.5;
        a.mesh.rotation.x = 0.12;
      } else if (a.type === 'coinSpin') {
        a.mesh.rotation.z = t * 2.6;
        a.mesh.position.y = a.baseY + Math.sin(t * 3.0) * 0.14;
      }
    }

    // 8.5 지프 타임어택 게이트 통과 체크
    if (floor === 'surface' && jeepMounted && jeepGates.length === 4) {
      const nextGate = jeepGates[jeepGateState.nextIdx];
      if (nextGate && Math.hypot(player.position.x - nextGate.x, player.position.z - nextGate.z) <= nextGate.radius) {
        if (nextGate.idx === 0 && !jeepGateState.active) {
          jeepGateState.active = true;
          jeepGateState.startTime = now;
          jeepGateState.nextIdx = 1;
          playSfx('blip');
          showToast('🏁 게이트 1/4 통과! 타임어택 시작!', 'buff', 2200);
        } else if (jeepGateState.active && nextGate.idx < 3) {
          jeepGateState.nextIdx = nextGate.idx + 1;
          playSfx('blip');
          showToast(`🏁 게이트 ${nextGate.idx + 1}/4 통과!`, 'sonar', 2000);
        } else if (jeepGateState.active && nextGate.idx === 3) {
          const lapSec = ((now - jeepGateState.startTime) / 1000).toFixed(1);
          jeepGateState.active = false;
          jeepGateState.nextIdx = 0;
          playSfx('enter');
          showToast(`🏆 대평원 지프 타임어택 완주: ${lapSec}초!`, 'buff', 4200);
          window.trackPWEvent?.('jeep_timeattack_finish', { sec: Number(lapSec) });
        }
        jeepGates.forEach((g) => {
          const isNext = g.idx === jeepGateState.nextIdx;
          g.mat.color.setHex(isNext ? 0xfacc15 : 0x22d3ee);
          g.mat.emissive.setHex(isNext ? 0xeab308 : 0x06b6d4);
          g.mat.emissiveIntensity = isNext ? 1.35 : 0.45;
        });
      }
    }

    // 9. Live 2D Radar Minimap (update every ~4 frames for 60fps mobile perf)
    minimapFrame = (minimapFrame + 1) % 4;
    if (minimapFrame === 0) {
      drawMinimap(t);
    }
  }

  // 입력 바인딩
  window.addEventListener('keydown', (e) => {
    if (!active || isMiniGameModalOpen()) return;
    const ae = document.activeElement;
    const tag = (ae && ae.tagName) || '';
    if ((tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') && ae.offsetParent !== null) return;
    if (e.code === 'KeyW') keys.w = true;
    else if (e.code === 'ArrowUp') { e.preventDefault(); keys.w = true; }
    else if (e.code === 'KeyS') keys.s = true;
    else if (e.code === 'ArrowDown') { e.preventDefault(); keys.s = true; }
    else if (e.code === 'KeyA') keys.a = true;
    else if (e.code === 'ArrowLeft') { e.preventDefault(); keys.a = true; }
    else if (e.code === 'KeyD') keys.d = true;
    else if (e.code === 'ArrowRight') { e.preventDefault(); keys.d = true; }
    else if (e.code === 'Space') { e.preventDefault(); jump(); }
    else if (e.code === 'KeyE') { triggerInteraction(); }
  });

  window.addEventListener('keyup', (e) => {
    if (e.code === 'KeyW' || e.code === 'ArrowUp') keys.w = false;
    else if (e.code === 'KeyS' || e.code === 'ArrowDown') keys.s = false;
    else if (e.code === 'KeyA' || e.code === 'ArrowLeft') keys.a = false;
    else if (e.code === 'KeyD' || e.code === 'ArrowRight') keys.d = false;
  });

  const joyBase = $('walkJoystickBase');
  const joyKnob = $('walkJoystickKnob');
  if (joyBase) {
    const updateJoy = (clientX, clientY) => {
      const rect = joyBase.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const maxR = rect.width * 0.38;
      let dx = clientX - cx;
      let dy = clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxR) {
        dx = (dx / dist) * maxR;
        dy = (dy / dist) * maxR;
      }
      joyX = dx / maxR;
      joyY = dy / maxR;
      if (joyKnob) joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
    };
    joyBase.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      e.stopPropagation();
      joyPointerId = e.pointerId;
      joyBase.setPointerCapture?.(e.pointerId);
      updateJoy(e.clientX, e.clientY);
    });
    joyBase.addEventListener('pointermove', (e) => {
      if (e.pointerId !== joyPointerId) return;
      updateJoy(e.clientX, e.clientY);
    });
    const resetJoy = (e) => {
      if (e.pointerId !== joyPointerId) return;
      joyPointerId = null;
      joyX = 0;
      joyY = 0;
      if (joyKnob) joyKnob.style.transform = 'translate(0px, 0px)';
    };
    joyBase.addEventListener('pointerup', resetJoy);
    joyBase.addEventListener('pointercancel', resetJoy);
  }

  $('btnWalkJump')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); jump(); });
  $('btnWalkInteract')?.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); triggerInteraction(); });
  $('walkInteractPrompt')?.addEventListener('click', (e) => { e.stopPropagation(); triggerInteraction(); });

  $('btnWalkMyRoom')?.addEventListener('click', (e) => { e.stopPropagation(); teleportToMyRoom(); });
  $('btnWalkJeep')?.addEventListener('click', (e) => { e.stopPropagation(); toggleJeep(); });
  $('btnSonarScan3D')?.addEventListener('click', (e) => { e.stopPropagation(); triggerSonarScan(); });
  $('btnWalkSnap916')?.addEventListener('click', (e) => { e.stopPropagation(); captureWalkStorySnap(); });
  if (typeof window !== 'undefined') {
    window.captureWalkStorySnap = captureWalkStorySnap;
  }
  $('btnEmoteJump')?.addEventListener('click', (e) => { e.stopPropagation(); triggerEmote('jump'); });
  $('btnEmoteWave')?.addEventListener('click', (e) => { e.stopPropagation(); triggerEmote('wave'); });
  $('btnEmoteDance')?.addEventListener('click', (e) => { e.stopPropagation(); triggerEmote('dance'); });
  $('btnEmoteEmoji')?.addEventListener('click', (e) => { e.stopPropagation(); triggerEmote('emoji'); });

  renderer.domElement.addEventListener('pointerdown', (e) => {
    if (!active || photoMode) return;
    camPointerId = e.pointerId;
    camLastX = e.clientX;
    camLastY = e.clientY;
  });
  window.addEventListener('pointermove', (e) => {
    if (!active || photoMode || e.pointerId !== camPointerId) return;
    const dx = e.clientX - camLastX;
    const dy = e.clientY - camLastY;
    camLastX = e.clientX;
    camLastY = e.clientY;
    yaw -= dx * 0.0075;
    pitch = Math.max(0.12, Math.min(0.85, pitch + dy * 0.0055));
  });
  const endCamDrag = (e) => {
    if (e.pointerId === camPointerId) camPointerId = null;
  };
  window.addEventListener('pointerup', endCamDrag);
  window.addEventListener('pointercancel', endCamDrag);

  return {
    isActive: () => active,
    getFloor: () => floor,
    isPhotoMode: () => photoMode,
    getPlayerPos: () => (player ? { x: player.position.x, y: player.position.y, z: player.position.z } : null),
    getCollidersCount: () => colliders.length,
    getInteractables: () => interactables.map((it) => ({ id: it.id, type: it.type, x: it.x, z: it.z, label: it.label })),
    getNearestInteract: () => nearestInteract,
    isReactorAlertActive: () => performance.now() < reactorAlertEnd,
    isB2FEyesVisible: () => !!(b2fEyesGroup && b2fEyesGroup.visible),
    isJeepMounted: () => jeepMounted,
    getBuffState: () => {
      const now = performance.now();
      return {
        gymActive: now < gymBuffEnd,
        gymRemainingSec: Math.max(0, Math.ceil((gymBuffEnd - now) / 1000)),
        rollerActive,
        jeepMounted,
        speedMult: getSpeedMultiplier(now)
      };
    },
    getCounts: () => ({
      sonarWaves: sonarWaves.length,
      neonTrails: neonTrails.length,
      emojiPopups: emojiPopups.length,
      heartParticles: heartParticles.length
    }),
    getSurfaceHeight,
    findResidentRoom,
    teleportToMyRoom,
    jumpToZone,
    loadFloor,
    triggerSonarScan,
    captureWalkStorySnap,
    drawMinimap,
    updatePlayerTitleBadge,
    launchMiniGame,
    toggleJeep,
    triggerEmote,
    enterWalkMode,
    exitWalkMode,
    togglePhotoMode,
    jump,
    triggerInteraction,
    moveWithCollision,
    update
  };
}
