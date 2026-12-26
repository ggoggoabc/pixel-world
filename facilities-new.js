// Modular facility builders added in latest Pixel World updates.
// Imported by world3d.js and spread at the top of FACILITY_REGISTRY.

export function createNewFacilityEntries(THREE, helpers = {}) {
  const { makeSprite, gymAnimators = [] } = helpers;

  function buildWaterSewagePlant(slotGroup) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72, metalness: 0.25 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.82, metalness: 0.12 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.72 });
    const cleanPipeMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3, metalness: 0.55 });
    const sewagePipeMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.55, metalness: 0.45 });
    const cleanWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0284c7,
      emissiveIntensity: 0.75,
      transparent: true,
      opacity: 0.86,
      roughness: 0.14,
      metalness: 0.1,
    });
    const sewageWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0f766e,
      emissive: 0x0d9488,
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.88,
      roughness: 0.28,
    });
    const ledGreenMat = new THREE.MeshStandardMaterial({
      color: 0x34d399,
      emissive: 0x10b981,
      emissiveIntensity: 1.15,
    });
    const tankGlassMat = new THREE.MeshStandardMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.36,
      roughness: 0.08,
      metalness: 0.15,
    });

    // Base platform & cyan rim
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 2.5), baseMat);
    base.position.set(0, 0.09, 0);
    base.receiveShadow = true;
    slotGroup.add(base);

    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(3.24, 0.05, 2.54),
      new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 })
    );
    trim.position.set(0, 0.19, 0);
    slotGroup.add(trim);

    // 1) Upper-water filtration tanks (left rear, glowing blue water)
    [-1.08, -0.52].forEach((tx, idx) => {
      const tankShell = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 1.32, 16), tankGlassMat);
      tankShell.position.set(tx, 0.88, -0.58);
      tankShell.castShadow = true;
      slotGroup.add(tankShell);

      const waterCol = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 1.05, 16), cleanWaterMat);
      waterCol.position.set(tx, 0.78, -0.58);
      slotGroup.add(waterCol);

      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.09, 16), steelMat);
      cap.position.set(tx, 1.56, -0.58);
      slotGroup.add(cap);

      const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.28, 0.14, 16), concreteMat);
      foot.position.set(tx, 0.28, -0.58);
      slotGroup.add(foot);

      const surfaceDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.03, 14), cleanWaterMat);
      surfaceDisc.position.set(tx, 1.32, -0.58);
      slotGroup.add(surfaceDisc);
      gymAnimators.push({
        type: 'waterWave',
        mesh: surfaceDisc,
        baseY: 1.32,
        phase: idx * 1.4,
      });
    });

    // Subtle blue filtration glow
    const waterGlow = new THREE.PointLight(0x38bdf8, 0.95, 5.2);
    waterGlow.position.set(-0.8, 1.35, -0.45);
    slotGroup.add(waterGlow);

    // 2) Sedimentation basin (left front)
    const basinOuter = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.38, 0.92), concreteMat);
    basinOuter.position.set(-0.74, 0.38, 0.42);
    basinOuter.castShadow = true;
    slotGroup.add(basinOuter);

    const basinWater = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.08, 0.76), cleanWaterMat);
    basinWater.position.set(-0.74, 0.56, 0.42);
    slotGroup.add(basinWater);
    gymAnimators.push({
      type: 'waterWave',
      mesh: basinWater,
      baseY: 0.56,
      phase: 0.7,
    });

    // Baffle dividers inside sedimentation basin
    [-0.96, -0.74, -0.52].forEach((bx) => {
      const baffle = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.16, 0.72), steelMat);
      baffle.position.set(bx, 0.52, 0.42);
      slotGroup.add(baffle);
    });

    // 3) Sewage treatment clarifier (right side circular basin)
    const clarifierWall = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.65, 0.52, 20), concreteMat);
    clarifierWall.position.set(0.78, 0.46, 0.25);
    clarifierWall.castShadow = true;
    slotGroup.add(clarifierWall);

    const clarifierWater = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 20), sewageWaterMat);
    clarifierWater.position.set(0.78, 0.70, 0.25);
    slotGroup.add(clarifierWater);

    // Center hub + scraper bridge across clarifier
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.26, 12), steelMat);
    hub.position.set(0.78, 0.80, 0.25);
    slotGroup.add(hub);

    const bridge = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.06, 0.12), steelMat);
    bridge.position.set(0.78, 0.84, 0.25);
    slotGroup.add(bridge);

    // 4) Connecting pipes (clean sky-blue + sewage slate)
    const hPipeClean = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.92, 10), cleanPipeMat);
    hPipeClean.rotation.z = Math.PI / 2;
    hPipeClean.position.set(-0.28, 0.66, -0.58);
    slotGroup.add(hPipeClean);

    const vPipeClean = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 10), cleanPipeMat);
    vPipeClean.position.set(-0.74, 0.62, -0.18);
    vPipeClean.rotation.x = Math.PI / 2;
    slotGroup.add(vPipeClean);

    const sewagePipe1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.98, 10), sewagePipeMat);
    sewagePipe1.rotation.z = Math.PI / 2;
    sewagePipe1.position.set(0.08, 0.42, 0.34);
    slotGroup.add(sewagePipe1);

    const sewagePipe2 = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.72, 10), sewagePipeMat);
    sewagePipe2.position.set(0.78, 0.66, -0.34);
    sewagePipe2.rotation.x = Math.PI / 2;
    slotGroup.add(sewagePipe2);

    // Flange collars
    [-0.12, 0.22].forEach((fx) => {
      const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.05, 10), steelMat);
      flange.rotation.z = Math.PI / 2;
      flange.position.set(fx, 0.42, 0.34);
      slotGroup.add(flange);
    });

    // 5) Pump station (rear center-right)
    const pumpBody = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.56, 0.48), steelMat);
    pumpBody.position.set(0.76, 0.48, -0.72);
    pumpBody.castShadow = true;
    slotGroup.add(pumpBody);

    const pumpMotor = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.40, 12), cleanPipeMat);
    pumpMotor.rotation.z = Math.PI / 2;
    pumpMotor.position.set(0.76, 0.84, -0.72);
    slotGroup.add(pumpMotor);

    [-0.16, 0, 0.16].forEach((lx) => {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.04), ledGreenMat);
      led.position.set(0.76 + lx, 0.58, -0.47);
      slotGroup.add(led);
    });

    // 6) Water-quality digital monitor panel (rear center)
    const stand = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.72, 0.12), steelMat);
    stand.position.set(0.08, 0.56, -0.76);
    slotGroup.add(stand);

    const monCanvas = document.createElement('canvas');
    monCanvas.width = 256;
    monCanvas.height = 128;
    const mctx = monCanvas.getContext('2d');
    mctx.fillStyle = '#020617';
    mctx.fillRect(0, 0, 256, 128);
    mctx.strokeStyle = '#38bdf8';
    mctx.lineWidth = 4;
    mctx.strokeRect(4, 4, 248, 120);
    mctx.fillStyle = '#38bdf8';
    mctx.font = 'bold 20px monospace';
    mctx.fillText('WATER QUALITY', 18, 30);
    mctx.fillStyle = '#34d399';
    mctx.font = 'bold 24px monospace';
    mctx.fillText('pH 7.2 · SAFE', 18, 66);
    mctx.fillStyle = '#7dd3fc';
    mctx.font = 'bold 18px monospace';
    mctx.fillText('TURB 0.1 · 99.8%', 18, 98);
    const monTex = new THREE.CanvasTexture(monCanvas);
    const monScreen = new THREE.Mesh(
      new THREE.BoxGeometry(0.72, 0.36, 0.05),
      new THREE.MeshStandardMaterial({
        map: monTex,
        emissive: 0x0ea5e9,
        emissiveMap: monTex,
        emissiveIntensity: 0.75,
        roughness: 0.25,
      })
    );
    monScreen.position.set(0.08, 1.02, -0.72);
    monScreen.rotation.x = -0.14;
    slotGroup.add(monScreen);

    // 7) Overhead facility sign
    if (typeof makeSprite === 'function') {
      const sign = makeSprite('💧 WATER & SEWAGE · 상하수도 복합 처리시설', '#7dd3fc', 'rgba(15,23,42,0.95)', 2.95);
      sign.position.set(0, 2.52, -1.05);
      slotGroup.add(sign);
    }
  }

  return [
    {
      name: '상하수도 복합 처리시설',
      match: /상하수도|하수처리|수처리|복합\s*처리|water\s*&?\s*sewage|sewage/i,
      build: buildWaterSewagePlant,
    },
  ];
}
