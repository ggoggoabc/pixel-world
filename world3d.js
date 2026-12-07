import * as THREE from 'https://esm.sh/three@0.165.0';
import { OrbitControls } from 'https://esm.sh/three@0.165.0/examples/jsm/controls/OrbitControls.js';
const ZONES_BY_MODE = {
  military: [
    { id: 'm1', name: '지하 창립 벙커', req: 0, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 0, 0], type: 'bunker' },
    { id: 'm2', name: '지휘소 HQ', req: 100, color: 0xa3e635, hex: '#a3e635', pos: [-20, 0, -14], type: 'hq' },
    { id: 'm3', name: '1차 방어선', req: 500, color: 0x10b981, hex: '#10b981', pos: [20, 0, -14], type: 'defense' },
    { id: 'm4', name: '레이더·격납고', req: 2000, color: 0x06b6d4, hex: '#06b6d4', pos: [-22, 0, 16], type: 'hangar' },
    { id: 'm5', name: '전략 사일로', req: 5000, color: 0xef4444, hex: '#ef4444', pos: [22, 0, 16], type: 'silo' }
  ],
  civil: [
    { id: 'c1', name: '지하 VIP 코어', req: 0, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 0, 0], type: 'core' },
    { id: 'c2', name: 'B1F 기초 구역', req: 100, color: 0xfbbf24, hex: '#fbbf24', pos: [-20, 0, -14], type: 'b1f' },
    { id: 'c3', name: 'B2F 확장 구역', req: 500, color: 0x10b981, hex: '#10b981', pos: [20, 0, -14], type: 'b2f' },
    { id: 'c4', name: 'B3F 심층 플랜트', req: 2000, color: 0x06b6d4, hex: '#06b6d4', pos: [-22, 0, 16], type: 'b3f' },
    { id: 'c5', name: 'B4F & 지상 방호 돔', req: 5000, color: 0xf97316, hex: '#f97316', pos: [22, 0, 16], type: 'dome' }
  ]
};

function getState() {
  const raw = typeof window.getPixelWorld3DState === 'function' ? window.getPixelWorld3DState() : null;
  const mode = raw && raw.mode === 'civil' ? 'civil' : 'military';
  const members = raw && typeof raw.members === 'number' ? raw.members : 0;
  const roster = raw && Array.isArray(raw.roster) ? raw.roster : [];
  return { mode, members, roster };
}

function normalizeHandle(item, fallbackIdx) {
  const raw = (item && (item.handle || item.id || item.user || item.username || item.name)) || `unit_${fallbackIdx + 1}`;
  return String(raw).replace(/^@+/, '');
}

function getFacilityName(item, mode) {
  const raw = item && (item.facility || item.weapon || item.item || item.keyword || item.request || item.label || item.slotName);
  if (raw && String(raw).trim()) return String(raw).trim();
  return mode === 'military' ? '전술 방어 포대' : '생존 지원 모듈';
}

function isApprovedMember(item) {
  if (!item) return false;
  const v = item.approved;
  return v === 'O' || v === 'o' || v === true || String(v).trim().toUpperCase() === 'O';
}

function makeTextSprite(text, opts = {}) {
  const {
    bg = 'rgba(10, 15, 28, 0.86)',
    border = '#38bdf8',
    color = '#f8fafc',
    fontSize = 26,
    scale = 0.022
  } = opts;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  ctx.font = `700 ${fontSize}px "Pretendard", "Noto Sans KR", system-ui, sans-serif`;
  const metrics = ctx.measureText(text);
  const padX = 22;
  const padY = 14;
  canvas.width = Math.ceil(metrics.width + padX * 2);
  canvas.height = Math.ceil(fontSize + padY * 2);

  ctx.font = `700 ${fontSize}px "Pretendard", "Noto Sans KR", system-ui, sans-serif`;
  const r = 14;
  const w = canvas.width;
  const h = canvas.height;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(w - r, 0);
  ctx.quadraticCurveTo(w, 0, w, r);
  ctx.lineTo(w, h - r);
  ctx.quadraticCurveTo(w, h, w - r, h);
  ctx.lineTo(r, h);
  ctx.quadraticCurveTo(0, h, 0, h - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fill();

  ctx.lineWidth = 3;
  ctx.strokeStyle = border;
  ctx.stroke();

  ctx.fillStyle = color;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2 + 1);

  const texture = new THREE.CanvasTexture(canvas);
  texture.minFilter = THREE.LinearFilter;
  const mat = new THREE.SpriteMaterial({ map: texture, transparent: true, depthTest: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(w * scale, h * scale, 1);
  sprite.renderOrder = 10;
  return sprite;
}
function createPixelCharacter(mode, handleText, accentHex = '#38bdf8') {
  const group = new THREE.Group();
  const isMil = mode === 'military';
  const bodyColor = isMil ? 0x3f6212 : 0x0284c7;
  const headColor = 0xf1c27d;
  const hatColor = isMil ? 0x365314 : 0xf59e0b;
  const legColor = isMil ? 0x1e293b : 0x334155;

  const legGeo = new THREE.BoxGeometry(0.24, 0.5, 0.24);
  const legMat = new THREE.MeshStandardMaterial({ color: legColor, roughness: 0.8 });
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.15, 0.25, 0);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.15, 0.25, 0);

  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(0.62, 0.65, 0.34),
    new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.6 })
  );
  torso.position.y = 0.82;
  torso.castShadow = true;

  const vest = new THREE.Mesh(
    new THREE.BoxGeometry(0.66, 0.32, 0.38),
    new THREE.MeshStandardMaterial({
      color: isMil ? 0x4d7c0f : 0xfbbf24,
      emissive: isMil ? 0x1a2e05 : 0x78350f,
      emissiveIntensity: 0.3,
      roughness: 0.5
    })
  );
  vest.position.y = 0.86;

  const head = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.46, 0.46),
    new THREE.MeshStandardMaterial({ color: headColor, roughness: 0.7 })
  );
  head.position.y = 1.4;
  head.castShadow = true;

  const hat = new THREE.Mesh(
    new THREE.BoxGeometry(0.54, 0.2, 0.54),
    new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.45 })
  );
  hat.position.y = 1.66;

  const visor = new THREE.Mesh(
    new THREE.BoxGeometry(0.38, 0.1, 0.08),
    new THREE.MeshBasicMaterial({ color: isMil ? 0x22d3ee : 0xfef08a })
  );
  visor.position.set(0, 1.44, 0.24);

  group.add(leftLeg, rightLeg, torso, vest, head, hat, visor);

  const tag = makeTextSprite(`@${handleText}`, {
    bg: 'rgba(15, 23, 42, 0.85)',
    border: accentHex,
    color: '#f8fafc',
    fontSize: 22,
    scale: 0.017
  });
  tag.position.set(0, 2.35, 0);
  group.add(tag);

  group.userData = { leftLeg, rightLeg };
  return group;
}

function buildLockedZone(zone) {
  const group = new THREE.Group();
  group.position.set(...zone.pos);

  const boxGeo = new THREE.BoxGeometry(8, 5, 8);
  const edges = new THREE.EdgesGeometry(boxGeo);
  const wire = new THREE.LineSegments(
    edges,
    new THREE.LineBasicMaterial({ color: zone.color, transparent: true, opacity: 0.85 })
  );
  wire.position.y = 2.5;
  group.add(wire);

  const inner = new THREE.Mesh(
    boxGeo,
    new THREE.MeshBasicMaterial({ color: zone.color, transparent: true, opacity: 0.12, depthWrite: false })
  );
  inner.position.y = 2.5;
  group.add(inner);

  const lockGroup = new THREE.Group();
  lockGroup.position.y = 3.0;
  const lockBody = new THREE.Mesh(
    new THREE.BoxGeometry(1.4, 1.2, 0.6),
    new THREE.MeshStandardMaterial({ color: zone.color, emissive: zone.color, emissiveIntensity: 0.45, metalness: 0.4, roughness: 0.3 })
  );
  const shackle = new THREE.Mesh(
    new THREE.TorusGeometry(0.45, 0.12, 8, 16, Math.PI),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.7, roughness: 0.2 })
  );
  shackle.position.y = 0.6;
  lockGroup.add(lockBody, shackle);
  group.add(lockGroup);

  const label = makeTextSprite(`🔒 [${zone.name} · ${zone.req.toLocaleString()}명 해금]`, {
    bg: 'rgba(15, 23, 42, 0.9)',
    border: zone.hex,
    color: '#e2e8f0',
    fontSize: 24,
    scale: 0.022
  });
  label.position.set(0, 6.6, 0);
  group.add(label);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(8.5, 6.5, 8.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 3.2;
  hitBox.userData = { zone, unlocked: false };
  group.add(hitBox);

  return { group, hitBox, floatObj: lockGroup };
}

function buildUnlockedZone(zone, mode) {
  const group = new THREE.Group();
  group.position.set(...zone.pos);
  const rotating = [];

  const pad = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.4, 10),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.2 })
  );
  pad.position.y = 0.2;
  pad.receiveShadow = true;
  group.add(pad);

  const rim = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.BoxGeometry(10.2, 0.44, 10.2)),
    new THREE.LineBasicMaterial({ color: zone.color })
  );
  rim.position.y = 0.22;
  group.add(rim);

  const mainMat = new THREE.MeshStandardMaterial({
    color: mode === 'military' ? 0x334155 : 0x475569,
    roughness: 0.55,
    metalness: 0.35
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: zone.color,
    emissive: zone.color,
    emissiveIntensity: 0.55,
    roughness: 0.3
  });

  if (zone.type === 'bunker' || zone.type === 'core') {
    const base = new THREE.Mesh(new THREE.BoxGeometry(6.8, 2.4, 6.8), mainMat);
    base.position.y = 1.6;
    base.castShadow = true;
    const roof = new THREE.Mesh(new THREE.BoxGeometry(5.2, 1.2, 5.2), mainMat);
    roof.position.y = 3.4;
    roof.castShadow = true;
    const beacon = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.5, 1.4), accentMat);
    beacon.position.y = 4.25;
    const door = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.8, 0.3), accentMat);
    door.position.set(0, 1.3, 3.45);
    group.add(base, roof, beacon, door);

    if (mode === 'military') {
      const radarBase = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.55, 1.4, 8), mainMat);
      radarBase.position.set(2.2, 3.5, -1.8);
      const radarHead = new THREE.Group();
      radarHead.position.set(2.2, 4.4, -1.8);
      const dish = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.25), accentMat);
      const mast = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.6, 0.2), mainMat);
      mast.position.y = 0.55;
      radarHead.add(dish, mast);
      group.add(radarBase, radarHead);
      rotating.push(radarHead);
    }
  } else if (zone.type === 'hq' || zone.type === 'b1f') {
    const b1 = new THREE.Mesh(new THREE.BoxGeometry(6.4, 3.4, 5.6), mainMat);
    b1.position.y = 2.1;
    b1.castShadow = true;
    const tower = new THREE.Mesh(new THREE.BoxGeometry(2.4, 2.6, 2.4), mainMat);
    tower.position.set(-1.4, 4.8, -0.8);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(6.5, 0.3, 5.7), accentMat);
    strip.position.y = 3.2;
    group.add(b1, tower, strip);
  } else if (zone.type === 'defense' || zone.type === 'b2f') {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(7.6, 2.4, 4.6), mainMat);
    wall.position.y = 1.6;
    wall.castShadow = true;
    const turretL = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 1.6), accentMat);
    turretL.position.set(-2.6, 3.2, 0);
    const turretR = new THREE.Mesh(new THREE.BoxGeometry(1.6, 2.0, 1.6), accentMat);
    turretR.position.set(2.6, 3.2, 0);
    group.add(wall, turretL, turretR);
  } else if (zone.type === 'hangar' || zone.type === 'b3f') {
    const body = new THREE.Mesh(new THREE.BoxGeometry(7.4, 3.2, 6.6), mainMat);
    body.position.y = 2.0;
    body.castShadow = true;
    const arch = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.2, 6.4, 10, 1, false, 0, Math.PI), mainMat);
    arch.rotation.z = Math.PI / 2;
    arch.rotation.y = Math.PI / 2;
    arch.position.y = 3.2;
    const gate = new THREE.Mesh(new THREE.BoxGeometry(4.2, 2.2, 0.3), accentMat);
    gate.position.set(0, 1.5, 3.35);
    group.add(body, arch, gate);
  } else {
    const domeBase = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.4, 2.4, 8), mainMat);
    domeBase.position.y = 1.6;
    domeBase.castShadow = true;
    const topDome = new THREE.Mesh(new THREE.SphereGeometry(3.4, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), accentMat);
    topDome.position.y = 2.7;
    group.add(domeBase, topDome);
  }

  const glow = new THREE.PointLight(zone.color, 2.2, 20);
  glow.position.set(0, 4.8, 0);
  group.add(glow);

  const titleBadge = makeTextSprite(zone.name, {
    bg: 'rgba(15, 23, 42, 0.88)',
    border: zone.hex,
    color: '#ffffff',
    fontSize: 24,
    scale: 0.02
  });
  titleBadge.position.set(0, 7.2, 0);
  group.add(titleBadge);

  const openBadge = makeTextSprite('[OPEN · 클릭해서 입장]', {
    bg: 'rgba(6, 78, 59, 0.92)',
    border: '#34d399',
    color: '#ecfdf5',
    fontSize: 22,
    scale: 0.02
  });
  openBadge.position.set(0, 5.8, 0);
  group.add(openBadge);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(9.5, 7.2, 9.5),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.y = 3.5;
  hitBox.userData = { zone, unlocked: true };
  group.add(hitBox);

  return { group, hitBox, rotating };
}

function buildFacilityObject(keyword, mode, zoneColor) {
  const g = new THREE.Group();
  const kw = String(keyword || '').toLowerCase();
  const metal = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.55 });
  const accent = new THREE.MeshStandardMaterial({ color: zoneColor, emissive: zoneColor, emissiveIntensity: 0.5, roughness: 0.3 });

  const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.35, 3.2), metal);
  base.position.y = 0.18;
  g.add(base);

  let spinner = null;

  if (/레이더|radar|안테나|통신|관제/.test(kw)) {
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.4, 1.8, 8), metal);
    mast.position.y = 1.2;
    const head = new THREE.Group();
    head.position.y = 2.3;
    const dish = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.9, 0.22), accent);
    head.add(dish);
    g.add(mast, head);
    spinner = head;
  } else if (/포탑|터렛|turret|기관|발칸|방어|총|gun|포/.test(kw)) {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.8, 1.0, 1.1, 8), metal);
    ped.position.y = 0.9;
    const head = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.8, 1.3), accent);
    head.position.y = 1.75;
    const b1 = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.6, 8), metal);
    b1.rotation.x = Math.PI / 2;
    b1.position.set(-0.3, 1.75, 1.0);
    const b2 = b1.clone();
    b2.position.x = 0.3;
    g.add(ped, head, b1, b2);
  } else if (/미사일|사일로|로켓|missile|rocket/.test(kw)) {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 2.2, 10), metal);
    body.position.y = 1.45;
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.46, 0.9, 10), accent);
    nose.position.y = 3.0;
    g.add(body, nose);
  } else if (/원자로|발전|전력|에너지|코어|reactor|power/.test(kw)) {
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.85, 0), accent);
    core.position.y = 1.7;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.12, 8, 18), metal);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 1.7;
    g.add(core, ring);
    spinner = core;
  } else if (/의료|병원|연구|랩|바이오|med|lab/.test(kw)) {
    const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 2.2, 12), new THREE.MeshStandardMaterial({
      color: 0x38bdf8, transparent: true, opacity: 0.45, emissive: 0x0ea5e9, emissiveIntensity: 0.3
    }));
    pod.position.y = 1.45;
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 0.25, 12), metal);
    cap.position.y = 2.6;
    g.add(pod, cap);
  } else if (/창고|보급|탄약|식량|storage|supply/.test(kw)) {
    const c1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.1), metal);
    c1.position.set(-0.6, 0.85, 0.2);
    const c2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 1.0, 1.1), accent);
    c2.position.set(0.6, 0.85, -0.2);
    const c3 = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.9, 1.0), metal);
    c3.position.set(0, 1.8, 0);
    g.add(c1, c2, c3);
  } else {
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.1, 1.1), metal);
    rack.position.y = 1.4;
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.7, 0.12), accent);
    screen.position.set(0, 1.7, 0.56);
    g.add(rack, screen);
  }

  return { group: g, spinner };
}
function initWorld3D() {
  const container = document.getElementById('world3dContainer');
  if (!container) return;

  const btnReset = document.getElementById('btnResetCam3D');
  const btnAutoRotate = document.getElementById('btnAutoRotate3D');
  const btnExitInterior = document.getElementById('btnExitInterior3D');

  let renderer; try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false }); } catch (e1) { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false }); }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.domElement.style.touchAction = 'none';
  renderer.domElement.style.display = 'block';
  renderer.domElement.style.width = '100%';
  renderer.domElement.style.height = '100%';

  container.querySelectorAll('canvas').forEach((el) => el.remove());
  container.appendChild(renderer.domElement);

  const w0 = container.clientWidth || 640;
  const h0 = container.clientHeight || 420;
  renderer.setSize(w0, h0, false);

  const camera = new THREE.PerspectiveCamera(50, w0 / h0, 0.1, 300);
  const EXT_CAM_POS = new THREE.Vector3(0, 32, 46);
  const EXT_TARGET = new THREE.Vector3(0, 1.5, 0);
  const INT_CAM_POS = new THREE.Vector3(0, 14, 22);
  const INT_TARGET = new THREE.Vector3(0, 1.5, 0);

  camera.position.copy(EXT_CAM_POS);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = true;
  controls.dampingFactor = 0.06;
  controls.touches = {
    ONE: THREE.TOUCH.ROTATE,
    TWO: THREE.TOUCH.DOLLY_PAN
  };
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.minDistance = 6;
  controls.maxDistance = 120;
  controls.target.copy(EXT_TARGET);
  controls.update();

  const ro = new ResizeObserver(() => {
    const w = container.clientWidth || 640;
    const h = container.clientHeight || 420;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
  });
  ro.observe(container);

  let scene = new THREE.Scene();
  let viewMode = 'exterior'; // 'exterior' | 'interior'
  let activeZone = null;
  let clickableMeshes = [];
  let rotatingObjects = [];
  let floatingObjects = [];
  let walkingActors = [];
  let zoomAnim = null;

  function resetCamera() {
    zoomAnim = null;
    if (viewMode === 'interior') {
      camera.position.copy(INT_CAM_POS);
      controls.target.copy(INT_TARGET);
    } else {
      camera.position.copy(EXT_CAM_POS);
      controls.target.copy(EXT_TARGET);
    }
    controls.update();
  }

  function updateExitButton() {
    if (!btnExitInterior) return;
    if (viewMode === 'interior') {
      const { mode } = getState();
      btnExitInterior.textContent = mode === 'military' ? '[← 전체 요새로 나가기]' : '[← 전체 벙커로 나가기]';
      btnExitInterior.style.display = 'inline-flex';
    } else {
      btnExitInterior.style.display = 'none';
    }
  }

  function clearSceneContent() {
    clickableMeshes = [];
    rotatingObjects = [];
    floatingObjects = [];
    walkingActors = [];
    while (scene.children.length > 0) {
      scene.remove(scene.children[0]);
    }
  }

  function spawnWalkers(mode, roster, bounds) {
    const approved = roster.filter(isApprovedMember);
    const list = approved.length > 0 ? approved.slice(0, 12) : [
      { handle: mode === 'military' ? 'commander_01' : 'chief_eng' },
      { handle: mode === 'military' ? 'vanguard_02' : 'builder_02' },
      { handle: mode === 'military' ? 'recon_03' : 'tech_03' }
    ];
    const accentHex = mode === 'military' ? '#a3e635' : '#38bdf8';

    list.forEach((member, idx) => {
      const handle = normalizeHandle(member, idx);
      const char = createPixelCharacter(mode, handle, accentHex);
      const startX = (Math.random() - 0.5) * bounds.x * 1.4;
      const startZ = (Math.random() - 0.5) * bounds.z * 1.4;
      char.position.set(startX, 0, startZ);
      scene.add(char);

      walkingActors.push({
        mesh: char,
        targetX: (Math.random() - 0.5) * bounds.x * 1.6,
        targetZ: (Math.random() - 0.5) * bounds.z * 1.6,
        speed: 1.8 + Math.random() * 1.4,
        phase: Math.random() * Math.PI * 2,
        bounds
      });
    });
  }

  function buildExteriorScene() {
    clearSceneContent();
    const { mode, members, roster } = getState();
    const bgHex = mode === 'military' ? 0x070b12 : 0x0a101d;
    const gridMain = mode === 'military' ? 0x22c55e : 0x38bdf8;

    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.0085);

    const hemi = new THREE.HemisphereLight(mode === 'military' ? 0x94a3b8 : 0xbae6fd, 0x0f172a, 0.85);
    scene.add(hemi);

    const dir = new THREE.DirectionalLight(0xffffff, 1.15);
    dir.position.set(28, 45, 25);
    dir.castShadow = true;
    dir.shadow.mapSize.set(1024, 1024);
    scene.add(dir);

    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(140, 140),
      new THREE.MeshStandardMaterial({ color: mode === 'military' ? 0x0b1215 : 0x0f172a, roughness: 0.95 })
    );
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    scene.add(ground);

    const grid = new THREE.GridHelper(110, 44, gridMain, 0x1e293b);
    grid.position.y = 0.03;
    scene.add(grid);

    const zones = ZONES_BY_MODE[mode];
    const lineMat = new THREE.LineBasicMaterial({ color: gridMain, transparent: true, opacity: 0.35 });
    for (let i = 1; i < zones.length; i++) {
      const pts = [new THREE.Vector3(0, 0.08, 0), new THREE.Vector3(zones[i].pos[0], 0.08, zones[i].pos[2])];
      scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), lineMat));
    }

    zones.forEach((zone) => {
      const unlocked = members >= zone.req;
      if (unlocked) {
        const built = buildUnlockedZone(zone, mode);
        scene.add(built.group);
        clickableMeshes.push(built.hitBox);
        rotatingObjects.push(...built.rotating);
      } else {
        const built = buildLockedZone(zone);
        scene.add(built.group);
        clickableMeshes.push(built.hitBox);
        floatingObjects.push(built.floatObj);
      }
    });

    spawnWalkers(mode, roster, { x: 18, z: 14 });
    updateExitButton();
  }

  function buildInteriorScene(zone) {
    clearSceneContent();
    const { mode, roster } = getState();
    const bgHex = 0x090d16;
    scene.background = new THREE.Color(bgHex);
    scene.fog = new THREE.FogExp2(bgHex, 0.015);

    const amb = new THREE.AmbientLight(0xcbd5e1, 0.7);
    scene.add(amb);

    const floor = new THREE.Mesh(
      new THREE.PlaneGeometry(42, 30),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 })
    );
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    scene.add(floor);

    const grid = new THREE.GridHelper(40, 20, zone.color, 0x334155);
    grid.position.y = 0.02;
    scene.add(grid);

    const wallMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(42, 10, 0.8), wallMat);
    backWall.position.set(0, 5, -15);
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 10, 30), wallMat);
    leftWall.position.set(-21, 5, 0);
    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.8, 10, 30), wallMat);
    rightWall.position.set(21, 5, 0);
    scene.add(backWall, leftWall, rightWall);

    const pillarMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.75 });
    const pillarCoords = [
      [-16, -11], [0, -11], [16, -11],
      [-16, 11], [0, 11], [16, 11]
    ];
    pillarCoords.forEach(([px, pz]) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(1.4, 9.6, 1.4), pillarMat);
      pillar.position.set(px, 4.8, pz);
      pillar.castShadow = true;
      scene.add(pillar);
    });

    const lightCoords = [[-9, -3], [9, -3], [-9, 5], [9, 5]];
    lightCoords.forEach(([lx, lz]) => {
      const panel = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.25, 1.2),
        new THREE.MeshBasicMaterial({ color: 0xe0f2fe })
      );
      panel.position.set(lx, 9.2, lz);
      scene.add(panel);
      const pt = new THREE.PointLight(zone.color, 1.6, 22);
      pt.position.set(lx, 8.2, lz);
      scene.add(pt);
    });

    const titleBanner = makeTextSprite(`[${zone.name} · 지하 내부 구역]`, {
      bg: 'rgba(15, 23, 42, 0.92)',
      border: zone.hex,
      color: '#f8fafc',
      fontSize: 26,
      scale: 0.022
    });
    titleBanner.position.set(0, 7.6, -14.2);
    scene.add(titleBanner);

    const approved = roster.filter(isApprovedMember);
    const slotPositions = [
      [-12, -7], [-4, -7], [4, -7], [12, -7],
      [-12, 7], [-4, 7], [4, 7], [12, 7]
    ];

    slotPositions.forEach(([sx, sz], i) => {
      const member = approved[i];
      if (member) {
        const handle = normalizeHandle(member, i);
        const facilityName = getFacilityName(member, mode);
        const built = buildFacilityObject(facilityName, mode, zone.color);
        built.group.position.set(sx, 0, sz);
        scene.add(built.group);
        if (built.spinner) rotatingObjects.push(built.spinner);

        const sign = makeTextSprite(`@${handle} · ${facilityName}`, {
          bg: 'rgba(15, 23, 42, 0.9)',
          border: zone.hex,
          color: '#f8fafc',
          fontSize: 21,
          scale: 0.017
        });
        sign.position.set(sx, 4.2, sz);
        scene.add(sign);
      } else {
        const emptyGeo = new THREE.BoxGeometry(3.2, 2.2, 3.2);
        const wire = new THREE.LineSegments(
          new THREE.EdgesGeometry(emptyGeo),
          new THREE.LineBasicMaterial({ color: zone.color, transparent: true, opacity: 0.55 })
        );
        wire.position.set(sx, 1.1, sz);
        const ghost = new THREE.Mesh(
          emptyGeo,
          new THREE.MeshBasicMaterial({ color: zone.color, transparent: true, opacity: 0.08, depthWrite: false })
        );
        ghost.position.set(sx, 1.1, sz);
        scene.add(wire, ghost);

        const emptyText = mode === 'military'
          ? '[빈 무기 거치대 · 댓글 모집중]'
          : '[빈 시설 슬롯 · 댓글 모집중]';
        const sign = makeTextSprite(emptyText, {
          bg: 'rgba(15, 23, 42, 0.85)',
          border: '#64748b',
          color: '#94a3b8',
          fontSize: 20,
          scale: 0.016
        });
        sign.position.set(sx, 3.2, sz);
        scene.add(sign);
      }
    });

    spawnWalkers(mode, roster, { x: 13, z: 4 });
    updateExitButton();
  }

  function enterInterior(zone) {
    activeZone = zone;
    viewMode = 'interior';
    buildInteriorScene(zone);
    resetCamera();
  }

  function exitInterior() {
    activeZone = null;
    viewMode = 'exterior';
    buildExteriorScene();
    resetCamera();
  }

  if (btnReset) btnReset.addEventListener('click', resetCamera);
  if (btnAutoRotate) {
    btnAutoRotate.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      controls.autoRotateSpeed = 1.6;
      btnAutoRotate.classList.toggle('active', controls.autoRotate);
      btnAutoRotate.textContent = controls.autoRotate ? '자동 회전 OFF' : '자동 회전 ON';
    });
  }
  if (btnExitInterior) {
    btnExitInterior.addEventListener('click', exitInterior);
  }

  const raycaster = new THREE.Raycaster();
  const pointerDownPos = { x: 0, y: 0 };

  renderer.domElement.addEventListener('pointerdown', (e) => {
    pointerDownPos.x = e.clientX;
    pointerDownPos.y = e.clientY;
  });

  renderer.domElement.addEventListener('pointerup', (e) => {
    if (viewMode !== 'exterior' || zoomAnim) return;
    const dist = Math.hypot(e.clientX - pointerDownPos.x, e.clientY - pointerDownPos.y);
    if (dist >= 8) return;

    const rect = renderer.domElement.getBoundingClientRect();
    const ndc = new THREE.Vector2(
      ((e.clientX - rect.left) / rect.width) * 2 - 1,
      -((e.clientY - rect.top) / rect.height) * 2 + 1
    );
    raycaster.setFromCamera(ndc, camera);
    const hits = raycaster.intersectObjects(clickableMeshes, false);
    if (hits.length === 0) return;

    const { zone, unlocked } = hits[0].object.userData;
    const { members } = getState();

    if (!unlocked) {
      const msg = '🔒 팔로워 ' + zone.req.toLocaleString() + '명 달성 시 해금됩니다 (현재 ' + members.toLocaleString() + ' / ' + zone.req.toLocaleString() + '명)';
      if (typeof window.showGridToast === 'function') {
        window.showGridToast(msg);
      }
      return;
    }

    zoomAnim = {
      zone,
      progress: 0,
      startPos: camera.position.clone(),
      startTarget: controls.target.clone(),
      endPos: new THREE.Vector3(zone.pos[0], 3.4, zone.pos[2] + 8.5),
      endTarget: new THREE.Vector3(zone.pos[0], 1.6, zone.pos[2])
    };
  });

  window.syncWorld3D = function () {
    if (viewMode === 'interior' && activeZone) {
      const { mode, members } = getState();
      const zones = ZONES_BY_MODE[mode];
      const matched = zones.find((z) => z.name === activeZone.name) || zones[0];
      if (members < matched.req) {
        exitInterior();
      } else {
        activeZone = matched;
        buildInteriorScene(matched);
      }
    } else {
      buildExteriorScene();
    }
  };

  buildExteriorScene();

  const clock = new THREE.Clock();
  function animate() {
    requestAnimationFrame(animate);
    const dt = Math.min(clock.getDelta(), 0.05);
    const elapsed = clock.elapsedTime;

    if (zoomAnim) {
      zoomAnim.progress += dt * 1.9;
      const t = Math.min(zoomAnim.progress, 1);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      camera.position.lerpVectors(zoomAnim.startPos, zoomAnim.endPos, ease);
      controls.target.lerpVectors(zoomAnim.startTarget, zoomAnim.endTarget, ease);
      if (t >= 1) {
        const targetZone = zoomAnim.zone;
        zoomAnim = null;
        enterInterior(targetZone);
      }
    } else {
      controls.update();
    }

    for (let i = 0; i < rotatingObjects.length; i++) {
    rotatingObjects[i].rotation.y += dt * 1.4;
    }

    for (let i = 0; i < floatingObjects.length; i++) {
      floatingObjects[i].position.y = 3.0 + Math.sin(elapsed * 2.2 + i) * 0.25;
      floatingObjects[i].rotation.y += dt * 0.6;
    }

    for (let i = 0; i < walkingActors.length; i++) {
      const a = walkingActors[i];
      const dx = a.targetX - a.mesh.position.x;
      const dz = a.targetZ - a.mesh.position.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.4) {
        a.targetX = (Math.random() - 0.5) * a.bounds.x * 1.6;
        a.targetZ = (Math.random() - 0.5) * a.bounds.z * 1.6;
      } else {
        a.mesh.position.x += (dx / d) * a.speed * dt;
        a.mesh.position.z += (dz / d) * a.speed * dt;
        a.mesh.rotation.y = Math.atan2(dx, dz);
      }
      const swing = Math.sin(elapsed * 7 + a.phase) * 0.45;
      a.mesh.userData.leftLeg.rotation.x = swing;
      a.mesh.userData.rightLeg.rotation.x = -swing;
    }

    renderer.render(scene, camera);
  }
  animate();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initWorld3D);
} else {
  try { initWorld3D(); } catch (err) { const c = document.getElementById('world3dContainer'); if (c) { const d = document.createElement('div'); d.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;color:#fca5a5;font-size:13px;text-align:center;background:rgba(2,6,23,0.92);z-index:20;'; d.textContent = '3D WebGL 초기화 오류: ' + (err && err.message ? err.message : String(err)); c.appendChild(d); } console.error('[world3d]', err); }
}
