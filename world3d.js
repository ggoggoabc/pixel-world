const ZONES_BY_MODE = {
  military: [
    { id: 'm1', name: '지하 창립 벙커', req: 0, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 0, 0], type: 'bunker' },
    { id: 'm2', name: '지휘소 HQ', req: 100, color: 0xfbbf24, hex: '#fbbf24', pos: [-20, 0, -14], type: 'hq' },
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

const isApproved = (it) => !it?.status || it.status === 'approved';
const getHandle = (it, i) => String(it?.handle || it?.id || it?.user || it?.username || it?.name || `unit_${i + 1}`).replace(/^@+/, '');
const getSlotLabel = (it, mode) => it?.facility || it?.weapon || it?.item || it?.keyword || it?.request || it?.label || it?.slotName || (mode === 'civil' ? '방호 시설' : '전술 무기');

async function bootWorld3D() {
  const container = document.getElementById('world3dContainer');
  if (!container) return;

  try {
    let THREE, OrbitControls;
    try {
      THREE = await import('https://esm.sh/three@0.165.0');
      ({ OrbitControls } = await import('https://esm.sh/three@0.165.0/examples/jsm/controls/OrbitControls.js'));
    } catch {
      THREE = await import('https://cdn.jsdelivr.net/npm/three@0.165.0/+esm');
      ({ OrbitControls } = await import('https://cdn.jsdelivr.net/npm/three@0.165.0/examples/jsm/controls/OrbitControls.js/+esm'));
    }

    container.querySelectorAll('canvas').forEach((c) => c.remove());
    const w0 = container.clientWidth || 800;
    const h0 = container.clientHeight || 500;

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(w0, h0);
    renderer.domElement.style.cssText = 'display:block;width:100%;height:100%;touch-action:none;';
    container.insertBefore(renderer.domElement, container.firstChild);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.0085);

    const camera = new THREE.PerspectiveCamera(48, w0 / h0, 0.1, 300);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.maxPolarAngle = Math.PI * 0.48;
    controls.minDistance = 8;
    controls.maxDistance = 95;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.7;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    scene.add(new THREE.AmbientLight(0xcbd5e1, 0.9));
    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(24, 40, 22);
    scene.add(dirLight);
    scene.add(new THREE.HemisphereLight(0x38bdf8, 0x0f172a, 0.5));

    new ResizeObserver(() => {
      const w = container.clientWidth || 800, h = container.clientHeight || 500;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    }).observe(container);

    let currentZone = null;
    let camAnim = null;
    const worldGroup = new THREE.Group();
    scene.add(worldGroup);

    let clickTargets = [];
    let walkers = [];
    let spinners = [];

    const resetCam = () => {
      camAnim = null;
      if (currentZone) {
        camera.position.set(0, 14, 22);
        controls.target.set(0, 2, 0);
      } else {
        camera.position.set(0, 34, 48);
        controls.target.set(0, 2, 0);
      }
      controls.update();
    };
    resetCam();

    const btnReset = document.getElementById('btnResetCam3D');
    if (btnReset) btnReset.onclick = resetCam;

    const btnAuto = document.getElementById('btnAutoRotate3D');
    if (btnAuto) {
      btnAuto.textContent = controls.autoRotate ? '자동 회전 ON' : '자동 회전 OFF';
      btnAuto.onclick = () => {
        controls.autoRotate = !controls.autoRotate;
        btnAuto.textContent = controls.autoRotate ? '자동 회전 ON' : '자동 회전 OFF';
      };
    }

    const btnExit = document.getElementById('btnExitInterior3D');
    if (btnExit) {
      btnExit.style.display = 'none';
      btnExit.onclick = () => {
        currentZone = null;
        btnExit.style.display = 'none';
        resetCam();
        rebuildScene();
      };
    }
    const makeSprite = (text, bg = 'rgba(15,23,42,0.88)', border = '#38bdf8', scale = 9) => {
      const c = document.createElement('canvas');
      c.width = 512; c.height = 112;
      const ctx = c.getContext('2d');
      ctx.fillStyle = bg;
      ctx.strokeStyle = border;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.roundRect(8, 12, 496, 88, 16);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#f8fafc';
      ctx.font = 'bold 28px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, 256, 56, 468);
      const tex = new THREE.CanvasTexture(c);
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false }));
      sp.scale.set(scale, scale * (112 / 512), 1);
      return sp;
    };

    const makeChar = (handle, colorHex, x, z, range = 5) => {
      const g = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.6), new THREE.MeshStandardMaterial({ color: colorHex }));
      body.position.y = 1.05;
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.7), new THREE.MeshStandardMaterial({ color: 0xfde68a }));
      head.position.y = 2.0;
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.5, 0.4), new THREE.MeshStandardMaterial({ color: 0x1e293b }));
      legL.position.set(-0.22, 0.25, 0);
      const legR = legL.clone();
      legR.position.x = 0.22;
      g.add(body, head, legL, legR);
      const tag = makeSprite('@' + handle, 'rgba(15,23,42,0.85)', '#94a3b8', 4.5);
      tag.position.y = 3.1;
      g.add(tag);
      g.position.set(x, 0, z);
      walkers.push({ group: g, ox: x, oz: z, range, phase: Math.random() * Math.PI * 2, speed: 0.6 + Math.random() * 0.6 });
      return g;
    };

    const buildExterior = (state) => {
      const grid = new THREE.GridHelper(90, 45, 0x1e3a8a, 0x0f172a);
      worldGroup.add(grid);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(90, 90), new THREE.MeshStandardMaterial({ color: 0x090f1d, roughness: 0.95 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.02;
      worldGroup.add(floor);

      const zones = ZONES_BY_MODE[state.mode] || ZONES_BY_MODE.military;
      zones.forEach((z) => {
        const unlocked = state.members >= z.req;
        const zg = new THREE.Group();
        zg.position.set(z.pos[0], 0, z.pos[2]);

        const base = new THREE.Mesh(
          new THREE.BoxGeometry(10, 0.6, 10),
          new THREE.MeshStandardMaterial({ color: unlocked ? 0x1e293b : 0x0f172a, emissive: z.color, emissiveIntensity: unlocked ? 0.22 : 0.08 })
        );
        base.position.y = 0.3;
        zg.add(base);

        if (unlocked) {
          const bld = new THREE.Mesh(
            new THREE.BoxGeometry(6.5, 4.8, 6.5),
            new THREE.MeshStandardMaterial({ color: 0x334155, emissive: z.color, emissiveIntensity: 0.28, roughness: 0.4 })
          );
          bld.position.y = 3.0;
          zg.add(bld);
          const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.6, 7.2), new THREE.MeshStandardMaterial({ color: z.color, emissive: z.color, emissiveIntensity: 0.5 }));
          roof.position.y = 5.7;
          zg.add(roof);
          const glow = new THREE.PointLight(z.color, 2.5, 18);
          glow.position.y = 7;
          zg.add(glow);

          if (z.id === 'm1' || z.id === 'c1') {
            const dish = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.4, 0.8), new THREE.MeshStandardMaterial({ color: 0xfbbf24, emissive: 0xf59e0b, emissiveIntensity: 0.6 }));
            dish.position.set(0, 7.2, 0);
            zg.add(dish);
            spinners.push(dish);
          }
          const badge = makeSprite(`${z.name} · OPEN · 클릭해서 입장`, 'rgba(6,78,59,0.9)', z.hex, 10.5);
          badge.position.y = 9.2;
          zg.add(badge);
        } else {
          const wire = new THREE.Mesh(
            new THREE.BoxGeometry(6.5, 4.8, 6.5),
            new THREE.MeshBasicMaterial({ color: z.color, wireframe: true, transparent: true, opacity: 0.45 })
          );
          wire.position.y = 3.0;
          zg.add(wire);
          const lockBody = new THREE.Mesh(new THREE.BoxGeometry(2.0, 1.8, 1.2), new THREE.MeshStandardMaterial({ color: z.color, emissive: z.color, emissiveIntensity: 0.4 }));
          lockBody.position.y = 3.2;
          const lockRing = new THREE.Mesh(new THREE.TorusGeometry(0.7, 0.18, 8, 16, Math.PI), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
          lockRing.position.y = 4.2;
          zg.add(lockBody, lockRing);
          const badge = makeSprite(`🔒 ${z.name} · ${z.req.toLocaleString()}명 해금`, 'rgba(15,23,42,0.9)', z.hex, 10.5);
          badge.position.y = 8.4;
          zg.add(badge);
        }

        const hit = new THREE.Mesh(new THREE.BoxGeometry(11, 9, 11), new THREE.MeshBasicMaterial({ visible: false }));
        hit.position.y = 4.5;
        hit.userData = { zone: z, unlocked };
        zg.add(hit);
        clickTargets.push(hit);
        worldGroup.add(zg);
      });

      const approved = state.roster.filter(isApproved).slice(0, 8);
      const count = Math.max(approved.length, 3);
      for (let i = 0; i < count; i++) {
        const it = approved[i];
        const handle = it ? getHandle(it, i) : (state.mode === 'civil' ? `eng_${i + 1}` : `unit_${i + 1}`);
        const angle = (i / count) * Math.PI * 2;
        worldGroup.add(makeChar(handle, state.mode === 'civil' ? 0x38bdf8 : 0x22c55e, Math.cos(angle) * 11, Math.sin(angle) * 11, 3.5));
      }
    };

    const buildInterior = (zone, state) => {
      const grid = new THREE.GridHelper(34, 17, zone.color, 0x1e293b);
      worldGroup.add(grid);
      const floor = new THREE.Mesh(new THREE.PlaneGeometry(34, 34), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 }));
      floor.rotation.x = -Math.PI / 2;
      floor.position.y = -0.02;
      worldGroup.add(floor);

      [[-13, -13], [13, -13], [-13, 13], [13, 13]].forEach(([px, pz]) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(1.8, 9, 1.8), new THREE.MeshStandardMaterial({ color: 0x334155 }));
        col.position.set(px, 4.5, pz);
        worldGroup.add(col);
      });

      const light = new THREE.PointLight(zone.color, 3.5, 40);
      light.position.set(0, 8.5, 0);
      worldGroup.add(light);

      const approved = state.roster.filter(isApproved);
      for (let i = 0; i < 8; i++) {
        const sx = (i % 4 - 1.5) * 6.5;
        const sz = i < 4 ? -6 : 6;
        const item = approved[i];
        if (item) {
          const obj = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 2.2, 2.6),
            new THREE.MeshStandardMaterial({ color: zone.color, emissive: zone.color, emissiveIntensity: 0.25 })
          );
          obj.position.set(sx, 1.1, sz);
          worldGroup.add(obj);
          const sign = makeSprite(`${getSlotLabel(item, state.mode)} (@${getHandle(item, i)})`, 'rgba(15,23,42,0.92)', zone.hex, 5.5);
          sign.position.set(sx, 3.6, sz);
          worldGroup.add(sign);
          worldGroup.add(makeChar(getHandle(item, i), state.mode === 'civil' ? 0x38bdf8 : 0x22c55e, sx, sz + 2.5, 2));
        } else {
          const empty = new THREE.Mesh(
            new THREE.BoxGeometry(2.6, 1.6, 2.6),
            new THREE.MeshBasicMaterial({ color: 0x475569, wireframe: true })
          );
          empty.position.set(sx, 0.8, sz);
          worldGroup.add(empty);
          const sign = makeSprite(`빈 슬롯 #${i + 1}`, 'rgba(15,23,42,0.75)', '#475569', 4.5);
          sign.position.set(sx, 2.5, sz);
          worldGroup.add(sign);
        }
      }
    };

    const rebuildScene = () => {
      while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
      clickTargets = [];
      walkers = [];
      spinners = [];
      const state = getState();
      if (currentZone) {
        const zones = ZONES_BY_MODE[state.mode] || ZONES_BY_MODE.military;
        currentZone = zones.find((z) => z.id === currentZone.id) || zones[0];
        buildInterior(currentZone, state);
      } else {
        buildExterior(state);
      }
    };

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    let downPt = null;

    renderer.domElement.addEventListener('pointerdown', (e) => {
      downPt = { x: e.clientX, y: e.clientY };
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (!downPt || currentZone) return;
      if (Math.hypot(e.clientX - downPt.x, e.clientY - downPt.y) >= 8) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickTargets, false);
      if (!hits.length) return;
      const { zone, unlocked } = hits[0].object.userData;
      if (!unlocked) {
        if (typeof window.showGridToast === 'function') {
          window.showGridToast(`🔒 팔로워 ${zone.req.toLocaleString()}명 달성 시 해금됩니다 (${zone.name})`);
        }
        return;
      }
      camAnim = {
        targetPos: new THREE.Vector3(zone.pos[0], 7, zone.pos[2] + 9),
        targetLook: new THREE.Vector3(zone.pos[0], 2, zone.pos[2]),
        onDone: () => {
          currentZone = zone;
          if (btnExit) btnExit.style.display = 'inline-flex';
          resetCam();
          rebuildScene();
        }
      };
    });

    const clock = new THREE.Clock();
    const animate = () => {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      spinners.forEach((s) => { s.rotation.y = t * 1.4; });
      walkers.forEach((w) => {
        const a = t * w.speed + w.phase;
        w.group.position.x = w.ox + Math.cos(a) * w.range;
        w.group.position.z = w.oz + Math.sin(a) * w.range;
        w.group.rotation.y = -a;
      });
      if (camAnim) {
        camera.position.lerp(camAnim.targetPos, 0.1);
        controls.target.lerp(camAnim.targetLook, 0.1);
        if (camera.position.distanceTo(camAnim.targetPos) < 0.8) {
          const done = camAnim.onDone;
          camAnim = null;
          done();
        }
      }
      controls.update();
      renderer.render(scene, camera);
    };

    window.syncWorld3D = () => rebuildScene();
    rebuildScene();
    animate();
  } catch (err) {
    const errBox = document.createElement('div');
    errBox.style.cssText = 'position:absolute;inset:0;display:flex;align-items:center;justify-content:center;padding:24px;background:rgba(15,23,42,0.92);color:#f87171;font:600 14px/1.6 monospace;text-align:center;z-index:5;pointer-events:none;';
    errBox.textContent = '3D 엔진 로드 실패: ' + (err && err.message ? err.message : String(err));
    container.appendChild(errBox);
  }
}

window.syncWorld3D = window.syncWorld3D || (() => {});
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootWorld3D, { once: true });
} else {
  bootWorld3D();
}
    
