// pixel-world/explore3d.js — 100% Client-side 3rd-Person 3D Exploration Mode ("직접 걷기")

export function createExploreController(ctx) {
  const {
    THREE, scene, camera, renderer, controls, container, worldGroup,
    ambientLight, sun, rim, getState, makeVoxelPerson, makeVoxelCat,
    makeSprite, showSpeechBubble, playSfx, buildInterior, rebuildScene,
    resetCam, ZONES_BY_MODE, getHandle, getSlotLabel, isApproved,
    getWalkers, getGymAnimators
  } = ctx;

  let active = false;
  let floor = 'surface'; // 'surface' | 'b1f'
  let photoMode = false;
  let nickname = sessionStorage.getItem('pw_walk_nick') || '@방문자';

  let player = null;
  let yaw = Math.PI; // facing -Z initially
  let pitch = 0.34;
  let vy = 0;
  let grounded = true;
  let walkPhase = 0;

  let colliders = [];
  let interactables = [];
  let heartParticles = [];
  let mapBounds = { minX: -39, maxX: 39, minZ: -39, maxZ: 39 };
  let nearestInteract = null;

  let reactorAlertEnd = 0;
  let reactorAlertLight = null;
  let savedLighting = null;

  let b2fEyesGroup = null;
  let b2fEyesUntil = 0;
  let b2fDoorMesh = null;

  const keys = { w: false, a: false, s: false, d: false };
  let joyX = 0;
  let joyY = 0;
  let joyPointerId = null;
  let camPointerId = null;
  let camLastX = 0;
  let camLastY = 0;
  let toastTimer = null;

  const AVATAR_RADIUS = 0.48;
  const MOVE_SPEED = 7.4;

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
    el.style.background = variant === 'alert' ? 'rgba(153,27,27,0.95)' : 'rgba(15,23,42,0.94)';
    el.style.borderColor = variant === 'alert' ? '#f87171' : '#38bdf8';
    el.style.color = variant === 'alert' ? '#fef2f2' : '#e0f2fe';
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
    nearestInteract = null;
    reactorAlertLight = null;
    b2fEyesGroup = null;
    b2fDoorMesh = null;
  }

  function addCollider(cx, cz, w, d) {
    colliders.push({
      minX: cx - w * 0.5,
      maxX: cx + w * 0.5,
      minZ: cz - d * 0.5,
      maxZ: cz + d * 0.5
    });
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
    player.position.set(x, 0, z);
    player.rotation.y = faceYaw;
    worldGroup.add(player);
    yaw = 0;
    vy = 0;
    grounded = true;
    const dist = floor === 'surface' ? 8.2 : 6.6;
    camera.position.set(
      x + Math.sin(yaw) * Math.cos(pitch) * dist,
      1.5 + Math.sin(pitch) * dist,
      z + Math.cos(yaw) * Math.cos(pitch) * dist
    );
    camera.lookAt(x, 1.35, z);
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

    // 2. 강 (x = -24 .. -17) + 원목 다리 (z = 0)
    const river = new THREE.Mesh(
      new THREE.BoxGeometry(7, 0.14, 84),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.2 })
    );
    river.position.set(-20.5, 0.03, 0);
    worldGroup.add(river);
    // 강 충돌 (다리 z = -2.4 .. 2.4 제외하고 양옆 차단)
    addCollider(-20.5, -23.2, 6.4, 41.6);
    addCollider(-20.5, 23.2, 6.4, 41.6);

    const bridge = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 0.26, 4.6),
      new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 })
    );
    bridge.position.set(-20.5, 0.16, 0);
    worldGroup.add(bridge);
    [-2.1, 2.1].forEach((bz) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.55, 0.22), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
      rail.position.set(-20.5, 0.55, bz);
      worldGroup.add(rail);
    });

    // 3. 중앙 벙커 해치 / 엘리베이터 (0, 0)
    const hatchPad = new THREE.Mesh(
      new THREE.BoxGeometry(4.4, 0.22, 4.4),
      new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.45 })
    );
    hatchPad.position.set(0, 0.11, 0);
    worldGroup.add(hatchPad);
    const hatchDoor = new THREE.Mesh(
      new THREE.BoxGeometry(2.8, 0.18, 2.8),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, roughness: 0.35 })
    );
    hatchDoor.position.set(0, 0.28, 0);
    worldGroup.add(hatchDoor);
    const hatchSign = makeSprite('⬇️ 지하 B1F 벙커 해치 [E]', '#fde047', 'rgba(15,23,42,0.92)', 4.2);
    hatchSign.position.set(0, 2.35, 0);
    worldGroup.add(hatchSign);
    addCollider(0, 0, 2.4, 2.4);
    interactables.push({ id: 'surface_hatch', type: 'hatch', x: 0, z: 0, radius: 3.6, label: '⬇️ 지하 B1F 벙커로 내려가기' });

    // 4. 언덕 위 천문대 돔 (-22, -24) + NPC @minjun_325_
    const hill = new THREE.Mesh(new THREE.BoxGeometry(9.5, 1.4, 9.5), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }));
    hill.position.set(-22, 0.7, -24);
    worldGroup.add(hill);
    const obsBase = new THREE.Mesh(new THREE.CylinderGeometry(2.1, 2.3, 2.2, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }));
    obsBase.position.set(-22, 2.5, -24);
    worldGroup.add(obsBase);
    const obsDome = new THREE.Mesh(new THREE.SphereGeometry(2.15, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3 }));
    obsDome.position.set(-22, 3.6, -24);
    worldGroup.add(obsDome);
    const obsScope = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.34, 2.4, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75 }));
    obsScope.rotation.z = -0.65;
    obsScope.position.set(-20.4, 4.4, -24);
    worldGroup.add(obsScope);
    const obsLbl = makeSprite('🔭 천문대 돔', '#7dd3fc', 'rgba(15,23,42,0.88)', 3.6);
    obsLbl.position.set(-22, 6.2, -24);
    worldGroup.add(obsLbl);
    addCollider(-22, -24, 9.2, 9.2);

    const npcObs = makeVoxelPerson('@minjun_325_', 'civil', { role: '천문대장', tag: '@minjun_325_' });
    npcObs.position.set(-15.5, 0, -21);
    npcObs.rotation.y = 0.4;
    worldGroup.add(npcObs);
    interactables.push({ id: 'npc_obs', type: 'npc', x: -15.5, z: -21, radius: 3.1, label: '💬 @minjun_325_와 대화', data: { mesh: npcObs, handle: '@minjun_325_', facility: '천문대' } });

    // 5. 대형냉각탑 (-6, -28)
    [-9.2, -2.8].forEach((cx) => {
      const tower = new THREE.Mesh(new THREE.CylinderGeometry(1.45, 2.2, 5.2, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 }));
      tower.position.set(cx, 2.6, -28);
      worldGroup.add(tower);
      const steam = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.5), new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78 }));
      steam.position.set(cx, 6.1, -28);
      worldGroup.add(steam);
    });
    const ctLbl = makeSprite('❄️ 대형냉각탑', '#bae6fd', 'rgba(15,23,42,0.88)', 3.6);
    ctLbl.position.set(-6, 7.6, -28);
    worldGroup.add(ctLbl);
    addCollider(-6, -28, 10.5, 4.6);

    // 6. 강가 대농장 (-30, 10) & 양봉장 (-30, -10)
    const farmSoil = new THREE.Mesh(new THREE.BoxGeometry(8.5, 0.12, 8.5), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.92 }));
    farmSoil.position.set(-30, 0.06, 10);
    worldGroup.add(farmSoil);
    for (let r = -1; r <= 1; r++) {
      const crop = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.65, 0.9), new THREE.MeshStandardMaterial({ color: r === 0 ? 0xfacc15 : 0x4ade80, roughness: 0.75 }));
      crop.position.set(-30, 0.44, 10 + r * 2.2);
      worldGroup.add(crop);
    }
    const barn = new THREE.Mesh(new THREE.BoxGeometry(3.4, 2.6, 3.2), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }));
    barn.position.set(-33.5, 1.3, 14.5);
    worldGroup.add(barn);
    const farmLbl = makeSprite('🌾 강가 대농장', '#fde047', 'rgba(20,83,45,0.9)', 3.6);
    farmLbl.position.set(-30, 3.6, 10);
    worldGroup.add(farmLbl);
    addCollider(-33.5, 14.5, 3.6, 3.4);

    [-11.5, -8.5].forEach((hz) => {
      const hive = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.3, 1.1), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
      hive.position.set(-30, 0.65, hz);
      worldGroup.add(hive);
    });
    const flowerColors = [0xf472b6, 0xfacc15, 0x38bdf8, 0xfb7185];
    for (let fi = 0; fi < 10; fi++) {
      const fl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.35, 0.45), new THREE.MeshStandardMaterial({ color: flowerColors[fi % flowerColors.length] }));
      fl.position.set(-27.5 - (fi % 3) * 1.4, 0.18, -12.5 + Math.floor(fi / 3) * 1.6);
      worldGroup.add(fl);
    }
    const apiLbl = makeSprite('🍯 꽃밭 양봉장', '#fde68a', 'rgba(120,53,15,0.9)', 3.4);
    apiLbl.position.set(-30, 2.8, -10);
    worldGroup.add(apiLbl);
    addCollider(-30, -10, 2.4, 4.4);

    // 7. 건담 지상 발사대 구역 (24, -12) + NPC @is_this_gyu
    const gPad = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.32, 8.2), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }));
    gPad.position.set(24, 0.16, -12);
    worldGroup.add(gPad);
    const gantry = new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.2, 1.1), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
    gantry.position.set(21.5, 3.6, -14.2);
    worldGroup.add(gantry);
    const gBody = new THREE.Mesh(new THREE.BoxGeometry(2.1, 2.8, 1.3), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
    gBody.position.set(24, 2.6, -12);
    worldGroup.add(gBody);
    const gChest = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.2, 1.4), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 }));
    gChest.position.set(24, 3.2, -12);
    worldGroup.add(gChest);
    const gHead = new THREE.Mesh(new THREE.BoxGeometry(1.0, 1.0, 1.0), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
    gHead.position.set(24, 4.6, -12);
    worldGroup.add(gHead);
    const gVfin = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 0.2), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4 }));
    gVfin.position.set(24, 5.2, -11.6);
    worldGroup.add(gVfin);
    const gLbl = makeSprite('🤖 건담 지상 발사대', '#93c5fd', 'rgba(15,23,42,0.9)', 3.8);
    gLbl.position.set(24, 6.8, -12);
    worldGroup.add(gLbl);
    addCollider(24, -12, 4.6, 4.6);

    const npcGundam = makeVoxelPerson('@is_this_gyu', 'civil', { role: '격납고 정비관', tag: '@is_this_gyu' });
    npcGundam.position.set(18.5, 0, -9.5);
    npcGundam.rotation.y = -0.5;
    worldGroup.add(npcGundam);
    interactables.push({ id: 'npc_gundam', type: 'npc', x: 18.5, z: -9.5, radius: 3.1, label: '💬 @is_this_gyu와 대화', data: { mesh: npcGundam, handle: '@is_this_gyu', facility: '건담 지상 발사대' } });

    // 8. 1F 픽셀 나무 숲 (가벼운 로우폴리 복셀 나무, 그림자 비활성)
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
    const treeCoords = [
      [12, 12], [18, 16], [28, 10], [32, 22], [14, -24], [28, -28],
      [-10, 18], [-8, 28], [10, 28], [-34, -28], [-34, 28], [33, -2]
    ];
    treeCoords.forEach(([tx, tz]) => {
      const tr = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.8, 0.65), trunkMat);
      tr.position.set(tx, 0.9, tz);
      worldGroup.add(tr);
      const lf = new THREE.Mesh(new THREE.BoxGeometry(2.3, 2.3, 2.3), leafMat);
      lf.position.set(tx, 2.8, tz);
      worldGroup.add(lf);
      addCollider(tx, tz, 1.3, 1.3);
    });

    // 9. 지상 1F 귀여운 고양이 (즉시 쓰다듬기 테스트/체험 가능)
    const surfCat = makeVoxelCat(0xf59e0b, 0xfbbf24);
    surfCat.scale.setScalar(1.35);
    surfCat.position.set(4.5, 0, 3.8);
    worldGroup.add(surfCat);
    const catLbl = makeSprite('🐱 대평원 고양이', '#f9a8d4', 'rgba(15,23,42,0.85)', 2.4);
    catLbl.position.set(4.5, 1.5, 3.8);
    worldGroup.add(catLbl);
    interactables.push({ id: 'cat_surface', type: 'cat', x: 4.5, z: 3.8, radius: 2.9, label: '🐾 고양이 쓰다듬기', data: { mesh: surfCat } });

    spawnPlayer(spawnAt[0], spawnAt[1], Math.PI);
  }

  function buildB1FWorld(spawnAt) {
    clearWorldGroup();
    floor = 'b1f';
    const badge = $('walkFloorBadge');
    if (badge) badge.textContent = '🏗️ 지하 B1F 벙커 (VIP 코어)';

    camera.fov = 54;
    camera.updateProjectionMatrix();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.009);
    ambientLight.color.setHex(0xdbeafe);
    ambientLight.intensity = 0.85;
    sun.color.setHex(0xfffbeb);
    sun.intensity = 1.2;
    rim.intensity = 1.1;

    const state = getState();
    const zones = ZONES_BY_MODE.civil || [];
    const c1Zone = zones.find((z) => z.id === 'c1') || zones[0];

    // 기존 B1F 인테리어 빌더 그대로 호출하여 시트 명단·시설·NPC·환기구 고양이 유지
    buildInterior(c1Zone, state);

    const cols = c1Zone.cols || 4;
    const rows = c1Zone._dynRows || Math.max(c1Zone.rows || 2, 2);
    const hallW = Math.max(24, cols * 5 + 6);
    const hallD = Math.max(16, rows * 4.6 + 6);
    const hw = hallW / 2;
    const hd = hallD / 2;
    mapBounds = { minX: -hw + 1.2, maxX: hw - 1.2, minZ: -hd + 1.2, maxZ: hd - 1.2 };

    // 슬롯 기단 AABB 충돌 등록 (통로는 넓게 비워둠)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const sx = (c - (cols - 1) / 2) * 5;
        const sz = (r - (rows - 1) / 2) * 4.6;
        addCollider(sx, sz - 0.35, 2.7, 1.85);
      }
    }

    // 상호작용 1: B1F 중앙 엘리베이터 / 해치 -> 1F 대평원 이동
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
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.9 })
    );
    elevGlow.position.set(elevX, 0.17, elevZ);
    worldGroup.add(elevGlow);
    const elevLbl = makeSprite('⬆️ 지상 1F 대평원 엘리베이터 [E]', '#7dd3fc', 'rgba(15,23,42,0.94)', 3.8);
    elevLbl.position.set(elevX, 2.2, elevZ);
    worldGroup.add(elevLbl);
    interactables.push({ id: 'b1f_hatch', type: 'hatch', x: elevX, z: elevZ, radius: 3.1, label: '⬆️ 지상 1F 대평원으로 올라가기' });

    // 상호작용 2: 기존 NPC들 등록 (walkers 에서 interiorTarget 추출)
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

    // 상호작용 3: 환기구 고양이 추가 탐지 (gymAnimators 의 ventCatRoam)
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

    // 상호작용 4: @eintergen 원자로 앞 빨간 비상 스위치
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

    // 상호작용 5: B1F 안쪽 잠긴 B2F 방폭문 (벽면 좌측 후면)
    const doorX = -hw + 2.4;
    const doorZ = -hd + 0.55;
    const doorGroup = new THREE.Group();
    doorGroup.position.set(doorX, 0, doorZ);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(2.8, 3.2, 0.35), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 }));
    doorFrame.position.y = 1.6;
    doorGroup.add(doorFrame);
    const doorSlab = new THREE.Mesh(new THREE.BoxGeometry(2.2, 2.8, 0.42), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 }));
    doorSlab.position.y = 1.45;
    doorGroup.add(doorSlab);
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
    const doorLbl = makeSprite('🔒 잠긴 B2F 방폭문 [E]', '#fca5a5', 'rgba(15,23,42,0.94)', 3.2);
    doorLbl.position.set(0, 3.6, 0.2);
    doorGroup.add(doorLbl);
    worldGroup.add(doorGroup);
    b2fDoorMesh = doorGroup;
    interactables.push({ id: 'b2f_door', type: 'b2f_door', x: doorX, z: doorZ + 0.8, radius: 3.2, label: '🚪 잠긴 B2F 방폭문 노크하기' });

    const sx = spawnAt ? spawnAt[0] : 0;
    const sz = spawnAt ? spawnAt[1] : (elevZ - 2.6);
    spawnPlayer(sx, sz, Math.PI);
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

  function switchFloorWithFade(nextFloor) {
    const fade = $('walkFadeOverlay');
    if (fade) fade.style.opacity = '1';
    playSfx('blip');
    setTimeout(() => {
      if (!active) return;
      if (nextFloor === 'b1f') buildB1FWorld();
      else buildSurfaceWorld([0, 4.6]);
      if (fade) fade.style.opacity = '0';
    }, 280);
  }

  function triggerInteraction(target = nearestInteract) {
    if (!active || !target) return false;
    if (!target.data && target.id) {
      target = interactables.find((it) => it.id === target.id) || target;
    }
    if (target.type === 'hatch') {
      switchFloorWithFade(floor === 'surface' ? 'b1f' : 'surface');
      return true;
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
      b2fEyesUntil = performance.now() + 2600;
      if (b2fEyesGroup) b2fEyesGroup.visible = true;
      const msg = '…위층 좀 조용히 해주세요 (팔로워 100명 돌파 시 해금 예정)';
      if (b2fDoorMesh) showSpeechBubble(b2fDoorMesh, msg, '#f87171');
      showToast(`🚪 ${msg}`, 'alert', 3200);
      playSfx('blip');
      return true;
    }
    return false;
  }

  function moveWithCollision(dx, dz) {
    if (!player) return;
    let nx = Math.max(mapBounds.minX, Math.min(mapBounds.maxX, player.position.x + dx));
    let pz = player.position.z;
    let hitX = false;
    for (let i = 0; i < colliders.length; i++) {
      const c = colliders[i];
      if (nx + AVATAR_RADIUS > c.minX && nx - AVATAR_RADIUS < c.maxX &&
          pz + AVATAR_RADIUS > c.minZ && pz - AVATAR_RADIUS < c.maxZ) {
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
      if (px + AVATAR_RADIUS > c.minX && px - AVATAR_RADIUS < c.maxX &&
          nz + AVATAR_RADIUS > c.minZ && nz - AVATAR_RADIUS < c.maxZ) {
        hitZ = true;
        break;
      }
    }
    if (!hitZ) player.position.z = nz;
  }

  function jump() {
    if (!active || !grounded) return;
    vy = 8.4;
    grounded = false;
    playSfx('jump');
  }

  function enterWalkMode(rawNick) {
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
      photoBtn.textContent = '📸 인증샷 모드';
    }
    $('btnModeOrbit')?.classList.remove('is-active');
    $('btnModeWalk')?.classList.add('is-active');

    buildSurfaceWorld([0, 4.6]);
  }

  function exitWalkMode() {
    active = false;
    photoMode = false;
    reactorAlertEnd = 0;
    savedLighting = null;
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
      if (btn) btn.textContent = '📸 복귀';
    } else {
      hud?.classList.remove('hidden');
      modeToggle?.classList.remove('hidden');
      if (btn) btn.textContent = '📸 인증샷 모드';
    }
    playSfx('blip');
  }

  function update(dt, t) {
    if (!active || !player) return;

    // 1. 이동 벡터 계산 (키보드 + 가상 조이스틱)
    let inX = (keys.d ? 1 : 0) - (keys.a ? 1 : 0) + joyX;
    let inY = (keys.s ? 1 : 0) - (keys.w ? 1 : 0) + joyY; // +1 = 뒤, -1 = 앞
    const mag = Math.hypot(inX, inY);
    if (mag > 1) {
      inX /= mag;
      inY /= mag;
    }

    if (!photoMode && mag > 0.05) {
      // 카메라가 바라보는 수평 방향 기준 이동
      const fwdX = -Math.sin(yaw);
      const fwdZ = -Math.cos(yaw);
      const rightX = Math.cos(yaw);
      const rightZ = -Math.sin(yaw);
      const moveX = (rightX * inX - fwdX * inY) * MOVE_SPEED * dt;
      const moveZ = (rightZ * inX - fwdZ * inY) * MOVE_SPEED * dt;
      moveWithCollision(moveX, moveZ);

      const moveHeading = Math.atan2(moveX, moveZ);
      let diff = moveHeading - player.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      player.rotation.y += diff * Math.min(1, dt * 12);

      walkPhase += dt * 11;
      const ud = player.userData || {};
      const swing = Math.sin(walkPhase) * 0.55;
      if (ud.leftLegPivot) ud.leftLegPivot.rotation.x = swing;
      if (ud.rightLegPivot) ud.rightLegPivot.rotation.x = -swing;
      if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -swing * 0.8;
      if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = swing * 0.8;
    } else if (player.userData) {
      const ud = player.userData;
      if (ud.leftLegPivot) ud.leftLegPivot.rotation.x *= 0.8;
      if (ud.rightLegPivot) ud.rightLegPivot.rotation.x *= 0.8;
      if (ud.leftArmPivot) ud.leftArmPivot.rotation.x *= 0.8;
      if (ud.rightArmPivot) ud.rightArmPivot.rotation.x *= 0.8;
    }

    // 2. 점프 & 중력
    if (!grounded) {
      vy -= 22 * dt;
      player.position.y += vy * dt;
      if (player.position.y <= 0) {
        player.position.y = 0;
        vy = 0;
        grounded = true;
      }
    }

    // 3. 카메라 추적 (일반 3인칭 vs 인증샷 정면 모드)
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
      const dist = floor === 'surface' ? 8.2 : 6.6;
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

    // 5. 하트 파티클 상승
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

    // 6. 원자로 3초 적색 비상 경보 & 자동 복구
    const now = performance.now();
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
  }

  // 입력 바인딩 (키보드 + 가상 조이스틱 + 캔버스 드래그)
  window.addEventListener('keydown', (e) => {
    if (!active) return;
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
    enterWalkMode,
    exitWalkMode,
    togglePhotoMode,
    jump,
    triggerInteraction,
    moveWithCollision,
    update
  };
}
