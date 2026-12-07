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

const isApproved = (r) => { if (!r) return false; if (r.approved === undefined || r.approved === null || r.approved === '') return true; const v = String(r.approved).trim().toUpperCase(); return !['X', 'FALSE', '0', 'N'].includes(v); };
const getRole = (r) => r?.role || ''; const getZoneFilled = (state, z, idx) => { const approved = (state?.roster || []).filter(isApproved); if (approved.some((r) => r && r.zone)) return approved.filter((r) => r.zone === z.id).length; return Math.max(0, Math.min(8, approved.length - idx * 8)); }; const getHandle = (it, i) => String(it?.id || it?.handle || it?.user || it?.username || it?.name || `unit_${i + 1}`).replace(/^@+/, '');
const getSlotLabel = (it, mode) => it?.facility || it?.item || it?.weapon || it?.keyword || it?.request || it?.label || it?.slotName || (mode === 'civil' ? '방호구역' : '작전슬롯');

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
      ctx.fillText(text.slice(0, 48), 256, 56, 476, 256, 56);
      const tex = new THREE.CanvasTexture(c);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
      const sp = new THREE.Sprite(mat);
      sp.scale.set(scale, scale * (112 / 512), 1);
      return sp;
    }

    function makeVoxelCat(bodyColor, earInnerColor) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: bodyColor || 0xf59e0b, roughness: 0.65 });
      const earMat = new THREE.MeshStandardMaterial({ color: earInnerColor || 0xf472b6, roughness: 0.6 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
      const addPart = (w, h, d, x, y, z, mat, parent) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
        m.position.set(x, y, z);
        m.castShadow = true;
        (parent || g).add(m);
        return m;
      };
      addPart(0.56, 0.36, 0.80, 0, 0.34, 0, bodyMat);
      addPart(0.48, 0.42, 0.44, 0, 0.60, 0.34, bodyMat);
      addPart(0.14, 0.16, 0.12, -0.15, 0.87, 0.36, bodyMat);
      addPart(0.14, 0.16, 0.12, 0.15, 0.87, 0.36, bodyMat);
      addPart(0.08, 0.08, 0.08, -0.15, 0.96, 0.36, bodyMat);
      addPart(0.08, 0.08, 0.08, 0.15, 0.96, 0.36, bodyMat);
      addPart(0.08, 0.10, 0.04, -0.15, 0.86, 0.41, earMat);
      addPart(0.08, 0.10, 0.04, 0.15, 0.86, 0.41, earMat);
      addPart(0.07, 0.08, 0.04, -0.11, 0.63, 0.56, eyeMat);
      addPart(0.07, 0.08, 0.04, 0.11, 0.63, 0.56, eyeMat);
      addPart(0.08, 0.06, 0.04, 0, 0.55, 0.57, earMat);
      addPart(0.13, 0.22, 0.13, -0.16, 0.11, 0.25, bodyMat);
      addPart(0.13, 0.22, 0.13, 0.16, 0.11, 0.25, bodyMat);
      addPart(0.13, 0.22, 0.13, -0.16, 0.11, -0.25, bodyMat);
      addPart(0.13, 0.22, 0.13, 0.16, 0.11, -0.25, bodyMat);
      const tailPivot = new THREE.Group();
      tailPivot.position.set(0, 0.44, -0.38);
      addPart(0.10, 0.30, 0.10, 0, 0.13, -0.04, bodyMat, tailPivot);
      addPart(0.10, 0.12, 0.12, 0, 0.28, -0.10, bodyMat, tailPivot);
      g.add(tailPivot);
      g.userData.catTail = tailPivot;
      return g;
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

      zones.forEach((z, idx) => {
        const unlocked = state.members >= z.req;
        const zg = new THREE.Group();
        zg.position.set(z.pos[0], 0, z.pos[2]);

        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(6.2, 6.6, 0.45, 24),
          new THREE.MeshStandardMaterial({
            color: unlocked ? 0x1e293b : 0x0f172a,
            emissive: unlocked ? 0xfacc15 : 0x000000,
            emissiveIntensity: unlocked ? 0.12 : 0,
            roughness: 0.7
          })
        );
        base.position.y = 0.22;
        base.receiveShadow = true;
        zg.add(base);

        const ring = new THREE.Mesh(
          new THREE.RingGeometry(6.3, 6.7, 32),
          new THREE.MeshBasicMaterial({ color: unlocked ? 0xfacc15 : 0x334155, side: THREE.DoubleSide })
        );
        ring.rotation.x = -Math.PI / 2;
        ring.position.y = 0.46;
        zg.add(ring);
       const addPart = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0, parent = zg) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(px, py, pz);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const structMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, wireframe: true, transparent: true, opacity: 0.45 });
    if (!unlocked) {
      addPart(new THREE.BoxGeometry(5.2, 3.8, 5.2), structMat, 0, 1.9, 0);
    } else if (z.type === 'bunker') {
      const oliveMat = new THREE.MeshStandardMaterial({ color: 0x364234, roughness: 0.78, metalness: 0.18 });
      const gunmetalMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.42, metalness: 0.55 });
      const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.72 });
      const amberGlow = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.2 });
      const redBeacon = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 1.6 });
      const searchGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.4 });
      const yellowTrim = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.2 });

      // 다단 경사 장갑 콘크리트 기반 + 상부 본체
      addPart(new THREE.BoxGeometry(7.6, 0.55, 7.6), gunmetalMat, 0, 0.275, 0);
      addPart(new THREE.CylinderGeometry(4.2, 5.0, 1.15, 4), oliveMat, 0, 1.12, 0, 0, Math.PI / 4, 0);
      addPart(new THREE.BoxGeometry(5.6, 1.9, 5.6), oliveMat, 0, 2.65, 0);
      addPart(new THREE.BoxGeometry(5.85, 0.28, 5.85), gunmetalMat, 0, 2.25, 0);

      // 4모서리 경사 보강 버트레스
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        addPart(new THREE.BoxGeometry(1.15, 1.6, 1.15), gunmetalMat, sx * 2.95, 0.85, sz * 2.95);
        addPart(new THREE.BoxGeometry(0.95, 2.2, 0.95), gunmetalMat, sx * 2.75, 2.55, sz * 2.75);
        addPart(new THREE.CylinderGeometry(0.35, 0.68, 0.45, 4), oliveMat, sx * 2.75, 3.85, sz * 2.75, 0, Math.PI / 4, 0);
      });

      // 하단 노랑/검정 안전 스트라이프 트림
      for (let i = -3; i <= 3; i++) {
        const stripeMat = Math.abs(i) % 2 === 0 ? yellowTrim : darkSteelMat;
        if (Math.abs(i) > 1) addPart(new THREE.BoxGeometry(0.75, 0.18, 0.16), stripeMat, i * 0.95, 0.62, 3.82);
        addPart(new THREE.BoxGeometry(0.75, 0.18, 0.16), stripeMat, i * 0.95, 0.62, -3.82);
        addPart(new THREE.BoxGeometry(0.16, 0.18, 0.75), stripeMat, 3.82, 0.62, i * 0.95);
        addPart(new THREE.BoxGeometry(0.16, 0.18, 0.75), stripeMat, -3.82, 0.62, i * 0.95);
      }

      // 정면 경사 진입 램프 + 유도 LED + 깊게 파인 방폭문
      addPart(new THREE.BoxGeometry(2.5, 0.28, 2.3), gunmetalMat, 0, 0.28, 4.15, 0.24, 0, 0);
      addPart(new THREE.BoxGeometry(0.18, 0.14, 2.2), amberGlow, -1.35, 0.38, 4.15, 0.24, 0, 0);
      addPart(new THREE.BoxGeometry(0.18, 0.14, 2.2), amberGlow, 1.35, 0.38, 4.15, 0.24, 0, 0);
      addPart(new THREE.BoxGeometry(0.45, 2.1, 0.85), gunmetalMat, -1.25, 1.35, 3.05);
      addPart(new THREE.BoxGeometry(0.45, 2.1, 0.85), gunmetalMat, 1.25, 1.35, 3.05);
      addPart(new THREE.BoxGeometry(2.95, 0.45, 0.95), gunmetalMat, 0, 2.35, 3.05);
      addPart(new THREE.BoxGeometry(0.88, 1.75, 0.22), darkSteelMat, -0.48, 1.25, 2.76);
      addPart(new THREE.BoxGeometry(0.88, 1.75, 0.22), darkSteelMat, 0.48, 1.25, 2.76);
      addPart(new THREE.BoxGeometry(0.14, 1.5, 0.28), goldMat, 0, 1.25, 2.78);
      addPart(new THREE.BoxGeometry(1.9, 0.1, 0.16), amberGlow, 0, 2.12, 2.95);

      // 상단 골드/앰버 LED 지휘실 관측 슬릿
      [-2.82, 2.82].forEach((sz) => {
        addPart(new THREE.BoxGeometry(3.4, 0.36, 0.16), darkSteelMat, 0, 3.05, sz);
        addPart(new THREE.BoxGeometry(3.1, 0.2, 0.2), amberGlow, 0, 3.05, sz);
        [-0.8, 0, 0.8].forEach((mx) => addPart(new THREE.BoxGeometry(0.16, 0.38, 0.24), darkSteelMat, mx, 3.05, sz));
      });
      [-2.82, 2.82].forEach((sx) => {
        addPart(new THREE.BoxGeometry(0.16, 0.36, 3.0), darkSteelMat, sx, 3.05, 0);
        addPart(new THREE.BoxGeometry(0.2, 0.2, 2.7), amberGlow, sx, 3.05, 0);
      });

      // 옥상 콘크리트 흉벽(Parapet) & 데크
      addPart(new THREE.BoxGeometry(5.8, 0.22, 5.8), gunmetalMat, 0, 3.68, 0);
      addPart(new THREE.BoxGeometry(5.6, 0.55, 0.35), oliveMat, 0, 4.0, 2.72);
      addPart(new THREE.BoxGeometry(5.6, 0.55, 0.35), oliveMat, 0, 4.0, -2.72);
      addPart(new THREE.BoxGeometry(0.35, 0.55, 5.1), oliveMat, 2.72, 4.0, 0);
      addPart(new THREE.BoxGeometry(0.35, 0.55, 5.1), oliveMat, -2.72, 4.0, 0);

      // 옥상 설비: 마스트 회전 레이더(발광 수신부 + 점멸 빨간 항공등), 쌍발 안테나, 환기구, 황금 엠블럼
      addPart(new THREE.BoxGeometry(0.8, 0.2, 0.8), darkSteelMat, -1.35, 3.85, -1.15);
      addPart(new THREE.CylinderGeometry(0.14, 0.22, 1.7, 6), darkSteelMat, -1.35, 4.75, -1.15);
      const radarGroup = new THREE.Group();
      radarGroup.position.set(-1.35, 5.7, -1.15);
      addPart(new THREE.BoxGeometry(1.75, 0.42, 0.22), gunmetalMat, 0, 0, 0, 0, 0, 0, radarGroup);
      addPart(new THREE.BoxGeometry(1.45, 0.18, 0.26), amberGlow, 0, 0, 0, 0, 0, 0, radarGroup);
      addPart(new THREE.BoxGeometry(0.12, 0.12, 0.55), goldMat, 0, 0.05, 0.32, 0, 0, 0, radarGroup);
      const beacon = addPart(new THREE.SphereGeometry(0.14, 8, 8), redBeacon, 0, 0.42, 0, 0, 0, 0, radarGroup);
      radarGroup.userData.beacon = beacon;
      zg.add(radarGroup);
      spinners.push(radarGroup);

      [1.55, 2.05].forEach((ax) => {
        addPart(new THREE.CylinderGeometry(0.05, 0.1, 2.2, 6), darkSteelMat, ax, 4.9, -1.45);
        addPart(new THREE.SphereGeometry(0.09, 6, 6), amberGlow, ax, 6.02, -1.45);
      });
      addPart(new THREE.BoxGeometry(1.3, 0.55, 1.0), gunmetalMat, 1.3, 4.05, 1.2);
      [-0.3, 0, 0.3].forEach((lx) => addPart(new THREE.BoxGeometry(0.14, 0.08, 0.85), darkSteelMat, 1.3 + lx, 4.35, 1.2));
      addPart(new THREE.CylinderGeometry(1.05, 1.15, 0.14, 8), darkSteelMat, 0, 3.84, 0.65);
      addPart(new THREE.CylinderGeometry(0.82, 0.88, 0.16, 8), goldMat, 0, 3.86, 0.65);
      addPart(new THREE.BoxGeometry(0.65, 0.18, 0.22), amberGlow, 0, 3.92, 0.65);
      addPart(new THREE.BoxGeometry(0.22, 0.18, 0.65), amberGlow, 0, 3.92, 0.65);

      // 전술 방호벽(바리케이드) & 모서리 서치라이트 폴 4개
      [[-2.4, -4.9, 0], [0, -4.9, 0], [2.4, -4.9, 0], [-2.8, 4.9, 0], [2.8, 4.9, 0],
       [-4.9, -2.4, Math.PI / 2], [-4.9, 0, Math.PI / 2], [-4.9, 2.4, Math.PI / 2],
       [4.9, -2.4, Math.PI / 2], [4.9, 0, Math.PI / 2], [4.9, 2.4, Math.PI / 2]].forEach(([bx, bz, ry]) => {
        addPart(new THREE.BoxGeometry(1.7, 0.72, 0.48), oliveMat, bx, 0.36, bz, 0, ry, 0);
        addPart(new THREE.BoxGeometry(1.6, 0.14, 0.34), gunmetalMat, bx, 0.78, bz, 0, ry, 0);
      });
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz]) => {
        addPart(new THREE.CylinderGeometry(0.09, 0.13, 3.2, 6), darkSteelMat, sx * 4.75, 1.6, sz * 4.75);
        const lampRotY = Math.atan2(-sx, -sz);
        addPart(new THREE.BoxGeometry(0.45, 0.32, 0.52), gunmetalMat, sx * 4.6, 3.25, sz * 4.6, 0.35, lampRotY, 0);
        addPart(new THREE.BoxGeometry(0.32, 0.22, 0.12), searchGlow, sx * 4.48, 3.18, sz * 4.48, 0.35, lampRotY, 0);
      });
    } else if (z.type === 'hq') {
      const gunmetal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
      const slateArmor = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.35 });
      const darkSteel = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const hqGlow = new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 1.15 });
      // 2단 지휘 벙커
      addPart(new THREE.BoxGeometry(5.8, 2.0, 5.4), gunmetal, 0, 1.0, 0);
      addPart(new THREE.BoxGeometry(4.2, 1.6, 3.8), slateArmor, 0, 2.8, 0);
      addPart(new THREE.BoxGeometry(4.4, 0.2, 4.0), darkSteel, 0, 2.05, 0);
      // 발광 창문
      addPart(new THREE.BoxGeometry(3.6, 0.32, 0.14), hqGlow, 0, 1.45, 2.72);
      addPart(new THREE.BoxGeometry(2.8, 0.28, 0.14), hqGlow, 0, 2.95, 1.92);
      [-2.12, 2.12].forEach((sx) => addPart(new THREE.BoxGeometry(0.14, 0.26, 2.4), hqGlow, sx, 2.95, 0));
      // 통신 타워
      addPart(new THREE.BoxGeometry(0.9, 0.3, 0.9), darkSteel, -1.1, 3.75, -0.9);
      addPart(new THREE.CylinderGeometry(0.12, 0.28, 2.3, 4), darkSteel, -1.1, 4.95, -0.9);
      addPart(new THREE.SphereGeometry(0.14, 8, 8), hqGlow, -1.1, 6.18, -0.9);
      // 위성 안테나
      const satGroup = new THREE.Group();
      satGroup.position.set(1.1, 4.05, 0.8);
      addPart(new THREE.CylinderGeometry(0.12, 0.18, 0.6, 8), darkSteel, 0, -0.2, 0, 0, 0, 0, satGroup);
      addPart(new THREE.CylinderGeometry(0.95, 0.22, 0.38, 12), slateArmor, 0, 0.25, 0, -0.65, 0, 0, satGroup);
      addPart(new THREE.CylinderGeometry(0.05, 0.05, 0.65, 6), hqGlow, 0, 0.45, 0.25, 0.6, 0, 0, satGroup);
      zg.add(satGroup);
      spinners.push(satGroup);
    } else if (z.type === 'defense') {
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
      const oliveMat = new THREE.MeshStandardMaterial({ color: 0x2d3b32, roughness: 0.7, metalness: 0.2 });
      const darkSteel = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const samGlow = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.2 });
      // 장갑 엄폐벽
      [[0, 3.5, 0], [0, -3.5, 0], [3.5, 0, Math.PI / 2], [-3.5, 0, Math.PI / 2]].forEach(([wx, wz, ry]) => {
        addPart(new THREE.BoxGeometry(3.6, 1.15, 0.58), oliveMat, wx, 0.58, wz, 0, ry, 0);
        addPart(new THREE.BoxGeometry(3.4, 0.14, 0.62), samGlow, wx, 1.05, wz, 0, ry, 0);
      });
      // 포탑 기반 + 회전형 2연장 대공/SAM 포탑
      addPart(new THREE.CylinderGeometry(2.3, 2.7, 1.5, 8), armorMat, 0, 0.75, 0);
      addPart(new THREE.CylinderGeometry(2.4, 2.4, 0.18, 8), samGlow, 0, 1.55, 0);
      const turretGroup = new THREE.Group();
      turretGroup.position.set(0, 2.15, 0);
      addPart(new THREE.BoxGeometry(2.2, 1.05, 2.4), armorMat, 0, 0, 0, 0, 0, 0, turretGroup);
      addPart(new THREE.BoxGeometry(0.8, 0.25, 0.4), samGlow, 0, 0.35, 1.15, 0, 0, 0, turretGroup);
      [-0.55, 0.55].forEach((bx) => {
        addPart(new THREE.CylinderGeometry(0.16, 0.22, 2.8, 8), darkSteel, bx, 0.45, 0.9, -0.55, 0, 0, turretGroup);
        addPart(new THREE.CylinderGeometry(0.18, 0.18, 0.25, 8), samGlow, bx, 1.15, 1.95, -0.55, 0, 0, turretGroup);
      });
      zg.add(turretGroup);
      spinners.push(turretGroup);
    } else if (z.type === 'hangar') {
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
      const darkSteel = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const cyanGlow = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 1.2 });
      // 아치형 지하 격납고 입구
      addPart(new THREE.BoxGeometry(5.8, 2.4, 5.2), armorMat, 0, 1.2, 0);
      addPart(new THREE.BoxGeometry(4.8, 0.7, 5.4), darkSteel, 0, 2.65, 0);
      addPart(new THREE.BoxGeometry(3.6, 0.5, 5.5), armorMat, 0, 3.15, 0);
      addPart(new THREE.BoxGeometry(3.4, 1.85, 0.4), darkSteel, 0, 0.95, 2.55);
      addPart(new THREE.BoxGeometry(3.8, 0.2, 1.8), darkSteel, 0, 0.1, 3.4, 0.12, 0, 0);
      [-1.85, 1.85].forEach((gx) => addPart(new THREE.BoxGeometry(0.16, 1.8, 0.2), cyanGlow, gx, 0.95, 2.68));
      addPart(new THREE.BoxGeometry(3.6, 0.16, 0.2), cyanGlow, 0, 1.95, 2.68);
      // 다면체 3D 레이더 돔(IcosahedronGeometry)
      addPart(new THREE.CylinderGeometry(1.35, 1.6, 0.9, 10), darkSteel, 0, 3.75, -0.4);
      addPart(new THREE.IcosahedronGeometry(1.75, 1), armorMat, 0, 4.95, -0.4);
      addPart(new THREE.CylinderGeometry(1.78, 1.78, 0.16, 12), cyanGlow, 0, 4.25, -0.4);
    } else if (z.type === 'silo') {
      const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.5 });
      const darkSteel = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const redGlow = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 1.4 });
      const goldTip = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.3, metalness: 0.7 });
      // 원형 장갑 미사일 사일로 해치
      addPart(new THREE.CylinderGeometry(3.15, 3.55, 1.3, 14), armorMat, 0, 0.65, 0);
      addPart(new THREE.CylinderGeometry(2.35, 2.35, 1.35, 14), darkSteel, 0, 0.66, 0);
      addPart(new THREE.BoxGeometry(1.5, 0.32, 3.2), armorMat, -2.5, 1.45, 0, 0, 0, 0.48);
      addPart(new THREE.BoxGeometry(1.5, 0.32, 3.2), armorMat, 2.5, 1.45, 0, 0, 0, -0.48);
      // 경고등 링
      for (let i = 0; i < 8; i++) {
        const ang = (i / 8) * Math.PI * 2;
        addPart(new THREE.SphereGeometry(0.18, 8, 8), redGlow, Math.cos(ang) * 2.75, 1.4, Math.sin(ang) * 2.75);
      }
      // 탄두 실루엣
      addPart(new THREE.CylinderGeometry(0.75, 0.85, 2.4, 12), darkSteel, 0, 1.75, 0);
      addPart(new THREE.CylinderGeometry(0.78, 0.78, 0.25, 12), redGlow, 0, 2.75, 0);
      addPart(new THREE.CylinderGeometry(0.08, 0.75, 1.5, 12), armorMat, 0, 3.7, 0);
      addPart(new THREE.CylinderGeometry(0.02, 0.22, 0.4, 10), goldTip, 0, 4.45, 0);
    }

    zg.traverse((obj) => {
      if (obj.isMesh) {
        obj.userData = { zone: z, unlocked };
        clickTargets.push(obj);
      }
    });
        
        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(12, 7.5, 12),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.y = 3.5;
        hit.userData = { zone: z, unlocked };
        zg.add(hit);
        clickTargets.push(hit);

        const filled = unlocked ? getZoneFilled(state, z, idx) : 0; const badge = unlocked ? (filled < 8 ? `[모집중 · ${filled}/8] 클릭 입장` : '[마감 · 8/8] 클릭 구경') : `[🔒 ${z.req.toLocaleString()}명 해금]`;
        const lblColor = unlocked ? (filled < 8 ? '#facc15' : '#f97316') : '#94a3b8'; const lbl = makeSprite(unlocked ? `${z.name} · ${badge}` : `🔒 [${z.name} · ${z.req.toLocaleString()}명 해금]`, lblColor);
        lbl.position.y = 7.2;
        zg.add(lbl);

        worldGroup.add(zg);
      });

    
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
      zones.forEach((z, idx) => {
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
          new THREE.MeshBasicMaterial({ color: unlocked ? 0xfacc15 : 0x334155 })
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
          color: unlocked ? 0xfacc15 : 0x334155,
          emissive: unlocked ? 0xfacc15 : 0x000000,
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

        const filled = unlocked ? getZoneFilled(state, z, idx) : 0; const badge = unlocked ? (filled < 8 ? `[모집중 · ${filled}/8] 클릭 입장` : '[마감 · 8/8] 클릭 구경') : `[🔒 ${z.req.toLocaleString()}명 해금]`;
        const lblColor = unlocked ? (filled < 8 ? '#facc15' : '#f97316') : '#94a3b8'; const lbl = makeSprite(unlocked ? `${z.name} · ${badge}` : `🔒 [${z.name} · ${z.req.toLocaleString()}명 해금]`, lblColor);
        lbl.position.set(-5.6, 0.85, 3.8);
        zg.add(lbl);

        worldGroup.add(zg);
      });

    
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
      const slotName = getSlotLabel(it, state.mode);
        if (/정수|물|수조|펌프/.test(slotName)) {
          const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.24, 2.0), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 }));
base.position.set(x, 0.12, z);
base.castShadow = true;
worldGroup.add(base);
const tankMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.35 });
const rimMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.3, metalness: 0.5 });
[-0.85, 0.85].forEach((dx) => {
const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.8, 16), tankMat);
tank.position.set(x + dx, 1.14, z);
tank.castShadow = true;
worldGroup.add(tank);
const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 16), rimMat);
rim.position.set(x + dx, 2.05, z);
worldGroup.add(rim);
});
const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.6 });
const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 10), pipeMat);
topPipe.rotation.z = Math.PI * 0.5;
topPipe.position.set(x, 1.75, z);
worldGroup.add(topPipe);
const lowPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.7, 10), pipeMat);
lowPipe.rotation.z = Math.PI * 0.5;
lowPipe.position.set(x, 0.6, z + 0.35);
worldGroup.add(lowPipe);
const core = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 1.15, 12), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9 }));
core.position.set(x, 1.05, z);
worldGroup.add(core);
      } else if (/고양이|냥|캣|야옹|cat|kitty/i.test(slotName)) {
        const addCatBox = (w, h, d, px, py, pz, color, roughness) => {
          const m = new THREE.Mesh(
            new THREE.BoxGeometry(w, h, d),
            new THREE.MeshStandardMaterial({ color, roughness: roughness || 0.75 })
          );
          m.position.set(px, py, pz);
          m.castShadow = true;
          m.receiveShadow = true;
          worldGroup.add(m);
          return m;
        };
        addCatBox(4.2, 0.14, 3.6, x, 0.07, z, 0xd97706, 0.85);
        addCatBox(2.8, 0.03, 2.2, x - 0.35, 0.155, z + 0.25, 0xfbcfe8, 0.9);
        addCatBox(2.2, 0.035, 1.6, x - 0.35, 0.165, z + 0.25, 0xfef3c7, 0.9);
        addCatBox(0.46, 0.12, 0.46, x - 1.35, 0.2, z + 1.05, 0xfb7185, 0.45);
        addCatBox(0.32, 0.06, 0.32, x - 1.35, 0.25, z + 1.05, 0x92400e, 0.8);
        addCatBox(0.46, 0.12, 0.46, x - 0.75, 0.2, z + 1.05, 0x38bdf8, 0.45);
        addCatBox(0.32, 0.06, 0.32, x - 0.75, 0.25, z + 1.05, 0xbae6fd, 0.2);
        addCatBox(1.15, 0.2, 0.95, x - 1.25, 0.24, z - 0.85, 0xf472b6, 0.85);
        addCatBox(0.85, 0.14, 0.65, x - 1.25, 0.28, z - 0.85, 0xfef9c3, 0.9);
        addCatBox(1.5, 0.12, 1.4, x + 1.15, 0.2, z - 0.65, 0xe2c799, 0.8);
        addCatBox(0.22, 0.7, 0.22, x + 0.65, 0.61, z - 0.35, 0xd6b88d, 0.95);
        addCatBox(0.24, 1.45, 0.24, x + 1.15, 0.98, z - 0.65, 0xd6b88d, 0.95);
        addCatBox(0.24, 2.35, 0.24, x + 1.5, 1.43, z - 0.95, 0xd6b88d, 0.95);
        addCatBox(0.85, 0.1, 0.75, x + 0.65, 0.96, z - 0.35, 0xfde68a, 0.75);
        addCatBox(1.05, 0.1, 0.95, x + 1.15, 1.72, z - 0.65, 0xfbcfe8, 0.75);
        addCatBox(0.95, 0.12, 0.95, x + 1.5, 2.62, z - 0.95, 0xfde68a, 0.75);
        addCatBox(0.76, 0.64, 0.76, x + 1.15, 2.09, z - 0.65, 0xf9a8d4, 0.8);
        addCatBox(0.36, 0.42, 0.06, x + 1.15, 1.98, z - 0.26, 0x1e293b, 0.9);
        addCatBox(0.84, 0.1, 0.84, x + 1.15, 2.45, z - 0.65, 0xf472b6, 0.75);
        addCatBox(0.55, 0.08, 0.08, x + 1.22, 3.05, z - 0.55, 0xd6b88d, 0.8);
        addCatBox(0.04, 0.4, 0.04, x + 0.98, 2.82, z - 0.55, 0xf8fafc, 0.5);
        addCatBox(0.16, 0.16, 0.16, x + 0.98, 2.58, z - 0.55, 0xfacc15, 0.3);
        const towerCat = makeVoxelCat(0xf59e0b, 0xf472b6);
        towerCat.scale.set(0.72, 0.72, 0.72);
        towerCat.position.set(x + 1.5, 2.68, z - 0.95);
        worldGroup.add(towerCat);
        walkers.push({ group: towerCat, ox: x + 1.5, oz: z - 0.95, baseY: 2.68, range: 0, speed: 0, phase: 0, isCat: true, staticRotY: -0.45 });
        [
          { color: 0x1e293b, ox: x - 0.3, oz: z + 0.3, range: 1.0, speed: 0.95, phase: 0.3, horizontal: false },
          { color: 0xf8fafc, ox: x + 0.1, oz: z + 1.2, range: 1.3, speed: 1.15, phase: 1.7, horizontal: true },
          { color: 0xfde68a, ox: x - 0.8, oz: z - 0.2, range: 0.9, speed: 0.85, phase: 3.0, horizontal: false },
          { color: 0x94a3b8, ox: x + 0.4, oz: z + 0.1, range: 1.5, speed: 1.05, phase: 4.4, horizontal: false }
        ].forEach((rc) => {
          const cat = makeVoxelCat(rc.color, 0xf472b6);
          cat.scale.set(0.75, 0.75, 0.75);
          cat.position.set(rc.ox, 0.17, rc.oz);
          worldGroup.add(cat);
          walkers.push({ group: cat, ox: rc.ox, oz: rc.oz, baseY: 0.17, range: rc.range, speed: rc.speed, phase: rc.phase, horizontal: rc.horizontal, isCat: true });
        });
} else {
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
        }
        const slotLbl = makeSprite(`@${getHandle(it, i)} · ${getSlotLabel(it, state.mode)}`, zone.hex, 'rgba(2,6,23,0.88)', 3.2);
        slotLbl.position.set(x, 2.4, z - 0.25);
        worldGroup.add(slotLbl);

        const ch = makeChar(zone.color, `@${getHandle(it, i)}`, state.mode);
        ch.position.set(x, 0, z + 1.15);
        ch.rotation.y = Math.PI;
        worldGroup.add(ch);
walkers.push({ group: ch, ox: x, oz: z + 1.15, range: 1.1, speed: 0.75 + (i % 3) * 0.15, phase: i * 1.4, horizontal: true });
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
      if (s.userData && s.userData.beacon) s.userData.beacon.visible = Math.floor(t * 2.5) % 2 === 0;
      });

      walkers.forEach((w) => {
        const a = t * w.speed + w.phase;
      if (w.isCat) {
        if (w.range > 0) w.group.position.y = (w.baseY || 0) + Math.abs(Math.sin(t * 9 + w.phase)) * 0.08;
        if (w.group.userData && w.group.userData.catTail) {
          w.group.userData.catTail.rotation.z = Math.sin(t * 6 + w.phase) * 0.45;
          w.group.userData.catTail.rotation.x = -0.35 + Math.cos(t * 4 + w.phase) * 0.12;
        }
      }
        if (w.range === 0) {
        if (w.staticRotY !== undefined) w.group.rotation.y = w.staticRotY;
      } else if (w.horizontal) {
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
