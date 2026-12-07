const ZONES_BY_MODE = {
  military: [
    { id: 'm1', name: '지하 창립 벙커', req: 0, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 0, 0], type: 'bunker' },
    { id: 'm2', name: '지휘소 HQ', req: 100, color: 0xfbbf24, hex: '#fbbf24', pos: [-20, 0, -14], type: 'hq' },
    { id: 'm3', name: '1차 방어선', req: 500, color: 0x10b981, hex: '#10b981', pos: [20, 0, -14], type: 'defense' },
    { id: 'm4', name: '레이더·격납고', req: 2000, color: 0x06b6d4, hex: '#06b6d4', pos: [-22, 0, 16], type: 'hangar' },
    { id: 'm5', name: '전략 사일로', req: 5000, color: 0xef4444, hex: '#ef4444', pos: [22, 0, 16], type: 'silo' }
  ],
  civil: [
    { id: 'c1', name: '① 지하 VIP 코어', req: 0, color: 0xfacc15, hex: '#facc15', pos: [0, 6.0, 0], type: 'core' },
    { id: 'c2', name: '② B1F 기초 구역', req: 100, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 2.2, 0], type: 'b1f' },
    { id: 'c3', name: '③ B2F 확장 구역', req: 500, color: 0x10b981, hex: '#10b981', pos: [0, -1.6, 0], type: 'b2f' },
    { id: 'c4', name: '④ B3F 심층 플랜트', req: 2000, color: 0x06b6d4, hex: '#06b6d4', pos: [0, -5.4, 0], type: 'b3f' },
    { id: 'c5', name: '⑤ B4F 코어 & 지상 방호 돔', req: 5000, color: 0xf97316, hex: '#f97316', pos: [0, -9.2, 0], type: 'dome' }
  ]
};

function getState() {
  const raw = typeof window.getPixelWorld3DState === 'function' ? window.getPixelWorld3DState() : null;
  const mode = raw && raw.mode === 'civil' ? 'civil' : 'military';
  const members = raw && typeof raw.members === 'number' ? raw.members : 0;
  const roster = raw && Array.isArray(raw.roster) ? raw.roster : [];
  return { mode, members, roster };
}

const isApproved = (it) => !it?.status || it.status === 'approved';
const getHandle = (it, i) => String(it?.handle || it?.id || it?.user || it?.username || it?.name || `unit_${i + 1}`).replace(/^@+/, '');
const getSlotLabel = (it, mode) => it?.facility || it?.weapon || it?.item || it?.keyword || it?.request || it?.label || it?.slotName || (mode === 'civil' ? '방호구역' : '작전슬롯');

async function bootWorld3D() {
  const container = document.getElementById('world3dContainer');
  if (!container) return;

  try {
    let THREE, OrbitControls;
    try {
      THREE = await import('https://esm.sh/three@0.160.0');
      ({ OrbitControls } = await import('https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js'));
    } catch {
      THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/+esm');
      ({ OrbitControls } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js/+esm'));
    }

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 560);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);
if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
renderer.domElement.style.position = 'relative';
renderer.domElement.style.zIndex = '1';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.0085);

    const camera = new THREE.PerspectiveCamera(45, (container.clientWidth || 960) / (container.clientHeight || 560), 0.1, 300);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.minDistance = 8;
    controls.maxDistance = 95;

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.85));
    const sun = new THREE.DirectionalLight(0xfffbeb, 1.35);
    sun.position.set(28, 46, 26);
    sun.castShadow = true;
    sun.shadow.mapSize.set(1024, 1024);
    sun.shadow.camera.left = -45;
    sun.shadow.camera.right = 45;
    sun.shadow.camera.top = 45;
    sun.shadow.camera.bottom = -45;
    scene.add(sun);

    const rim = new THREE.PointLight(0x38bdf8, 1.2, 110);
    rim.position.set(-25, 22, -25);
    scene.add(rim);

    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let clickTargets = [];
    let walkers = [];
    let spinners = [];
    let elevators = [];
    let currentZone = null;
    let camAnim = null;
    let lastMode = getState().mode;

    function resetCam() {
      const mode = getState().mode;
      if (currentZone) {
        camera.position.set(0, 11, 16);
        controls.target.set(0, 1.5, 0);
        controls.maxPolarAngle = Math.PI * 0.48;
      } else if (mode === 'civil') {
        camera.position.set(9, 1, 27);
        controls.target.set(0, -1, 0);
        controls.maxPolarAngle = Math.PI * 0.72;
      } else {
        camera.position.set(0, 34, 48);
        controls.target.set(0, 2, 0);
        controls.maxPolarAngle = Math.PI * 0.48;
      }
      controls.update();
    }

    resetCam();

    function makeSprite(text, color = '#f8fafc', bg = 'rgba(15,23,42,0.88)', scale = 4.5) {
      const c = document.createElement('canvas');
      c.width = 512;
      c.height = 112;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bg;
      ctx.strokeStyle = color;
      ctx.lineWidth = 4;
      ctx.beginPath();
      if (ctx.roundRect) ctx.roundRect(8, 12, 496, 88, 18);
      else ctx.rect(8, 12, 496, 88);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = color;
      ctx.font = 'bold 28px "Pretendard", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text.slice(0, 30), 256, 56);
      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(scale, scale * (112 / 512), 1);
      return sp;
    }

    function makeChar(colorHex, tag, mode) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.5 });
      const headMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 });
      const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.8 });

      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.55, 0.35), darkMat);
      legs.position.y = 0.275;
      legs.castShadow = true;
      g.add(legs);

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.75, 0.42), bodyMat);
      torso.position.y = 0.92;
      torso.castShadow = true;
      g.add(torso);

      const head = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), headMat);
      head.position.y = 1.62;
      head.castShadow = true;
      g.add(head);

      const helmet = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.24, 0.62),
        new THREE.MeshStandardMaterial({ color: mode === 'civil' ? 0xfacc15 : 0x334155, roughness: 0.4 })
      );
      helmet.position.y = 1.92;
      g.add(helmet);

      if (tag) {
        const sp = makeSprite(tag, '#ffffff', 'rgba(2,6,23,0.85)', 2.9);
        sp.position.y = 2.6;
        g.add(sp);
      }
      return g;
    }

    function buildMilitaryExterior(state) {
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(140, 140),
        new THREE.MeshStandardMaterial({ color: 0x0b1220, roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.receiveShadow = true;
      worldGroup.add(ground);

      const grid = new THREE.GridHelper(110, 44, 0x1e293b, 0x111827);
      grid.position.y = 0.03;
      worldGroup.add(grid);

      const roadMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 });
      const zones = ZONES_BY_MODE.military;
      zones.slice(1).forEach((z) => {
        const len = Math.hypot(z.pos[0], z.pos[2]);
        const road = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.06, len), roadMat);
        road.position.set(z.pos[0] / 2, 0.03, z.pos[2] / 2);
        road.rotation.y = Math.atan2(z.pos[0], z.pos[2]);
        worldGroup.add(road);
      });

      zones.forEach((z) => {
        const unlocked = state.members >= z.req;
        const zg = new THREE.Group();
        zg.position.set(z.pos[0], 0, z.pos[2]);

        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(6.2, 6.6, 0.45, 24),
          new THREE.MeshStandardMaterial({
            color: unlocked ? 0x1e293b : 0x0f172a,
            emissive: unlocked ? z.color : 0x000000,
            emissiveIntensity: unlocked ? 0.12 : 0,
            roughness: 0.7
          })
        );
        base.position.y = 0.22;
        base.receiveShadow = true;
        zg.add(base);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(6.3, 6.7, 32),
          new THREE.MeshBasicMaterial({ color: unlocked ? z.color : 0x334155, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.46;
        zg.add(ring);

        const structMat = unlocked
          ? new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.25 })
          : new THREE.MeshStandardMaterial({ color: 0x1e293b, wireframe: true, transparent: true, opacity: 0.45 });

        const mainBox = new THREE.Mesh(new THREE.BoxGeometry(5.2, z.req === 0 ? 3.2 : 4.2, 5.2), structMat);
        mainBox.position.y = z.req === 0 ? 1.8 : 2.3;
        mainBox.castShadow = unlocked;
        mainBox.receiveShadow = true;
        zg.add(mainBox);

        if (unlocked && (z.type === 'hangar' || z.type === 'hq' || z.type === 'core')) {
          const radar = new THREE.Group();
          radar.position.set(0, 4.9, 0);
          const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 1.2, 8), structMat);
          const dish = new THREE.Mesh(
            new THREE.BoxGeometry(2.4, 0.5, 0.25),
            new THREE.MeshStandardMaterial({ color: z.color, emissive: z.color, emissiveIntensity: 0.35 })
          );
          dish.position.y = 0.6;
          radar.add(mast, dish);
          zg.add(radar);
          spinners.push(radar);
        }

        if (unlocked && (z.type === 'silo' || z.type === 'dome')) {
          const dome = new THREE.Mesh(
            new THREE.SphereGeometry(2.4, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2),
            new THREE.MeshStandardMaterial({ color: z.color, roughness: 0.4, metalness: 0.3 })
          );
          dome.position.y = 4.4;
          zg.add(dome);
        }

        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(12, 7.5, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 3.5;
        hit.userData = { zone: z, unlocked };
        zg.add(hit);
        clickTargets.push(hit);

        const badge = unlocked ? '[OPEN · 클릭해서 입장]' : `[🔒 ${z.req.toLocaleString()}명 해금]`;
        const lbl = makeSprite(`${z.name} · ${badge}`, unlocked ? z.hex : '#94a3b8');
        lbl.position.y = 7.2;
        zg.add(lbl);

        worldGroup.add(zg);
      });

      const approved = state.roster.filter(isApproved);
      const count = Math.max(approved.length, 3);
      for (let i = 0; i < count; i++) {
        const item = approved[i % Math.max(1, approved.length)] || null;
        const tag = item ? `@${getHandle(item, i)}` : `@unit_${i + 1}`;
        const ch = makeChar(0xf59e0b, tag, state.mode);
        const ang = (i / count) * Math.PI * 2;
        const rad = 8 + (i % 3) * 3.5;
        ch.position.set(Math.cos(ang) * rad, 0.1, Math.sin(ang) * rad);
        worldGroup.add(ch);
        walkers.push({ group: ch, ox: 0, oz: 0, range: rad, speed: 0.25 + (i % 4) * 0.08, phase: ang });
      }
    }

    function buildCivilExterior(state) {
      const zones = ZONES_BY_MODE.civil;

      // 1. 지상부 (y = +9.8): 지표면 도로 + 야간 도시 빌딩 실루엣 + ⑤ 지상 강화 방호 돔
      const surfaceSlab = new THREE.Mesh(
        new THREE.BoxGeometry(28, 0.4, 12),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 })
      );
      surfaceSlab.position.set(0, 9.8, 0);
      surfaceSlab.receiveShadow = true;
      worldGroup.add(surfaceSlab);

      const roadStrip = new THREE.Mesh(
        new THREE.BoxGeometry(28, 0.05, 3.2),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
      );
      roadStrip.position.set(0, 10.02, 3.4);
      worldGroup.add(roadStrip);

      const dashMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      for (let x = -12; x <= 12; x += 2.6) {
        const dash = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.06, 0.16), dashMat);
        dash.position.set(x, 10.04, 3.4);
        worldGroup.add(dash);
      }

      // 어두운 야간 도시 빌딩 실루엣 + 불빛 창문
      const bldgSpecs = [
        { x: -11.0, h: 5.4, w: 2.5, d: 2.2 },
        { x: -7.8, h: 7.8, w: 2.7, d: 2.4 },
        { x: -4.6, h: 4.5, w: 2.3, d: 2.0 },
        { x: 4.6, h: 6.5, w: 2.5, d: 2.2 },
        { x: 7.9, h: 4.9, w: 2.4, d: 2.0 },
        { x: 11.1, h: 7.0, w: 2.5, d: 2.3 }
      ];
      const bldgMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
      const winYellow = new THREE.MeshBasicMaterial({ color: 0xfef08a });
      const winCyan = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });

      bldgSpecs.forEach((b, bi) => {
        const mesh = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), bldgMat);
        mesh.position.set(b.x, 10.0 + b.h / 2, -3.6);
        mesh.castShadow = true;
        worldGroup.add(mesh);

        const rows = Math.floor(b.h / 0.95);
        for (let r = 1; r < rows; r++) {
          for (let c = -1; c <= 1; c++) {
            if ((r + c + bi) % 3 === 0) continue;
            const win = new THREE.Mesh(
              new THREE.BoxGeometry(0.32, 0.4, 0.08),
              (r + bi) % 4 === 0 ? winCyan : winYellow
            );
            win.position.set(b.x + c * 0.62, 10.0 + r * 0.92, -3.6 + b.d / 2 + 0.04);
            worldGroup.add(win);
          }
        }
      });

      // ⑤ 지상 강화 방호 돔 (5,000명 해금 시 반구형 콘크리트 돔, 미해금 시 와이어프레임)
      const c5Zone = zones[4];
      const domeUnlocked = state.members >= c5Zone.req;
      const domeBase = new THREE.Mesh(
        new THREE.CylinderGeometry(3.35, 3.6, 0.25, 24),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.7 })
      );
      domeBase.position.set(0, 10.08, -0.3);
      worldGroup.add(domeBase);

      const domeGeo = new THREE.SphereGeometry(3.15, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2);
      const domeMat = domeUnlocked
        ? new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.6, metalness: 0.25 })
        : new THREE.MeshBasicMaterial({ color: 0xf97316, wireframe: true, transparent: true, opacity: 0.45 });
      const domeMesh = new THREE.Mesh(domeGeo, domeMat);
      domeMesh.position.set(0, 10.1, -0.3);
      domeMesh.castShadow = domeUnlocked;
      domeMesh.userData = { zone: c5Zone, unlocked: domeUnlocked };
      worldGroup.add(domeMesh);
      clickTargets.push(domeMesh);

      if (domeUnlocked) {
        const domeRing = new THREE.Mesh(
          new THREE.TorusGeometry(3.18, 0.08, 8, 32),
          new THREE.MeshBasicMaterial({ color: 0xf97316 })
        );
        domeRing.rotation.x = Math.PI / 2;
        domeRing.position.set(0, 10.22, -0.3);
        worldGroup.add(domeRing);

        const beacon = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 10, 10),
          new THREE.MeshBasicMaterial({ color: 0xf97316 })
        );
        beacon.position.set(0, 13.35, -0.3);
        worldGroup.add(beacon);
      }

      // 2. 지층 단면 배경: 4단 토양/암반 지층 프레임
      const strataColors = [0x2d241e, 0x1f242d, 0x151b26, 0x0b0f19];
      const tierH = 5.25;
      strataColors.forEach((col, idx) => {
        const ty = 9.6 - idx * tierH - tierH / 2;
        const strataMat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.95 });

        const backStrata = new THREE.Mesh(new THREE.BoxGeometry(28, tierH, 0.7), strataMat);
        backStrata.position.set(0, ty, -4.1);
        backStrata.receiveShadow = true;
        worldGroup.add(backStrata);

        const leftWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, tierH, 7.6), strataMat);
        leftWall.position.set(-12.2, ty, -0.5);
        worldGroup.add(leftWall);

        const rightWall = new THREE.Mesh(new THREE.BoxGeometry(3.6, tierH, 7.6), strataMat);
        rightWall.position.set(12.2, ty, -0.5);
        worldGroup.add(rightWall);
      });

      // 3. 중앙 수직 엘리베이터 샤프트 + 3D 엘리베이터 캐빈
      const shaftH = 20.6;
      const shaftCenterY = -0.5;
      const railMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 });
      [
        [-0.85, -0.65],
        [0.85, -0.65],
        [-0.85, 1.05],
        [0.85, 1.05]
      ].forEach(([rx, rz]) => {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.14, shaftH, 0.14), railMat);
        rail.position.set(rx, shaftCenterY, rz);
        worldGroup.add(rail);
      });

      const shaftGlass = new THREE.Mesh(
        new THREE.BoxGeometry(1.7, shaftH, 1.7),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.08, wireframe: true })
      );
      shaftGlass.position.set(0, shaftCenterY, 0.2);
      worldGroup.add(shaftGlass);

      const cabin = new THREE.Group();
      const cabinBody = new THREE.Mesh(
        new THREE.BoxGeometry(1.32, 1.85, 1.32),
        new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.6, roughness: 0.3 })
      );
      const cabinWin = new THREE.Mesh(
        new THREE.BoxGeometry(1.38, 0.65, 1.38),
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.8 })
      );
      const cabinTop = new THREE.Mesh(
        new THREE.BoxGeometry(0.5, 0.16, 0.5),
        new THREE.MeshBasicMaterial({ color: 0xfacc15 })
      );
      cabinTop.position.y = 0.98;
      cabin.add(cabinBody, cabinWin, cabinTop);
      cabin.position.set(0, 0, 0.2);
      worldGroup.add(cabin);
      elevators.push({ group: cabin, minY: -9.4, maxY: 7.4, speed: 0.45 });

      // 4. 수직 적층 5대 구역 (Y축 배치, 모두 Raycaster 클릭 대상)
      zones.forEach((z) => {
        const unlocked = state.members >= z.req;
        const fy = z.pos[1];
        const zg = new THREE.Group();
        zg.position.set(0, fy, 0);

        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(20, 0.35, 7),
          new THREE.MeshStandardMaterial({
            color: unlocked ? 0x1e293b : 0x0f172a,
            roughness: 0.8
          })
        );
        slab.position.set(0, -1.4, 0);
        slab.receiveShadow = true;
        zg.add(slab);

        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(20, 0.14, 0.16),
          new THREE.MeshBasicMaterial({ color: unlocked ? z.color : 0x334155 })
        );
        trim.position.set(0, -1.28, 3.55);
        zg.add(trim);

        const backWall = new THREE.Mesh(
          new THREE.BoxGeometry(20, 3.2, 0.25),
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9 })
        );
        backWall.position.set(0, 0.2, -3.2);
        zg.add(backWall);

        const propMat = unlocked
          ? new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.25 })
          : new THREE.MeshStandardMaterial({ color: 0x1e293b, wireframe: true, transparent: true, opacity: 0.35 });
        const accentMat = new THREE.MeshStandardMaterial({
          color: unlocked ? z.color : 0x334155,
          emissive: unlocked ? z.color : 0x000000,
          emissiveIntensity: unlocked ? 0.5 : 0
        });

        if (z.type === 'core') {
          // ① 지하 VIP 코어 (골드 강조)
          [-5.8, 5.8].forEach((px) => {
            const desk = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.9, 1.8), propMat);
            desk.position.set(px, -0.78, -0.6);
            zg.add(desk);
            const holo = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.85, 0.45, 16), accentMat);
            holo.position.set(px, -0.1, -0.6);
            zg.add(holo);
          });
          if (unlocked) {
            const vipLight = new THREE.PointLight(0xfacc15, 1.1, 14);
            vipLight.position.set(0, 0.6, 2.5);
            zg.add(vipLight);
          }
        } else if (z.type === 'b1f') {
          // ② B1F 기초 구역 (콘크리트 슬래브·기둥)
          [-8.2, -4.6, 4.6, 8.2].forEach((px) => {
            const col = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.95, 0.85), propMat);
            col.position.set(px, 0.1, -1.2);
            zg.add(col);
            const band = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.92), accentMat);
            band.position.set(px, 0.8, -1.2);
            zg.add(band);
          });
        } else if (z.type === 'b2f') {
          // ③ B2F 확장 구역 (H-빔·발전실)
          [-7.5, -3.8, 3.8, 7.5].forEach((px) => {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(0.32, 3.0, 0.5), propMat);
            beam.position.set(px, 0.1, -2.1);
            zg.add(beam);
          });
          [-5.6, 5.6].forEach((px) => {
            const gen = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.5, 1.6), propMat);
            gen.position.set(px, -0.48, -0.6);
            zg.add(gen);
            const core = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, 1.6, 12), accentMat);
            core.rotation.z = Math.PI / 2;
            core.position.set(px, 0.45, -0.6);
            zg.add(core);
          });
        } else if (z.type === 'b3f') {
          // ④ B3F 심층 플랜트 (LED 수경농장·정수 파이프)
          [-6.2, 6.2].forEach((px) => {
            for (let lvl = 0; lvl < 3; lvl++) {
              const tray = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.2), propMat);
              tray.position.set(px, -0.95 + lvl * 0.82, -1.3);
              zg.add(tray);
              const led = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.1, 0.4), accentMat);
              led.position.set(px, -0.78 + lvl * 0.82, -1.3);
              zg.add(led);
            }
            const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 4.8, 10), accentMat);
            pipe.rotation.z = Math.PI / 2;
            pipe.position.set(px, 1.15, -2.3);
            zg.add(pipe);
          });
        } else if (z.type === 'dome') {
          // ⑤ B4F 코어 & 지상 방호 돔 연동
          [-5.5, 5.5].forEach((px) => {
            const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), accentMat);
            reactor.position.set(px, 0.0, -0.8);
            zg.add(reactor);
            const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.3, 0.65, 12), propMat);
            ped.position.set(px, -0.95, -0.8);
            zg.add(ped);
          });
        }

        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(20, 3.4, 7),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.set(0, 0, 0);
        hit.userData = { zone: z, unlocked };
        zg.add(hit);
        clickTargets.push(hit);

        const badge = unlocked ? '[OPEN · 클릭해서 입장]' : `[🔒 ${z.req.toLocaleString()}명 해금]`;
        const lbl = makeSprite(`${z.name} · ${badge}`, unlocked ? z.hex : '#94a3b8');
        lbl.position.set(-5.6, 0.85, 3.8);
        zg.add(lbl);

        worldGroup.add(zg);
      });

      // 5. 걷는 3D 픽셀 엔지니어 캐릭터(@아이디 태그) — 해금된 지하 층 바닥 따라 좌우 이동
      const unlockedZones = zones.filter((z) => state.members >= z.req);
      const approved = state.roster.filter(isApproved);
      const count = Math.max(approved.length, 3);
      for (let i = 0; i < count; i++) {
        const uz = unlockedZones[i % unlockedZones.length];
        const item = approved[i % Math.max(1, approved.length)] || null;
        const tag = item ? `@${getHandle(item, i)}` : `@eng_${i + 1}`;
        const ch = makeChar(uz.color, tag, 'civil');
        const floorY = uz.pos[1] - 1.22;
        const zPos = 1.2 + (i % 2) * 0.65;
        ch.position.set(0, floorY, zPos);
        worldGroup.add(ch);
        walkers.push({
          group: ch,
          ox: 0,
          oz: zPos,
          range: 7.4,
          speed: 0.45 + (i % 4) * 0.12,
          phase: i * 1.4,
          horizontal: true
        });
      }
    }

    function buildExterior(state) {
      if (state.mode === 'civil') buildCivilExterior(state);
      else buildMilitaryExterior(state);
    }

    function buildInterior(zone, state) {
      const floor = new THREE.Mesh(
        new THREE.BoxGeometry(24, 0.5, 18),
        new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 })
      );
      floor.position.y = -0.25;
      floor.receiveShadow = true;
      worldGroup.add(floor);

      const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.8 });
      const backWall = new THREE.Mesh(new THREE.BoxGeometry(24, 9, 0.6), wallMat);
      backWall.position.set(0, 4.5, -9);
      worldGroup.add(backWall);

      const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.6, 9, 18), wallMat);
      leftWall.position.set(-12, 4.5, 0);
      worldGroup.add(leftWall);

      const title = makeSprite(`${zone.name} 내부 · ${state.members.toLocaleString()}명`, zone.hex, 'rgba(15,23,42,0.95)', 6);
      title.position.set(0, 7.2, -8.3);
      worldGroup.add(title);

      const approved = state.roster.filter(isApproved);
      if (approved.length === 0) {
        const emptyMsg = makeSprite('배치된 대원/슬롯이 없습니다', '#94a3b8', 'rgba(15,23,42,0.9)', 5.5);
        emptyMsg.position.set(0, 2.4, 0);
        worldGroup.add(emptyMsg);
        return;
      }

      const cols = Math.min(4, approved.length);
      approved.forEach((it, i) => {
        const col = i % 4;
        const row = Math.floor(i / 4);
        const x = (col - (cols - 1) / 2) * 5;
        const z = -4 + row * 4.5;

        const desk = new THREE.Mesh(
          new THREE.BoxGeometry(2.6, 0.9, 1.3),
          new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 })
        );
        desk.position.set(x, 0.45, z);
        desk.castShadow = true;
        worldGroup.add(desk);

        const mon = new THREE.Mesh(
          new THREE.BoxGeometry(1.4, 0.8, 0.12),
          new THREE.MeshStandardMaterial({ color: zone.color, emissive: zone.color, emissiveIntensity: 0.5 })
        );
        mon.position.set(x, 1.35, z - 0.25);
        worldGroup.add(mon);

        const slotLbl = makeSprite(getSlotLabel(it, state.mode), zone.hex, 'rgba(2,6,23,0.88)', 3.2);
        slotLbl.position.set(x, 2.4, z - 0.25);
        worldGroup.add(slotLbl);

        const ch = makeChar(zone.color, `@${getHandle(it, i)}`, state.mode);
        ch.position.set(x, 0, z + 1.15);
        ch.rotation.y = Math.PI;
        worldGroup.add(ch);
      });
    }

    function rebuildScene() {
      const state = getState();
      while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
      clickTargets = [];
      walkers = [];
      spinners = [];
      elevators = [];

      if (!currentZone && state.mode !== lastMode) {
        lastMode = state.mode;
        resetCam();
      } else {
        lastMode = state.mode;
      }

      if (currentZone) {
        const z = ZONES_BY_MODE[state.mode].find((item) => item.id === currentZone.id);
        if (!z) currentZone = null;
      }
    if (currentZone) showExitInteriorBtn(state.mode);
    else hideExitInteriorBtn();
      if (currentZone) buildInterior(currentZone, state);
      else buildExterior(state);
    }

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPos = { x: 0, y: 0 };

    renderer.domElement.addEventListener('pointerdown', (e) => {
      downPos = { x: e.clientX, y: e.clientY };
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 6) return;
      if (currentZone) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      const hits = raycaster.intersectObjects(clickTargets, false);
      if (!hits.length) return;

      const { zone, unlocked } = hits[0].object.userData;
      if (!unlocked) {
        if (typeof window.showToast === 'function') {
          window.showToast(`🔒 ${zone.name}은(는) ${zone.req.toLocaleString()}명 달성 시 해금됩니다!`);
        }
        return;
      }

      const st = getState();
      camAnim = {
        targetPos: st.mode === 'civil'
          ? new THREE.Vector3(zone.pos[0], zone.pos[1] + 2, zone.pos[2] + 11)
          : new THREE.Vector3(zone.pos[0], 7, zone.pos[2] + 9),
        targetLook: st.mode === 'civil'
          ? new THREE.Vector3(zone.pos[0], zone.pos[1], zone.pos[2])
          : new THREE.Vector3(zone.pos[0], 2, zone.pos[2]),
        onDone: () => {
          currentZone = zone;
         showExitInteriorBtn(st.mode);
          rebuildScene();
          resetCam();
        }
      };
    });

    const btnReset = document.getElementById('btnResetCam3D');
    if (btnReset) btnReset.addEventListener('click', resetCam);

     function getOrCreateExitBtn() {
    let btn = document.getElementById('btnExitInterior3D');
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'btnExitInterior3D';
      btn.type = 'button';
      btn.style.cssText = 'position:absolute; top:12px; left:12px; z-index:50; display:none; align-items:center; gap:6px; padding:8px 14px; border-radius:8px; background:rgba(15,23,42,0.88); color:#fff; border:1px solid rgba(255,255,255,0.25); font-size:13px; font-weight:600; cursor:pointer;';
      container.appendChild(btn);
    }
    if (!btn.dataset.exitBound) {
      btn.dataset.exitBound = '1';
      btn.addEventListener('click', exitInterior);
    }
    return btn;
  }

  function showExitInteriorBtn(mode) {
    const btnExit = getOrCreateExitBtn();
    btnExit.classList.remove('hidden');
    btnExit.style.display = 'inline-flex';
    btnExit.style.zIndex = '50';
    btnExit.style.pointerEvents = 'auto';
    btnExit.textContent = mode === 'military' ? '← 전체 요새로 나가기' : '← 전체 벙커로 나가기';
    const legacy = document.getElementById('btnExitZone3D');
    if (legacy) legacy.style.display = 'none';
  }

  function hideExitInteriorBtn() {
    const btnExit = document.getElementById('btnExitInterior3D');
    if (btnExit) {
      btnExit.classList.add('hidden');
      btnExit.style.display = 'none';
    }
    const legacy = document.getElementById('btnExitZone3D');
    if (legacy) {
      legacy.classList.add('hidden');
      legacy.style.display = 'none';
    }
  }

  function exitInterior() {
    currentZone = null;
    hideExitInteriorBtn();
    rebuildScene();
    resetCam();
  }

  ['btnResetCam3D', 'btnAutoRotate3D'].forEach((id) => {
    const el = document.getElementById(id);
    if (!el) return;
    if (getComputedStyle(el).position === 'static') el.style.position = 'relative';
    el.style.zIndex = '50';
    el.style.pointerEvents = 'auto';
    if (el.parentElement && el.parentElement !== container && el.parentElement !== document.body) {
      if (getComputedStyle(el.parentElement).position === 'static') {
        el.parentElement.style.position = 'relative';
      }
      el.parentElement.style.zIndex = '50';
    }
  });

  getOrCreateExitBtn();

    window.syncWorld3D = rebuildScene;
    rebuildScene();

    window.addEventListener('resize', () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });

    const clock = new THREE.Clock();
    function animate() {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();

      if (camAnim) {
        camera.position.lerp(camAnim.targetPos, 0.12);
        controls.target.lerp(camAnim.targetLook, 0.12);
        if (camera.position.distanceTo(camAnim.targetPos) < 0.35) {
          const done = camAnim.onDone;
          camAnim = null;
          if (done) done();
        }
      }

      spinners.forEach((s) => {
        s.rotation.y = t * 0.9;
      });

      walkers.forEach((w) => {
        const a = t * w.speed + w.phase;
        if (w.horizontal) {
          const dir = Math.cos(a);
          w.group.position.x = w.ox + Math.sin(a) * w.range;
          w.group.rotation.y = dir >= 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
        } else {
          w.group.position.x = w.ox + Math.cos(a) * w.range;
          w.group.position.z = w.oz + Math.sin(a) * w.range;
          w.group.rotation.y = -a;
        }
      });

      elevators.forEach((el) => {
        const mid = (el.minY + el.maxY) * 0.5;
        const amp = (el.maxY - el.minY) * 0.5;
        el.group.position.y = mid + Math.sin(t * el.speed) * amp;
      });

      controls.update();
      renderer.render(scene, camera);
    }

    animate();
  } catch (err) {
    console.error('World3D error:', err);
    container.innerHTML = '<div style="padding:32px;text-align:center;color:#94a3b8;">3D 월드를 불러오는 중 일시적 오류가 발생했습니다. 새로고침해 주세요.</div>';
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootWorld3D);
} else {
  bootWorld3D();
}
