const ZONES_BY_MODE = {
  military: [
    { id: 'm1', name: '지하 창립 벙커', req: 0, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 0, 0], type: 'bunker', cap: 8, cols: 4, rows: 2, startIdx: 0 },
    { id: 'm0', name: '외곽 야전 전진기지 (긴급 증축)', req: 0, color: 0x38bdf8, hex: '#38bdf8', pos: [0, 0, 20], type: 'field', cap: 999, cols: 5, rows: 2, startIdx: 0, isFieldCamp: true },
    { id: 'm2', name: '지휘소 HQ', req: 100, color: 0xfbbf24, hex: '#fbbf24', pos: [-20, 0, -14], type: 'hq', cap: 12, cols: 4, rows: 3, startIdx: 8 },
    { id: 'm3', name: '1차 방어선', req: 500, color: 0x10b981, hex: '#10b981', pos: [20, 0, -14], type: 'defense', cap: 20, cols: 5, rows: 4, startIdx: 20 },
    { id: 'm4', name: '레이더·격납고', req: 2000, color: 0x06b6d4, hex: '#06b6d4', pos: [-22, 0, 16], type: 'hangar', cap: 25, cols: 5, rows: 5, startIdx: 40 },
    { id: 'm5', name: '전략 사일로', req: 5000, color: 0xef4444, hex: '#ef4444', pos: [22, 0, 16], type: 'silo', cap: 35, cols: 7, rows: 5, startIdx: 65 }
  ],
  civil: [
    { id: 'c1', name: '① 지하 1층 VIP 코어', req: 0, color: 0xfacc15, hex: '#facc15', pos: [0, 6.0, 0], type: 'core', cap: 8, cols: 4, rows: 2, startIdx: 0 },
    { id: 'c0', name: '🚧 지상 임시 작업장 (긴급 증축)', req: 0, color: 0x38bdf8, hex: '#38bdf8', pos: [9.6, 10.0, -0.2], type: 'field', cap: 999, cols: 5, rows: 2, startIdx: 0, isFieldCamp: true },
    { id: 'c2', name: '② B2F 기초 구역', req: 100, color: 0xf59e0b, hex: '#f59e0b', pos: [0, 2.2, 0], type: 'b1f', cap: 12, cols: 4, rows: 3, startIdx: 8 },
    { id: 'c3', name: '③ B3F 확장 구역', req: 500, color: 0x10b981, hex: '#10b981', pos: [0, -1.6, 0], type: 'b2f', cap: 20, cols: 5, rows: 4, startIdx: 20 },
    { id: 'c4', name: '④ B4F 심층 플랜트', req: 2000, color: 0x06b6d4, hex: '#06b6d4', pos: [0, -5.4, 0], type: 'b3f', cap: 25, cols: 5, rows: 5, startIdx: 40 },
    { id: 'c5', name: '⑤ B5F 코어 & 지상 방호 돔', req: 5000, color: 0xf97316, hex: '#f97316', pos: [0, -9.2, 0], type: 'dome', cap: 35, cols: 7, rows: 5, startIdx: 65 }
  ]
};

function getUnlockedBaseCap(mode, members) {
  const zones = (ZONES_BY_MODE[mode] || []).filter(z => !z.isFieldCamp);
  let total = 0;
  for (const z of zones) {
    if (members >= (z.req || 0)) total += (z.cap || 8);
  }
  return Math.max(8, total);
}

function splitRosterByTempCamp(approved, mode, members) {
  const unlockedCap = getUnlockedBaseCap(mode, members || 0);
  const baseItems = [];
  const tempItems = [];
  const autoItems = [];
  for (const r of (approved || [])) {
    if (r && r.isException) continue;
    if (r && r.tempCamp === true) tempItems.push(r);
    else if (r && r.tempCamp === false) baseItems.push(r);
    else autoItems.push(r);
  }
  const remainCap = Math.max(0, unlockedCap - baseItems.length);
  baseItems.push(...autoItems.slice(0, remainCap));
  tempItems.push(...autoItems.slice(remainCap));
  return { baseItems, tempItems };
}

function getZoneItems(zone, state) {
  const approved = (state.roster || []).filter(isApproved);
  const { baseItems, tempItems } = splitRosterByTempCamp(approved, state.mode, state.members || 0);
  if (zone.isFieldCamp) {
    return tempItems;
  }
  const start = zone.startIdx || 0;
  const cap = zone.cap || 8;
  return baseItems.slice(start, start + cap);
}

function clusterRoster(items, mode, registry) {
  const map = new Map();
  const order = [];
  items.forEach((it, idx) => {
    const rawLabel = String(getSlotLabel(it, mode) || '').trim();
    const explicitKey = String(it?.clusterKey || it?.cluster_key || '').trim().toLowerCase();
    let key = explicitKey;
    if (!key && Array.isArray(registry)) {
      const regText = rawLabel + ' ' + String(it?.role || '').trim();
      const regHit = registry.find((f) => f && f.match && f.match.test(regText));
      if (regHit) key = 'reg:' + String(regHit.match);
    }
    if (!key) key = 'lbl:' + rawLabel.toLowerCase().replace(/\s+/g, '');
    if (!map.has(key)) {
      const grp = { key, primary: it, label: rawLabel, members: [it], firstIdx: idx };
      map.set(key, grp);
      order.push(grp);
    } else {
      map.get(key).members.push(it);
    }
  });
  return order;
}

function getState() {
  const raw = typeof window.getPixelWorld3DState === 'function' ? window.getPixelWorld3DState() : null;
  const mode = raw && raw.mode === 'civil' ? 'civil' : 'military';
  const members = raw && typeof raw.members === 'number' ? raw.members : 0;
  const roster = raw && Array.isArray(raw.roster) ? raw.roster : [];
  return { mode, members, roster };
}

const isApproved = (r) => { if (!r) return false; if (r.approved === undefined || r.approved === null || r.approved === '') return true; const v = String(r.approved).trim().toUpperCase(); return !['X', 'FALSE', '0', 'N'].includes(v); };
const getRole = (r) => r?.role || ''; const getZoneFilled = (z, roster) => { const approved = (roster || []).filter(isApproved); const st = getState(); const { baseItems, tempItems } = splitRosterByTempCamp(approved, st.mode, st.members || 0); if (z && z.isFieldCamp) { return tempItems.length; } if (baseItems.some((r) => r && r.zone)) return baseItems.filter((r) => r.zone === z.id).length; const start = z.startIdx || 0; const cap = z.cap || 8; return Math.max(0, Math.min(cap, baseItems.length - start)); }; const getHandle = (it, i) => String(it?.id || it?.handle || it?.user || it?.username || it?.name || `unit_${i + 1}`).replace(/^@+/, '');
const getSlotLabel = (it, mode) => { const raw = String(it?.facility || it?.item || it?.weapon || it?.keyword || it?.request || it?.label || it?.slotName || '').trim(); if (raw && raw.toUpperCase() !== 'X' && raw !== '-') return raw; const roleFallback = String(it?.role || '').trim(); if (roleFallback) return roleFallback; return mode === 'civil' ? '방호구역' : '작전슬롯'; };

async function bootWorld3D() {
  const container = document.getElementById('world3dContainer');
  if (!container) return;

  try {
    let THREE, OrbitControls, createExploreController, createNewFacilityEntries;
    try {
      THREE = await import('https://esm.sh/three@0.160.0');
      ({ OrbitControls } = await import('https://esm.sh/three@0.160.0/examples/jsm/controls/OrbitControls.js'));
    } catch {
      THREE = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/+esm');
      ({ OrbitControls } = await import('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/controls/OrbitControls.js/+esm'));
    }
    try {
      ({ createExploreController } = await import('./explore3d.js?v=20261226_v42'));
    } catch (e) {
      console.warn('explore3d.js load skipped:', e);
    }
    try {
      ({ createNewFacilityEntries } = await import('./facilities-new.js?v=20261226_v40'));
    } catch (e) {
      console.warn('facilities-new.js load skipped:', e);
    }
    let exploreCtrl = null;

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(container.clientWidth || 960, container.clientHeight || 560);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.querySelectorAll('canvas').forEach((c) => c.remove());
    container.insertBefore(renderer.domElement, container.firstChild);
if (getComputedStyle(container).position === 'static') container.style.position = 'relative';
renderer.domElement.style.position = 'relative';
renderer.domElement.style.zIndex = '1';

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b14);
    scene.fog = new THREE.FogExp2(0x070b14, 0.0085);

    const camera = new THREE.PerspectiveCamera(45, (container.clientWidth || 960) / (container.clientHeight || 560), 0.1, 300);
    window.__pwRenderNow = () => renderer.render(scene, camera);

    const isMobileTouch = window.innerWidth <= 640 || ('ontouchstart' in window) || navigator.maxTouchPoints > 0;
    renderer.domElement.style.touchAction = 'none';
    container.style.touchAction = 'none';

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.screenSpacePanning = true;
    controls.minDistance = 4.5;
    controls.maxDistance = 95;
    controls.rotateSpeed = isMobileTouch ? 1.35 : 1.0;
    controls.panSpeed = isMobileTouch ? 1.55 : 1.05;
    controls.zoomSpeed = isMobileTouch ? 1.25 : 1.0;
    controls.touches = { ONE: THREE.TOUCH.ROTATE, TWO: THREE.TOUCH.DOLLY_PAN };

    let touchPanMode = false;
    function toggleWorld3DTouchMode() {
      touchPanMode = !touchPanMode;
      controls.touches.ONE = touchPanMode ? THREE.TOUCH.PAN : THREE.TOUCH.ROTATE;
      controls.mouseButtons.LEFT = touchPanMode ? THREE.MOUSE.PAN : THREE.MOUSE.ROTATE;
      const btn = document.getElementById('btnTouchMode3D');
      if (btn) {
        btn.textContent = touchPanMode ? '✋ 이동' : '🔄 회전';
        btn.style.borderColor = touchPanMode ? '#34d399' : '#475569';
        btn.style.color = touchPanMode ? '#a7f3d0' : '#f8fafc';
      }
      playSfx('blip');
      return touchPanMode;
    }

    const ambientLight = new THREE.AmbientLight(0xdbeafe, 0.85);
    scene.add(ambientLight);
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
    let interiorClickTargets = [];
    let speechBubbles = [];
    let jumpReactions = [];
    let atmosphereMode = 'night';
    let defenseDrill = null;
    const drillGroup = new THREE.Group();
    scene.add(drillGroup);
    let drillTargets = [];
    let drillBeams = [];
    let drillParticles = [];

    let audioCtx = null;
    function playSfx(type) {
      if (window.__pwSfxEnabled === false) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const beep = (freq, startOff, dur, wave = 'square', vol = 0.08, endFreq = null) => {
          const osc = audioCtx.createOscillator();
          const gain = audioCtx.createGain();
          osc.type = wave;
          osc.frequency.setValueAtTime(freq, now + startOff);
          if (endFreq !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + startOff + dur);
          gain.gain.setValueAtTime(vol, now + startOff);
          gain.gain.exponentialRampToValueAtTime(0.001, now + startOff + dur);
          osc.connect(gain);
          gain.connect(audioCtx.destination);
          osc.start(now + startOff);
          osc.stop(now + startOff + dur + 0.01);
        };
        if (type === 'enter') {
          beep(440, 0, 0.07, 'square', 0.07);
          beep(660, 0.06, 0.07, 'square', 0.07);
          beep(880, 0.12, 0.12, 'square', 0.08);
        } else if (type === 'lock') {
          beep(150, 0, 0.09, 'sawtooth', 0.08, 105);
          beep(115, 0.10, 0.11, 'sawtooth', 0.08, 85);
        } else if (type === 'blip') {
          beep(560, 0, 0.05, 'square', 0.06, 780);
          beep(820, 0.05, 0.06, 'triangle', 0.06);
        } else if (type === 'laser') {
          beep(1250, 0, 0.14, 'sawtooth', 0.07, 220);
        } else if (type === 'explosion') {
          beep(140, 0, 0.22, 'sawtooth', 0.10, 38);
          beep(95, 0.04, 0.18, 'square', 0.07, 32);
        } else if (type === 'alert') {
          beep(880, 0, 0.11, 'square', 0.07);
          beep(640, 0.12, 0.14, 'square', 0.07);
        } else if (type === 'jump') {
          beep(320, 0, 0.09, 'triangle', 0.07, 620);
        } else if (type === 'sonar') {
          beep(1320, 0, 0.52, 'sine', 0.09, 1260);
          beep(1320, 0.28, 0.42, 'sine', 0.045, 1260);
        }
      } catch {}
    }

    function getResidentDialogue(info) {
      const txt = `${info.role || ''} ${info.facility || ''} ${info.kind || ''}`;
      let pool;
      if (/상하수도|하수처리|수처리|복합\s*처리|water\s*&?\s*sewage|sewage/i.test(txt)) {
        pool = ['💧 상하수도 복합 처리 가동 중! pH 7.2 · 탁도 0.1 NTU 완벽 수질!', '🌊 오염수 100% 정화 후 지하 벙커 식수탱크로 순환 공급 중입니다!', '🔧 펌프·침전지·여과조 압력 모두 정상! 안심하고 드세요!'];
      } else if (/전차|탱크|제1사단|기갑|tank|armor/i.test(txt)) {
        pool = ['🛡️ 전차 제1사단 기지 경계 이상 무! 흑표 전차 엔진 예열 완료!', '🔥 120mm 주포 조준 완료! 지하 벙커 철통 방어합니다!', '🫡 기갑 사단 출동 대기 중! 언제든 명령만 내리십시오!'];
      } else if (/혼술바|혼술|바텐더|칸막이|solobar|bar/i.test(txt)) {
        pool = ['🥃 조용히 한 잔 하기 좋은 프라이빗 1인석 혼술바입니다!', '🍸 하이볼 한 잔 말아드릴까요? 오늘 하루도 고생 많으셨어요!', '✨ 칸막이 완비! 눈치 보지 말고 편하게 혼술하세요!'];
      } else if (/레슬링|링|그레코|wrestling|ring/i.test(txt)) {
        pool = ['🤼 3, 2, 1 카운트! 지하 벙커 최강 레슬링장 오픈!', '💪 로프 반동 타고 시원하게 한 판 붙어보시죠!', '🏆 벙커 챔피언 벨트의 주인은 바로 여러분입니다!'];
      } else if (/클럽|디제이|나이트|club|dj/i.test(txt)) {
        pool = ['🪩 베이스 볼륨 MAX! 지하 벙커 밤새 흔들어봅시다!', '🎧 오늘 밤 DJ 라인업 미쳤습니다! 댄스플로어로 모여요!', '⚡ 네온 레이저 ON! 스트레스 다 날려버리세요!'];
      } else if (/아쿠아리움|수족관|물고기|상어|aquarium/i.test(txt)) {
        pool = ['🐠 지하 벙커 속 신비로운 심해 아쿠아리움에 오신 걸 환영해요!', '🦈 상어 먹이주기 쇼 곧 시작합니다! 유리창 앞으로 모이세요!', '🌊 푸른 수조 보면서 잠깐 물멍하고 가세요!'];
      } else if (/파충류|도마뱀|게코|뱀|테라리움|reptile/i.test(txt)) {
        pool = ['🦎 크레스티드 게코 밥 줄 시간이에요! 너무 귀엽죠?', '🔥 UVB 열등 32도 완벽 세팅! 파충류 친구들 컨디션 최상!', '🌿 희귀 파충류 분양·구경 모두 환영합니다!'];
      } else if (/남측\s?사령|사령부|사령관|command|general/i.test(txt)) {
        pool = ['🎖️ 남측 사령부 작전 지휘 중! 남부 방어선 100% 철통 경계!', '🗺️ 전술 상황판 실시간 감시 완료! 이상 징후 즉시 보고하라!', '🫡 지하 벙커의 남측 방어는 본 사령관이 책임진다! 충성!'];
      } else if (/야구|타격|배팅|코치|baseball|kia/i.test(txt)) {
        pool = ['⚾ 스트라이크! 150km 강속구 배팅 연습 시작합니다!', '🔥 홈런 한 방 날리고 가세요! KIA 타이거즈 파이팅!', '🧤 투구 머신 가동 완료! 벙커 최강 타선 육성 중!'];
      } else if (/코스어|코스프레|cosplay/i.test(txt)) {
        pool = ['📸 링라이트 ON! 최애 캐릭터 코스프레 포토존 오픈!', '✨ 가발·의상 풀세팅 완료! 인생샷 찍고 가세요!', '🎀 벙커 공식 코스어존! 오늘의 컨셉은 픽셀 히어로!'];
      } else if (/화장실|변기|욕실|bathroom|toilet/i.test(txt)) {
        pool = ['🚽 벙커에서 제일 깨끗한 우리집 화장실! 비데 완비!', '✨ 휴지 넉넉하게 채워뒀습니다! 손 꼭 씻고 나가세요!', '🛁 반신욕 가능한 특급 욕조까지! 힐링하고 가세요!'];
      } else if (/카페|커피|바리스타|cafe|coffee/i.test(txt) && !/만화/i.test(txt)) {
        pool = ['☕ 방금 내린 스페셜티 아메리카노 한 잔 하세요!', '🥐 갓 구운 크루아상과 라떼 아트 준비됐습니다!', '✨ 지하 벙커의 작은 휴식처, 카페에 어서 오세요!'];
      } else if (/청와대|청화대|대통령|blue\s?house|president/i.test(txt)) {
        pool = ['🏛️ 국민 여러분, 지하 벙커의 안전과 번영은 제가 책임지겠습니다!', '✍️ 긴급 벙커 방호 행정명령 결재 완료! 전 구역 이상 무!', '🇰🇷 청와대 브리핑 시작합니다! 오늘도 평화로운 픽셀 월드!'];
      } else if (/당구|포켓볼|3쿠션|큐대|billiard|pool\s?hall/i.test(txt)) {
        pool = ['🎱 3쿠션 당구장 오픈! 짜장면 시켜놓고 한 게임 치시죠!', '🔥 4구·3구·포켓볼 완비! 벙커 최고 수지 도전하세요!', '✨ 큐대 초크칠 완료! 완벽한 찍어치기 보여드릴게요!'];
      } else if (/국악|가야금|장구|사물놀이|gugak/i.test(txt)) {
        pool = ['🥁 덩기덕 쿵더러러! 지하 벙커에 울려 퍼지는 신명나는 국악!', '🎶 가야금 12줄 조율 완료! 한 곡 들으러 오세요!', '✨ 전통의 멋으로 벙커 사기 200% 충전 중!'];
      } else if (/만화카페|만화방|만화|코믹|manga|comic/i.test(txt)) {
        pool = ['📖 신간 만화책 500권 입고 완료! 다락방 굴방 자리 있어요!', '🍜 만화카페 국룰! 짜파게티 + 아이스 아메리카노 주문받아요!', '🛋️ 벙커 최고 힐링 스팟! 시간 가는 줄 모르고 정주행하세요!'];
      } else if (/제진|TMD|구조진동|내진|댐퍼|damper/i.test(txt)) {
        pool = ['⚙️ 660톤 질량형 제진 장치(TMD) 정상 가동! 지진·충격파 95% 감쇄!', '📉 고유진동수 동조 완료! 벙커 구조 진동 0.01G 이하 유지 중!', '🏗️ 유압 댐퍼 압력 정상! 대지진이 와도 벙커는 끄떡없습니다!'];
      } else if (/롤러|스케이트|roller/i.test(txt)) {
        pool = ['🛼 네온 불빛 아래 신나게 롤러 한 바퀴!', '🪩 DJ 음악 볼륨 업! 벙커 최고 핫플레이스!', '✨ 롤러스케이트 대여 무료! 놀러 오세요!'];
      } else if (/도서관|사서|책|library/i.test(txt)) {
        pool = ['📚 쉿! 벙커의 모든 지식이 이곳에 모여 있습니다.', '📖 오늘의 추천 도서: 지하 벙커 생존 백과사전!', '✨ 조용히 독서하기 딱 좋은 공간이에요.'];
      } else if (/칼국수|국수|면발|kalguksu|noodle/i.test(txt)) {
        pool = ['🍜 바지락 육수 12시간 푹 고았습니다! 한 그릇 하세요!', '🥢 쫄깃한 손칼국수 반죽 방금 썰었어요! 김치 리필 무료!', '🔥 지하 벙커 추위엔 뜨끈한 칼국수 국물이 최고죠!'];
      } else if (/반물질|antimatter|입자|가속기/i.test(txt)) {
        pool = ['⚛️ 자기장 격리 챔버 99.99% 안정! 절대 만지지 마세요!', '⚡ 반물질 1g이면 벙커 100년 전력 공급 가능합니다!', '🚨 격리장 출력 체크 중… 소멸 반응 0.00% 정상!'];
      } else if (/대장간|대장장이|모루|blacksmith|forge/i.test(txt)) {
        pool = ['⚒️ 깡! 깡! 전설의 픽셀 검 단조 중!', '🔥 화덕 불꽃 온도 1,200도 완벽합니다!', '🛡️ 벙커 방어용 무기·공구 수리 맡겨만 주세요!'];
      } else if (/미사일|탄약|사일로|missile|depot/i.test(txt)) {
        pool = ['🚀 전술 미사일 3기 상시 대기! 발사 준비 완료!', '⚠️ 탄약고 화기 엄금! 보안 등급 1급 구역!', '🎯 어떤 위협이 와도 완벽 요격 가능합니다!'];
      } else if (/배관|용접|파이프|개미인력|특수용접|welding|pipe/i.test(txt)) {
        pool = ['🐜 개미인력사무소 소장입니다! 특수용접·기밀시공 자격증 완비!', '🔧 벙커 배관 누수 0.0% 완벽 용접 중!', '⚡ 아크 불꽃 조심하세요! 기밀 시공 체결 완료!'];
      } else if (/냉각탑|쿨링|냉각|cooling/i.test(txt)) {
        pool = ['❄️ 벙커 폐열 100% 급속 냉각 중!', '💨 수증기 배출량 정상! 과열 걱정 끝!', '🔧 순환 냉각수 24°C 완벽 유지 중입니다!'];
      } else if (/천문대|천문대장|별자리|망원경|관측/i.test(txt)) {
        pool = ['🔭 오늘 밤 토성 고리가 선명하게 보이네요!', '✨ 벙커 위 밤하늘에 유성우가 쏟아집니다!', '🌌 새 별자리 좌표 기록 완료! 구경 오세요!'];
      } else if (/해병짜장|짜장|취사/i.test(txt)) {
        pool = ['🍜 아쎄이! 특제 해병 짜장 한 그릇 하고 가라!', '🔥 오늘의 벙커 특식: 기합 200% 짜장면!', '⚓ 짜장 한 그릇이면 지진도 버틴다! 필승!'];
      } else if (/아쎄이|신병/i.test(txt)) {
        pool = ['🫡 악! 이병 아쎄이! 기합이 바짝 들었습니다!', '💪 PT쌤 옆이라 하루 1000개 스쿼트 중입니다!', '⚓ 여기가 바로 벙커 해병성채입니까?!'];
      } else if (/해병대|전우회|필승/i.test(txt)) {
        pool = ['⚓ 악! 라이라이 차차차! 벙커의 평화는 우리가 지킨다!', '🫡 기열 찐빠는 용서 못 한다! 헬스장 방범 이상 무!', '🔥 귀신 잡는 해병대 전우회! 언제나 필승!'];
      } else if (/고양이|cat/i.test(txt)) {
        pool = ['🐱 야옹~ 환기구가 제일 따뜻해!', '🐾 츄르 가져왔냥? 우다다!', '😺 여긴 내 구역이다냥!'];
      } else if (/pc방|피시방|피씨방|게이밍|e스포츠|오락실/i.test(txt)) {
        pool = ['🎮 랭크 승급전 중! 말 걸지 마!', '⚡ RTX 풀옵션 + 360Hz 쾌적~', '🍜 짜파게티에 계란 추가요!'];
      } else if (/원자력|원자로|핵/i.test(txt)) {
        pool = ['☢️ 노심 온도 312°C 정상 유지!', '⚡ 체렌코프 블루 출력 100%!', '🔧 냉각수 펌프 점검 완료!'];
      } else if (/노예농장|초대형\s?농장|농장주/i.test(txt)) {
        pool = ['🌾 오늘 할당량 1,000포대 남았다! 빨리 수확해!', '🚜 24시간 풀가동! 벙커 식량은 내가 책임진다!', '💦 농장주님... 잠깐 물 한 모금만 마시면 안 될까요?'];
      } else if (/농부|농장|농원|텃밭|스마트팜|온실|farm/i.test(txt)) {
        pool = ['🌾 오늘 수확량 대풍년이야!', '🍅 유기농 토마토 먹어볼래?', '💧 지하 스마트팜 습도 완벽!'];
      } else if (/수영장|워터|풀|수영/i.test(txt)) {
        pool = ['🏊 물 온도 27°C 최고야!', '💦 자유형 100m 기록 갱신 중!', '🛟 안전요원 상시 대기 중!'];
      } else if (/스파이더|거미|spider/i.test(txt)) {
        pool = ['🕷️ 거미줄 보안망 이상 무!', '🕸️ 벙커 천장 순찰 완료!', '⚡ 친절한 이웃 스파이더맨!'];
      } else if (/로봇연구소|로봇공학|로봇|robotics|robot/i.test(txt)) {
        pool = ['🤖 차세대 AI 로봇 서보 튜닝 중!', '🦾 로봇팔 정밀도 99.9% 달성!', '⚙️ 자율주행 로버 테스트 완료!'];
      } else if (/개인\s?하우스|내\s?집|하우스|마이홈|my\s?home|house/i.test(txt)) {
        pool = ['🏠 역시 지하 벙커 내 집이 최고야!', '🛋️ 오늘 저녁은 집에서 푹 쉬어야지~', '☕ 따뜻한 홈카페 한 잔 어때요?'];
      } else if (/건담|격납고|메카|gundam/i.test(txt)) {
        pool = ['🤖 건담 장갑 용접 98% 완료!', '🔧 빔 라이플 출력 체크 중!', '⚡ 출격 준비 완료, 파일럿 대기!'];
      } else if (/편의점|마트|점장|24시|cvs/i.test(txt)) {
        pool = ['🏪 24시간 편의점 어서오세요!', '🍙 삼각김밥 방금 입고됐어요!'];
      } else if (/양봉|꿀벌|벌통|벌집|꿀|honey|bee/i.test(txt)) {
        pool = ['🐝 천연 지하 꿀 수확 중!', '🍯 달콤한 프로폴리스 한 스푼!'];
      } else if (/헬스|체육|피트니스|짐|코치|gym/i.test(txt)) {
        pool = ['💪 3대 500 가즈아! 득근!', '🏋️ 오늘 하체 데이, 포기 없다!'];
      } else if (/vvip|스위트|호텔|펜트하우스/i.test(txt)) {
        pool = ['🥂 VVIP 라운지 전망 최고네~', '✨ 역시 창립 멤버 클래스!'];
      } else if (getState().mode === 'military') {
        pool = ['🫡 전방 이상 무! 경계 태세 유지!', '🎯 방어선 화력 점검 완료!', '🛡️ 요새 사수! 언제든 출격 가능!'];
      } else {
        pool = ['👷 오늘도 안전한 벙커 건설 중!', '🏗️ 팔로워 늘면 더 넓어지겠지?', '✨ 내 시설 구경하고 가세요!'];
      }
      return pool[Math.floor(Math.random() * pool.length)];
    }

    function showResidentSpeechBubble(mesh, text, yOffset = 3.25) {
      speechBubbles = speechBubbles.filter((b) => {
        if (b.mesh === mesh) {
          if (b.sprite.parent) b.sprite.parent.remove(b.sprite);
          return false;
        }
        return true;
      });
      const sp = makeSprite(text, '#fef08a', 'rgba(15,23,42,0.95)', 3.8);
      sp.position.set(0, yOffset, 0);
      mesh.add(sp);
      speechBubbles.push({ mesh, sprite: sp, bornAt: clock.getElapsedTime(), duration: 3.0 });
    }

    function triggerJumpReaction(mesh) {
      jumpReactions = jumpReactions.filter((j) => j.mesh !== mesh);
      jumpReactions.push({ mesh, baseY: mesh.position.y, bornAt: clock.getElapsedTime(), duration: 0.38, height: 0.55 });
    }

    let walkers = [];
    let spinners = [];
    let elevators = []; let shadowEntities = []; function makeShadowEntity(isGiant, eyeColor) { const g = new THREE.Group(); const sMat = new THREE.MeshStandardMaterial({ color: 0x05050a, roughness: 0.95, metalness: 0.1, transparent: true, opacity: 0.72, depthWrite: false }); const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.34, 0.45, 6), sMat); skirt.position.y = 0.225; g.add(skirt); const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.24), sMat); torso.position.y = 0.65; g.add(torso); const shd = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.26), sMat); shd.position.y = 0.88; g.add(shd); const head = new THREE.Group(); head.position.set(0, 1.15, 0); const hMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), sMat); head.add(hMesh); const eMat = new THREE.MeshStandardMaterial({ color: eyeColor, emissive: eyeColor, emissiveIntensity: 3.5, roughness: 0.2 }); const lEye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), eMat); lEye.position.set(-0.07, 0.02, 0.16); const rEye = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.05, 0.04), eMat); rEye.position.set(0.07, 0.02, 0.16); head.add(lEye, rEye); g.add(head); const ringMat = new THREE.MeshBasicMaterial({ color: isGiant ? 0xef4444 : 0xdc2626, transparent: true, opacity: isGiant ? 0.3 : 0.2, side: THREE.DoubleSide }); const ring = new THREE.Mesh(new THREE.RingGeometry(0.38, 0.52, 16), ringMat); ring.rotation.x = -Math.PI / 2; ring.position.y = 0.02; g.add(ring); const smokeParticles = []; for (let i = 0; i < 4; i++) { const pMat = new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0x09090b : 0x7f1d1d, transparent: true, opacity: 0.38 }); const p = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), pMat); p.userData = { angle: (i / 4) * Math.PI * 2, radius: 0.42 + (i % 2) * 0.14, yBase: 0.3 + i * 0.22, speed: 0.6 + i * 0.15 }; g.add(p); smokeParticles.push(p); } g.scale.setScalar(isGiant ? 2.2 : 1.0); return { group: g, head, eyes: [lEye, rEye], ring, ringMat, smokeParticles, isGiant }; }
let damageEffects = []; let gymAnimators = [];
    let currentZone = null;
    let camAnim = null;
    let lastMode = getState().mode;

    function resetCam() {
      const mode = getState().mode;
      if (currentZone) {
        const cols = currentZone.cols || 4, rows = currentZone._dynRows || currentZone.rows || 2; const hallW = Math.max(24, cols * 5 + 6), hallD = Math.max(16, rows * 4.6 + 6); const span = Math.max(hallW, hallD); camera.position.set(0, Math.max(11, span * 0.45), Math.max(16, span * 0.68)); controls.maxDistance = Math.max(45, span * 2.2);
        controls.target.set(0, 1.5, 0);
        controls.maxPolarAngle = Math.PI * 0.48;
      } else if (mode === 'civil') {
        camera.position.set(10, 3, 30);
        controls.target.set(1, 0.5, 0);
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

    function makeVoxelPerson(handle, mode, opts = {}) { const g = new THREE.Group(); const hStr = String(handle || 'user'); const isAppppio = /appppio/i.test(hStr); let hash = opts.index || 0; for (let k = 0; k < hStr.length; k++) hash = (hash * 31 + hStr.charCodeAt(k)) >>> 0; const palettes = [ { top: 0x2563eb, bottom: 0x1e293b, accent: 0x93c5fd, style: 'collar' }, { top: 0x10b981, bottom: 0x1f2937, accent: 0x6ee7b7, style: 'stripe' }, { top: 0xf97316, bottom: 0x0f172a, accent: 0xfdba74, style: 'sport' }, { top: 0xe11d48, bottom: 0x334155, accent: 0xfda4af, style: 'collar' }, { top: 0x8b5cf6, bottom: 0x1e1b4b, accent: 0xc4b5fd, style: 'stripe' }, { top: 0x06b6d4, bottom: 0x0f172a, accent: 0x67e8f9, style: 'sport' }, { top: 0xeab308, bottom: 0x292524, accent: 0xfef08a, style: 'collar' }, { top: 0xec4899, bottom: 0x1e293b, accent: 0xf9a8d4, style: 'stripe' } ]; const pal = palettes[hash % palettes.length]; const _roleStr = String(opts.role || '') + ' ' + String(opts.slotName || ''); const isNuclearRole = !opts.sporty && !isAppppio && /원자력|원자로|핵/i.test(_roleStr); const isVvipRole = !opts.sporty && !isAppppio && !isNuclearRole && /vvip|스위트|호텔|펜트하우스/i.test(_roleStr); const isPcBangRole = !opts.sporty && !isAppppio && !isNuclearRole && !isVvipRole && /pc방|피시방|피씨방|게이밍|e스포츠|게임방|오락실/i.test(_roleStr); const isFarmerRole = !opts.sporty && !isAppppio && !isNuclearRole && !isVvipRole && !isPcBangRole && /농부|농장|농원|텃밭|스마트팜|온실|farm/i.test(_roleStr); const isConvStoreRole = !opts.sporty && !isAppppio && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && /편의점|마트|점장|슈퍼|24시|cvs/i.test(_roleStr); const isGundamRole = !opts.sporty && !isAppppio && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && /건담|격납고|정비관|메카|로봇|gundam|hangar/i.test(_roleStr); const isBeekeeperRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && /양봉|꿀벌|벌통|벌집|꿀|honey|bee|apiary/i.test(_roleStr); const isSpiderManRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && /스파이더|거미|spider/i.test(_roleStr); const isPtCoachRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && /PT|트레이너|헬스장|피트니스/i.test(_roleStr); const isAstronomerRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && /천문대장|천문|관측|별자리|astronomer/i.test(_roleStr); const isCoolingTowerRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && /냉각탑|쿨링|냉각|cooling/i.test(_roleStr); const isSteelMillRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && /제철|용광로|철강|제강|압연|steel|foundry/i.test(_roleStr); const isLifeguardRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && /수영장|안전요원|라이프가드|lifeguard/i.test(_roleStr); const isWelderRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && /배관|용접|파이프|welding|pipe/i.test(_roleStr); const isRollerRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && /롤러|스케이트|roller/i.test(_roleStr); const isLibrarianRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && /도서관|사서|library/i.test(_roleStr); const isBlacksmithRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && /대장간|대장장이|blacksmith|forge/i.test(_roleStr); const isMissileRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && /미사일|탄약|missile|depot/i.test(_roleStr); const isGugakRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && /국악|가야금|장구|gugak/i.test(_roleStr); const isMangaCafeRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && /만화카페|만화방|만화|manga|comic/i.test(_roleStr); const isTmdRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && /제진|TMD|구조진동|내진|댐퍼|damper/i.test(_roleStr); const isBilliardRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && /당구|포켓볼|3쿠션|큐대|billiard/i.test(_roleStr); const isPresidentRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && !isBilliardRole && /청와대|청화대|대통령|blue\s?house|president/i.test(_roleStr); const isBaseballRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && !isBilliardRole && !isPresidentRole && /야구|타격|배팅|baseball|kia/i.test(_roleStr); const isCosplayRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && !isBilliardRole && !isPresidentRole && !isBaseballRole && /코스어|코스프레|cosplay/i.test(_roleStr); const isBathroomRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && !isBilliardRole && !isPresidentRole && !isBaseballRole && !isCosplayRole && /화장실|변기|욕실|bathroom|toilet/i.test(_roleStr); const isCafeRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && !isBilliardRole && !isPresidentRole && !isBaseballRole && !isCosplayRole && !isBathroomRole && /카페|커피|바리스타|cafe|coffee/i.test(_roleStr); const isCommanderRole = !opts.sporty && !isNuclearRole && !isVvipRole && !isPcBangRole && !isFarmerRole && !isConvStoreRole && !isGundamRole && !isBeekeeperRole && !isSpiderManRole && !isPtCoachRole && !isAstronomerRole && !isCoolingTowerRole && !isSteelMillRole && !isLifeguardRole && !isWelderRole && !isRollerRole && !isLibrarianRole && !isBlacksmithRole && !isMissileRole && !isGugakRole && !isMangaCafeRole && !isTmdRole && !isBilliardRole && !isPresidentRole && !isBaseballRole && !isCosplayRole && !isBathroomRole && !isCafeRole && /남측\s?사령|사령부|사령관|command|general/i.test(_roleStr); const isSoloBarRole = !opts.sporty && !isCommanderRole && /혼술바|혼술|바텐더|solobar/i.test(_roleStr); const isWrestlingRole = !opts.sporty && !isCommanderRole && !isSoloBarRole && /레슬링|wrestling/i.test(_roleStr); const isClubRole = !opts.sporty && !isCommanderRole && !isSoloBarRole && !isWrestlingRole && /클럽|나이트|club/i.test(_roleStr); const isAquariumRole = !opts.sporty && !isCommanderRole && !isSoloBarRole && !isWrestlingRole && !isClubRole && /아쿠아리움|수족관|aquarium/i.test(_roleStr); const isReptileRole = !opts.sporty && !isCommanderRole && !isSoloBarRole && !isWrestlingRole && !isClubRole && !isAquariumRole && /파충류|도마뱀|게코|reptile/i.test(_roleStr); const isTankSoldierRole = !opts.sporty && !isCommanderRole && !isSoloBarRole && !isWrestlingRole && !isClubRole && !isAquariumRole && !isReptileRole && /전차|탱크|제1사단|기갑|tank/i.test(_roleStr); const topHex = isAppppio ? 0xf8fafc : isTankSoldierRole ? 0x3f6212 : isSoloBarRole ? 0x1e293b : isWrestlingRole ? 0xdc2626 : isClubRole ? 0x7e22ce : isAquariumRole ? 0x0369a1 : isReptileRole ? 0x4d7c0f : isCommanderRole ? 0x365314 : isBaseballRole ? 0xdc2626 : isCosplayRole ? 0xa855f7 : isBathroomRole ? 0x0284c7 : isCafeRole ? 0xfef3c7 : isPresidentRole ? 0x0f172a : isBilliardRole ? 0x065f46 : isGugakRole ? 0x0f766e : isMangaCafeRole ? 0xd97706 : isTmdRole ? 0xf59e0b : isRollerRole ? 0xec4899 : isLibrarianRole ? 0x78350f : isBlacksmithRole ? 0x292524 : isMissileRole ? 0x1e293b : isNuclearRole ? 0xf8fafc : isVvipRole ? 0x7f1d1d : isPcBangRole ? 0x1e1b4b : isFarmerRole ? 0xdc2626 : isConvStoreRole ? 0xf8fafc : isGundamRole ? 0xf97316 : isBeekeeperRole ? 0xf8fafc : isSpiderManRole ? 0xdc2626 : isPtCoachRole ? 0x0f172a : isAstronomerRole ? 0x1e1b4b : isCoolingTowerRole ? 0x0284c7 : isSteelMillRole ? 0xcbd5e1 : isLifeguardRole ? 0xdc2626 : isWelderRole ? 0x1e3a8a : (opts.topColor !== undefined ? opts.topColor : pal.top); const botHex = isAppppio ? 0x0f172a : isNuclearRole ? 0xe2e8f0 : isVvipRole ? 0x4c0519 : isPcBangRole ? 0x0f172a : isFarmerRole ? 0x1d4ed8 : isConvStoreRole ? 0x1e293b : isGundamRole ? 0x1e293b : isBeekeeperRole ? 0xe2e8f0 : isSpiderManRole ? 0x1d4ed8 : isPtCoachRole ? 0x0f172a : isAstronomerRole ? 0x0f172a : isWelderRole ? 0x0f172a : (opts.bottomColor !== undefined ? opts.bottomColor : pal.bottom); const accHex = isAppppio ? 0x22d3ee : isNuclearRole ? 0xf59e0b : isVvipRole ? 0xfbbf24 : isPcBangRole ? 0x22d3ee : isFarmerRole ? 0xfbbf24 : isConvStoreRole ? 0x10b981 : isGundamRole ? 0xfacc15 : isBeekeeperRole ? 0xfacc15 : isSpiderManRole ? 0x0f172a : isPtCoachRole ? 0xfacc15 : isAstronomerRole ? 0xfacc15 : isWelderRole ? 0xf59e0b : (opts.accentColor !== undefined ? opts.accentColor : pal.accent); const style = opts.sporty ? 'sport' : isAppppio ? 'appppio' : (isNuclearRole || isVvipRole || isAstronomerRole) ? 'collar' : isPcBangRole ? 'stripe' : isFarmerRole ? 'farmer' : isConvStoreRole ? 'convstore' : isGundamRole ? 'gundam' : isBeekeeperRole ? 'beekeeper' : isSpiderManRole ? 'spiderman' : isPtCoachRole ? 'ptcoach' : pal.style; const expr = isNuclearRole ? 'nuclear' : isVvipRole ? 'vvip' : isPcBangRole ? 'pcbang' : isFarmerRole ? 'farmer' : (opts.expr || 'normal'); const topMat = new THREE.MeshStandardMaterial({ color: topHex, roughness: 0.6 }); const botMat = new THREE.MeshStandardMaterial({ color: botHex, roughness: 0.75 }); const accMat = new THREE.MeshStandardMaterial({ color: accHex, roughness: 0.5 }); const skinMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.7 }); const darkMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }); const whiteMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.4 }); const addBox = (w, h, d, x, y, z, mat, parent) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); m.position.set(x, y, z); m.castShadow = true; (parent || g).add(m); return m; }; const leftLegPivot = new THREE.Group(); leftLegPivot.position.set(isPtCoachRole ? -0.17 : -0.15, 0.56, 0); addBox(isPtCoachRole ? 0.28 : 0.26, 0.56, isPtCoachRole ? 0.30 : 0.28, 0, -0.28, 0, botMat, leftLegPivot); if (style === 'sport' || isPtCoachRole) addBox(0.06, 0.48, 0.10, isPtCoachRole ? -0.145 : -0.135, -0.28, 0, accMat, leftLegPivot); if (isPtCoachRole) { addBox(0.29, 0.13, 0.36, 0, -0.495, 0.03, whiteMat, leftLegPivot); addBox(0.30, 0.04, 0.37, 0, -0.54, 0.03, accMat, leftLegPivot); } if (isFarmerRole) { const bootMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }); addBox(0.28, 0.22, 0.32, 0, -0.45, 0.02, bootMat, leftLegPivot); } g.add(leftLegPivot); const rightLegPivot = new THREE.Group(); rightLegPivot.position.set(isPtCoachRole ? 0.17 : 0.15, 0.56, 0); addBox(isPtCoachRole ? 0.28 : 0.26, 0.56, isPtCoachRole ? 0.30 : 0.28, 0, -0.28, 0, botMat, rightLegPivot); if (style === 'sport' || isPtCoachRole) addBox(0.06, 0.48, 0.10, isPtCoachRole ? 0.145 : 0.135, -0.28, 0, accMat, rightLegPivot); if (isPtCoachRole) { addBox(0.29, 0.13, 0.36, 0, -0.495, 0.03, whiteMat, rightLegPivot); addBox(0.30, 0.04, 0.37, 0, -0.54, 0.03, accMat, rightLegPivot); } if (isFarmerRole) { const bootMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.85 }); addBox(0.28, 0.22, 0.32, 0, -0.45, 0.02, bootMat, rightLegPivot); } g.add(rightLegPivot); const torso = isPtCoachRole ? addBox(0.52, 0.28, 0.34, 0, 0.70, 0, topMat) : addBox(0.68, 0.72, 0.40, 0, 0.92, 0, topMat); if (style === 'collar') { addBox(0.16, 0.08, 0.10, -0.13, 1.25, 0.17, whiteMat); addBox(0.16, 0.08, 0.10, 0.13, 1.25, 0.17, whiteMat); addBox(0.06, 0.06, 0.04, 0, 1.12, 0.21, accMat); addBox(0.06, 0.06, 0.04, 0, 0.98, 0.21, accMat); addBox(0.06, 0.06, 0.04, 0, 0.84, 0.21, accMat); } else if (style === 'stripe') { addBox(0.70, 0.12, 0.42, 0, 1.02, 0, accMat); addBox(0.70, 0.06, 0.42, 0, 0.86, 0, whiteMat); } else if (style === 'farmer') { const plaidDark = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 }); const denimPocket = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.75 }); addBox(0.70, 0.07, 0.41, 0, 1.14, 0, plaidDark); addBox(0.70, 0.07, 0.41, 0, 0.96, 0, plaidDark); addBox(0.70, 0.26, 0.42, 0, 0.69, 0, botMat); addBox(0.46, 0.34, 0.43, 0, 0.94, 0, botMat); addBox(0.24, 0.16, 0.03, 0, 0.92, 0.22, denimPocket); addBox(0.11, 0.22, 0.43, -0.17, 1.18, 0, botMat); addBox(0.11, 0.22, 0.43, 0.17, 1.18, 0, botMat); addBox(0.06, 0.06, 0.03, -0.17, 1.09, 0.22, accMat); addBox(0.06, 0.06, 0.03, 0.17, 1.09, 0.22, accMat); } else if (style === 'convstore') { const apronMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.65 }); const orgStripe = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }); addBox(0.70, 0.54, 0.43, 0, 0.84, 0, apronMat); addBox(0.71, 0.07, 0.44, 0, 1.04, 0, orgStripe); addBox(0.18, 0.09, 0.03, 0.16, 1.15, 0.22, accMat); } else if (style === 'gundam') { const navyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }); addBox(0.70, 0.10, 0.42, 0, 0.64, 0, navyMat); addBox(0.71, 0.06, 0.43, 0, 1.02, 0, accMat); addBox(0.16, 0.10, 0.03, -0.18, 1.14, 0.22, whiteMat); } else if (style === 'beekeeper') { addBox(0.70, 0.08, 0.42, 0, 0.64, 0, accMat); addBox(0.06, 0.68, 0.04, 0, 0.94, 0.21, accMat); addBox(0.18, 0.12, 0.04, -0.18, 1.06, 0.21, accMat); } else if (style === 'spiderman') { const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.55 }); addBox(0.12, 0.68, 0.42, -0.30, 0.92, 0, blueMat); addBox(0.12, 0.68, 0.42, 0.30, 0.92, 0, blueMat); addBox(0.70, 0.10, 0.42, 0, 0.62, 0, topMat); addBox(0.16, 0.20, 0.04, 0, 0.98, 0.21, darkMat); addBox(0.32, 0.04, 0.04, 0, 1.02, 0.21, darkMat); addBox(0.32, 0.04, 0.04, 0, 0.94, 0.21, darkMat); } else if (style === 'appppio') { const apCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.72, roughness: 0.25 }); const apInner = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }); addBox(0.22, 0.72, 0.04, 0, 0.92, 0.20, apInner, g); addBox(0.06, 0.72, 0.05, -0.14, 0.92, 0.205, apCyan, g); addBox(0.06, 0.72, 0.05, 0.14, 0.92, 0.205, apCyan, g); addBox(0.70, 0.08, 0.42, 0, 0.60, 0, apCyan, g); addBox(0.72, 0.22, 0.43, 0, 0.50, 0, topMat, g); addBox(0.14, 0.10, 0.04, 0.20, 1.09, 0.215, apCyan, g); } else if (style === 'ptcoach') { /* built in dedicated muscular PT block below */ } else { addBox(0.06, 0.66, 0.10, -0.35, 0.92, 0, accMat); addBox(0.06, 0.66, 0.10, 0.35, 0.92, 0, accMat); addBox(0.10, 0.66, 0.05, -0.18, 0.92, 0.20, whiteMat); } const leftArmPivot = new THREE.Group(); leftArmPivot.position.set(isPtCoachRole ? -0.64 : -0.46, isPtCoachRole ? 1.24 : 1.22, 0); if (!isPtCoachRole) { addBox(0.22, 0.44, 0.24, 0, -0.20, 0, topMat, leftArmPivot); addBox(0.18, 0.18, 0.18, 0, -0.49, 0, skinMat, leftArmPivot); if (style === 'sport') addBox(0.05, 0.40, 0.08, -0.115, -0.20, 0, accMat, leftArmPivot); } g.add(leftArmPivot); const rightArmPivot = new THREE.Group(); rightArmPivot.position.set(isPtCoachRole ? 0.64 : 0.46, isPtCoachRole ? 1.24 : 1.22, 0); if (!isPtCoachRole) { addBox(0.22, 0.44, 0.24, 0, -0.20, 0, topMat, rightArmPivot); addBox(0.18, 0.18, 0.18, 0, -0.49, 0, skinMat, rightArmPivot); if (style === 'sport') addBox(0.05, 0.40, 0.08, 0.115, -0.20, 0, accMat, rightArmPivot); } if (isFarmerRole) { const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }); const ironMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4, metalness: 0.65 }); const hoeGroup = new THREE.Group(); hoeGroup.position.set(0.02, -0.48, 0.14); hoeGroup.rotation.x = 0.32; addBox(0.06, 1.18, 0.06, 0, 0.22, 0, woodMat, hoeGroup); addBox(0.32, 0.09, 0.18, 0, 0.78, 0.07, ironMat, hoeGroup); addBox(0.30, 0.14, 0.05, 0, 0.72, 0.15, ironMat, hoeGroup); rightArmPivot.add(hoeGroup); } if (isGundamRole) { const wrMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.8 }); const wrGroup = new THREE.Group(); wrGroup.position.set(0.02, -0.48, 0.14); wrGroup.rotation.x = 0.4; addBox(0.06, 0.62, 0.05, 0, 0.14, 0, wrMat, wrGroup); addBox(0.18, 0.10, 0.06, 0, 0.44, 0, wrMat, wrGroup); rightArmPivot.add(wrGroup); } if (isAstronomerRole) { const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.25 }); const spyGlass = new THREE.Group(); spyGlass.position.set(0.02, -0.50, 0.16); spyGlass.rotation.x = 0.55; const sTube = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.032, 0.46, 10), brassMat); sTube.position.y = 0.16; spyGlass.add(sTube); const sLens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 })); sLens.position.y = 0.39; spyGlass.add(sLens); rightArmPivot.add(spyGlass); } g.add(rightArmPivot); const headGroup = new THREE.Group(); headGroup.position.set(0, 1.62, 0); addBox(0.56, 0.56, 0.56, 0, 0, 0, skinMat, headGroup); addBox(0.11, 0.10, 0.02, -0.12, 0.04, 0.285, whiteMat, headGroup); addBox(0.11, 0.10, 0.02, 0.12, 0.04, 0.285, whiteMat, headGroup); addBox(0.06, 0.07, 0.025, -0.12, 0.035, 0.292, darkMat, headGroup); addBox(0.06, 0.07, 0.025, 0.12, 0.035, 0.292, darkMat, headGroup); const noseMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 }); addBox(0.07, 0.07, 0.05, 0, -0.04, 0.295, noseMat, headGroup); const browL = addBox(0.12, 0.035, 0.025, -0.12, 0.13, 0.288, darkMat, headGroup); const browR = addBox(0.12, 0.035, 0.025, 0.12, 0.13, 0.288, darkMat, headGroup); const mouthMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 }); if (expr === 'coach') { browL.position.y = 0.15; browR.position.y = 0.15; browL.rotation.z = 0.16; browR.rotation.z = -0.16; addBox(0.16, 0.10, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); } else if (expr === 'workout') { browL.rotation.z = -0.24; browR.rotation.z = 0.24; addBox(0.14, 0.04, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); const sweatMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.35, roughness: 0.2 }); addBox(0.06, 0.11, 0.05, 0.29, 0.12, 0.14, sweatMat, headGroup); } else if (expr === 'nuclear') { browL.position.y = 0.11; browR.position.y = 0.11; browL.rotation.z = -0.14; browR.rotation.z = 0.14; addBox(0.14, 0.03, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); const gogFrame = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4 }); const gogGlass = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.35, transparent: true, opacity: 0.72, roughness: 0.1 }); addBox(0.44, 0.15, 0.04, 0, 0.04, 0.292, gogFrame, headGroup); addBox(0.16, 0.10, 0.05, -0.12, 0.04, 0.296, gogGlass, headGroup); addBox(0.16, 0.10, 0.05, 0.12, 0.04, 0.296, gogGlass, headGroup); } else if (expr === 'vvip') { browL.position.y = 0.15; browR.position.y = 0.15; addBox(0.16, 0.035, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); addBox(0.04, 0.035, 0.025, -0.09, -0.125, 0.288, mouthMat, headGroup); addBox(0.04, 0.035, 0.025, 0.09, -0.125, 0.288, mouthMat, headGroup); const sgMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.15, metalness: 0.4 }); addBox(0.18, 0.10, 0.04, -0.12, 0.04, 0.298, sgMat, headGroup); addBox(0.18, 0.10, 0.04, 0.12, 0.04, 0.298, sgMat, headGroup); addBox(0.46, 0.025, 0.035, 0, 0.08, 0.298, accMat, headGroup); } else if (expr === 'pcbang') { addBox(0.16, 0.035, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); addBox(0.04, 0.035, 0.025, -0.09, -0.12, 0.288, mouthMat, headGroup); addBox(0.04, 0.035, 0.025, 0.09, -0.12, 0.288, mouthMat, headGroup); const blFrame = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 0.45, roughness: 0.2 }); const blLens = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.35, roughness: 0.1 }); addBox(0.17, 0.10, 0.03, -0.12, 0.04, 0.295, blLens, headGroup); addBox(0.17, 0.10, 0.03, 0.12, 0.04, 0.295, blLens, headGroup); addBox(0.44, 0.025, 0.035, 0, 0.09, 0.296, blFrame, headGroup); } else if (expr === 'farmer') { const cheekMat = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.7 }); addBox(0.09, 0.05, 0.02, -0.18, -0.05, 0.286, cheekMat, headGroup); addBox(0.09, 0.05, 0.02, 0.18, -0.05, 0.286, cheekMat, headGroup); addBox(0.18, 0.04, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); addBox(0.05, 0.04, 0.025, -0.10, -0.115, 0.288, mouthMat, headGroup); addBox(0.05, 0.04, 0.025, 0.10, -0.115, 0.288, mouthMat, headGroup); const strawMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.7 }); const strawStem = addBox(0.025, 0.025, 0.24, 0.12, -0.14, 0.37, strawMat, headGroup); strawStem.rotation.y = 0.28; strawStem.rotation.x = 0.12; } else { addBox(0.14, 0.035, 0.025, 0, -0.14, 0.288, mouthMat, headGroup); addBox(0.04, 0.035, 0.025, -0.09, -0.12, 0.288, mouthMat, headGroup); addBox(0.04, 0.035, 0.025, 0.09, -0.12, 0.288, mouthMat, headGroup); } if (isNuclearRole) { addBox(0.70, 0.08, 0.42, 0, 0.64, 0, darkMat, g); addBox(0.14, 0.12, 0.03, 0.18, 1.08, 0.21, accMat, g); addBox(0.06, 0.06, 0.035, 0.18, 1.08, 0.215, darkMat, g); } else if (isVvipRole) { addBox(0.70, 0.06, 0.42, 0, 0.65, 0, accMat, g); addBox(0.10, 0.08, 0.03, -0.18, 1.08, 0.21, accMat, g); } else if (isPcBangRole) { const neonMag = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xd946ef, emissiveIntensity: 0.9, roughness: 0.2 }); addBox(0.70, 0.07, 0.43, 0, 0.66, 0, neonMag, g); addBox(0.14, 0.10, 0.04, -0.16, 1.08, 0.21, new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.95 }), g); } if (isAppppio) { const hairMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.65 }); const hairTieMat = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.7 }); const lashMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 }); const blushMat = new THREE.MeshStandardMaterial({ color: 0xfda4af, roughness: 0.7 }); addBox(0.62, 0.18, 0.62, 0, 0.26, -0.01, hairMat, headGroup); addBox(0.60, 0.12, 0.12, 0, 0.21, 0.25, hairMat, headGroup); addBox(0.11, 0.48, 0.26, -0.30, 0.04, 0.06, hairMat, headGroup); addBox(0.11, 0.48, 0.26, 0.30, 0.04, 0.06, hairMat, headGroup); addBox(0.56, 0.34, 0.14, 0, 0.06, -0.28, hairMat, headGroup); addBox(0.16, 0.12, 0.12, 0, 0.18, -0.34, hairTieMat, headGroup); const pony = addBox(0.20, 0.46, 0.20, 0, -0.04, -0.44, hairMat, headGroup); pony.rotation.x = 0.28; addBox(0.06, 0.025, 0.025, -0.17, 0.085, 0.292, lashMat, headGroup); addBox(0.06, 0.025, 0.025, 0.17, 0.085, 0.292, lashMat, headGroup); addBox(0.09, 0.04, 0.02, -0.19, -0.05, 0.286, blushMat, headGroup); addBox(0.09, 0.04, 0.02, 0.19, -0.05, 0.286, blushMat, headGroup); } else if (opts.sporty) { addBox(0.58, 0.10, 0.58, 0, 0.26, 0, darkMat, headGroup); addBox(0.60, 0.09, 0.60, 0, 0.18, 0, accMat, headGroup); } else if (isVvipRole) { addBox(0.58, 0.12, 0.58, 0, 0.27, 0, darkMat, headGroup); addBox(0.60, 0.12, 0.46, 0, 0.20, -0.06, darkMat, headGroup); } else if (isPcBangRole || opts.headset) { addBox(0.58, 0.11, 0.58, 0, 0.26, 0, darkMat, headGroup); const hsBand = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.5 }); const hsGlow = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xd946ef, emissiveIntensity: 1.15 }); const hsCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.1 }); addBox(0.66, 0.08, 0.12, 0, 0.34, 0, hsBand, headGroup); addBox(0.10, 0.28, 0.22, -0.32, 0.04, 0, hsBand, headGroup); addBox(0.10, 0.28, 0.22, 0.32, 0.04, 0, hsBand, headGroup); addBox(0.03, 0.18, 0.14, -0.37, 0.04, 0, hsGlow, headGroup); addBox(0.03, 0.18, 0.14, 0.37, 0.04, 0, hsCyan, headGroup); addBox(0.18, 0.03, 0.03, -0.22, -0.10, 0.24, hsBand, headGroup); addBox(0.05, 0.05, 0.05, -0.12, -0.10, 0.26, hsGlow, headGroup); } else if (isFarmerRole) { const strawMain = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.8 }); const strawRim = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.85 }); const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }); addBox(0.98, 0.07, 0.98, 0, 0.23, 0, strawRim, headGroup); addBox(0.84, 0.05, 0.84, 0, 0.27, 0, strawMain, headGroup); addBox(0.60, 0.10, 0.60, 0, 0.32, 0, ribbonMat, headGroup); addBox(0.56, 0.20, 0.56, 0, 0.44, 0, strawMain, headGroup); addBox(0.42, 0.06, 0.42, 0, 0.55, 0, strawRim, headGroup); } else if (isConvStoreRole) { const capMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.55 }); const capTrim = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 }); addBox(0.60, 0.18, 0.60, 0, 0.24, 0, capMat, headGroup); addBox(0.62, 0.05, 0.22, 0, 0.16, 0.30, capMat, headGroup); addBox(0.61, 0.04, 0.61, 0, 0.19, 0, capTrim, headGroup); } else if (isGundamRole) { const mechHelm = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }); const mechVisor = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6, roughness: 0.15 }); addBox(0.62, 0.24, 0.62, 0, 0.24, 0, mechHelm, headGroup); addBox(0.48, 0.12, 0.06, 0, 0.14, 0.30, mechVisor, headGroup); addBox(0.08, 0.14, 0.06, 0, 0.34, 0.26, accMat, headGroup); } else if (isBeekeeperRole) { const hatWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.6 }); const veilMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, transparent: true, opacity: 0.58, roughness: 0.8 }); addBox(0.96, 0.06, 0.96, 0, 0.26, 0, hatWhite, headGroup); addBox(0.62, 0.20, 0.62, 0, 0.38, 0, hatWhite, headGroup); addBox(0.66, 0.56, 0.66, 0, -0.04, 0, veilMat, headGroup); } else if (isSpiderManRole) { const maskRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }); addBox(0.59, 0.59, 0.59, 0, 0.01, 0, maskRed, headGroup); addBox(0.22, 0.16, 0.04, -0.13, 0.05, 0.295, darkMat, headGroup); addBox(0.22, 0.16, 0.04, 0.13, 0.05, 0.295, darkMat, headGroup); addBox(0.15, 0.11, 0.05, -0.13, 0.05, 0.302, whiteMat, headGroup); addBox(0.15, 0.11, 0.05, 0.13, 0.05, 0.302, whiteMat, headGroup); } else if (isPtCoachRole) { const ptBlack = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }); const ptCharcoal = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }); const ptGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.72, roughness: 0.22 }); const ptSkin = new THREE.MeshStandardMaterial({ color: 0xe8a87c, roughness: 0.55 }); const ptChrome = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.88, roughness: 0.15 }); /* Stylish spiky hair + sporty black-and-gold headband + sleek dark shades */ addBox(0.58, 0.14, 0.58, 0, 0.28, 0, darkMat, headGroup); addBox(0.14, 0.14, 0.14, -0.16, 0.38, 0.08, darkMat, headGroup); addBox(0.16, 0.18, 0.16, 0, 0.40, 0.10, darkMat, headGroup); addBox(0.14, 0.15, 0.14, 0.16, 0.38, 0.06, darkMat, headGroup); addBox(0.14, 0.12, 0.14, -0.08, 0.37, -0.12, darkMat, headGroup); addBox(0.14, 0.12, 0.14, 0.10, 0.37, -0.12, darkMat, headGroup); addBox(0.61, 0.09, 0.61, 0, 0.19, 0, ptBlack, headGroup); addBox(0.62, 0.035, 0.62, 0, 0.195, 0, ptGold, headGroup); addBox(0.54, 0.12, 0.07, 0, 0.05, 0.295, darkMat, headGroup); addBox(0.56, 0.03, 0.04, 0, 0.09, 0.30, ptGold, headGroup); /* Dramatic V-taper upper torso: broad chest + lats + traps + sleeveless black & neon-gold tank */ addBox(0.96, 0.44, 0.50, 0, 1.08, 0.02, ptBlack, g); addBox(0.46, 0.12, 0.34, 0, 1.33, 0, ptSkin, g); /* Sculpted 3D pecs & neon-gold tank trim + gold chain/whistle */ addBox(0.38, 0.22, 0.12, -0.21, 1.12, 0.26, ptCharcoal, g); addBox(0.38, 0.22, 0.12, 0.21, 1.12, 0.26, ptCharcoal, g); addBox(0.10, 0.44, 0.52, -0.34, 1.08, 0.02, ptGold, g); addBox(0.10, 0.44, 0.52, 0.34, 1.08, 0.02, ptGold, g); addBox(0.58, 0.045, 0.05, 0, 1.24, 0.285, ptGold, g); addBox(0.09, 0.11, 0.06, 0, 1.05, 0.31, ptGold, g); /* Sculpted 6-pack abs relief + narrow waist lifting belt with gold buckle */ [-0.11, 0.11].forEach((ax) => { [0.92, 0.83, 0.75].forEach((ay) => { addBox(0.16, 0.065, 0.06, ax, ay, 0.20, ptCharcoal, g); }); }); addBox(0.58, 0.14, 0.40, 0, 0.69, 0, ptBlack, g); addBox(0.60, 0.035, 0.41, 0, 0.74, 0, ptGold, g); addBox(0.20, 0.11, 0.06, 0, 0.69, 0.21, ptGold, g); /* Massive bare muscular arms: boulder deltoids + bulging biceps + forearms + black/gold wrist wraps */ [leftArmPivot, rightArmPivot].forEach((ap) => { addBox(0.34, 0.30, 0.34, 0, -0.04, 0, ptSkin, ap); addBox(0.30, 0.24, 0.30, 0, -0.24, 0.02, ptSkin, ap); addBox(0.24, 0.22, 0.24, 0, -0.44, 0, ptSkin, ap); addBox(0.26, 0.09, 0.26, 0, -0.47, 0, ptBlack, ap); addBox(0.27, 0.03, 0.27, 0, -0.47, 0, ptGold, ap); }); /* Chrome & gold dumbbell in right hand */ const ptDb = new THREE.Group(); ptDb.position.set(0, -0.58, 0.08); addBox(0.07, 0.07, 0.34, 0, 0, 0, ptChrome, ptDb); addBox(0.18, 0.18, 0.07, 0, 0, -0.15, ptBlack, ptDb); addBox(0.19, 0.19, 0.025, 0, 0, -0.15, ptGold, ptDb); addBox(0.18, 0.18, 0.07, 0, 0, 0.15, ptBlack, ptDb); addBox(0.19, 0.19, 0.025, 0, 0, 0.15, ptGold, ptDb); rightArmPivot.add(ptDb); } else if (isAstronomerRole) { const astNavy = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.5 }); const astGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.4, metalness: 0.7, roughness: 0.25 }); const astLens = new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, roughness: 0.1 }); /* Navy beret/cap with gold star badge + round glasses + gold star coat pin */ addBox(0.64, 0.12, 0.64, 0, 0.27, -0.02, astNavy, headGroup); addBox(0.56, 0.09, 0.56, 0, 0.35, -0.02, astNavy, headGroup); addBox(0.10, 0.10, 0.04, 0, 0.30, 0.31, astGold, headGroup); addBox(0.16, 0.13, 0.03, -0.12, 0.04, 0.296, astGold, headGroup); addBox(0.16, 0.13, 0.03, 0.12, 0.04, 0.296, astGold, headGroup); addBox(0.11, 0.09, 0.035, -0.12, 0.04, 0.299, astLens, headGroup); addBox(0.11, 0.09, 0.035, 0.12, 0.04, 0.299, astLens, headGroup); addBox(0.10, 0.025, 0.03, 0, 0.05, 0.296, astGold, headGroup); addBox(0.12, 0.12, 0.04, -0.18, 1.08, 0.215, astGold, g); addBox(0.70, 0.07, 0.42, 0, 0.66, 0, astGold, g); } else if (isCoolingTowerRole) { const ctWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 }); const ctCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.85, roughness: 0.2 }); const ctSteel = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.25 }); addBox(0.64, 0.22, 0.64, 0, 0.24, 0, ctWhite, headGroup); addBox(0.68, 0.06, 0.14, 0, 0.15, 0.28, ctWhite, headGroup); addBox(0.48, 0.14, 0.06, 0, 0.06, 0.295, ctCyan, headGroup); addBox(0.42, 0.46, 0.22, 0, 0.96, -0.26, ctSteel, g); addBox(0.12, 0.34, 0.12, -0.11, 0.98, -0.34, ctCyan, g); addBox(0.12, 0.34, 0.12, 0.11, 0.98, -0.34, ctCyan, g); addBox(0.08, 0.08, 0.34, 0, -0.50, 0.16, ctSteel, rightArmPivot); } else if (isSteelMillRole) { const smAlum = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.78, roughness: 0.22 }); const smGold = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.55, metalness: 0.85, roughness: 0.15 }); const smOrange = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.6 }); addBox(0.66, 0.36, 0.66, 0, 0.16, 0, smAlum, headGroup); addBox(0.50, 0.20, 0.06, 0, 0.06, 0.31, smGold, headGroup); addBox(0.58, 0.54, 0.06, 0, 0.88, 0.22, smOrange, g); addBox(0.07, 0.07, 0.44, 0, -0.50, 0.20, smAlum, rightArmPivot); } else if (isLifeguardRole) { const lgRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 }); const lgYellow = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }); addBox(0.62, 0.12, 0.62, 0, 0.22, 0, lgRed, headGroup); addBox(0.66, 0.05, 0.22, 0, 0.18, 0.28, lgYellow, headGroup); addBox(0.48, 0.11, 0.05, 0, 0.05, 0.295, darkMat, headGroup); addBox(0.10, 0.10, 0.05, 0, 1.08, 0.215, lgYellow, g); addBox(0.16, 0.44, 0.12, 0, -0.46, 0.16, lgRed, rightArmPivot); } else if (isWelderRole) { const wMask = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.65 }); const wVisor = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.55, roughness: 0.12 }); const wLeather = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 }); const wPipe = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.82, roughness: 0.25 }); const wRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }); /* Auto-darkening welding helmet + glowing blue arc visor + leather apron + welding gloves + pipe wrench */ addBox(0.62, 0.24, 0.62, 0, 0.24, 0, wMask, headGroup); addBox(0.64, 0.48, 0.12, 0, -0.02, 0.28, wMask, headGroup); addBox(0.46, 0.14, 0.06, 0, 0.06, 0.325, wVisor, headGroup); addBox(0.56, 0.58, 0.06, 0, 0.88, 0.215, wLeather, g); addBox(0.70, 0.08, 0.42, 0, 0.64, 0, accMat, g); addBox(0.22, 0.22, 0.22, 0, -0.49, 0, wLeather, leftArmPivot); addBox(0.22, 0.22, 0.22, 0, -0.49, 0, wLeather, rightArmPivot); const pwGroup = new THREE.Group(); pwGroup.position.set(0.02, -0.50, 0.14); pwGroup.rotation.x = 0.45; addBox(0.06, 0.56, 0.05, 0, 0.14, 0, wRed, pwGroup); addBox(0.18, 0.12, 0.06, 0, 0.42, 0, wPipe, pwGroup); rightArmPivot.add(pwGroup); } else if (isRollerRole) { const rPink = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.45 }); const rCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.55 }); addBox(0.62, 0.08, 0.62, 0, 0.22, 0, rCyan, headGroup); addBox(0.50, 0.11, 0.06, 0, 0.06, 0.295, rPink, headGroup); addBox(0.10, 0.22, 0.22, -0.34, 0.05, 0, rCyan, headGroup); addBox(0.10, 0.22, 0.22, 0.34, 0.05, 0, rCyan, headGroup); addBox(0.24, 0.08, 0.34, 0, -0.58, 0.04, rPink, leftLegPivot); addBox(0.24, 0.08, 0.34, 0, -0.58, 0.04, rPink, rightLegPivot); } else if (isLibrarianRole) { const lbBrown = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.7 }); const lbGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.6, roughness: 0.3 }); const lbBook = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.6 }); addBox(0.20, 0.12, 0.04, -0.12, 0.05, 0.295, lbGold, headGroup); addBox(0.20, 0.12, 0.04, 0.12, 0.05, 0.295, lbGold, headGroup); addBox(0.16, 0.08, 0.04, 0, 1.18, 0.215, new THREE.MeshStandardMaterial({ color: 0xdc2626 }), g); addBox(0.10, 0.28, 0.22, 0, -0.46, 0.14, lbBook, rightArmPivot); addBox(0.60, 0.14, 0.60, 0, 0.24, 0, lbBrown, headGroup); } else if (isBlacksmithRole) { const bsLeather = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.8 }); const bsIron = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.8, roughness: 0.25 }); const bsRed = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }); addBox(0.60, 0.08, 0.60, 0, 0.18, 0, bsRed, headGroup); addBox(0.56, 0.58, 0.06, 0, 0.86, 0.22, bsLeather, g); addBox(0.06, 0.06, 0.42, 0, -0.48, 0.18, bsLeather, rightArmPivot); addBox(0.20, 0.14, 0.14, 0, -0.48, 0.38, bsIron, rightArmPivot); } else if (isMissileRole) { const msRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }); const msCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.8 }); const msVest = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.6 }); addBox(0.62, 0.14, 0.62, 0, 0.25, 0, msRed, headGroup); addBox(0.48, 0.12, 0.06, 0, 0.06, 0.295, msCyan, headGroup); addBox(0.62, 0.46, 0.44, 0, 0.96, 0, msVest, g); addBox(0.22, 0.16, 0.04, 0, -0.46, 0.18, msCyan, rightArmPivot); } else if (isGugakRole) { const ggBlack = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.55 }); const ggGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35, metalness: 0.5 }); const ggRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }); const ggWood = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 }); addBox(0.92, 0.05, 0.92, 0, 0.26, 0, ggBlack, headGroup); addBox(0.46, 0.24, 0.46, 0, 0.40, 0, ggBlack, headGroup); addBox(0.22, 0.08, 0.05, 0.10, 1.06, 0.22, ggRed, g); addBox(0.70, 0.07, 0.43, 0, 0.68, 0, ggGold, g); addBox(0.05, 0.05, 0.42, 0, -0.48, 0.18, ggWood, rightArmPivot); } else if (isMangaCafeRole) { const mcApron = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 }); const mcGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 }); const mcComic = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.5 }); addBox(0.58, 0.14, 0.58, 0, 0.25, 0, darkMat, headGroup); addBox(0.18, 0.11, 0.04, -0.12, 0.05, 0.295, mcGold, headGroup); addBox(0.18, 0.11, 0.04, 0.12, 0.05, 0.295, mcGold, headGroup); addBox(0.58, 0.56, 0.06, 0, 0.86, 0.22, mcApron, g); addBox(0.10, 0.26, 0.20, 0, -0.46, 0.14, mcComic, rightArmPivot); } else if (isTmdRole) { const tmWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }); const tmCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.85 }); const tmStripe = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xeab308, emissiveIntensity: 0.45 }); addBox(0.64, 0.22, 0.64, 0, 0.24, 0, tmWhite, headGroup); addBox(0.68, 0.06, 0.14, 0, 0.15, 0.28, tmWhite, headGroup); addBox(0.16, 0.09, 0.06, 0, 0.26, 0.32, tmCyan, headGroup); addBox(0.71, 0.07, 0.43, 0, 1.04, 0, tmStripe, g); addBox(0.71, 0.07, 0.43, 0, 0.84, 0, tmStripe, g); addBox(0.22, 0.16, 0.04, 0, -0.46, 0.18, tmCyan, rightArmPivot); } else if (isBilliardRole) { const blBow = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }); const blCue = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 }); const blTip = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35 }); addBox(0.58, 0.13, 0.58, 0, 0.25, 0, darkMat, headGroup); addBox(0.20, 0.08, 0.04, 0, 1.18, 0.215, blBow, g); addBox(0.18, 0.26, 0.04, 0, 1.02, 0.212, whiteMat, g); const cueStick = new THREE.Group(); cueStick.position.set(0.02, -0.48, 0.16); cueStick.rotation.x = 0.25; addBox(0.045, 1.35, 0.045, 0, 0.32, 0, blCue, cueStick); addBox(0.048, 0.08, 0.048, 0, 0.99, 0, blTip, cueStick); rightArmPivot.add(cueStick); } else if (isPresidentRole) { const prTie = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }); const prGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.8, roughness: 0.2 }); const prFolder = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4 }); addBox(0.58, 0.14, 0.58, 0, 0.26, 0, darkMat, headGroup); addBox(0.60, 0.08, 0.20, 0, 0.22, 0.20, darkMat, headGroup); addBox(0.18, 0.30, 0.03, 0, 1.08, 0.212, whiteMat, g); addBox(0.07, 0.34, 0.04, 0, 1.02, 0.218, prTie, g); addBox(0.08, 0.08, 0.04, -0.18, 1.12, 0.218, prGold, g); addBox(0.08, 0.28, 0.22, 0, -0.46, 0.15, prFolder, rightArmPivot); addBox(0.09, 0.06, 0.06, 0, -0.44, 0.25, prGold, rightArmPivot); } else if (isBaseballRole) { const bbRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }); const bbBat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.6 }); addBox(0.60, 0.18, 0.60, 0, 0.24, 0, bbRed, headGroup); addBox(0.62, 0.05, 0.22, 0, 0.16, 0.30, bbRed, headGroup); addBox(0.10, 0.68, 0.04, 0, 0.92, 0.21, whiteMat, g); const bat = new THREE.Group(); bat.position.set(0.02, -0.48, 0.16); bat.rotation.x = 0.35; addBox(0.06, 0.95, 0.06, 0, 0.28, 0, bbBat, bat); addBox(0.10, 0.36, 0.10, 0, 0.58, 0, bbBat, bat); rightArmPivot.add(bat); } else if (isCosplayRole) { const csCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.55 }); const csPink = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 0.6 }); const csGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.5 }); addBox(0.62, 0.18, 0.62, 0, 0.25, 0, csCyan, headGroup); addBox(0.28, 0.12, 0.08, 0, 0.34, 0.24, csPink, headGroup); addBox(0.70, 0.08, 0.42, 0, 0.66, 0, csPink, g); addBox(0.05, 0.58, 0.05, 0, -0.30, 0.18, csGold, rightArmPivot); addBox(0.16, 0.16, 0.08, 0, -0.02, 0.18, csPink, rightArmPivot); } else if (isBathroomRole) { const btYel = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 }); const btRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.55 }); const btWood = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 }); addBox(0.58, 0.14, 0.58, 0, 0.25, 0, darkMat, headGroup); addBox(0.22, 0.22, 0.22, 0, -0.49, 0, btYel, leftArmPivot); addBox(0.22, 0.22, 0.22, 0, -0.49, 0, btYel, rightArmPivot); const plunger = new THREE.Group(); plunger.position.set(0.02, -0.48, 0.16); plunger.rotation.x = 0.3; addBox(0.05, 0.85, 0.05, 0, 0.22, 0, btWood, plunger); addBox(0.22, 0.16, 0.22, 0, 0.68, 0, btRed, plunger); rightArmPivot.add(plunger); } else if (isCafeRole) { const cfApron = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.7 }); const cfCap = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.55 }); const cfCup = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 }); addBox(0.60, 0.16, 0.60, 0, 0.24, 0, cfCap, headGroup); addBox(0.62, 0.05, 0.20, 0, 0.16, 0.28, cfCap, headGroup); addBox(0.58, 0.56, 0.06, 0, 0.86, 0.22, cfApron, g); addBox(0.14, 0.18, 0.14, 0, -0.46, 0.18, cfCup, rightArmPivot); } else if (isCommanderRole) { const cmOlive = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.55 }); const cmGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.82, roughness: 0.2 }); const cmDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }); addBox(0.66, 0.18, 0.66, 0, 0.26, 0, cmOlive, headGroup); addBox(0.66, 0.06, 0.22, 0, 0.16, 0.30, cmDark, headGroup); addBox(0.68, 0.05, 0.06, 0, 0.20, 0.32, cmGold, headGroup); addBox(0.12, 0.12, 0.04, 0, 0.28, 0.34, cmGold, headGroup); addBox(0.22, 0.06, 0.22, -0.34, 1.30, 0, cmGold, g); addBox(0.22, 0.06, 0.22, 0.34, 1.30, 0, cmGold, g); addBox(0.20, 0.10, 0.04, -0.16, 1.08, 0.218, cmGold, g); addBox(0.70, 0.08, 0.43, 0, 0.66, 0, cmDark, g); addBox(0.14, 0.09, 0.05, 0, 0.66, 0.22, cmGold, g); const baton = new THREE.Group(); baton.position.set(0.02, -0.48, 0.16); baton.rotation.x = 0.4; addBox(0.05, 0.72, 0.05, 0, 0.22, 0, cmDark, baton); addBox(0.08, 0.10, 0.08, 0, 0.58, 0, cmGold, baton); rightArmPivot.add(baton); } else if (isSoloBarRole) { const sbSilver = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }); const sbRed = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.45 }); addBox(0.58, 0.14, 0.58, 0, 0.26, 0, darkMat, headGroup); addBox(0.18, 0.28, 0.04, 0, 1.05, 0.212, whiteMat, g); addBox(0.18, 0.08, 0.04, 0, 1.18, 0.218, sbRed, g); addBox(0.12, 0.28, 0.12, 0, -0.44, 0.18, sbSilver, rightArmPivot); } else if (isWrestlingRole) { const wrGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.5, metalness: 0.8 }); addBox(0.60, 0.10, 0.60, 0, 0.20, 0, wrGold, headGroup); addBox(0.72, 0.16, 0.44, 0, 0.68, 0, darkMat, g); addBox(0.28, 0.18, 0.08, 0, 0.68, 0.23, wrGold, g); } else if (isClubRole) { const clPink = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.0 }); const clCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.0 }); addBox(0.64, 0.08, 0.12, 0, 0.34, 0, darkMat, headGroup); addBox(0.10, 0.24, 0.22, -0.34, 0.05, 0, clPink, headGroup); addBox(0.10, 0.24, 0.22, 0.34, 0.05, 0, clCyan, headGroup); addBox(0.50, 0.12, 0.06, 0, 0.05, 0.295, clCyan, headGroup); } else if (isAquariumRole) { const aqCyan = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.7 }); addBox(0.60, 0.16, 0.60, 0, 0.24, 0, new THREE.MeshStandardMaterial({ color: 0x0284c7 }), headGroup); addBox(0.18, 0.10, 0.04, -0.16, 1.08, 0.215, aqCyan, g); addBox(0.18, 0.24, 0.04, 0, -0.46, 0.16, aqCyan, rightArmPivot); } else if (isReptileRole) { const rpHat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.78 }); const rpGecko = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.4 }); addBox(0.86, 0.06, 0.86, 0, 0.24, 0, rpHat, headGroup); addBox(0.56, 0.18, 0.56, 0, 0.35, 0, rpHat, headGroup); addBox(0.12, 0.10, 0.28, 0, -0.42, 0.20, rpGecko, rightArmPivot); } else if (isTankSoldierRole) { const tkHelm = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45 }); const tkGog = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 }); const tkVest = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.65 }); addBox(0.64, 0.28, 0.64, 0, 0.22, 0, tkHelm, headGroup); addBox(0.46, 0.12, 0.06, 0, 0.08, 0.30, tkGog, headGroup); addBox(0.64, 0.46, 0.44, 0, 0.96, 0, tkVest, g); addBox(0.14, 0.26, 0.10, 0, -0.44, 0.18, tkHelm, rightArmPivot); } else { const helmColor = isNuclearRole ? 0xfacc15 : (mode === 'civil' ? 0xfacc15 : 0x334155); const helmMat = new THREE.MeshStandardMaterial({ color: helmColor, roughness: 0.5 }); addBox(0.62, 0.22, 0.62, 0, 0.24, 0, helmMat, headGroup); addBox(0.66, 0.06, 0.12, 0, 0.15, 0.28, helmMat, headGroup); if (isNuclearRole) addBox(0.10, 0.08, 0.04, 0, 0.24, 0.31, darkMat, headGroup); } g.add(headGroup); if (opts.scale && opts.scale !== 1) g.scale.setScalar(opts.scale); else if (isPtCoachRole) g.scale.setScalar(1.08); if (opts.tag) { const sp = makeSprite(opts.tag, '#ffffff', 'rgba(15,23,42,0.78)', 2.1); sp.position.set(0, 2.55, 0); g.add(sp); } g.userData = { headGroup, torso, leftArmPivot, rightArmPivot, leftLegPivot, rightLegPivot }; return g; } function makeChar(colorHex, tag, mode) {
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
    function addLockedHologram(parent, w, h, d, yBase, isGiant) {
      const hex = isGiant ? 0xf59e0b : 0x22d3ee;
      const holoWire = new THREE.MeshBasicMaterial({ color: hex, wireframe: true, transparent: true, opacity: 0.34 });
      const holoFill = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.08, side: THREE.DoubleSide, depthWrite: false });
      const holoRingMat = new THREE.MeshBasicMaterial({ color: hex, transparent: true, opacity: 0.65, side: THREE.DoubleSide, depthWrite: false });
      const hg = new THREE.Group();
      hg.position.set(0, yBase, 0);
      const outer = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), holoWire);
      outer.position.y = h * 0.5;
      hg.add(outer);
      const inner = new THREE.Mesh(new THREE.CylinderGeometry(Math.min(w, d) * 0.28, Math.min(w, d) * 0.34, h * 0.72, 8), holoWire);
      inner.position.y = h * 0.42;
      hg.add(inner);
      const fill = new THREE.Mesh(new THREE.BoxGeometry(w * 0.96, h * 0.96, d * 0.96), holoFill);
      fill.position.y = h * 0.5;
      hg.add(fill);
      const scanRing = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.98, d * 0.98), holoRingMat);
      scanRing.rotation.x = -Math.PI * 0.5;
      scanRing.position.y = 0.2;
      hg.add(scanRing);
      parent.add(hg);
      gymAnimators.push({ type: 'holoScan', mesh: scanRing, core: inner, minY: 0.15, maxY: h - 0.15, phase: Math.random() * Math.PI * 2 });
    }
    const structMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, wireframe: true, transparent: true, opacity: 0.45 });
    if (!unlocked) {
      const isGiant = z.req >= 2000;
      addLockedHologram(zg, 5.4, 3.9, 5.4, 0.05, isGiant);
      const sCount = isGiant ? 1 : (z.req === 500 ? 2 : 1); const eyeCol = isGiant ? 0xef4444 : 0xf59e0b; for (let si = 0; si < sCount; si++) { const se = makeShadowEntity(isGiant, eyeCol); const ox = sCount > 1 ? (si === 0 ? -0.9 : 0.9) : 0; se.group.position.set(ox, 0.46, 0); zg.add(se.group); shadowEntities.push({ ...se, baseX: ox, baseZ: 0, rangeX: 1.4, rangeZ: 1.4, speed: isGiant ? 0.25 : 0.55 + si * 0.15, phase: Math.random() * Math.PI * 2, blinkTimer: 1.5 + Math.random() * 3.0, glanceTimer: 2.0 + Math.random() * 4.0 }); }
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
    } else if (z.type === 'field') {
      const oliveTent = new THREE.MeshStandardMaterial({ color: 0x3f4e3c, roughness: 0.85, metalness: 0.1 });
      const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.55 });
      const cyanGlow = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.25 });
      const sandMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
      // 야전 지휘 천막 + 경사 지붕
      addPart(new THREE.BoxGeometry(4.4, 1.8, 3.2), oliveTent, 0, 1.35, -0.3);
      addPart(new THREE.ConeGeometry(3.2, 1.15, 4), oliveTent, 0, 2.75, -0.3, 0, Math.PI / 4, 0);
      addPart(new THREE.BoxGeometry(1.4, 1.2, 0.15), darkSteel, 0, 1.05, 1.32);
      addPart(new THREE.BoxGeometry(3.8, 0.14, 0.16), cyanGlow, 0, 2.15, 1.32);
      // 외곽 사낭/헤스코 방호벽
      [[-3.6, 2.4, 0], [3.6, 2.4, 0], [-3.6, -2.8, 0], [3.6, -2.8, 0], [-4.8, 0, Math.PI / 2], [4.8, 0, Math.PI / 2]].forEach(([bx, bz, ry]) => {
        addPart(new THREE.BoxGeometry(2.4, 0.85, 0.65), sandMat, bx, 0.85, bz, 0, ry, 0);
      });
      // 이동식 통신 안테나 + 보급 상자 + 서치라이트
      addPart(new THREE.CylinderGeometry(0.08, 0.12, 3.6, 6), darkSteel, 2.6, 2.25, -1.5);
      addPart(new THREE.SphereGeometry(0.16, 8, 8), cyanGlow, 2.6, 4.1, -1.5);
      addPart(new THREE.BoxGeometry(1.1, 0.75, 0.9), darkSteel, -2.6, 0.82, 1.1);
      addPart(new THREE.BoxGeometry(0.9, 0.6, 0.8), oliveTent, -2.3, 1.48, 1.0);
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

        const cap = z.cap || 8; const filled = unlocked ? getZoneFilled(z, state.roster) : 0; const badge = z.isFieldCamp ? `[긴급 증축 · ${filled}명 배치] 클릭 입장` : (unlocked ? (filled < cap ? `[모집중 · ${filled}/${cap}] 클릭 입장` : `[마감 · ${cap}/${cap}] 클릭 구경`) : `[🔒 ${z.req.toLocaleString()}명 해금]`);
        const lblColor = z.isFieldCamp ? '#38bdf8' : (unlocked ? (filled < cap ? '#facc15' : '#f97316') : '#94a3b8'); const lbl = makeSprite(unlocked ? `${z.name} · ${badge}` : `🔒 [${z.name} · ${z.req.toLocaleString()}명 해금]`, lblColor);
        lbl.position.y = 7.2;
        zg.add(lbl);

        worldGroup.add(zg);
      });

    
    }

    function buildCivilExterior(state) {
      const zones = ZONES_BY_MODE.civil;

      // 1. 지상부 (y = +9.8): EP.18 지상 대평원 디오라마 (푸른 초원 + 강 + 다리 + 언덕 천문대·냉각탑 + 강가 농장·양봉장 + 건담 발사대 + ⑤ 지상 강화 방호 돔)
      const surfaceSlab = new THREE.Mesh(
        new THREE.BoxGeometry(36, 0.45, 14),
        new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.88 })
      );
      surfaceSlab.position.set(0.5, 9.78, 0);
      surfaceSlab.receiveShadow = true;
      worldGroup.add(surfaceSlab);

      const soilEdge = new THREE.Mesh(
        new THREE.BoxGeometry(36.1, 0.22, 14.1),
        new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.95 })
      );
      soilEdge.position.set(0.5, 9.56, 0);
      worldGroup.add(soilEdge);

      // 흐르는 푸른 강 + 원목 다리
      const riverMesh = new THREE.Mesh(
        new THREE.BoxGeometry(3.2, 0.08, 14.04),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.25, roughness: 0.2 })
      );
      riverMesh.position.set(-10.8, 9.99, 0);
      worldGroup.add(riverMesh);
      const bridgeDeck = new THREE.Mesh(
        new THREE.BoxGeometry(4.0, 0.16, 2.2),
        new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 })
      );
      bridgeDeck.position.set(-10.8, 10.12, 1.2);
      worldGroup.add(bridgeDeck);

      // 좌측 언덕 위 천문대 돔 (@minjun_325_) + 쌍둥이 대형냉각탑 (@se.ri.thy_)
      const hill1 = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.75, 4.6), new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }));
      hill1.position.set(-6.4, 10.35, -3.6);
      worldGroup.add(hill1);
      const obsBase = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.05, 0.95, 12), new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 }));
      obsBase.position.set(-7.8, 11.2, -3.6);
      worldGroup.add(obsBase);
      const obsDome = new THREE.Mesh(new THREE.SphereGeometry(0.96, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
      obsDome.position.set(-7.8, 11.65, -3.6);
      worldGroup.add(obsDome);
      const obsScope = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 1.1, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 }));
      obsScope.rotation.z = -0.65;
      obsScope.position.set(-7.25, 12.15, -3.6);
      worldGroup.add(obsScope);

      // 대평원 하늘 위 픽셀 구름 3덩이
      const cloudMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72 });
      [[-11, 15.2, -4.5], [-1, 16.0, -5.2], [9, 15.4, -4.2]].forEach(([cx, cy, cz]) => {
        const cl = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.55, 1.3), cloudMat);
        cl.position.set(cx, cy, cz); worldGroup.add(cl);
        const clTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 1.0), cloudMat);
        clTop.position.set(cx + 0.3, cy + 0.42, cz); worldGroup.add(clTop);
      });

      [-4.9, -3.6].forEach((cx) => {
        const ctLow = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.74, 1.25, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.65 }));
        ctLow.position.set(cx, 11.32, -3.8);
        worldGroup.add(ctLow);
        const ctTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.42, 0.72, 12), new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.55 }));
        ctTop.position.set(cx, 12.28, -3.8);
        worldGroup.add(ctTop);
        const ctRing = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.55, 0.16, 12), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 }));
        ctRing.position.set(cx, 12.56, -3.8);
        worldGroup.add(ctRing);
        [12.95, 13.45].forEach((sy, si) => {
          const steam = new THREE.Mesh(new THREE.BoxGeometry(0.44 - si * 0.1, 0.34, 0.44 - si * 0.1), new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.78 - si * 0.2 }));
          steam.position.set(cx + (si * 0.12), sy, -3.8);
          worldGroup.add(steam);
        });
      });

      // 강가 대농장 (@jeongseoyong490) + 꽃밭 양봉장 (@lji.an0925)
      const farmSoil = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.08, 3.6), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 }));
      farmSoil.position.set(-14.6, 10.04, 1.8);
      worldGroup.add(farmSoil);
      for (let ri = -1; ri <= 1; ri++) {
        const crop = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.28, 0.36), new THREE.MeshStandardMaterial({ color: ri === 0 ? 0xfacc15 : 0x4ade80, roughness: 0.75 }));
        crop.position.set(-14.6, 10.22, 1.8 + ri * 0.9);
        worldGroup.add(crop);
      }
      const farmHouse = new THREE.Mesh(new THREE.BoxGeometry(1.5, 1.1, 1.3), new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.7 }));
      farmHouse.position.set(-14.6, 10.55, -2.5);
      worldGroup.add(farmHouse);
      const barnRoof = new THREE.Mesh(new THREE.ConeGeometry(1.15, 0.75, 4), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.75 }));
      barnRoof.rotation.y = Math.PI * 0.25;
      barnRoof.position.set(-14.6, 11.46, -2.5);
      worldGroup.add(barnRoof);
      // 미니 풍차
      const wmBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.32, 1.5, 8), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.7 }));
      wmBase.position.set(-12.8, 10.75, -2.4);
      worldGroup.add(wmBase);
      const wmBlade1 = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.15, 0.05), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      wmBlade1.position.set(-12.8, 11.35, -2.12); wmBlade1.rotation.z = 0.4; worldGroup.add(wmBlade1);
      const wmBlade2 = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.14, 0.05), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
      wmBlade2.position.set(-12.8, 11.35, -2.12); wmBlade2.rotation.z = 0.4; worldGroup.add(wmBlade2);

      [-15.0, -14.1].forEach((hx) => {
        const hive = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.55, 0.45), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.55 }));
        hive.position.set(hx, 10.28, -0.6);
        worldGroup.add(hive);
      });
      [0xf472b6, 0xfacc15, 0x38bdf8, 0xfb7185].forEach((fc, fi) => {
        const fl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: fc }));
        fl.position.set(-13.3 - (fi % 2) * 0.4, 10.08, -0.9 + Math.floor(fi / 2) * 0.55);
        worldGroup.add(fl);
      });

      // 우측 고디테일 건담 지상 발사대 (@is_this_gyu) + 픽셀 숲
      const padBase = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 3.4), new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 }));
      padBase.position.set(7.2, 10.11, -3.5);
      worldGroup.add(padBase);
      const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.4, 0.42), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
      gantry.position.set(5.8, 11.8, -4.3);
      worldGroup.add(gantry);
      const gBridge = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.25, 0.45), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 }));
      gBridge.position.set(7.0, 13.35, -4.3);
      worldGroup.add(gBridge);
      [-0.3, 0.3].forEach((fx) => {
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.5), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
        foot.position.set(7.2 + fx, 10.3, -3.42); worldGroup.add(foot);
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.85, 0.32), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        leg.position.set(7.2 + fx, 10.8, -3.5); worldGroup.add(leg);
      });
      const gBody = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.35, 0.55), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 }));
      gBody.position.set(7.2, 11.35, -3.5);
      worldGroup.add(gBody);
      const gChest = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.62), new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.4 }));
      gChest.position.set(7.2, 11.82, -3.5);
      worldGroup.add(gChest);
      const gCockpit = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.35, 0.66), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
      gCockpit.position.set(7.2, 11.72, -3.5);
      worldGroup.add(gCockpit);
      [-0.68, 0.68].forEach((ax) => {
        const arm = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.95, 0.36), new THREE.MeshStandardMaterial({ color: 0xf8fafc }));
        arm.position.set(7.2 + ax, 11.65, -3.5); worldGroup.add(arm);
      });
      const gShield = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.05, 0.58), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
      gShield.position.set(7.2 - 0.9, 11.65, -3.4); worldGroup.add(gShield);
      const gSaber = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.1, 0.09), new THREE.MeshBasicMaterial({ color: 0xf472b6 }));
      gSaber.rotation.x = 0.55; gSaber.position.set(7.2 + 0.72, 11.65, -2.95); worldGroup.add(gSaber);
      const gHead = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.45, 0.45), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 }));
      gHead.position.set(7.2, 12.38, -3.5);
      worldGroup.add(gHead);
      const gVfin = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.14, 0.12), new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35 }));
      gVfin.position.set(7.2, 12.64, -3.32);
      worldGroup.add(gVfin);

      // 다단 픽셀 나무들 (대평원 숲)
      const trunkMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9 });
      const leafMat1 = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.85 });
      const leafMat2 = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });
      [[10.6, -4.2], [12.4, -3.1], [11.5, -5.2], [-15.8, -4.5], [-13.2, -4.8], [4.2, -4.8]].forEach(([tx, tz]) => {
        const tr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.9, 0.32), trunkMat);
        tr.position.set(tx, 10.45, tz);
        worldGroup.add(tr);
        const lf1 = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.72, 1.25), leafMat1);
        lf1.position.set(tx, 11.15, tz);
        worldGroup.add(lf1);
        const lf2 = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.58, 0.82), leafMat2);
        lf2.position.set(tx, 11.75, tz);
        worldGroup.add(lf2);
      });

      // ⑤ 지상 강화 방호 돔 (5,000명 해금 시 반구형 콘크리트 돔, 미해금 시 와이어프레임)
      const c5Zone = zones.find((z) => z.id === 'c5') || zones[zones.length - 1];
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

      // 4. 지상 임시 작업장(c0, 지표면 y=+10.0) + 수직 적층 지하 5대 구역 (Y축 배치, 모두 Raycaster 클릭 대상)
      zones.forEach((z, idx) => {
        const unlocked = state.members >= z.req;

        if (z.isFieldCamp) {
          // 🚧 지상 임시 작업장: 실제 지표면(y = +10.0) 위에 야외 공사장·컨테이너·크레인으로 배치
          const zg = new THREE.Group();
          zg.position.set(z.pos[0], 10.0, z.pos[2]);

          const pad = new THREE.Mesh(
            new THREE.BoxGeometry(7.6, 0.16, 3.6),
            new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85 })
          );
          pad.position.set(0, 0.08, 0);
          pad.receiveShadow = true;
          zg.add(pad);

          const cyanMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.5, metalness: 0.25 });
          const roofMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.4 });
          const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45, metalness: 0.2 });
          const glowWin = new THREE.MeshBasicMaterial({ color: 0x7dd3fc });
          const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.6 });

          // 현장 컨테이너 사무실
          const container = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.55, 2.0), cyanMat);
          container.position.set(-1.5, 0.92, -0.35);
          container.castShadow = true;
          zg.add(container);
          const contRoof = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.14, 2.15), roofMat);
          contRoof.position.set(-1.5, 1.75, -0.35);
          zg.add(contRoof);
          [-2.3, -0.7].forEach((wx) => {
            const win = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.52, 0.08), glowWin);
            win.position.set(wx, 1.05, 0.68);
            zg.add(win);
          });

          // 지상 타워 크레인 마스트 + 붐
          const mast = new THREE.Mesh(new THREE.BoxGeometry(0.42, 3.8, 0.42), yellowMat);
          mast.position.set(2.3, 2.0, -0.5);
          mast.castShadow = true;
          zg.add(mast);
          const boom = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.28, 0.34), yellowMat);
          boom.position.set(1.2, 3.75, -0.5);
          zg.add(boom);
          const hook = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.1, 0.08), steelMat);
          hook.position.set(-0.3, 3.1, -0.5);
          zg.add(hook);

          // 적재된 H-빔 자재 + 노랑 안전 펜스
          [-0.4, 0.15, 0.7].forEach((bz) => {
            const beam = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.22, 0.22), steelMat);
            beam.position.set(1.3, 0.28, bz + 0.65);
            zg.add(beam);
          });
          [-3.7, 3.7].forEach((fx) => {
            const fence = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.55, 3.4), yellowMat);
            fence.position.set(fx, 0.42, 0);
            zg.add(fence);
          });
          const frontFence = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.16, 0.14), yellowMat);
          frontFence.position.set(0, 0.55, 1.72);
          zg.add(frontFence);

          const yardLight = new THREE.PointLight(0x38bdf8, 1.1, 12);
          yardLight.position.set(0, 3.2, 1.2);
          zg.add(yardLight);

          const hit = new THREE.Mesh(
            new THREE.BoxGeometry(8.2, 4.6, 4.4),
            new THREE.MeshBasicMaterial({ visible: false })
          );
          hit.position.set(0, 2.1, 0);
          hit.userData = { zone: z, unlocked: true };
          zg.add(hit);
          clickTargets.push(hit);

          const filled = getZoneFilled(z, state.roster);
          const lbl = makeSprite(`${z.name} · [긴급 증축 · ${filled}명 배치] 클릭 입장`, '#38bdf8', 'rgba(15,23,42,0.94)', 4.8);
          lbl.position.set(0, 5.1, 0.8);
          zg.add(lbl);

          worldGroup.add(zg);
          return;
        }

        const fy = z.pos[1];
        const zg = new THREE.Group();
        zg.position.set(0, fy, 0);

        const slab = new THREE.Mesh(
          new THREE.BoxGeometry(20, 0.35, 7),
          new THREE.MeshStandardMaterial({
            color: !unlocked ? 0x0b1120 : (z.type === 'core' ? 0x1e162b : z.type === 'b1f' ? 0x261e16 : z.type === 'b2f' ? 0x11201b : z.type === 'b3f' ? 0x0d1b26 : 0x1f110c),
            roughness: 0.78
          })
        );
        slab.position.set(0, -1.4, 0);
        slab.receiveShadow = true;
        zg.add(slab);

        const trimCol = !unlocked ? 0x334155 : (z.type === 'core' ? 0xfacc15 : z.type === 'b1f' ? 0x22d3ee : z.type === 'b2f' ? 0x10b981 : z.type === 'b3f' ? 0x06b6d4 : 0xf97316);
        const trim = new THREE.Mesh(
          new THREE.BoxGeometry(20, 0.16, 0.18),
          new THREE.MeshBasicMaterial({ color: trimCol })
        );
        trim.position.set(0, -1.28, 3.55);
        zg.add(trim);

        const backWallCol = !unlocked ? 0x090d16 : (z.type === 'core' ? 0x161120 : z.type === 'b1f' ? 0x2b2218 : z.type === 'b2f' ? 0x10221c : z.type === 'b3f' ? 0x0c1e2a : 0x24120c);
        const backWall = new THREE.Mesh(
          new THREE.BoxGeometry(20, 3.2, 0.25),
          new THREE.MeshStandardMaterial({ color: backWallCol, roughness: 0.88 })
        );
        backWall.position.set(0, 0.2, -3.2);
        zg.add(backWall);

        if (!unlocked) {
          // 잠금된 층: 내부는 어두운 미지의 격리 구역으로 가리되, 반투명 방탄 유리·강철 격자·레이저 봉인선 너머로 위협 개체(빛나는 눈)가 선명히 보이도록 연출!
          const glassMat = new THREE.MeshStandardMaterial({ color: 0x020617, transparent: true, opacity: 0.46, roughness: 0.15, metalness: 0.6, depthWrite: false });
          const barMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.78 });
          const isGiant = z.req >= 2000;
          const laserHex = isGiant ? 0xef4444 : 0xf59e0b;
          const laserMat = new THREE.MeshBasicMaterial({ color: laserHex, transparent: true, opacity: 0.75 });
          const glass = new THREE.Mesh(new THREE.PlaneGeometry(19.6, 3.16), glassMat);
          glass.position.set(0, 0.2, 3.46);
          zg.add(glass);
          // 전면 강철 격리 바 (넓은 간격으로 내부 위협 개체가 잘 보이게)
          [-9.6, -6.4, -3.2, 3.2, 6.4, 9.6].forEach((bx) => {
            const bar = new THREE.Mesh(new THREE.BoxGeometry(0.22, 3.2, 0.24), barMat);
            bar.position.set(bx, 0.2, 3.48);
            zg.add(bar);
          });
          // 상·하단 레이저 봉인 라인
          [-1.12, 1.52].forEach((ly) => {
            const laser = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.06, 0.08), laserMat);
            laser.position.set(0, ly, 3.52);
            zg.add(laser);
          });
          // 어두운 심층 위협 개체 (빛나는 눈으로 배회하는 실루엣 복구!)
          const sCount = isGiant ? 1 : (z.req === 500 ? 2 : 1);
          const eyeCol = isGiant ? 0xef4444 : 0xf59e0b;
          for (let si = 0; si < sCount; si++) {
            const se = makeShadowEntity(isGiant, eyeCol);
            const ox = sCount > 1 ? (si === 0 ? -3.4 : 3.4) : 0;
            se.group.position.set(ox, -1.22, 0.4);
            zg.add(se.group);
            shadowEntities.push({
              ...se, baseX: ox, baseZ: 0.4,
              rangeX: isGiant ? 4.8 : 3.2, rangeZ: 1.4,
              speed: isGiant ? 0.24 : 0.5 + si * 0.12,
              phase: Math.random() * Math.PI * 2,
              blinkTimer: 1.4 + Math.random() * 2.5,
              glanceTimer: 1.8 + Math.random() * 3.5
            });
          }
          const threatLight = new THREE.PointLight(eyeCol, 0.55, 10);
          threatLight.position.set(0, 0.2, 1.2);
          zg.add(threatLight);
        } else {
          const propMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5, metalness: 0.25 });
          const accentMat = new THREE.MeshStandardMaterial({ color: trimCol, emissive: trimCol, emissiveIntensity: 0.65 });

          if (z.type === 'core') {
            // ① 지하 1층 VIP 코어 (초호화 럭셔리 골드 VIP 라운지)
            const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.48, metalness: 0.85, roughness: 0.18 });
            const glowGold = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.2 });
            const velvetMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 });
            const marbleMat = new THREE.MeshStandardMaterial({ color: 0x2a1f3d, roughness: 0.35, metalness: 0.15 });
            // 로열 레드 카펫 + 양옆 골드 테두리 + 벨벳 로프 기둥
            const carpet = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.05, 1.8), velvetMat);
            carpet.position.set(0, -1.20, 1.1); zg.add(carpet);
            [-0.95, 0.95].forEach((cz) => {
              const cTrim = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.06, 0.12), goldMat);
              cTrim.position.set(0, -1.19, 1.1 + cz); zg.add(cTrim);
            });
            // 후면 아트데코 골드 패널 아치 (벽면 전체 고급 장식)
            [-7.2, -3.6, 0, 3.6, 7.2].forEach((ax) => {
              const panel = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.5, 0.14), marbleMat);
              panel.position.set(ax, 0.15, -3.02); zg.add(panel);
              const frame = new THREE.Mesh(new THREE.BoxGeometry(2.74, 2.64, 0.08), goldMat);
              frame.position.set(ax, 0.15, -3.06); zg.add(frame);
            });
            // 6주 대리석·골드 플루티드 기둥 + 상단 크라운 몰딩
            [-9.0, -5.4, -1.8, 1.8, 5.4, 9.0].forEach((px) => {
              const col = new THREE.Mesh(new THREE.BoxGeometry(0.46, 3.05, 0.46), marbleMat);
              col.position.set(px, 0.16, -2.55); zg.add(col);
              const capT = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.18, 0.62), goldMat);
              capT.position.set(px, 1.60, -2.55); zg.add(capT);
              const capB = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.22, 0.62), goldMat);
              capB.position.set(px, -1.16, -2.55); zg.add(capB);
            });
            const crownBar = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.18, 0.22), goldMat);
            crownBar.position.set(0, 1.68, -2.95); zg.add(crownBar);
            // 천장 대형 이중 링 크리스탈·골드 샹들리에 3기
            [-5.6, 0, 5.6].forEach((cx) => {
              const r1 = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 22), goldMat);
              r1.rotation.x = Math.PI / 2; r1.position.set(cx, 1.38, 0.2); zg.add(r1);
              const r2 = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.06, 8, 18), glowGold);
              r2.rotation.x = Math.PI / 2; r2.position.set(cx, 1.15, 0.2); zg.add(r2);
              const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), glowGold);
              gem.position.set(cx, 1.02, 0.2); zg.add(gem);
            });
            // 중앙 황금 홀로그램 벙커 지구본 + 좌우 VIP 라운지 소파
            const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 1.05, 0.68, 16), marbleMat);
            ped.position.set(0, -0.88, -0.8); zg.add(ped);
            const globe = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 1), glowGold);
            globe.position.set(0, -0.05, -0.8); zg.add(globe);
            [-6.4, 6.4].forEach((sx) => {
              const sofa = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.62, 1.1), velvetMat);
              sofa.position.set(sx, -0.90, -0.95); zg.add(sofa);
              const back = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.85, 0.28), velvetMat);
              back.position.set(sx, -0.58, -1.38); zg.add(back);
              const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.32, 0.72), goldMat);
              tbl.position.set(sx, -1.04, 0.15); zg.add(tbl);
            });
            const vipLight = new THREE.PointLight(0xfde047, 1.5, 18);
            vipLight.position.set(0, 0.9, 2.4); zg.add(vipLight);
          } else if (z.type === 'b1f') {
            // ② B2F 기초 구역 (고대드론 유적 · ANCIENT DRONE SANCTUM)
            const stoneMat = new THREE.MeshStandardMaterial({ color: 0x574838, roughness: 0.88 });
            const darkStone = new THREE.MeshStandardMaterial({ color: 0x3a2f24, roughness: 0.92 });
            const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.75, roughness: 0.28 });
            const runeCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.25 });
            const fireGlow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xea580c, emissiveIntensity: 1.15 });
            // 후면 계단식 고대 신전 아치 + 발광 룬 회로 라인
            const templeArch = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.75, 0.35), darkStone);
            templeArch.position.set(0, 0.15, -2.95); zg.add(templeArch);
            [-1.0, 1.0].forEach((ry) => {
              const circuit = new THREE.Mesh(new THREE.BoxGeometry(18.5, 0.08, 0.12), runeCyan);
              circuit.position.set(0, 0.2 + ry, -2.75); zg.add(circuit);
            });
            // 중앙 거대 고대드론 유물 콜로서스 (이중 청동 날개 + 발광 시안 코어 + 후광 링)
            const halo = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.07, 8, 22), runeCyan);
            halo.position.set(0, 0.35, -2.58); zg.add(halo);
            const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.92, 0), bronzeMat);
            core.position.set(0, 0.35, -2.42); zg.add(core);
            const eye = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 12), runeCyan);
            eye.position.set(0, 0.35, -1.92); zg.add(eye);
            [-1, 1].forEach((dir) => {
              const wTop = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.42, 0.24), bronzeMat);
              wTop.position.set(dir * 2.9, 0.75, -2.55); wTop.rotation.z = dir * 0.16; zg.add(wTop);
              const wBot = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.32, 0.22), stoneMat);
              wBot.position.set(dir * 2.5, 0.02, -2.55); wBot.rotation.z = dir * -0.12; zg.add(wBot);
              const rLine = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.09, 0.28), runeCyan);
              rLine.position.set(dir * 2.9, 0.75, -2.52); rLine.rotation.z = dir * 0.16; zg.add(rLine);
            });
            // 4주 고대 룬 석주 토템 + 화로
            [-8.4, -4.8, 4.8, 8.4].forEach((px) => {
              const totem = new THREE.Mesh(new THREE.BoxGeometry(0.82, 2.95, 0.82), stoneMat);
              totem.position.set(px, 0.12, -1.35); zg.add(totem);
              const band = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.18, 0.90), runeCyan);
              band.position.set(px, 0.65, -1.35); zg.add(band);
              const fire = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), fireGlow);
              fire.position.set(px, 1.48, -1.35); zg.add(fire);
            });
            const ancLight = new THREE.PointLight(0x22d3ee, 1.2, 16);
            ancLight.position.set(0, 0.8, 2.2); zg.add(ancLight);
            // 외관 단면 B2F 내부 순찰 고대드론 3기 (자유 비행)
            [
              { cx: -4.2, cz: -0.6, rx: 2.8, rz: 0.55, y: 0.55, speed: 0.55, phase: 0.0, zFreq: 1 },
              { cx: 0.0,  cz: -0.4, rx: 3.4, rz: 0.65, y: 0.85, speed: -0.48, phase: 2.1, zFreq: 2 },
              { cx: 4.2,  cz: -0.6, rx: 2.8, rz: 0.55, y: 0.45, speed: 0.62, phase: 4.2, zFreq: 1 },
            ].forEach((dp, idx) => {
              const drone = makeAncientDrone(0.72);
              drone.position.set(dp.cx, dp.y, dp.cz);
              drone.userData.interiorTarget = {
                kind: 'ancientDrone',
                mesh: drone,
                handle: `고대드론 순찰기 #${idx + 1}`,
                role: 'B2F 유적 정찰 드론',
                droneIdx: idx + 1,
                log: `🛰️ [고대드론 순찰 로그 #${idx + 1}] B3F 심해 대공동 공명 신호 감지 · 해독률 ${62 + idx * 7}%`
              };
              zg.add(drone);
              interiorClickTargets.push(drone);
              gymAnimators.push({
                type: 'ancientDronePatrol',
                mesh: drone,
                cx: dp.cx, cz: dp.cz, rx: dp.rx, rz: dp.rz,
                baseY: dp.y, speed: dp.speed, phase: dp.phase, zFreq: dp.zFreq,
              });
            });
          } else if (z.type === 'b2f') {
            // ③ B3F 확장 구역 (에메랄드 파워 코어 & H-빔 발전실)
            [-7.5, -3.8, 3.8, 7.5].forEach((px) => {
              const beam = new THREE.Mesh(new THREE.BoxGeometry(0.38, 3.0, 0.52), propMat);
              beam.position.set(px, 0.1, -2.1); zg.add(beam);
            });
            const busbar = new THREE.Mesh(new THREE.BoxGeometry(18.8, 0.14, 0.14), accentMat);
            busbar.position.set(0, 1.35, -2.85); zg.add(busbar);
            [-5.6, 5.6].forEach((px) => {
              const gen = new THREE.Mesh(new THREE.BoxGeometry(2.8, 1.55, 1.6), propMat);
              gen.position.set(px, -0.46, -0.6); zg.add(gen);
              const core = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.48, 1.8, 12), accentMat);
              core.rotation.z = Math.PI / 2; core.position.set(px, 0.48, -0.6); zg.add(core);
            });
            const emLight = new THREE.PointLight(0x10b981, 1.0, 15);
            emLight.position.set(0, 0.6, 2.0); zg.add(emLight);
          } else if (z.type === 'b3f') {
            // ④ B4F 심층 플랜트 (시안 바이오-아쿠아 수경농장·정수 파이프)
            [-6.2, 6.2].forEach((px) => {
              for (let lvl = 0; lvl < 3; lvl++) {
                const tray = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.18, 1.2), propMat);
                tray.position.set(px, -0.95 + lvl * 0.82, -1.3); zg.add(tray);
                const led = new THREE.Mesh(new THREE.BoxGeometry(3.8, 0.12, 0.42), accentMat);
                led.position.set(px, -0.78 + lvl * 0.82, -1.3); zg.add(led);
              }
              const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 5.2, 10), accentMat);
              pipe.rotation.z = Math.PI / 2; pipe.position.set(px, 1.15, -2.3); zg.add(pipe);
            });
            const aqLight = new THREE.PointLight(0x06b6d4, 1.0, 15);
            aqLight.position.set(0, 0.6, 2.0); zg.add(aqLight);
          } else if (z.type === 'dome') {
            // ⑤ B5F 타이탄 코어 & 지상 방호 돔 연동
            [-5.5, 5.5].forEach((px) => {
              const reactor = new THREE.Mesh(new THREE.OctahedronGeometry(0.98, 0), accentMat);
              reactor.position.set(px, 0.05, -0.8); zg.add(reactor);
              const ped = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.35, 0.65, 12), propMat);
              ped.position.set(px, -0.95, -0.8); zg.add(ped);
            });
            const tiLight = new THREE.PointLight(0xf97316, 1.1, 15);
            tiLight.position.set(0, 0.6, 2.0); zg.add(tiLight);
          }
        }

        const hit = new THREE.Mesh(
          new THREE.BoxGeometry(20, 3.4, 7),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        hit.position.set(0, 0, 0);
        hit.userData = { zone: z, unlocked };
        zg.add(hit);
        clickTargets.push(hit);

        const cap = z.cap || 8; const filled = unlocked ? getZoneFilled(z, state.roster) : 0; const badge = z.isFieldCamp ? `[긴급 증축 · ${filled}명 배치] 클릭 입장` : (unlocked ? (filled < cap ? `[모집중 · ${filled}/${cap}] 클릭 입장` : `[마감 · ${cap}/${cap}] 클릭 구경`) : `[🔒 ${z.req.toLocaleString()}명 해금]`);
        const lblColor = z.isFieldCamp ? '#38bdf8' : (unlocked ? (filled < cap ? '#facc15' : '#f97316') : '#94a3b8'); const lbl = makeSprite(unlocked ? `${z.name} · ${badge}` : `🔒 [${z.name} · ${z.req.toLocaleString()}명 해금]`, lblColor);
        lbl.position.set(-5.6, 0.85, 3.85);
        zg.add(lbl);

        worldGroup.add(zg);
      });
  const approved = (state.roster || []).filter(isApproved); const unlockedCap = getUnlockedBaseCap('civil', state.members || 0); const surfaceCamp = zones.find((z) => z.isFieldCamp); approved.forEach((it, idx) => { if (idx >= unlockedCap && surfaceCamp) { const handle = getHandle(it, idx); const ch = makeVoxelPerson(handle, 'civil', { tag: '@' + handle }); const oi = idx - unlockedCap; const px = surfaceCamp.pos[0] - 2.4 + (oi % 4) * 1.6; const pz = surfaceCamp.pos[2] + 0.9 + (oi % 2) * 0.45; ch.position.set(px, 10.16, pz); worldGroup.add(ch); walkers.push({ group: ch, ox: px, oz: pz, range: 1.1, speed: 0.75 + (oi % 3) * 0.15, phase: idx * 1.1, horizontal: true }); return; } const targetZone = zones.find((z) => !z.isFieldCamp && idx >= (z.startIdx || 0) && idx < (z.startIdx || 0) + (z.cap || 8)); if (!targetZone || targetZone.req > (state.members || 0)) return; const floorY = targetZone.pos[1] - 1.225; const handle = getHandle(it, idx); const ch = makeVoxelPerson(handle, 'civil', { tag: '@' + handle }); const px = -6.4 + (idx % 5) * 3.2; const pz = 0.6 + (idx % 2) * 1.1; ch.position.set(px, floorY, pz); worldGroup.add(ch); walkers.push({ group: ch, ox: px, oz: pz, range: 1.6, speed: 0.7 + (idx % 3) * 0.15, phase: idx * 1.1, horizontal: true }); });
    
    }

    function buildExterior(state) {
      if (state.mode === 'civil') buildCivilExterior(state);
      else buildMilitaryExterior(state);
    }
  function buildCatRoom(slotGroup, ctx) { const towerCat = new THREE.Group(); [0, 0.9, 1.7].forEach((py) => { const plat = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 })); plat.position.y = py; towerCat.add(plat); }); const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.7, 8), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 })); post.position.y = 0.85; towerCat.add(post); const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.15, 0.5), new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.8 })); cushion.position.set(0, 1.82, 0); towerCat.add(cushion); towerCat.position.set(-1.2, 0.2, -0.8); slotGroup.add(towerCat); const hideMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.8 }); const roofMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.7 }); const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 }); const hideHouse = new THREE.Group(); const hBody = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.72, 0.85), hideMat); hideHouse.add(hBody); const hRoof = new THREE.Mesh(new THREE.ConeGeometry(0.68, 0.45, 4), roofMat); hRoof.position.y = 0.56; hRoof.rotation.y = Math.PI * 0.25; hideHouse.add(hRoof); const hDoor = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.06), darkMat); hDoor.position.set(0, -0.14, 0.42); hideHouse.add(hDoor); hideHouse.position.set(1.1, 0.38, -1.0); slotGroup.add(hideHouse); const rug = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.15, 0.04, 18), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.95 })); rug.position.set(0.2, 0.03, 0.5); slotGroup.add(rug); const rugIn = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.75, 0.045, 18), new THREE.MeshStandardMaterial({ color: 0xfca5a5, roughness: 0.95 })); rugIn.position.set(0.2, 0.032, 0.5); slotGroup.add(rugIn); const bowlMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.5 }); const foodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.8 }); const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.2 }); [[0.9, foodMat], [1.28, waterMat]].forEach(([bx, fMat]) => { const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.1, 10), bowlMat); b.position.set(bx, 0.06, 0.25); slotGroup.add(b); const f = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.04, 10), fMat); f.position.set(bx, 0.10, 0.25); slotGroup.add(f); }); const fCush = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.14, 0.65), new THREE.MeshStandardMaterial({ color: 0xfbcfe8, roughness: 0.85 })); fCush.position.set(-0.7, 0.08, 0.9); slotGroup.add(fCush); if (!ctx.isBroken) { const cat1 = makeVoxelCat(0xf59e0b, 0xfbbf24); cat1.scale.setScalar(1.2); cat1.position.set(0, 1.98, 0); towerCat.add(cat1); walkers.push({ group: cat1, isCat: true, range: 0, staticRotY: 0.3, speed: 0, phase: 0.2 }); const cat2 = makeVoxelCat(0xfde68a, 0xfda4af); const pBr = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.2), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 })); pBr.position.set(-0.1, 0.24, -0.05); cat2.add(pBr); const pOr = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.18), new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.8 })); pOr.position.set(0.1, 0.26, 0.08); cat2.add(pOr); cat2.scale.setScalar(1.2); cat2.position.set(0.28, 0.98, 0.22); towerCat.add(cat2); walkers.push({ group: cat2, isCat: true, range: 0, staticRotY: -0.4, speed: 0, phase: 1.4 }); const cat3 = makeVoxelCat(0xf8fafc, 0xfda4af); cat3.scale.setScalar(1.2); cat3.position.set(-0.7, 0.18, 0.9); slotGroup.add(cat3); walkers.push({ group: cat3, isCat: true, range: 0, staticRotY: 0.5, speed: 0, phase: 2.5 }); const cat4 = makeVoxelCat(0x1e293b, 0xf472b6); const wChest = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.18, 0.08), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 })); wChest.position.set(0, 0.18, 0.22); cat4.add(wChest); cat4.scale.setScalar(1.2); cat4.position.set(-0.45, 0.16, 0.5); slotGroup.add(cat4); walkers.push({ group: cat4, isCat: true, ox: -0.45, oz: 0.5, baseY: 0.16, range: 0.45, speed: 1.1, phase: 0.7, horizontal: true }); const cat5 = makeVoxelCat(0x94a3b8, 0xcbd5e1); cat5.scale.setScalar(1.2); cat5.position.set(0.85, 0.16, 0.55); slotGroup.add(cat5); walkers.push({ group: cat5, isCat: true, ox: 0.85, oz: 0.55, baseY: 0.16, range: 0.45, speed: 1.0, phase: 3.1, horizontal: false }); } } function buildGym(slotGroup, ctx) { const metalMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.35 }); const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85 }); const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 }); const amberMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }); const cyanGlow = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.85 }); const matFloor = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.06, 3.4), darkMat); matFloor.position.set(0, 0.03, 0); slotGroup.add(matFloor); [[-1.78, 0.04, 0, 0.08, 0.07, 3.4, amberMat], [1.78, 0.04, 0, 0.08, 0.07, 3.4, amberMat], [0, 0.04, -1.68, 3.6, 0.07, 0.08, redMat], [0, 0.04, 1.68, 3.6, 0.07, 0.08, redMat]].forEach(([px, py, pz, w, h, d, m]) => { const br = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); br.position.set(px, py, pz); slotGroup.add(br); }); const bench = new THREE.Group(); const bPad = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.14, 1.25), redMat); bPad.position.set(0, 0.45, 0); bench.add(bPad); [-0.45, 0.45].forEach((lz) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.42, 0.12), metalMat); leg.position.set(0, 0.21, lz); bench.add(leg); }); [-0.36, 0.36].forEach((ux) => { const up = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.95, 0.08), metalMat); up.position.set(ux, 0.5, -0.5); bench.add(up); }); const bBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.35, 8), metalMat); bBar.rotation.z = Math.PI * 0.5; bBar.position.set(0, 0.92, -0.5); bench.add(bBar); [-0.55, 0.55].forEach((px) => { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.07, 12), redMat); pl.rotation.z = Math.PI * 0.5; pl.position.set(px, 0.92, -0.5); bench.add(pl); }); bench.position.set(-1.05, 0.06, -0.75); slotGroup.add(bench); const dbRack = new THREE.Group(); [0.35, 0.72].forEach((ty) => { const tier = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.06, 0.28), metalMat); tier.position.set(0, ty, 0); dbRack.add(tier); }); [-0.35, 0.35].forEach((lx) => { const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.8, 0.28), metalMat); leg.position.set(lx, 0.4, 0); dbRack.add(leg); }); const dbColors = [0xef4444, 0x3b82f6, 0xeab308, 0x10b981]; dbColors.forEach((dc, di) => { const dMat = new THREE.MeshStandardMaterial({ color: dc, roughness: 0.4 }); [-0.32 + di * 0.21].forEach((dx) => { [0.43, 0.80].forEach((dy) => { const db = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.20), dMat); db.position.set(dx, dy, 0); dbRack.add(db); }); }); }); dbRack.position.set(1.25, 0.06, -0.85); slotGroup.add(dbRack); const tread = new THREE.Group(); const tBelt = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.10, 1.35), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 })); tBelt.position.set(0, 0.16, 0); tBelt.rotation.x = -0.14; tread.add(tBelt); [-0.32, 0.32].forEach((tx) => { const arm = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.08), metalMat); arm.position.set(tx, 0.58, -0.52); tread.add(arm); }); const consoleBox = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.28, 0.18), metalMat); consoleBox.position.set(0, 1.05, -0.52); consoleBox.rotation.x = -0.4; tread.add(consoleBox); const screen = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.16, 0.03), cyanGlow); screen.position.set(0, 1.08, -0.44); screen.rotation.x = -0.4; tread.add(screen); tread.position.set(1.15, 0.06, 0.65); slotGroup.add(tread); const squat = new THREE.Group(); [-0.45, 0.45].forEach((sx) => { const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.75, 0.08), metalMat); post.position.set(sx, 0.88, 0); squat.add(post); const rail = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.85), metalMat); rail.position.set(sx, 0.06, 0.2); squat.add(rail); }); const sqBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.45, 8), metalMat); sqBar.rotation.z = Math.PI * 0.5; sqBar.position.set(0, 1.45, 0); squat.add(sqBar); [-0.60, 0.60].forEach((px) => { const pl = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.07, 12), new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.45 })); pl.rotation.z = Math.PI * 0.5; pl.position.set(px, 1.45, 0); squat.add(pl); }); squat.position.set(-1.10, 0.06, 0.80); slotGroup.add(squat); const signBg = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.48, 0.08), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x083344, emissiveIntensity: 0.5 })); signBg.position.set(0, 2.25, -1.55); slotGroup.add(signBg); const signSp = makeSprite('GYM · 헬스장', '#22d3ee', 'rgba(15,23,42,0.9)', 2.4); signSp.position.set(0, 2.25, -1.48); slotGroup.add(signSp); if (!ctx.isBroken) { const coach = makeVoxelPerson('PT코치', ctx.mode, { expr: 'coach', role: '헬스장 PT쌤', tag: 'PT쌤' }); coach.position.set(0, 0.06, -0.45); slotGroup.add(coach); gymAnimators.push({ type: 'coach', mesh: coach, phase: 0 }); const m1 = makeVoxelPerson('회원1', ctx.mode, { expr: 'workout', sporty: true, scale: 0.82, topColor: 0x3b82f6, bottomColor: 0x1e293b, accentColor: 0x93c5fd }); m1.position.set(-0.48, 0.06, 0.48); const miniBar = new THREE.Group(); const mbRod = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.15, 8), metalMat); mbRod.rotation.z = Math.PI * 0.5; miniBar.add(mbRod); [-0.48, 0.48].forEach((px) => { const mp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.06, 10), redMat); mp.rotation.z = Math.PI * 0.5; mp.position.x = px; miniBar.add(mp); }); miniBar.position.set(0, 0.86, 0.36); m1.add(miniBar); slotGroup.add(m1); gymAnimators.push({ type: 'squat', mesh: m1, barbell: miniBar, baseY: 0.06, phase: 0.7 }); const m2 = makeVoxelPerson('회원2', ctx.mode, { expr: 'workout', sporty: true, scale: 0.82, topColor: 0x10b981, bottomColor: 0x1e293b, accentColor: 0x6ee7b7 }); m2.position.set(0.45, 0.06, 0.48); const makeMiniDb = () => { const dg = new THREE.Group(); const dr = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.22), metalMat); dg.add(dr); [-0.09, 0.09].forEach((dz) => { const dp = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, 0.05), amberMat); dp.position.z = dz; dg.add(dp); }); return dg; }; const dbL = makeMiniDb(); dbL.position.set(0, -0.52, 0.06); m2.userData.leftArmPivot.add(dbL); const dbR = makeMiniDb(); dbR.position.set(0, -0.52, 0.06); m2.userData.rightArmPivot.add(dbR); slotGroup.add(m2); gymAnimators.push({ type: 'curl', mesh: m2, phase: 1.4 }); }
    // 헬스장 옆 해병대 전우회 (PT쌤 요청: 벙커의 평화 수호)
    const marineG = new THREE.Group();
    marineG.position.set(2.22, 0, -0.45);
    const mOlive = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.72 });
    const mRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const mGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.35, roughness: 0.35 });
    const mBase = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.08, 1.62), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 }));
    mBase.position.set(0.22, 0.04, 0.14); marineG.add(mBase);
    const mBooth = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.18, 0.92), mOlive);
    mBooth.position.set(0, 0.67, -0.14); mBooth.castShadow = true; marineG.add(mBooth);
    const mRoof = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.14, 1.08), mRed);
    mRoof.position.set(0, 1.32, -0.14); marineG.add(mRoof);
    const mTrim = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.05, 1.10), mGold);
    mTrim.position.set(0, 1.24, -0.14); marineG.add(mTrim);
    const mWin = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.40, 0.05), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0xf59e0b, emissiveIntensity: 0.25 }));
    mWin.position.set(0, 0.86, 0.33); marineG.add(mWin);
    const mDesk = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.06, 0.22), mGold);
    mDesk.position.set(0, 0.64, 0.40); marineG.add(mDesk);
    // 방범 경광등 (적/청)
    const mLightR = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.10, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.4 }));
    mLightR.position.set(-0.22, 1.44, -0.14); marineG.add(mLightR);
    const mLightB = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.10, 8), new THREE.MeshStandardMaterial({ color: 0x3b82f6, emissive: 0x3b82f6, emissiveIntensity: 1.4 }));
    mLightB.position.set(0.22, 1.44, -0.14); marineG.add(mLightB);
    // 해병대 깃대 & 빨간 깃발
    const mPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.95, 8), metalMat);
    mPole.position.set(0.46, 1.02, 0.36); marineG.add(mPole);
    const mFlag = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.32, 0.03), mRed);
    mFlag.position.set(0.73, 1.80, 0.36); marineG.add(mFlag);
    const mEmblem = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, 0.04), mGold);
    mEmblem.position.set(0.73, 1.80, 0.36); marineG.add(mEmblem);
    const mSign = makeSprite('⚓ 해병대 전우회 · 필승!', '#fde047', 'rgba(153,27,27,0.94)', 2.15);
    mSign.position.set(0, 2.15, -0.10); marineG.add(mSign);
    // 해병대 전우회 3인방 (전우회장 + PT 체조 아쎄이 + 해병 짜장 취사병) & 해병 짜장 가마솥
    if (!ctx.isBroken) {
      const addOctCap = (person) => {
        const octCap = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.21, 0.11, 8), mOlive);
        octCap.position.set(0, 0.27, 0);
        const octBrim = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.03, 0.18), mOlive);
        octBrim.position.set(0, 0.22, 0.16);
        if (person.userData && person.userData.headGroup) {
          person.userData.headGroup.add(octCap);
          person.userData.headGroup.add(octBrim);
        }
      };

      // 1) 전우회장 (선임 해병: 지휘/거수경례)
      const marineVet = makeVoxelPerson('해병전우회장', ctx.mode, { expr: 'coach', scale: 0.88, topColor: 0xdc2626, bottomColor: 0x3f6212, accentColor: 0xfacc15, tag: '전우회장' });
      addOctCap(marineVet);
      marineVet.position.set(-0.42, 0.08, 0.76);
      marineVet.userData.interiorTarget = { mesh: marineVet, handle: '⚓ 해병대 전우회장', role: '해병대 전우회 회장', facility: '해병대 전우회', kind: 'resident' };
      interiorClickTargets.push(marineVet);
      marineG.add(marineVet);
      gymAnimators.push({ type: 'coach', mesh: marineVet, phase: 2.1 });

      // 2) 아쎄이 (신병 해병: 옆에서 기합 넣고 스쿼트 PT 체조!)
      const marineAssei = makeVoxelPerson('아쎄이', ctx.mode, { expr: 'workout', sporty: true, scale: 0.78, topColor: 0xb91c1c, bottomColor: 0x365314, accentColor: 0xfde047, tag: '아쎄이' });
      addOctCap(marineAssei);
      marineAssei.position.set(0.32, 0.08, 0.84);
      marineAssei.userData.interiorTarget = { mesh: marineAssei, handle: '🫡 이병 아쎄이', role: '아쎄이 신병', facility: '해병대 전우회', kind: 'resident' };
      interiorClickTargets.push(marineAssei);
      marineG.add(marineAssei);
      gymAnimators.push({ type: 'squat', mesh: marineAssei, baseY: 0.08, phase: 0.3 });

      // 3) 해병 짜장 취사병 + 황금 가마솥 (부스 바깥 우측에 깔끔하게 배치)
      const marineCook = makeVoxelPerson('해병짜장병', ctx.mode, { expr: 'coach', scale: 0.82, topColor: 0xf8fafc, bottomColor: 0x3f6212, accentColor: 0xdc2626, tag: '해병짜장' });
      addOctCap(marineCook);
      marineCook.position.set(0.84, 0.08, 0.10);
      marineCook.rotation.y = -0.55;
      marineCook.userData.interiorTarget = { mesh: marineCook, handle: '🍜 해병짜장 취사병', role: '해병짜장 취사병', facility: '해병대 전우회', kind: 'resident' };
      interiorClickTargets.push(marineCook);
      marineG.add(marineCook);
      gymAnimators.push({ type: 'curl', mesh: marineCook, phase: 1.1 });

      // 해병 짜장 가마솥 소품
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.20, 0.28, 12), new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.3 }));
      pot.position.set(0.72, 0.22, 0.54); marineG.add(pot);
      const jjajang = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.04, 12), new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.2 }));
      jjajang.position.set(0.72, 0.36, 0.54); marineG.add(jjajang);
      const potSign = makeSprite('🍜 해병짜장 · 라이라이차차차', '#fde047', 'rgba(127,29,29,0.92)', 1.55);
      potSign.position.set(0.76, 0.90, 0.54); marineG.add(potSign);
    }
    slotGroup.add(marineG);
  } function buildWaterPlant(slotGroup, ctx) { const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 3.6), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 })); base.position.set(0, 0.07, 0); base.receiveShadow = true; slotGroup.add(base); const cyanMat = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x06b6d4, emissiveIntensity: 0.75 }); [ [4.24, 0.04, 0.06, 0, 0.15, 1.78], [4.24, 0.04, 0.06, 0, 0.15, -1.78], [0.06, 0.04, 3.64, -2.08, 0.15, 0], [0.06, 0.04, 3.64, 2.08, 0.15, 0] ].forEach(([w, h, d, x, y, z]) => { const ln = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), cyanMat); ln.position.set(x, y, z); slotGroup.add(ln); }); const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.88, 1.65, 20), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 })); tank.position.set(-1.05, 0.96, -0.55); tank.castShadow = true; slotGroup.add(tank); const ringMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.25 }); [0.35, 0.95, 1.55].forEach((ry) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.88, 0.045, 8, 24), ringMat); ring.rotation.x = Math.PI * 0.5; ring.position.set(-1.05, ry, -0.55); slotGroup.add(ring); }); const tankWater = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.08, 20), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.45, transparent: true, opacity: 0.85 })); tankWater.position.set(-1.05, 1.79, -0.55); slotGroup.add(tankWater); const glass = new THREE.Mesh(new THREE.BoxGeometry(1.55, 1.35, 1.35), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.26, roughness: 0.1, metalness: 0.1 })); glass.position.set(0.8, 0.82, 0.25); slotGroup.add(glass); const frameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.6 }); [[-0.76, -0.66], [0.76, -0.66], [-0.76, 0.66], [0.76, 0.66]].forEach(([cx, cz]) => { const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.4, 0.07), frameMat); post.position.set(0.8 + cx, 0.84, 0.25 + cz); slotGroup.add(post); }); const basinWater = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.96, 1.22), new THREE.MeshStandardMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.52, roughness: 0.15 })); basinWater.position.set(0.8, 0.64, 0.25); slotGroup.add(basinWater); const wave = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.06, 1.22), new THREE.MeshStandardMaterial({ color: 0x7dd3fc, emissive: 0x0284c7, emissiveIntensity: 0.4, transparent: true, opacity: 0.78 })); wave.position.set(0.8, 1.13, 0.25); slotGroup.add(wave); gymAnimators.push({ type: 'waterWave', mesh: wave, baseY: 1.13, phase: 0 }); const bubMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.8 }); for (let b = 0; b < 9; b++) { const bub = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), bubMat); const bx = 0.28 + (b % 3) * 0.52; const bz = -0.2 + Math.floor(b / 3) * 0.45; bub.position.set(bx, 0.24, bz); slotGroup.add(bub); gymAnimators.push({ type: 'waterBubble', mesh: bub, baseX: bx, minY: 0.24, span: 0.85, speed: 0.35 + (b % 3) * 0.12, phase: b * 0.31 }); } const pipeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 }); const hPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.85, 12), pipeMat); hPipe.rotation.z = Math.PI * 0.5; hPipe.position.set(-0.1, 1.25, -0.15); slotGroup.add(hPipe); const vPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.75, 12), pipeMat); vPipe.position.set(0.8, 1.55, -0.15); slotGroup.add(vPipe); const redV = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.035, 8, 16), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 })); redV.position.set(-0.15, 1.42, -0.15); slotGroup.add(redV); const yelV = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 16), new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 })); yelV.position.set(0.35, 1.42, -0.15); slotGroup.add(yelV); const pump = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.52, 0.54), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6 })); pump.position.set(-1.05, 0.4, 0.9); slotGroup.add(pump); const motor = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.46, 12), new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.5 })); motor.rotation.z = Math.PI * 0.5; motor.position.set(-1.05, 0.75, 0.9); slotGroup.add(motor); const con = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.9, 0.4), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })); con.position.set(-0.15, 0.59, 1.15); slotGroup.add(con); const scr = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.36, 0.05), new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.95 })); scr.rotation.x = -0.35; scr.position.set(-0.15, 0.96, 1.33); slotGroup.add(scr); const sign = makeSprite('H2O · 정수장', '#67e8f9', 'rgba(8,51,68,0.92)', 2.2); sign.position.set(0, 2.35, 0); slotGroup.add(sign); } function buildNuclearReactor(slotGroup) { const hc = document.createElement('canvas'); hc.width = 128; hc.height = 128; const hx = hc.getContext('2d'); hx.fillStyle = '#facc15'; hx.fillRect(0, 0, 128, 128); hx.fillStyle = '#111827'; for (let k = -128; k < 256; k += 32) { hx.beginPath(); hx.moveTo(k, 0); hx.lineTo(k + 16, 0); hx.lineTo(k - 112, 128); hx.lineTo(k - 128, 128); hx.closePath(); hx.fill(); } const hazTex = new THREE.CanvasTexture(hc); hazTex.wrapS = THREE.RepeatWrapping; hazTex.wrapT = THREE.RepeatWrapping; hazTex.repeat.set(4, 4); const hazBase = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.08, 3.1), new THREE.MeshStandardMaterial({ map: hazTex, roughness: 0.7 })); hazBase.position.set(0, 0.04, 0); slotGroup.add(hazBase); const pad = new THREE.Mesh(new THREE.BoxGeometry(2.74, 0.095, 2.74), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75, metalness: 0.25 })); pad.position.set(0, 0.048, 0); slotGroup.add(pad); const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, metalness: 0.75, roughness: 0.28 }); const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.35 }); const lowCap = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.72, 0.24, 24), darkSteel); lowCap.position.set(0, 0.22, -0.18); slotGroup.add(lowCap); const upCap = new THREE.Mesh(new THREE.CylinderGeometry(0.60, 0.68, 0.24, 24), darkSteel); upCap.position.set(0, 1.64, -0.18); slotGroup.add(upCap); const dome = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.54, 0.14, 20), steelMat); dome.position.set(0, 1.82, -0.18); slotGroup.add(dome); [0.52, 0.94, 1.36].forEach((ry) => { const ring = new THREE.Mesh(new THREE.TorusGeometry(0.54, 0.045, 10, 24), steelMat); ring.rotation.x = Math.PI * 0.5; ring.position.set(0, ry, -0.18); slotGroup.add(ring); }); [0.78, 2.35, 3.92, 5.49].forEach((ang) => { const strut = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.24, 0.08), darkSteel); strut.position.set(Math.cos(ang) * 0.52, 0.94, -0.18 + Math.sin(ang) * 0.52); slotGroup.add(strut); }); const glassTube = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.18, 24), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.34, roughness: 0.1, metalness: 0.1 })); glassTube.position.set(0, 0.94, -0.18); slotGroup.add(glassTube); const coreGlow = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.30, 1.12, 20), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.35, roughness: 0.15 })); coreGlow.position.set(0, 0.94, -0.18); slotGroup.add(coreGlow); const cLight = new THREE.PointLight(0x22d3ee, 1.2, 4.5); cLight.position.set(0, 0.94, -0.18); slotGroup.add(cLight); const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.75, roughness: 0.25 }); const redVMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 }); const yelVMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.3 }); [-1, 1].forEach((dir) => { const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.65, 12), pipeMat); topPipe.rotation.z = Math.PI * 0.5; topPipe.position.set(dir * 0.76, 1.56, -0.18); slotGroup.add(topPipe); const botPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.65, 12), pipeMat); botPipe.rotation.z = Math.PI * 0.5; botPipe.position.set(dir * 0.76, 0.36, -0.18); slotGroup.add(botPipe); const vCol = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.32, 12), pipeMat); vCol.position.set(dir * 1.06, 0.96, -0.18); slotGroup.add(vCol); const v1 = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), dir < 0 ? redVMat : yelVMat); v1.position.set(dir * 0.82, 1.56, -0.08); slotGroup.add(v1); const v2 = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.032, 8, 16), dir < 0 ? yelVMat : redVMat); v2.position.set(dir * 1.06, 0.88, -0.06); slotGroup.add(v2); }); const desk = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.70, 0.44), darkSteel); desk.position.set(0, 0.40, 0.66); slotGroup.add(desk); const panel = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.08), steelMat); panel.rotation.x = -0.45; panel.position.set(0, 0.82, 0.64); slotGroup.add(panel); const screen = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.24, 0.025), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x0ea5e9, emissiveIntensity: 0.85, roughness: 0.2 })); screen.rotation.x = -0.45; screen.position.set(0, 0.84, 0.67); slotGroup.add(screen); const cLeds = []; [0x22c55e, 0x38bdf8, 0xfacc15, 0x22c55e].forEach((lc, idx) => { const lm = new THREE.MeshStandardMaterial({ color: lc, emissive: lc, emissiveIntensity: 1.0, roughness: 0.2 }); const led = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.04, 0.03), lm); led.position.set(-0.36 + idx * 0.24, 0.77, 0.87); slotGroup.add(led); cLeds.push(led); }); gymAnimators.push({ type: 'cherenkovPulse', mesh: coreGlow, light: cLight, leds: cLeds, phase: 0.4 }); const sign = makeSprite('REACTOR · 원자력', '#38bdf8', 'rgba(8,47,73,0.92)', 2.2); sign.position.set(0, 2.35, 0); slotGroup.add(sign); } function buildVvipSuite(slotGroup) { const goldMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, metalness: 0.65, roughness: 0.25 }); const marbleMat = new THREE.MeshStandardMaterial({ color: 0xf5f5f4, roughness: 0.16, metalness: 0.08 }); const burgMat = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.82 }); const walnutMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.55 }); const gRim = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.05, 3.16), goldMat); gRim.position.set(0, 0.025, 0); slotGroup.add(gRim); const mFloor = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.06, 2.98), marbleMat); mFloor.position.set(0, 0.032, 0); slotGroup.add(mFloor); const cTrim = new THREE.Mesh(new THREE.BoxGeometry(2.30, 0.066, 2.16), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 })); cTrim.position.set(0, 0.036, 0.08); slotGroup.add(cTrim); const carpet = new THREE.Mesh(new THREE.BoxGeometry(2.16, 0.074, 2.02), burgMat); carpet.position.set(0, 0.04, 0.08); slotGroup.add(carpet); const wall = new THREE.Mesh(new THREE.BoxGeometry(3.04, 1.85, 0.10), new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.65 })); wall.position.set(0, 0.95, -1.42); slotGroup.add(wall); const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.26, 1.54), walnutMat); bedFrame.position.set(-0.68, 0.18, -0.44); slotGroup.add(bedFrame); const headBoard = new THREE.Mesh(new THREE.BoxGeometry(1.30, 0.76, 0.10), walnutMat); headBoard.position.set(-0.68, 0.56, -1.16); slotGroup.add(headBoard); const headGold = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.64, 0.11), goldMat); headGold.position.set(-0.68, 0.58, -1.15); slotGroup.add(headGold); const duvet = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.22, 1.36), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 })); duvet.position.set(-0.68, 0.37, -0.38); slotGroup.add(duvet); const footThrow = new THREE.Mesh(new THREE.BoxGeometry(1.20, 0.06, 0.34), new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.75 })); footThrow.position.set(-0.68, 0.49, 0.12); slotGroup.add(footThrow); [-0.94, -0.42].forEach((px) => { const pil = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.12, 0.28), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 })); pil.position.set(px, 0.52, -0.92); slotGroup.add(pil); }); const sofaBase = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.16, 0.54), walnutMat); sofaBase.position.set(0.78, 0.14, 0.48); slotGroup.add(sofaBase); const sofaSeat = new THREE.Mesh(new THREE.BoxGeometry(1.04, 0.18, 0.48), new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.7 })); sofaSeat.position.set(0.78, 0.29, 0.46); slotGroup.add(sofaSeat); const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.08, 0.36, 0.14), new THREE.MeshStandardMaterial({ color: 0x881337, roughness: 0.7 })); sofaBack.position.set(0.78, 0.48, 0.66); slotGroup.add(sofaBack); const tblPed = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.14, 0.34, 12), goldMat); tblPed.position.set(0.76, 0.22, -0.22); slotGroup.add(tblPed); const tblTop = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.40, 0.05, 18), marbleMat); tblTop.position.set(0.76, 0.40, -0.22); slotGroup.add(tblTop); const tblRim = new THREE.Mesh(new THREE.TorusGeometry(0.40, 0.02, 8, 22), goldMat); tblRim.rotation.x = Math.PI * 0.5; tblRim.position.set(0.76, 0.40, -0.22); slotGroup.add(tblRim); const champ = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.05, 0.22, 10), new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.25 })); champ.position.set(0.68, 0.53, -0.24); slotGroup.add(champ); const cNeck = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.035, 0.09, 10), goldMat); cNeck.position.set(0.68, 0.67, -0.24); slotGroup.add(cNeck); [0.85, 0.80].forEach((gx, gi) => { const gz = gi === 0 ? -0.15 : -0.32; const gStem = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.03, 0.08, 8), goldMat); gStem.position.set(gx, 0.46, gz); slotGroup.add(gStem); const gCup = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.02, 0.08, 10), new THREE.MeshStandardMaterial({ color: 0xfef08a, transparent: true, opacity: 0.65, roughness: 0.1 })); gCup.position.set(gx, 0.53, gz); slotGroup.add(gCup); }); const tvFrame = new THREE.Mesh(new THREE.BoxGeometry(1.10, 0.64, 0.05), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.3 })); tvFrame.position.set(0.66, 1.18, -1.35); slotGroup.add(tvFrame); const tvScr = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.56, 0.055), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x38bdf8, emissiveIntensity: 0.25, roughness: 0.2 })); tvScr.position.set(0.66, 1.18, -1.345); slotGroup.add(tvScr); const artFrame = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.52, 0.05), goldMat); artFrame.position.set(-0.68, 1.24, -1.35); slotGroup.add(artFrame); const artCanv = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.38, 0.055), new THREE.MeshStandardMaterial({ color: 0x9f1239, roughness: 0.6 })); artCanv.position.set(-0.68, 1.24, -1.345); slotGroup.add(artCanv); const lampStand = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.08, 0.35, 10), goldMat); lampStand.position.set(0.06, 0.22, -1.06); slotGroup.add(lampStand); const lampShade = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.18, 12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 0.75, roughness: 0.4 })); lampShade.position.set(0.06, 0.46, -1.06); slotGroup.add(lampShade); const chanRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.025, 8, 20), goldMat); chanRing.rotation.x = Math.PI * 0.5; chanRing.position.set(0, 2.02, -0.1); slotGroup.add(chanRing); [0, 1.57, 3.14, 4.71].forEach((a) => { const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: 0xfef9c3, emissive: 0xfde047, emissiveIntensity: 1.1 })); bulb.position.set(Math.cos(a) * 0.32, 1.98, -0.1 + Math.sin(a) * 0.32); slotGroup.add(bulb); }); const vLight = new THREE.PointLight(0xfde68a, 0.9, 4.5); vLight.position.set(0, 1.9, -0.1); slotGroup.add(vLight); const sign = makeSprite('VVIP SUITE', '#fbbf24', 'rgba(69,10,10,0.92)', 2.2); sign.position.set(0, 2.36, 0); slotGroup.add(sign); }
  function buildPcBang(slotGroup, ctx) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0b1020, roughness: 0.85, metalness: 0.15 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.5, metalness: 0.4 });
    const deskMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.45 });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.75 });
    const cyanNeon = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.35, roughness: 0.2 });
    const magNeon = new THREE.MeshStandardMaterial({ color: 0xe879f9, emissive: 0xd946ef, emissiveIntensity: 1.35, roughness: 0.2 });
    const rgbStrips = [];

    // 1. 다크 게이밍 플로어 + 네온 RGB 테두리
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.06, 3.04), floorMat);
    base.position.set(0, 0.03, 0);
    base.receiveShadow = true;
    slotGroup.add(base);
    [
      [3.38, 0.04, 0.06, 0, 0.06, -1.50, cyanNeon],
      [3.38, 0.04, 0.06, 0, 0.06, 1.50, magNeon],
      [0.06, 0.04, 3.04, -1.66, 0.06, 0, magNeon],
      [0.06, 0.04, 3.04, 1.66, 0.06, 0, cyanNeon]
    ].forEach(([w, h, d, x, y, z, mat]) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat.clone());
      m.position.set(x, y, z);
      slotGroup.add(m);
      rgbStrips.push(m);
    });

    // 2. 후면 PC방 다크월 + 상단 RGB 네온 바 + e스포츠 포스터
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.30, 1.95, 0.10), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.6 }));
    backWall.position.set(0, 1.0, -1.44);
    slotGroup.add(backWall);
    const topNeon = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.07, 0.06), cyanNeon.clone());
    topNeon.position.set(0, 1.88, -1.38);
    slotGroup.add(topNeon);
    rgbStrips.push(topNeon);

    // 3. 미니 게임 화면 캔버스 텍스처 3종 (FPS / RPG / MOBA 느낌)
    const makeGameScreenTex = (variant) => {
      const c = document.createElement('canvas');
      c.width = 128; c.height = 72;
      const g = c.getContext('2d');
      g.fillStyle = variant === 0 ? '#082f49' : variant === 1 ? '#3b0764' : '#052e16';
      g.fillRect(0, 0, 128, 72);
      // 게임 맵/지평선
      g.fillStyle = variant === 0 ? '#0ea5e9' : variant === 1 ? '#c084fc' : '#22c55e';
      g.fillRect(6, 10, 116, 34);
      g.fillStyle = '#0f172a';
      g.fillRect(10, 14, 108, 26);
      // 중앙 조준선 / 캐릭터 액션
      g.fillStyle = variant === 0 ? '#f43f5e' : variant === 1 ? '#facc15' : '#38bdf8';
      g.fillRect(58, 22, 12, 10);
      g.fillStyle = '#ffffff';
      g.fillRect(63, 18, 2, 18);
      g.fillRect(54, 26, 20, 2);
      // 하단 체력바·스킬창 HUD
      g.fillStyle = '#22c55e'; g.fillRect(8, 52, 46, 6);
      g.fillStyle = '#38bdf8'; g.fillRect(8, 60, 36, 5);
      for (let s = 0; s < 4; s++) {
        g.fillStyle = ['#f59e0b', '#ec4899', '#06b6d4', '#a855f7'][s];
        g.fillRect(64 + s * 14, 52, 11, 12);
      }
      // 우상단 미니맵
      g.fillStyle = '#1e293b'; g.fillRect(100, 8, 20, 18);
      g.fillStyle = '#4ade80'; g.fillRect(106, 14, 4, 4);
      g.fillStyle = '#ef4444'; g.fillRect(113, 11, 3, 3);
      return new THREE.CanvasTexture(c);
    };

    // 4. 프로 게이밍 데스크 3좌석 (x = -1.04, 0, +1.04, z = -0.98)
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(3.16, 0.08, 0.72), deskMat);
    deskTop.position.set(0, 0.68, -0.98);
    deskTop.castShadow = true;
    slotGroup.add(deskTop);
    const deskLed = new THREE.Mesh(new THREE.BoxGeometry(3.14, 0.035, 0.04), magNeon.clone());
    deskLed.position.set(0, 0.67, -0.61);
    slotGroup.add(deskLed);
    rgbStrips.push(deskLed);
    [-1.50, -0.52, 0.52, 1.50].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.64, 0.62), darkMat);
      leg.position.set(lx, 0.34, -0.98);
      slotGroup.add(leg);
    });
    // 좌석 칸막이 (PC방 파티션)
    [-0.52, 0.52].forEach((px) => {
      const part = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.56, 0.68), darkMat);
      part.position.set(px, 0.98, -0.98);
      slotGroup.add(part);
    });

    const chairColors = [0xef4444, 0x06b6d4, 0xa855f7];
    [-1.04, 0, 1.04].forEach((bx, bi) => {
      // 와이드 게이밍 모니터 + 스탠드 + 게임 화면
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.06), metalMat);
      stand.position.set(bx - 0.06, 0.82, -1.16);
      slotGroup.add(stand);
      const monFrame = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.42, 0.05), darkMat);
      monFrame.position.set(bx - 0.06, 1.04, -1.14);
      slotGroup.add(monFrame);
      const scrTex = makeGameScreenTex(bi);
      const scr = new THREE.Mesh(
        new THREE.BoxGeometry(0.62, 0.35, 0.02),
        new THREE.MeshStandardMaterial({ map: scrTex, emissiveMap: scrTex, emissive: 0xffffff, emissiveIntensity: 0.72, roughness: 0.2 })
      );
      scr.position.set(bx - 0.06, 1.04, -1.11);
      slotGroup.add(scr);

      // RGB 게이밍 키보드 + 마우스패드 + 마우스
      const pad = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.015, 0.24), new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.9 }));
      pad.position.set(bx - 0.04, 0.73, -0.78);
      slotGroup.add(pad);
      const kb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.12), darkMat);
      kb.position.set(bx - 0.12, 0.745, -0.78);
      slotGroup.add(kb);
      const kbLed = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.012, 0.10), (bi % 2 === 0 ? cyanNeon : magNeon).clone());
      kbLed.position.set(bx - 0.12, 0.762, -0.78);
      slotGroup.add(kbLed);
      rgbStrips.push(kbLed);
      const mouse = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.028, 0.09), new THREE.MeshStandardMaterial({ color: chairColors[bi], emissive: chairColors[bi], emissiveIntensity: 0.5 }));
      mouse.position.set(bx + 0.14, 0.745, -0.78);
      slotGroup.add(mouse);

      // 강화유리 RGB 본체 (PC 타워)
      const pcCase = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.40, 0.36), darkMat);
      pcCase.position.set(bx + 0.36, 0.92, -1.04);
      slotGroup.add(pcCase);
      const pcRgb = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.32, 0.03), (bi === 1 ? magNeon : cyanNeon).clone());
      pcRgb.position.set(bx + 0.36, 0.92, -0.855);
      slotGroup.add(pcRgb);
      rgbStrips.push(pcRgb);

      // 게이밍 체어 (레이싱 버킷 시트)
      const ch = new THREE.Group();
      const chAcc = new THREE.MeshStandardMaterial({ color: chairColors[bi], roughness: 0.45 });
      const chBase = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 0.06, 8), metalMat);
      chBase.position.y = 0.09; ch.add(chBase);
      const chStem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.28, 8), metalMat);
      chStem.position.y = 0.24; ch.add(chStem);
      const chSeat = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.09, 0.40), darkMat);
      chSeat.position.y = 0.40; ch.add(chSeat);
      const chBack = new THREE.Mesh(new THREE.BoxGeometry(0.40, 0.64, 0.09), darkMat);
      chBack.position.set(0, 0.74, 0.16); ch.add(chBack);
      [-0.18, 0.18].forEach((sx) => {
        const bol = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.58, 0.11), chAcc);
        bol.position.set(sx, 0.74, 0.14); ch.add(bol);
      });
      const chHead = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.07), chAcc);
      chHead.position.set(0, 1.00, 0.12); ch.add(chHead);
      ch.position.set(bx - 0.04, 0.02, -0.30);
      slotGroup.add(ch);
    });

    // 5. 좌측 전면: PC방 먹거리 카운터 & 포스기 + 컵라면 진열
    const counter = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.68, 0.52), deskMat);
    counter.position.set(-1.12, 0.40, 0.46);
    counter.castShadow = true;
    slotGroup.add(counter);
    const cStrip = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.05, 0.04), cyanNeon.clone());
    cStrip.position.set(-1.12, 0.62, 0.73);
    slotGroup.add(cStrip);
    rgbStrips.push(cStrip);
    const posMon = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.22, 0.04), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75 }));
    posMon.position.set(-1.32, 0.88, 0.42);
    posMon.rotation.y = 0.35;
    slotGroup.add(posMon);
    // 컵라면 3개 (빨강·주황·노랑)
    [[-0.95, 0xef4444], [-0.79, 0xf97316], [-0.87, 0xfacc15]].forEach(([rx, rc], ri) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.13, 10), new THREE.MeshStandardMaterial({ color: rc, roughness: 0.5 }));
      cup.position.set(rx, 0.81 + (ri === 2 ? 0.13 : 0), 0.48);
      slotGroup.add(cup);
    });

    // 6. 우측 전면: 유리문 음료 냉장고 (에너지드링크·탄산 캔)
    const fridge = new THREE.Mesh(new THREE.BoxGeometry(0.64, 1.38, 0.52), darkMat);
    fridge.position.set(1.24, 0.75, 0.36);
    fridge.castShadow = true;
    slotGroup.add(fridge);
    const fInterior = new THREE.Mesh(new THREE.BoxGeometry(0.52, 1.16, 0.04), new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.35 }));
    fInterior.position.set(1.24, 0.76, 0.60);
    slotGroup.add(fInterior);
    const canCols = [0xef4444, 0x22c55e, 0x38bdf8, 0xfacc15];
    [0.44, 0.76, 1.08].forEach((sy, sIdx) => {
      for (let ci = 0; ci < 4; ci++) {
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.11, 8), new THREE.MeshStandardMaterial({ color: canCols[(ci + sIdx) % 4], roughness: 0.35, metalness: 0.4 }));
        can.position.set(1.06 + ci * 0.12, sy, 0.61);
        slotGroup.add(can);
      }
    });
    const fGlass = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.22, 0.03), new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.1 }));
    fGlass.position.set(1.24, 0.76, 0.64);
    slotGroup.add(fGlass);

    // 7. 앉아서 게임 중인 손님 2명 (헤드셋 착용 + 키보드 연타 모션)
    if (!ctx.isBroken) {
      [
        { bx: -1.08, name: '게이머1', top: 0x2563eb, acc: 0x38bdf8, ph: 0.2 },
        { bx: 1.00, name: '게이머2', top: 0x9333ea, acc: 0xe879f9, ph: 1.9 }
      ].forEach((gm) => {
        const p = makeVoxelPerson(gm.name, ctx.mode, { headset: true, scale: 0.68, topColor: gm.top, bottomColor: 0x0f172a, accentColor: gm.acc });
        p.position.set(gm.bx, 0.16, -0.34);
        p.rotation.y = Math.PI;
        if (p.userData.leftLegPivot) p.userData.leftLegPivot.rotation.x = -1.35;
        if (p.userData.rightLegPivot) p.userData.rightLegPivot.rotation.x = -1.35;
        slotGroup.add(p);
        gymAnimators.push({ type: 'pcGamer', mesh: p, phase: gm.ph });
      });
    }

    // 8. RGB 앰비언트 라이트 & 네온 간판
    const pcLight = new THREE.PointLight(0xa855f7, 1.25, 5.5);
    pcLight.position.set(0, 1.85, -0.35);
    slotGroup.add(pcLight);
    gymAnimators.push({ type: 'pcBangRgb', strips: rgbStrips, light: pcLight, phase: 0 });

    const sign = makeSprite('PC방 · 24H GAMING', '#e879f9', 'rgba(15,23,42,0.94)', 2.4);
    sign.position.set(0, 2.34, -1.25);
    slotGroup.add(sign);
  }

  function buildFarm(slotGroup) {
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.85 });
    const woodLightMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 });
    const leafDarkMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.8 });
    const wheatMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.75 });
    const tomatoMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.4 });
    const carrotMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.6 });
    const pumpkinMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.65 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.4, metalness: 0.6 });
    const growLedMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 1.05, roughness: 0.2 });

    // 1. 잔디 바닥 & 목재 울타리
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.08, 3.04), grassMat);
    base.position.set(0, 0.04, 0);
    base.receiveShadow = true;
    slotGroup.add(base);

    // 후면 & 좌우 목재 울타리 기둥 + 가로대
    for (let i = -3; i <= 3; i++) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, 0.10), woodMat);
      post.position.set(i * 0.52, 0.32, -1.42);
      post.castShadow = true;
      slotGroup.add(post);
    }
    [0.24, 0.46].forEach((ry) => {
      const railBack = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.06, 0.05), woodLightMat);
      railBack.position.set(0, ry, -1.40);
      slotGroup.add(railBack);
      [-1.60, 1.60].forEach((rx) => {
        const railSide = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.06, 2.75), woodLightMat);
        railSide.position.set(rx, ry, -0.05);
        slotGroup.add(railSide);
      });
    });
    [-1.60, 1.60].forEach((rx) => {
      [-0.8, 0.0, 0.8, 1.32].forEach((rz) => {
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.56, 0.10), woodMat);
        p.position.set(rx, 0.32, rz);
        p.castShadow = true;
        slotGroup.add(p);
      });
    });

    // 2. 밭고랑(이랑) 3줄 + 다양한 작물 (황금 밀 / 토마토 / 당근·양배추)
    const bedZ = [-0.95, -0.22, 0.52];
    bedZ.forEach((bz, rowIdx) => {
      const bedW = rowIdx === 2 ? 1.85 : 2.72;
      const bedX = rowIdx === 2 ? -0.44 : 0;
      const bed = new THREE.Mesh(new THREE.BoxGeometry(bedW, 0.16, 0.48), soilMat);
      bed.position.set(bedX, 0.14, bz);
      bed.receiveShadow = true;
      slotGroup.add(bed);

      if (rowIdx === 0) {
        // 1열: 황금 밀/옥수수 이삭
        for (let c = -5; c <= 5; c++) {
          const cx = c * 0.24;
          const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.42, 0.06), leafDarkMat);
          stalk.position.set(cx, 0.42, bz + (c % 2 === 0 ? -0.08 : 0.08));
          slotGroup.add(stalk);
          const ear = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.22, 0.10), wheatMat);
          ear.position.set(cx, 0.68, bz + (c % 2 === 0 ? -0.08 : 0.08));
          ear.castShadow = true;
          slotGroup.add(ear);
        }
      } else if (rowIdx === 1) {
        // 2열: 방울토마토 덩굴 & 빨간 열매
        for (let c = -4; c <= 4; c++) {
          const cx = c * 0.30;
          const bush = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.22), leafMat);
          bush.position.set(cx, 0.35, bz);
          bush.castShadow = true;
          slotGroup.add(bush);
          const t1 = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), tomatoMat);
          t1.position.set(cx - 0.07, 0.38, bz + 0.11);
          slotGroup.add(t1);
          const t2 = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), tomatoMat);
          t2.position.set(cx + 0.07, 0.44, bz - 0.08);
          slotGroup.add(t2);
        }
      } else {
        // 3열: 당근 & 양배추 텃밭
        for (let c = -3; c <= 3; c++) {
          const cx = bedX + c * 0.25;
          if (c % 2 === 0) {
            const carrotTop = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.08), carrotMat);
            carrotTop.position.set(cx, 0.24, bz);
            slotGroup.add(carrotTop);
            const leaves = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.14), leafMat);
            leaves.position.set(cx, 0.35, bz);
            slotGroup.add(leaves);
          } else {
            const cab = new THREE.Mesh(new THREE.SphereGeometry(0.11, 8, 8), leafDarkMat);
            cab.position.set(cx, 0.29, bz);
            cab.castShadow = true;
            slotGroup.add(cab);
          }
        }
      }
    });

    // 3. 우측 전면: 수확 나무 상자 (호박·토마토·당근 가득) + 물뿌리개
    const crate = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.34, 0.52), woodLightMat);
    crate.position.set(1.02, 0.25, 0.55);
    crate.castShadow = true;
    slotGroup.add(crate);
    const pump = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8), pumpkinMat);
    pump.position.set(0.88, 0.48, 0.52);
    slotGroup.add(pump);
    const pumpStem = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.08, 0.04), leafDarkMat);
    pumpStem.position.set(0.88, 0.62, 0.52);
    slotGroup.add(pumpStem);
    [
      [1.12, 0.46, 0.48, tomatoMat],
      [1.16, 0.46, 0.62, carrotMat],
      [1.02, 0.47, 0.64, tomatoMat]
    ].forEach(([vx, vy, vz, mat]) => {
      const v = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), mat);
      v.position.set(vx, vy, vz);
      slotGroup.add(v);
    });

    // 물뿌리개 (하늘색/양철)
    const canMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.35, metalness: 0.4 });
    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 10), canMat);
    canBody.position.set(0.72, 0.19, 1.05);
    canBody.castShadow = true;
    slotGroup.add(canBody);
    const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.04, 0.22, 8), canMat);
    canSpout.position.set(0.58, 0.24, 1.05);
    canSpout.rotation.z = 0.85;
    slotGroup.add(canSpout);

    // 4. 지하 스마트팜 LED 식물생장등 아치 프레임 + 따뜻한 태양광 조명
    [-1.45, 1.45].forEach((px) => {
      [-1.15, 0.85].forEach((pz) => {
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.85, 0.08), frameMat);
        pillar.position.set(px, 0.98, pz);
        slotGroup.add(pillar);
      });
    });
    [-1.15, 0.85].forEach((pz) => {
      const beam = new THREE.Mesh(new THREE.BoxGeometry(2.98, 0.08, 0.08), frameMat);
      beam.position.set(0, 1.88, pz);
      slotGroup.add(beam);
    });
    [-0.65, 0.65].forEach((lx) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.06, 2.02), growLedMat);
      bar.position.set(lx, 1.84, -0.15);
      slotGroup.add(bar);
    });

    const farmLight = new THREE.PointLight(0xfef08a, 1.15, 6.0);
    farmLight.position.set(0, 1.72, -0.15);
    slotGroup.add(farmLight);

    const sign = makeSprite('SMART FARM · 지하 농장', '#86efac', 'rgba(20,83,45,0.92)', 2.4);
    sign.position.set(0, 2.34, -1.25);
    slotGroup.add(sign);
  }

  function buildConvenienceStore(slotGroup) {
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.45 });
    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.35, roughness: 0.4 });
    const orgMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 0.3, roughness: 0.4 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0x38bdf8, emissiveIntensity: 0.25, transparent: true, opacity: 0.5, roughness: 0.1 });

    // 1. 밝은 타일 바닥 + 후면 벽 + 24H 삼색 간판 띠
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.34, 0.08, 3.04), tileMat);
    base.position.set(0, 0.04, 0);
    base.receiveShadow = true;
    slotGroup.add(base);

    const backWall = new THREE.Mesh(new THREE.BoxGeometry(3.30, 1.95, 0.10), wallMat);
    backWall.position.set(0, 1.0, -1.44);
    slotGroup.add(backWall);

    // 24H 편의점 상단 초록/주황/흰색 어닝 띠
    const bandG = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.16, 0.14), greenMat);
    bandG.position.set(0, 1.88, -1.36);
    slotGroup.add(bandG);
    const bandO = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.09, 0.14), orgMat);
    bandO.position.set(0, 1.75, -1.36);
    slotGroup.add(bandO);

    // 2. 후면 대형 음료 냉장고 (2칸) + 알록달록 음료수 진열
    [-0.85, 0.45].forEach((fx) => {
      const fridge = new THREE.Mesh(new THREE.BoxGeometry(1.16, 1.48, 0.48), darkMat);
      fridge.position.set(fx, 0.80, -1.16);
      fridge.castShadow = true;
      slotGroup.add(fridge);
      const door = new THREE.Mesh(new THREE.BoxGeometry(1.06, 1.36, 0.04), glassMat);
      door.position.set(fx, 0.80, -0.91);
      slotGroup.add(door);
      const drinkColors = [0xef4444, 0x3b82f6, 0x22c55e, 0xfacc15, 0xa855f7];
      for (let r = 0; r < 3; r++) {
        for (let c = 0; c < 4; c++) {
          const dMat = new THREE.MeshStandardMaterial({ color: drinkColors[(r * 4 + c) % drinkColors.length], roughness: 0.3 });
          const bottle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.24, 0.14), dMat);
          bottle.position.set(fx - 0.36 + c * 0.24, 0.40 + r * 0.38, -1.08);
          slotGroup.add(bottle);
        }
      }
    });

    // 3. 좌측 과자·컵라면 진열대
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.15, 1.45), wallMat);
    shelf.position.set(-1.32, 0.64, 0.12);
    shelf.castShadow = true;
    slotGroup.add(shelf);
    const snackColors = [0xf59e0b, 0xec4899, 0xef4444, 0x10b981, 0x38bdf8];
    for (let r = 0; r < 3; r++) {
      for (let z = 0; z < 4; z++) {
        const sn = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.24), new THREE.MeshStandardMaterial({ color: snackColors[(r + z) % snackColors.length], roughness: 0.6 }));
        sn.position.set(-1.12, 0.34 + r * 0.32, -0.36 + z * 0.32);
        slotGroup.add(sn);
      }
    }

    // 4. 우측 전면 계산대(카운터) + POS 단말기 + 온수기
    const counter = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.78, 0.56), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 }));
    counter.position.set(0.85, 0.45, 0.38);
    counter.castShadow = true;
    slotGroup.add(counter);
    const counterStripe = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.12, 0.58), greenMat);
    counterStripe.position.set(0.85, 0.72, 0.38);
    slotGroup.add(counterStripe);
    const posMon = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.06), darkMat);
    posMon.position.set(0.62, 0.96, 0.34);
    slotGroup.add(posMon);
    const posScr = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.07), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.7 }));
    posScr.position.set(0.62, 0.96, 0.34);
    slotGroup.add(posScr);
    const micro = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.26, 0.28), darkMat);
    micro.position.set(1.22, 0.96, 0.38);
    slotGroup.add(micro);

    const storeLight = new THREE.PointLight(0xffffff, 1.1, 6.0);
    storeLight.position.set(0, 1.8, 0);
    slotGroup.add(storeLight);

    const sign = makeSprite('24H 편의점 · MART', '#34d399', 'rgba(6,78,59,0.92)', 2.4);
    sign.position.set(0, 2.34, -1.25);
    slotGroup.add(sign);
  }

  function buildGundamHangar(slotGroup) {
    const deckMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.45 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.45, metalness: 0.7 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const gWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35, metalness: 0.2 });
    const gBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.3 });
    const gRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.25 });
    const gGold = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.35, roughness: 0.3 });
    const gEye = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x22c55e, emissiveIntensity: 1.4 });
    const gDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4, metalness: 0.6 });

    // 1. 격납고 메탈 데크 확대 + 노란 안전선
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.96, 0.10, 3.44), deckMat);
    base.position.set(0, 0.05, 0);
    base.receiveShadow = true;
    slotGroup.add(base);
    [[-1.84, 0], [1.84, 0]].forEach(([hx, hz]) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 3.22), hazardMat);
      strip.position.set(hx, 0.11, hz);
      slotGroup.add(strip);
    });

    // 2. 좌우 2단 정비 갠트리(철골 타워) + 상단 오버헤드 크레인
    [-1.48, 1.48].forEach((gx) => {
      const tower = new THREE.Mesh(new THREE.BoxGeometry(0.26, 2.75, 0.26), steelMat);
      tower.position.set(gx, 1.42, -0.78);
      tower.castShadow = true;
      slotGroup.add(tower);
      [0.95, 1.85].forEach((gy) => {
        const plat = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 0.92), steelMat);
        plat.position.set(gx + (gx < 0 ? 0.34 : -0.34), gy, -0.45);
        plat.castShadow = true;
        slotGroup.add(plat);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.05, 0.05), hazardMat);
        rail.position.set(gx + (gx < 0 ? 0.34 : -0.34), gy + 0.36, 0.0);
        slotGroup.add(rail);
      });
    });
    const topBridge = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.18, 0.34), steelMat);
    topBridge.position.set(0, 2.74, -0.78);
    slotGroup.add(topBridge);
    const craneTrolley = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.22, 0.42), hazardMat);
    craneTrolley.position.set(-0.35, 2.60, -0.72);
    slotGroup.add(craneTrolley);
    const craneCable = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.52, 0.05), gDark);
    craneCable.position.set(-0.35, 2.28, -0.72);
    slotGroup.add(craneCable);

    // 2-B. 정비 공구대 (좌측 전방) + 홀로그램 설계도 모니터 (우측 전방)
    const bench = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.48, 0.46), steelMat);
    bench.position.set(-1.32, 0.34, 0.95);
    bench.castShadow = true;
    slotGroup.add(bench);
    const toolbox = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.20, 0.24), gRed);
    toolbox.position.set(-1.42, 0.68, 0.95);
    slotGroup.add(toolbox);
    const spareArmor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.26), gWhite);
    spareArmor.position.set(-1.08, 0.65, 0.95);
    slotGroup.add(spareArmor);

    const holoBase = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 0.42), gDark);
    holoBase.position.set(1.32, 0.38, 0.95);
    holoBase.rotation.y = -0.35;
    slotGroup.add(holoBase);
    const holoScreenMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.25, transparent: true, opacity: 0.78 });
    const holoScreen = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.54, 0.04), holoScreenMat);
    holoScreen.position.set(1.32, 0.98, 0.92);
    holoScreen.rotation.y = -0.35;
    slotGroup.add(holoScreen);

    // 3. 중앙 복셀 건담 메카 (RX-78 스타일 · 1.32배 스케일업)
    const mecha = new THREE.Group();
    mecha.position.set(0, 0.10, -0.35);
    mecha.scale.setScalar(1.32);
    // 발 & 다리
    [-0.26, 0.26].forEach((lx) => {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.14, 0.40), gRed);
      foot.position.set(lx, 0.07, 0.05);
      mecha.add(foot);
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.68, 0.26), gWhite);
      leg.position.set(lx, 0.48, 0);
      leg.castShadow = true;
      mecha.add(leg);
    });
    // 허리 & 스커트
    const waist = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.34), gWhite);
    waist.position.set(0, 0.90, 0);
    mecha.add(waist);
    const waistCenter = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.24, 0.36), gRed);
    waistCenter.position.set(0, 0.90, 0.01);
    mecha.add(waistCenter);
    // 파란 흉부 + 노란 통풍구
    const chest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.50, 0.42), gBlue);
    chest.position.set(0, 1.24, 0);
    chest.castShadow = true;
    mecha.add(chest);
    [-0.20, 0.20].forEach((vx) => {
      const vent = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.04), gGold);
      vent.position.set(vx, 1.26, 0.22);
      mecha.add(vent);
    });
    const cockpit = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05), gRed);
    cockpit.position.set(0, 1.20, 0.22);
    mecha.add(cockpit);
    // 양팔 + 어깨 아머 + 빔라이플 & 쉴드
    [-0.56, 0.56].forEach((ax) => {
      const sh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.28, 0.34), gWhite);
      sh.position.set(ax, 1.40, 0);
      mecha.add(sh);
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.52, 0.22), gWhite);
      arm.position.set(ax, 1.04, 0.04);
      mecha.add(arm);
    });
    // 왼팔 빨간 방패(쉴드)
    const shield = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.72, 0.40), gRed);
    shield.position.set(-0.72, 1.04, 0.08);
    mecha.add(shield);
    const shieldCross = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.26, 0.10), gGold);
    shieldCross.position.set(-0.73, 1.04, 0.08);
    mecha.add(shieldCross);
    // 오른팔 빔 라이플
    const rifle = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.14, 0.68), gDark);
    rifle.position.set(0.58, 0.88, 0.36);
    mecha.add(rifle);
    // 머리 + 초록 바이저 + 황금 V-핀 안테나
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.32, 0.34), gWhite);
    head.position.set(0, 1.66, 0);
    mecha.add(head);
    const eyes = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.07, 0.04), gEye);
    eyes.position.set(0, 1.66, 0.17);
    mecha.add(eyes);
    const vLeft = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.04), gGold);
    vLeft.position.set(-0.14, 1.84, 0.17);
    vLeft.rotation.z = -0.45;
    mecha.add(vLeft);
    const vRight = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.04), gGold);
    vRight.position.set(0.14, 1.84, 0.17);
    vRight.rotation.z = 0.45;
    mecha.add(vRight);
    const crest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.06), gRed);
    crest.position.set(0, 1.80, 0.17);
    mecha.add(crest);

    slotGroup.add(mecha);

    // 4. 예외 캐릭터: @yoon_kkon99 · 건담 제작가 (우측 갠트리 발판에서 건담 조립·용접 연출)
    const builder = makeVoxelPerson('yoon_kkon99', 'civil', {
      role: '건담 제작가',
      slotName: '건담 격납고',
      tag: '@yoon_kkon99 · 건담 제작가',
      scale: 0.72
    });
    builder.position.set(1.12, 1.00, -0.35);
    builder.rotation.y = -Math.PI * 0.55;
    slotGroup.add(builder);
    slotGroup.userData.gundamBuilder = builder;

    // 용접 불꽃 스파크 라이트 & 파티클 (건담 오른어깨 부근)
    const sparkLight = new THREE.PointLight(0x38bdf8, 0, 4.5);
    sparkLight.position.set(0.68, 1.62, -0.32);
    slotGroup.add(sparkLight);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    const sparks = [];
    for (let si = 0; si < 5; si++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.06), sparkMat);
      sp.position.set(0.68, 1.62, -0.32);
      sp.visible = false;
      slotGroup.add(sp);
      sparks.push({ mesh: sp, ox: 0.68, oy: 1.62, oz: -0.32, ang: (si / 5) * Math.PI * 2 });
    }
    gymAnimators.push({ type: 'gundamBuild', builder, sparkLight, sparks, phase: 0.3 });

    const hangarLight = new THREE.PointLight(0x38bdf8, 1.4, 7.2);
    hangarLight.position.set(0, 2.4, 0.45);
    slotGroup.add(hangarLight);

    const sign = makeSprite('GUNDAM HANGAR · 건담 격납고', '#38bdf8', 'rgba(15,23,42,0.94)', 2.5);
    sign.position.set(0, 2.34, -1.25);
    slotGroup.add(sign);
  }
  function buildApiary(slotGroup, ctx) {
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = slotGroup) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const grassMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 });
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x713f12, roughness: 0.95 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78 });
    const woodLight = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.72 });
    const roofMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.7 });
    const honeyMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.35, roughness: 0.25 });
    const flowerY = new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xeab308, emissiveIntensity: 0.25, roughness: 0.5 });
    const flowerO = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.55 });
    const stemMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 });

    // 잔디·꽃밭 베이스
    add(new THREE.BoxGeometry(3.4, 0.16, 2.6), dirtMat, 0, 0.08, 0);
    add(new THREE.BoxGeometry(3.25, 0.08, 2.45), grassMat, 0, 0.18, 0);

    // 나무 벌통(하이브) 3개
    [[-0.95, -0.45, 0.08], [0.05, -0.62, -0.05], [1.0, -0.38, 0.12]].forEach(([hx, hz, rotY]) => {
      const hg = new THREE.Group();
      hg.position.set(hx, 0.22, hz);
      hg.rotation.y = rotY;
      add(new THREE.BoxGeometry(0.68, 0.14, 0.62), roofMat, 0, 0.07, 0, 0, 0, 0, hg);
      add(new THREE.BoxGeometry(0.64, 0.36, 0.58), woodMat, 0, 0.32, 0, 0, 0, 0, hg);
      add(new THREE.BoxGeometry(0.64, 0.34, 0.58), woodLight, 0, 0.68, 0, 0, 0, 0, hg);
      add(new THREE.BoxGeometry(0.74, 0.12, 0.68), roofMat, 0, 0.91, 0, 0, 0, 0, hg);
      add(new THREE.BoxGeometry(0.32, 0.06, 0.06), darkMat, 0, 0.19, 0.29, 0, 0, 0, hg);
      add(new THREE.BoxGeometry(0.16, 0.08, 0.05), honeyMat, 0, 0.52, 0.295, 0, 0, 0, hg);
      slotGroup.add(hg);
    });

    // 노란 꽃밭
    [[-1.15, 0.62], [-0.72, 0.78], [-0.35, 0.56], [0.15, 0.74], [0.55, 0.58], [0.95, 0.72], [-0.92, 0.32]].forEach(([fx, fz], idx) => {
      add(new THREE.BoxGeometry(0.05, 0.26, 0.05), stemMat, fx, 0.34, fz);
      add(new THREE.BoxGeometry(0.18, 0.12, 0.18), idx % 2 === 0 ? flowerY : flowerO, fx, 0.49, fz);
    });

    // 꿀단지 & 나무 상자
    add(new THREE.BoxGeometry(0.62, 0.28, 0.48), roofMat, 1.15, 0.36, 0.48);
    [[1.02, 0.58, 0.42], [1.26, 0.58, 0.52], [1.14, 0.58, 0.60]].forEach(([jx, jy, jz]) => {
      add(new THREE.CylinderGeometry(0.09, 0.11, 0.18, 8), honeyMat, jx, jy, jz);
      add(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 8), roofMat, jx, jy + 0.11, jz);
    });

    // 날아다니는 작은 꿀벌들 (애니메이션)
    const beeY = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 0.45 });
    const beeWing = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.85 });
    for (let bi = 0; bi < 6; bi++) {
      const bee = new THREE.Group();
      add(new THREE.BoxGeometry(0.11, 0.08, 0.16), beeY, 0, 0, 0, 0, 0, 0, bee);
      add(new THREE.BoxGeometry(0.12, 0.085, 0.045), darkMat, 0, 0, 0, 0, 0, 0, bee);
      add(new THREE.BoxGeometry(0.18, 0.02, 0.08), beeWing, 0, 0.055, 0, 0, 0, 0, bee);
      const bx = (bi - 2.5) * 0.42;
      const bz = (bi % 2 === 0 ? -0.3 : 0.35);
      const by = 1.25 + (bi % 3) * 0.22;
      bee.position.set(bx, by, bz);
      slotGroup.add(bee);
      gymAnimators.push({ type: 'beeOrbit', mesh: bee, baseX: bx, baseY: by, baseZ: bz, radius: 0.32 + (bi % 2) * 0.18, speed: 2.2 + bi * 0.35, phase: bi * 1.1 });
    }
  }

  function buildSpiderManHideout(slotGroup, ctx) {
    const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0, parent = slotGroup) => {
      const m = new THREE.Mesh(geo, mat);
      m.position.set(x, y, z);
      if (rx || ry || rz) m.rotation.set(rx, ry, rz);
      m.castShadow = true;
      m.receiveShadow = true;
      parent.add(m);
      return m;
    };
    const roofConcrete = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.82 });
    const brickDark = new THREE.MeshStandardMaterial({ color: 0x7f1d1d, roughness: 0.85 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.6 });
    const webMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.92 });
    const redGlow = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.85 });
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.4 });

    // 뉴욕 옥상 콘크리트 베이스
    add(new THREE.BoxGeometry(3.4, 0.22, 2.6), roofConcrete, 0, 0.11, 0);

    // 붉은 벽돌 옥상 난간 & 굴뚝 구조물
    add(new THREE.BoxGeometry(2.3, 1.55, 0.42), brickMat, -0.35, 0.98, -0.82);
    add(new THREE.BoxGeometry(2.42, 0.14, 0.52), roofConcrete, -0.35, 1.80, -0.82);
    add(new THREE.BoxGeometry(0.75, 2.25, 0.72), brickDark, -1.15, 1.32, -0.58);
    add(new THREE.BoxGeometry(0.84, 0.12, 0.82), roofConcrete, -1.15, 2.48, -0.58);

    // 스파이더 엠블럼 표지판
    add(new THREE.BoxGeometry(0.72, 0.52, 0.08), steelMat, -0.15, 1.12, -0.58);
    add(new THREE.BoxGeometry(0.22, 0.26, 0.06), redGlow, -0.15, 1.12, -0.53);
    [-0.18, 0.18].forEach((sx) => {
      add(new THREE.BoxGeometry(0.22, 0.04, 0.05), redGlow, -0.15 + sx, 1.18, -0.53, 0, 0, sx > 0 ? 0.35 : -0.35);
      add(new THREE.BoxGeometry(0.22, 0.04, 0.05), redGlow, -0.15 + sx, 1.06, -0.53, 0, 0, sx > 0 ? -0.35 : 0.35);
    });

    // 뉴욕 가로등 폴 + 따뜻한 조명
    add(new THREE.CylinderGeometry(0.06, 0.09, 2.45, 8), steelMat, 1.25, 1.42, -0.45);
    add(new THREE.BoxGeometry(0.55, 0.08, 0.08), steelMat, 1.02, 2.60, -0.45);
    add(new THREE.BoxGeometry(0.24, 0.18, 0.24), lampGlow, 0.78, 2.48, -0.45);

    // 벽돌 구조물과 가로등 사이에 쳐진 흰 거미줄
    const webCenter = [0.22, 1.68, -0.52];
    const webRays = [
      [-1.15, 2.35, -0.52], [1.22, 2.48, -0.46], [1.22, 0.95, -0.46],
      [-0.85, 0.68, -0.56], [0.22, 2.35, -0.52], [0.22, 0.65, -0.56]
    ];
    webRays.forEach(([tx, ty, tz]) => {
      const dx = tx - webCenter[0], dy = ty - webCenter[1], dz = tz - webCenter[2];
      const len = Math.hypot(dx, dy, dz);
      const strand = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len, 6), webMat);
      strand.position.set((webCenter[0] + tx) / 2, (webCenter[1] + ty) / 2, (webCenter[2] + tz) / 2);
      strand.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(dx, dy, dz).normalize());
      slotGroup.add(strand);
    });
    [0.32, 0.62, 0.92].forEach((rad) => {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.016, 6, 10), webMat);
      ring.position.set(webCenter[0], webCenter[1], webCenter[2]);
      slotGroup.add(ring);
    });

    // 이나경 복셀 아이돌 캐릭터 (스파이더맨 아지트 특별 게스트)
    const ng = new THREE.Group();
    ng.position.set(0.75, 0.22, 0.42);
    ng.rotation.y = -0.35;
    const ngSkin = new THREE.MeshStandardMaterial({ color: 0xfde6d2, roughness: 0.65 });
    const ngHair = new THREE.MeshStandardMaterial({ color: 0x3b2314, roughness: 0.72 });
    const ngTop = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.45 });
    const ngPink = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 });
    const ngPinkGlow = new THREE.MeshStandardMaterial({ color: 0xf9a8d4, emissive: 0xec4899, emissiveIntensity: 0.85, roughness: 0.3 });
    const ngDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });
    const ngCheek = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.6 });
    const ngBox = (w, h, d, x, y, z, mat, parent = ng) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
      m.position.set(x, y, z);
      m.castShadow = true;
      parent.add(m);
      return m;
    };
    // 다리 & 화이트 부츠
    ngBox(0.16, 0.36, 0.16, -0.11, 0.30, 0, ngSkin);
    ngBox(0.16, 0.36, 0.16, 0.11, 0.30, 0, ngSkin);
    ngBox(0.18, 0.22, 0.20, -0.11, 0.11, 0.02, ngTop);
    ngBox(0.18, 0.22, 0.20, 0.11, 0.11, 0.02, ngTop);
    // 파스텔 핑크 플리츠 스커트 + 화이트 블라우스 + 핑크 리본
    ngBox(0.54, 0.26, 0.36, 0, 0.56, 0, ngPink);
    ngBox(0.50, 0.44, 0.30, 0, 0.88, 0, ngTop);
    ngBox(0.18, 0.10, 0.05, 0, 1.00, 0.16, ngPink);
    ngBox(0.08, 0.12, 0.05, 0, 0.90, 0.16, ngPink);
    // 왼팔 & 손 흔드는 오른팔 피벗
    ngBox(0.14, 0.36, 0.15, -0.33, 0.86, 0, ngTop);
    ngBox(0.12, 0.12, 0.12, -0.33, 0.64, 0, ngSkin);
    const ngRightArm = new THREE.Group();
    ngRightArm.position.set(0.32, 1.02, 0);
    ngBox(0.14, 0.34, 0.15, 0, -0.16, 0, ngTop, ngRightArm);
    ngBox(0.12, 0.12, 0.12, 0, -0.36, 0, ngSkin, ngRightArm);
    ng.add(ngRightArm);
    // 머리 + 긴 생머리 + 따뜻한 미소
    const ngHead = new THREE.Group();
    ngHead.position.set(0, 1.38, 0);
    ngBox(0.46, 0.46, 0.46, 0, 0, 0, ngSkin, ngHead);
    // 긴 머리 (뒷머리 + 옆머리 + 앞머리)
    ngBox(0.52, 0.16, 0.52, 0, 0.20, -0.02, ngHair, ngHead);
    ngBox(0.54, 0.72, 0.16, 0, -0.14, -0.22, ngHair, ngHead);
    ngBox(0.10, 0.52, 0.34, -0.24, -0.06, -0.04, ngHair, ngHead);
    ngBox(0.10, 0.52, 0.34, 0.24, -0.06, -0.04, ngHair, ngHead);
    ngBox(0.46, 0.10, 0.06, 0, 0.16, 0.22, ngHair, ngHead);
    // 핑크 머리핀
    ngBox(0.12, 0.05, 0.05, 0.15, 0.18, 0.25, ngPinkGlow, ngHead);
    // 눈·볼터치·미소
    ngBox(0.08, 0.08, 0.03, -0.10, 0.02, 0.23, ngDark, ngHead);
    ngBox(0.08, 0.08, 0.03, 0.10, 0.02, 0.23, ngDark, ngHead);
    ngBox(0.03, 0.03, 0.035, -0.11, 0.04, 0.235, ngTop, ngHead);
    ngBox(0.03, 0.03, 0.035, 0.09, 0.04, 0.235, ngTop, ngHead);
    ngBox(0.08, 0.045, 0.02, -0.15, -0.06, 0.232, ngCheek, ngHead);
    ngBox(0.08, 0.045, 0.02, 0.15, -0.06, 0.232, ngCheek, ngHead);
    ngBox(0.12, 0.035, 0.025, 0, -0.11, 0.232, ngCheek, ngHead);
    ng.add(ngHead);
    // 떠다니는 핑크 하트 3개
    const ngHearts = [];
    [[-0.42, 1.85, 0.15], [0.46, 1.98, 0.10], [0.05, 2.15, -0.12]].forEach(([hx, hy, hz], hi) => {
      const hg = new THREE.Group();
      hg.position.set(hx, hy, hz);
      ngBox(0.08, 0.08, 0.05, -0.04, 0.03, 0, ngPinkGlow, hg);
      ngBox(0.08, 0.08, 0.05, 0.04, 0.03, 0, ngPinkGlow, hg);
      ngBox(0.12, 0.08, 0.05, 0, -0.03, 0, ngPinkGlow, hg);
      ngBox(0.06, 0.05, 0.05, 0, -0.08, 0, ngPinkGlow, hg);
      ng.add(hg);
      ngHearts.push({ mesh: hg, baseY: hy, phase: hi * 1.9 });
    });
    const ngTag = makeSprite('이나경 ♥', '#f9a8d4', 'rgba(40,12,35,0.90)', 2.1);
    ngTag.position.set(0, 2.38, 0);
    ng.add(ngTag);
    slotGroup.add(ng);
    gymAnimators.push({ type: 'idolWave', rightArm: ngRightArm, head: ngHead, hearts: ngHearts, phase: 0.4 });
  }

  // 지하 수영장 (수영장 안전요원 망루 · 레인 부표 · 다이빙대 · 튜브 · 수면 파동)
  function buildSwimmingPool(slotGroup) {
    const deckMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    const tileRimMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, roughness: 0.4 });
    const basinWallMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.45 });
    const waterMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 0.45,
      roughness: 0.15,
      metalness: 0.1,
      transparent: true,
      opacity: 0.88
    });
    const metalMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.45 });

    // 1. 타일 데크 바닥 & 외곽 테두리
    const deck = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.22, 2.7), deckMat);
    deck.position.set(0, 0.11, 0);
    deck.receiveShadow = true;
    slotGroup.add(deck);

    // 풀장 외벽(4면) + 파란 타일 바닥
    const poolFloor = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 1.75), basinWallMat);
    poolFloor.position.set(-0.2, 0.24, 0.05);
    slotGroup.add(poolFloor);

    [
      [2.72, 0.22, 0.12, -0.2, 0.33, -0.84],
      [2.72, 0.22, 0.12, -0.2, 0.33, 0.94],
      [0.12, 0.22, 1.90, -1.50, 0.33, 0.05],
      [0.12, 0.22, 1.90, 1.10, 0.33, 0.05]
    ].forEach(([w, h, d, x, y, z]) => {
      const rim = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tileRimMat);
      rim.position.set(x, y, z);
      rim.castShadow = true;
      slotGroup.add(rim);
    });

    // 2. 반짝이는 수면 + 수중 조명
    const water = new THREE.Mesh(new THREE.BoxGeometry(2.50, 0.14, 1.66), waterMat);
    water.position.set(-0.2, 0.36, 0.05);
    slotGroup.add(water);
    gymAnimators.push({ type: 'waterWave', mesh: water, baseY: 0.36, phase: 0.3 });

    const poolLight = new THREE.PointLight(0x38bdf8, 1.1, 6.5);
    poolLight.position.set(-0.2, 0.9, 0.05);
    slotGroup.add(poolLight);

    // 3. 수영장 레인 부표 라인 2줄
    [-0.22, 0.32].forEach((lz) => {
      for (let i = 0; i < 9; i++) {
        const bx = -1.28 + i * 0.27;
        const bead = new THREE.Mesh(
          new THREE.BoxGeometry(0.14, 0.07, 0.07),
          i % 3 === 0 ? redMat : (i % 3 === 1 ? whiteMat : yellowMat)
        );
        bead.position.set(bx, 0.44, lz);
        slotGroup.add(bead);
      }
    });

    // 4. 좌측 다이빙대
    const diveBase = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.55, 0.26), metalMat);
    diveBase.position.set(-1.55, 0.50, -0.45);
    diveBase.castShadow = true;
    slotGroup.add(diveBase);
    const diveBoard = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.07, 0.28), whiteMat);
    diveBoard.position.set(-1.28, 0.79, -0.45);
    diveBoard.castShadow = true;
    slotGroup.add(diveBoard);

    // 5. 전면 스테인리스 사다리
    [-0.72, -0.42].forEach((lx) => {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.62, 8), metalMat);
      rail.position.set(lx, 0.55, 0.92);
      slotGroup.add(rail);
    });
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.04, 0.04), metalMat);
    railTop.position.set(-0.57, 0.86, 0.92);
    slotGroup.add(railTop);

    // 6. 물 위 둥둥 뜨는 핑크 튜브 + 튜브 위 휴식 주민
    const tubeGroup = new THREE.Group();
    tubeGroup.position.set(0.42, 0.46, 0.05);
    const tube = new THREE.Mesh(new THREE.TorusGeometry(0.20, 0.075, 8, 16), pinkMat);
    tube.rotation.x = Math.PI / 2;
    tubeGroup.add(tube);

    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfed7aa, roughness: 0.65 });
    const goggleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.5 });
    const splashMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xbae6fd, emissiveIntensity: 0.5, transparent: true, opacity: 0.85 });

    // 튜브에 기대어 쉬는 사람
    const relaxTorso = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.12), yellowMat);
    relaxTorso.position.set(0, 0.08, 0);
    tubeGroup.add(relaxTorso);
    const relaxHead = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.15, 0.15), skinMat);
    relaxHead.position.set(0, 0.22, 0);
    tubeGroup.add(relaxHead);
    const relaxGlasses = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.045, 0.04), goggleMat);
    relaxGlasses.position.set(0, 0.23, 0.07);
    tubeGroup.add(relaxGlasses);
    const relaxCap = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.17), redMat);
    relaxCap.position.set(0, 0.30, 0);
    tubeGroup.add(relaxCap);
    slotGroup.add(tubeGroup);
    gymAnimators.push({ type: 'waterWave', mesh: tubeGroup, baseY: 0.46, phase: 1.8 });

    // 6-2. 레인에서 자유형 수영하는 사람들 (1레인 · 3레인 왕복)
    function createSwimmer(capHex, suitHex, laneZ, phase, speed) {
      const sw = new THREE.Group();
      sw.position.set(-0.2, 0.43, laneZ);
      const capMat = new THREE.MeshStandardMaterial({ color: capHex, roughness: 0.4 });
      const suitMat = new THREE.MeshStandardMaterial({ color: suitHex, roughness: 0.5 });

      // 수평으로 누운 몸통 (+X 방향이 머리)
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.10, 0.16), skinMat);
      torso.position.set(0, 0, 0);
      sw.add(torso);
      const trunks = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.105, 0.165), suitMat);
      trunks.position.set(-0.08, 0, 0);
      sw.add(trunks);

      // 머리 + 수영모 + 수경
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.13, 0.14), skinMat);
      head.position.set(0.20, 0.04, 0);
      sw.add(head);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.06, 0.15), capMat);
      cap.position.set(0.20, 0.09, 0);
      sw.add(cap);
      const goggles = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 0.15), goggleMat);
      goggles.position.set(0.265, 0.045, 0);
      sw.add(goggles);

      // 좌/우 팔 피벗 (자유형 팔 젓기)
      const leftArmP = new THREE.Group();
      leftArmP.position.set(0.10, 0.02, -0.11);
      const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.055), skinMat);
      leftArm.position.set(0.09, 0, 0);
      leftArmP.add(leftArm);
      sw.add(leftArmP);

      const rightArmP = new THREE.Group();
      rightArmP.position.set(0.10, 0.02, 0.11);
      const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.055, 0.055), skinMat);
      rightArm.position.set(0.09, 0, 0);
      rightArmP.add(rightArm);
      sw.add(rightArmP);

      // 좌/우 다리 피벗 (발차기)
      const leftLegP = new THREE.Group();
      leftLegP.position.set(-0.14, 0, -0.045);
      const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.055), skinMat);
      leftLeg.position.set(-0.09, 0, 0);
      leftLegP.add(leftLeg);
      sw.add(leftLegP);

      const rightLegP = new THREE.Group();
      rightLegP.position.set(-0.14, 0, 0.045);
      const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.055, 0.055), skinMat);
      rightLeg.position.set(-0.09, 0, 0);
      rightLegP.add(rightLeg);
      sw.add(rightLegP);

      // 발차기 물보라 파티클 3개
      const splashes = [];
      for (let i = 0; i < 3; i++) {
        const sp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.045, 0.055), splashMat);
        sp.position.set(-0.34 - i * 0.06, 0.04, (i - 1) * 0.05);
        sw.add(sp);
        splashes.push(sp);
      }

      slotGroup.add(sw);
      gymAnimators.push({
        type: 'swimmerLap',
        mesh: sw,
        leftArm: leftArmP,
        rightArm: rightArmP,
        leftLeg: leftLegP,
        rightLeg: rightLegP,
        splashes,
        centerX: -0.18,
        rangeX: 0.88,
        baseY: 0.43,
        phase,
        speed
      });
    }
    createSwimmer(0x2563eb, 0x0ea5e9, -0.50, 0.0, 0.65);
    createSwimmer(0xf97316, 0xfacc15, 0.60, 2.8, 0.55);

    // 7. 우측 안전요원 망루 의자 & 구명튜브
    const chairG = new THREE.Group();
    chairG.position.set(1.42, 0.22, -0.32);
    [[-0.16, -0.16], [0.16, -0.16], [-0.16, 0.16], [0.16, 0.16]].forEach(([cx, cz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.95, 0.06), whiteMat);
      leg.position.set(cx, 0.475, cz);
      chairG.add(leg);
    });
    const seat = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.08, 0.42), redMat);
    seat.position.set(0, 0.96, 0);
    chairG.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.42, 0.07), redMat);
    back.position.set(0, 1.18, -0.18);
    chairG.add(back);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.05, 8, 14), redMat);
    ring.position.set(-0.24, 0.65, 0.05);
    ring.rotation.y = Math.PI / 2;
    chairG.add(ring);
    slotGroup.add(chairG);

    // 8. 수영장 네온 간판
    const sign = makeSprite('SWIMMING POOL · 지하 수영장', '#38bdf8', 'rgba(12,74,110,0.92)', 2.4);
    sign.position.set(0, 2.35, -1.05);
    slotGroup.add(sign);
  }

  // 벙커 제철소 (@kimjinw_14 요청 · 용광로 + 쇳물 출선구 + 압연기 + H-빔/철근 적재대)
  function buildSteelMill(slotGroup) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.2 });
    const darkIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55, metalness: 0.72 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.32, metalness: 0.85 });
    const brickMat = new THREE.MeshStandardMaterial({ color: 0x7c2d12, roughness: 0.85 });
    const hazardYlw = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const moltenMat = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.35, roughness: 0.25 });
    const emberMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.5 });

    // 1. 내화 콘크리트 기초 패드 + 안전 경계선
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.20, 2.6), baseMat);
    pad.position.set(0, 0.10, 0);
    pad.receiveShadow = true;
    slotGroup.add(pad);
    [-1.26, 1.26].forEach((hz) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.56, 0.03, 0.08), hazardYlw);
      strip.position.set(0, 0.215, hz);
      slotGroup.add(strip);
    });

    // 2. 좌측 대형 용광로 (Blast Furnace) + 적열 노구 + 쌍둥이 굴뚝
    const furnBase = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.78, 0.55, 14), brickMat);
    furnBase.position.set(-0.98, 0.475, -0.25);
    furnBase.castShadow = true;
    slotGroup.add(furnBase);
    const furnBody = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.68, 1.35, 14), darkIron);
    furnBody.position.set(-0.98, 1.42, -0.25);
    furnBody.castShadow = true;
    slotGroup.add(furnBody);
    [0.95, 1.45, 1.95].forEach((ry) => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 8, 16), steelMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(-0.98, ry, -0.25);
      slotGroup.add(band);
    });
    // 쌍둥이 배기 굴뚝
    [-1.25, -0.72].forEach((cx) => {
      const chim = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.17, 0.85, 10), darkIron);
      chim.position.set(cx, 2.45, -0.45);
      slotGroup.add(chim);
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.10, 10), moltenMat);
      ring.position.set(cx, 2.75, -0.45);
      slotGroup.add(ring);
    });
    // 적열 용광로 출선구 + 쇳물 도가니(Ladle)
    const mouth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.16), moltenMat);
    mouth.position.set(-0.98, 0.56, 0.42);
    slotGroup.add(mouth);
    const stream = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.28, 0.45), moltenMat);
    stream.position.set(-0.98, 0.36, 0.68);
    slotGroup.add(stream);
    const ladle = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.28, 0.36, 12), darkIron);
    ladle.position.set(-0.98, 0.38, 0.88);
    slotGroup.add(ladle);
    const moltenPool = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.06, 12), emberMat);
    moltenPool.position.set(-0.98, 0.55, 0.88);
    slotGroup.add(moltenPool);
    const furnaceLight = new THREE.PointLight(0xf97316, 1.35, 6.0);
    furnaceLight.position.set(-0.92, 0.95, 0.72);
    slotGroup.add(furnaceLight);

    // 3. 중앙 압연기 (Steel Rolling Mill) + 적열 강판
    const millG = new THREE.Group();
    millG.position.set(0.22, 0.20, -0.10);
    const conv = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.28, 0.62), darkIron);
    conv.position.set(0, 0.14, 0);
    millG.add(conv);
    [-0.36, 0.36].forEach((rx) => {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.88, 0.68), steelMat);
      stand.position.set(rx, 0.44, 0);
      millG.add(stand);
    });
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.76, 12), steelMat);
    roller.rotation.z = Math.PI / 2;
    roller.position.set(0, 0.56, 0);
    millG.add(roller);
    const hotSlab = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.08, 0.34), moltenMat);
    hotSlab.position.set(0, 0.32, 0);
    millG.add(hotSlab);
    slotGroup.add(millG);

    // 4. 우측 H-빔 & 철근 적재대 (벙커 보강용 자재 생산)
    const rackG = new THREE.Group();
    rackG.position.set(1.22, 0.20, 0.15);
    [[-0.35, -0.45], [0.35, -0.45], [-0.35, 0.45], [0.35, 0.45]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.92, 0.08), hazardYlw);
      post.position.set(px, 0.46, pz);
      rackG.add(post);
    });
    [0.25, 0.62].forEach((by) => {
      const hbeam = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.16, 0.22), steelMat);
      hbeam.position.set(0, by, -0.18);
      rackG.add(hbeam);
      const rebar = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.82, 8), darkIron);
      rebar.rotation.z = Math.PI / 2;
      rebar.position.set(0, by, 0.22);
      rackG.add(rebar);
    });
    slotGroup.add(rackG);

    // 5. 제철소 네온 간판
    const sign = makeSprite('STEEL MILL · 벙커 제철소', '#fb923c', 'rgba(67,20,7,0.94)', 2.4);
    sign.position.set(0, 2.55, -1.05);
    slotGroup.add(sign);
  }

  // 원자력 발전소 (@eintergen · 쌍곡면 냉각탑 + 체렌코프 원자로 격납돔 + 제어봉 + 터빈·변압기 + ☢ 표지판)
  function buildNuclearPowerPlant(slotGroup) {
    const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.82, metalness: 0.2 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, metalness: 0.12 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.68, metalness: 0.18 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.75 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.85 });
    const hazardYlw = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.4 });
    const cherenkovMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x06b6d4, emissiveIntensity: 1.5, transparent: true, opacity: 0.92 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28, roughness: 0.1, metalness: 0.15 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });

    // ☢ 방사능 트레포일 캔버스 텍스처
    const mkTrefoil = () => {
      const c = document.createElement('canvas');
      c.width = 192; c.height = 192;
      const cx = c.getContext('2d');
      cx.fillStyle = '#facc15'; cx.fillRect(0, 0, 192, 192);
      cx.strokeStyle = '#0f172a'; cx.lineWidth = 10; cx.strokeRect(5, 5, 182, 182);
      cx.fillStyle = '#0f172a';
      [0, 120, 240].forEach((deg) => {
        const a0 = (deg - 30) * Math.PI / 180;
        const a1 = (deg + 30) * Math.PI / 180;
        cx.beginPath();
        cx.arc(96, 96, 58, a0, a1);
        cx.arc(96, 96, 18, a1, a0, true);
        cx.closePath(); cx.fill();
      });
      cx.beginPath(); cx.arc(96, 96, 12, 0, Math.PI * 2); cx.fill();
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    };

    // 원자로 제어반 텔레메트리 화면
    const mkConsoleTex = () => {
      const c = document.createElement('canvas');
      c.width = 256; c.height = 128;
      const cx = c.getContext('2d');
      cx.fillStyle = '#020617'; cx.fillRect(0, 0, 256, 128);
      cx.strokeStyle = '#38bdf8'; cx.lineWidth = 4; cx.strokeRect(3, 3, 250, 122);
      cx.fillStyle = '#38bdf8'; cx.font = 'bold 18px monospace';
      cx.fillText('PWR CORE · 1,200 MW', 14, 30);
      cx.fillStyle = '#4ade80'; cx.font = 'bold 16px monospace';
      cx.fillText('TEMP: 315 C   155 bar', 14, 58);
      cx.fillStyle = '#fde047'; cx.font = 'bold 15px monospace';
      cx.fillText('RODS: 100%  [STABLE]', 14, 84);
      [0, 1, 2, 3, 4, 5, 6].forEach((bi) => {
        cx.fillStyle = bi < 5 ? '#22d3ee' : '#facc15';
        cx.fillRect(14 + bi * 32, 96, 24, 18);
      });
      const tex = new THREE.CanvasTexture(c);
      tex.needsUpdate = true;
      return tex;
    };

    // 1. 내진 방호 콘크리트 기초 패드 + 황색 위험 경계선
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.20, 2.95), padMat);
    pad.position.set(0, 0.10, 0);
    pad.receiveShadow = true;
    slotGroup.add(pad);
    [-1.42, 1.42].forEach((hz) => {
      const line = new THREE.Mesh(new THREE.BoxGeometry(3.80, 0.03, 0.09), hazardYlw);
      line.position.set(0, 0.215, hz);
      slotGroup.add(line);
    });

    // 2. 좌측 원자로 격납 건물(Containment Dome) + 투명 투시창 + 체렌코프 푸른 노심 + 제어봉 5개
    const rx = -0.92, rz = -0.22;
    const shieldWall = new THREE.Mesh(
      new THREE.CylinderGeometry(0.84, 0.88, 1.35, 22, 1, false, Math.PI * 0.22, Math.PI * 1.56),
      concreteMat
    );
    shieldWall.position.set(rx, 0.88, rz);
    shieldWall.castShadow = true;
    slotGroup.add(shieldWall);
    // 격납 건물 반구형 돔 지붕
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.84, 22, 14, 0, Math.PI * 2, 0, Math.PI * 0.5), domeMat);
    dome.position.set(rx, 1.55, rz);
    dome.castShadow = true;
    slotGroup.add(dome);
    // 상단 압력 릴리프 밸브 & 피뢰침
    const domeCap = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.24, 0.16, 12), darkSteel);
    domeCap.position.set(rx, 2.40, rz);
    slotGroup.add(domeCap);
    // 전면 투시 강화유리 창
    const windowGlass = new THREE.Mesh(
      new THREE.CylinderGeometry(0.82, 0.82, 1.18, 16, 1, true, -Math.PI * 0.22, Math.PI * 0.44),
      glassMat
    );
    windowGlass.position.set(rx, 0.88, rz);
    slotGroup.add(windowGlass);
    // 내부 푸른 체렌코프 노심 (Cherenkov Core) + 연료봉 5개
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 1.05, 18), cherenkovMat);
    core.position.set(rx, 0.82, rz);
    slotGroup.add(core);
    [[0, 0], [-0.20, -0.14], [0.20, -0.14], [-0.20, 0.14], [0.20, 0.14]].forEach(([cx, cz]) => {
      const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.32, 8), darkSteel);
      rod.position.set(rx + cx, 1.02, rz + cz);
      slotGroup.add(rod);
    });
    const coreLight = new THREE.PointLight(0x22d3ee, 1.7, 6.8);
    coreLight.position.set(rx, 1.05, rz + 0.45);
    slotGroup.add(coreLight);
    gymAnimators.push({ type: 'cherenkovPulse', mesh: core, light: coreLight, phase: 0.4 });
    // 격납 건물 전면 ☢ 방사능 표지판
    const signMesh = new THREE.Mesh(new THREE.PlaneGeometry(0.48, 0.48), new THREE.MeshBasicMaterial({ map: mkTrefoil() }));
    signMesh.position.set(rx - 0.56, 1.18, rz + 0.66);
    signMesh.rotation.y = -0.65;
    slotGroup.add(signMesh);

    // 3. 우측 후방: 원전 상징 쌍곡면 콘크리트 냉각탑 (Hyperbolic Cooling Tower) + 피어오르는 수증기!
    const tx = 0.96, tz = -0.45;
    // 하부 지지 기둥 링
    const ctBase = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.78, 0.95, 22), concreteMat);
    ctBase.position.set(tx, 0.68, tz);
    ctBase.castShadow = true;
    slotGroup.add(ctBase);
    // 중단 잘록한 허리 (쌍곡면)
    const ctMid = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.62, 0.78, 22), domeMat);
    ctMid.position.set(tx, 1.54, tz);
    ctMid.castShadow = true;
    slotGroup.add(ctMid);
    // 상단 벌어지는 립 (Flare) + 빨강 항공 경고 띠
    const ctTop = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.48, 0.52, 22), concreteMat);
    ctTop.position.set(tx, 2.18, tz);
    ctTop.castShadow = true;
    slotGroup.add(ctTop);
    const ctRim = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 8, 22), redMat);
    ctRim.rotation.x = Math.PI / 2;
    ctRim.position.set(tx, 2.40, tz);
    slotGroup.add(ctRim);
    // 냉각탑 내부 어두운 개구부
    const ctHole = new THREE.Mesh(new THREE.CylinderGeometry(0.49, 0.49, 0.04, 18), darkSteel);
    ctHole.position.set(tx, 2.42, tz);
    slotGroup.add(ctHole);
    // 냉각탑 상공 피어오르는 흰 수증기 구름 4개 (애니메이션!)
    const steamMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.72, roughness: 0.9 });
    for (let si = 0; si < 4; si++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.24 + (si % 2) * 0.08, 10, 10), steamMat);
      puff.position.set(tx + (si - 1.5) * 0.10, 2.65 + si * 0.25, tz);
      slotGroup.add(puff);
      gymAnimators.push({ type: 'waterBubble', mesh: puff, baseX: tx + (si - 1.5) * 0.12, minY: 2.50, span: 1.05, speed: 0.36 + si * 0.05, phase: si * 0.26 });
    }

    // 4. 격납돔 <-> 냉각탑 연결 고압 냉각수 배관 + 붉은 핸드휠 밸브
    [0.72, 1.18].forEach((py) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 1.35, 10), steelMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0.05, py, -0.32);
      slotGroup.add(pipe);
    });
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.032, 8, 14), redMat);
    valve.position.set(0.05, 1.34, -0.32);
    slotGroup.add(valve);

    // 5. 우측 전방: 증기 터빈 발전기 + 고압 변압기 (애자 3개)
    const turb = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.26, 0.82, 14), steelMat);
    turb.rotation.z = Math.PI / 2;
    turb.position.set(0.86, 0.48, 0.56);
    slotGroup.add(turb);
    const trans = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.48), darkSteel);
    trans.position.set(1.48, 0.46, 0.58);
    slotGroup.add(trans);
    [-0.16, 0, 0.16].forEach((ix) => {
      const ins = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 0.28, 8), hazardYlw);
      ins.position.set(1.48 + ix, 0.84, 0.58);
      slotGroup.add(ins);
    });

    // 6. 중앙 전방: 원자로 주 제어반 (텔레메트리 모니터 + 비상 SCRAM 버튼)
    const desk = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.72, 0.48), darkSteel);
    desk.position.set(-0.22, 0.56, 0.96);
    slotGroup.add(desk);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.96, 0.46), new THREE.MeshBasicMaterial({ map: mkConsoleTex() }));
    scr.position.set(-0.22, 0.98, 0.88);
    scr.rotation.x = -0.25;
    slotGroup.add(scr);
    const scram = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 10), redMat);
    scram.position.set(0.22, 0.95, 1.08);
    slotGroup.add(scram);

    // 7. 원자력 발전소 네온 간판
    const sign = makeSprite('☢ NUCLEAR POWER PLANT · 원자력 발전소', '#38bdf8', 'rgba(15,23,42,0.95)', 2.7);
    sign.position.set(0, 2.95, -1.05);
    slotGroup.add(sign);
  }

  function buildObservatory(slotGroup) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.55 });
    const domeWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.32, metalness: 0.15 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.78, roughness: 0.24 });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.75, roughness: 0.25 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x09090b, roughness: 0.6 });
    const indigoGlow = new THREE.MeshStandardMaterial({ color: 0x818cf8, emissive: 0x4f46e5, emissiveIntensity: 1.05, roughness: 0.2 });

    // 1. 스톤 & 네이비 천문대 데크 바닥
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.10, 3.2), navyMat);
    base.position.set(0, 0.05, 0);
    base.receiveShadow = true;
    slotGroup.add(base);
    const rim = new THREE.Mesh(new THREE.BoxGeometry(3.46, 0.04, 3.26), brassMat);
    rim.position.set(0, 0.02, 0);
    slotGroup.add(rim);

    // 2. 팔각 석조 & 네이비 천문대 타워 + 입구 + 상부 난간 데크
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.92, 1.04, 1.48, 8), stoneMat);
    tower.position.set(-0.42, 0.84, -0.32);
    tower.castShadow = true;
    slotGroup.add(tower);
    const towerBand = new THREE.Mesh(new THREE.CylinderGeometry(0.96, 0.96, 0.14, 8), navyMat);
    towerBand.position.set(-0.42, 1.46, -0.32);
    slotGroup.add(towerBand);
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.64, 0.08), darkMat);
    door.position.set(-0.42, 0.42, 0.66);
    slotGroup.add(door);
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.70, 0.05), brassMat);
    doorFrame.position.set(-0.42, 0.44, 0.64);
    slotGroup.add(doorFrame);
    const deckRing = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.035, 8, 16), brassMat);
    deckRing.rotation.x = Math.PI * 0.5;
    deckRing.position.set(-0.42, 1.68, -0.32);
    slotGroup.add(deckRing);

    // 3. 회전하는 백색 반구형 천문대 돔 + 관측 슬릿 + 대형 황동/실버 망원경 경통
    const domeGroup = new THREE.Group();
    domeGroup.position.set(-0.42, 1.56, -0.32);
    const dome = new THREE.Mesh(new THREE.SphereGeometry(0.92, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.5), domeWhite);
    dome.castShadow = true;
    domeGroup.add(dome);
    const slit = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.72, 0.45), darkMat);
    slit.position.set(0, 0.42, 0.62);
    slit.rotation.x = -0.35;
    domeGroup.add(slit);
    const teleTube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.15, 1.25, 12), silverMat);
    teleTube.position.set(0, 0.62, 0.68);
    teleTube.rotation.x = Math.PI * 0.28;
    domeGroup.add(teleTube);
    const teleCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.12, 12), brassMat);
    teleCollar.position.set(0, 0.96, 1.04);
    teleCollar.rotation.x = Math.PI * 0.28;
    domeGroup.add(teleCollar);
    const teleLens = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 12), indigoGlow);
    teleLens.position.set(0, 1.02, 1.10);
    teleLens.rotation.x = Math.PI * 0.28;
    domeGroup.add(teleLens);
    slotGroup.add(domeGroup);
    gymAnimators.push({ type: 'obsDome', mesh: domeGroup, phase: 0.4 });

    // 4. 야외 별관측 데크: 발광 미니 태양계 / 토성 고리 오러리 (Orrery)
    const orrBase = new THREE.Mesh(new THREE.CylinderGeometry(0.30, 0.36, 0.42, 12), navyMat);
    orrBase.position.set(0.98, 0.31, -0.45);
    slotGroup.add(orrBase);
    const orrery = new THREE.Group();
    orrery.position.set(0.98, 0.88, -0.45);
    const sun = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 12), new THREE.MeshStandardMaterial({ color: 0xfde047, emissive: 0xf59e0b, emissiveIntensity: 1.35 }));
    orrery.add(sun);
    const saturn = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.6 }));
    saturn.position.set(0.36, 0.06, 0);
    orrery.add(saturn);
    const satRing = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.018, 6, 16), brassMat);
    satRing.rotation.x = Math.PI * 0.38;
    satRing.position.copy(saturn.position);
    orrery.add(satRing);
    const mars = new THREE.Mesh(new THREE.SphereGeometry(0.055, 8, 8), new THREE.MeshStandardMaterial({ color: 0xf87171, emissive: 0xdc2626, emissiveIntensity: 0.55 }));
    mars.position.set(-0.24, -0.05, 0.16);
    orrery.add(mars);
    slotGroup.add(orrery);
    gymAnimators.push({ type: 'orrery', mesh: orrery, phase: 0 });

    // 5. 보조 삼각대 망원경 & 발광 성도(Star-Chart) 콘솔
    const tripod = new THREE.Group();
    tripod.position.set(1.05, 0.10, 0.68);
    [-0.14, 0.14, 0].forEach((tx, idx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.62, 6), darkMat);
      leg.position.set(tx, 0.30, idx === 2 ? -0.14 : 0.10);
      leg.rotation.z = tx * 1.4;
      tripod.add(leg);
    });
    const subScope = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.54, 10), brassMat);
    subScope.position.set(0, 0.68, 0);
    subScope.rotation.x = Math.PI * 0.32;
    tripod.add(subScope);
    slotGroup.add(tripod);

    const consoleStand = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.68, 0.42), navyMat);
    consoleStand.position.set(0.18, 0.44, 0.88);
    slotGroup.add(consoleStand);
    const starScreen = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.32, 0.04), indigoGlow);
    starScreen.position.set(0.18, 0.82, 0.88);
    starScreen.rotation.x = -0.52;
    slotGroup.add(starScreen);

    // 6. 인디고 스타라이트 조명 & 네온 간판
    const starLight = new THREE.PointLight(0x818cf8, 1.15, 5.2);
    starLight.position.set(0.1, 2.25, 0.2);
    slotGroup.add(starLight);
    const sign = makeSprite('🔭 OBSERVATORY · 천문대', '#c7d2fe', 'rgba(30,27,75,0.94)', 2.45);
    sign.position.set(0, 2.95, -0.35);
    slotGroup.add(sign);
  }

  // 대형 냉각탑 (@se.ri.thy_ · 쌍곡면 대형 냉각탑 + 하부 V트러스 + 냉각수 집수조 + 순환 배관 + 수증기)
  function buildCoolingTower(slotGroup) {
    const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.84, metalness: 0.2 });
    const concreteMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78, metalness: 0.14 });
    const lightConc = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.7, metalness: 0.18 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.75 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.32, metalness: 0.85 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.35 });
    const cyanMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.45, transparent: true, opacity: 0.78 });
    const steamMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.74, roughness: 0.9 });

    // 1. 기초 패드 + 냉각수 집수조 (Water Basin)
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.18, 2.85), padMat);
    pad.position.set(0, 0.09, 0);
    pad.receiveShadow = true;
    slotGroup.add(pad);

    const basinWall = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.34, 2.15), darkSteel);
    basinWall.position.set(-0.55, 0.35, -0.15);
    slotGroup.add(basinWall);
    const basinWater = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.10, 1.92), cyanMat);
    basinWater.position.set(-0.55, 0.50, -0.15);
    slotGroup.add(basinWater);
    gymAnimators.push({ type: 'waterWave', mesh: basinWater, baseY: 0.50, phase: 0.6 });

    // 2. 메인 대형 쌍곡면 냉각탑 (Hyperbolic Cooling Tower) + 하부 개방형 V자 지지 기둥
    const tx = -0.55, tz = -0.15;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.52, 8), lightConc);
      strut.position.set(tx + Math.cos(a) * 0.78, 0.68, tz + Math.sin(a) * 0.78);
      strut.rotation.z = Math.cos(a) * 0.25;
      strut.rotation.x = -Math.sin(a) * 0.25;
      slotGroup.add(strut);
    }
    const ctLow = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.88, 0.75, 24), concreteMat);
    ctLow.position.set(tx, 1.24, tz);
    ctLow.castShadow = true;
    slotGroup.add(ctLow);
    const ctWaist = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.72, 0.75, 24), lightConc);
    ctWaist.position.set(tx, 1.98, tz);
    ctWaist.castShadow = true;
    slotGroup.add(ctWaist);
    const ctFlare = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.56, 0.55, 24), concreteMat);
    ctFlare.position.set(tx, 2.62, tz);
    ctFlare.castShadow = true;
    slotGroup.add(ctFlare);

    // 항공 경고 빨강·흰색 링 & 내부 개구부 + 회전 배기팬
    const warnRed = new THREE.Mesh(new THREE.TorusGeometry(0.67, 0.048, 8, 24), redMat);
    warnRed.rotation.x = Math.PI / 2;
    warnRed.position.set(tx, 2.86, tz);
    slotGroup.add(warnRed);
    const hole = new THREE.Mesh(new THREE.CylinderGeometry(0.59, 0.59, 0.05, 20), darkSteel);
    hole.position.set(tx, 2.88, tz);
    slotGroup.add(hole);
    const fan = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.04, 0.14), steelMat);
    fan.position.set(tx, 2.89, tz);
    slotGroup.add(fan);
    spinners.push(fan);

    // 피어오르는 흰 수증기 기둥 5개
    for (let si = 0; si < 5; si++) {
      const puff = new THREE.Mesh(new THREE.SphereGeometry(0.28 + (si % 2) * 0.09, 10, 10), steamMat);
      puff.position.set(tx + (si - 2) * 0.09, 3.05 + si * 0.25, tz);
      slotGroup.add(puff);
      gymAnimators.push({ type: 'waterBubble', mesh: puff, baseX: tx + (si - 2) * 0.11, minY: 2.95, span: 1.25, speed: 0.42 + si * 0.05, phase: si * 0.22 });
    }

    // 3. 우측 보조 냉각탑 + 열교환 순환 펌프 & 배관
    const ax = 1.15, az = -0.38;
    const auxTower = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 1.55, 18), lightConc);
    auxTower.position.set(ax, 0.95, az);
    auxTower.castShadow = true;
    slotGroup.add(auxTower);
    const auxRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.035, 8, 18), redMat);
    auxRim.rotation.x = Math.PI / 2;
    auxRim.position.set(ax, 1.72, az);
    slotGroup.add(auxRim);
    const auxPuff = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), steamMat);
    auxPuff.position.set(ax, 1.95, az);
    slotGroup.add(auxPuff);
    gymAnimators.push({ type: 'waterBubble', mesh: auxPuff, baseX: ax, minY: 1.80, span: 0.75, speed: 0.38, phase: 0.5 });

    // 연결 냉각수 배관 + 펌프 + 밸브
    [0.52, 0.96].forEach((py) => {
      const pipe = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.25, 10), steelMat);
      pipe.rotation.z = Math.PI / 2;
      pipe.position.set(0.32, py, -0.25);
      slotGroup.add(pipe);
    });
    const pumpBox = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.48, 0.50), darkSteel);
    pumpBox.position.set(1.12, 0.42, 0.62);
    slotGroup.add(pumpBox);
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 8, 14), redMat);
    valve.position.set(0.55, 1.12, -0.25);
    slotGroup.add(valve);

    // 4. 냉각수 온도 제어 콘솔 + 대형냉각탑 네온 간판
    const con = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.85, 0.36), darkSteel);
    con.position.set(0.55, 0.58, 0.92);
    slotGroup.add(con);
    const scr = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.30, 0.05), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.95 }));
    scr.position.set(0.55, 0.88, 1.10);
    slotGroup.add(scr);

    const sign = makeSprite('❄️ COOLING TOWER · 대형냉각탑', '#7dd3fc', 'rgba(12,74,110,0.94)', 2.55);
    sign.position.set(0, 3.35, -0.95);
    slotGroup.add(sign);
  }

  // 배관·용접 작업장 (@kyungvely_96 · 산소·아세틸렌 가스통 + 아크 용접기 + 플랜지 배관 작업대 + 실시간 스파크 + 파이프 랙)
  function buildWeldingPipeShop(slotGroup) {
    const padMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.85, metalness: 0.22 });
    const darkIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5, metalness: 0.78 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.86 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.35, metalness: 0.8 });
    const hazardYlw = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.42 });
    const oxyGreen = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.38, metalness: 0.45 });
    const aceRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.38, metalness: 0.45 });
    const arcBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.0 });
    const sparkMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.8 });

    // 1. 철판 작업장 패드 + 안전 노랑 라인
    const pad = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.18, 2.75), padMat);
    pad.position.set(0, 0.09, 0);
    pad.receiveShadow = true;
    slotGroup.add(pad);
    [-1.32, 1.32].forEach((hz) => {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(3.78, 0.03, 0.08), hazardYlw);
      strip.position.set(0, 0.195, hz);
      slotGroup.add(strip);
    });

    // 2. 좌측: 산소·아세틸렌 고압 용접 가스통 트롤리 + TIG/아크 용접기 본체
    const cart = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.12, 0.58), darkIron);
    cart.position.set(-1.18, 0.24, -0.35);
    slotGroup.add(cart);
    [[-1.34, oxyGreen, 1.05], [-0.98, aceRed, 0.92]].forEach(([gx, gmat, gh]) => {
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, gh, 12), gmat);
      cyl.position.set(gx, 0.30 + gh / 2, -0.40);
      cyl.castShadow = true;
      slotGroup.add(cyl);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2), gmat);
      cap.position.set(gx, 0.30 + gh, -0.40);
      slotGroup.add(cap);
      const gauge = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.10, 10), steelMat);
      gauge.position.set(gx, 0.36 + gh + 0.08, -0.40);
      slotGroup.add(gauge);
    });
    // 아크 용접기 본체
    const welder = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.52, 0.44), hazardYlw);
    welder.position.set(-1.15, 0.44, 0.48);
    welder.castShadow = true;
    slotGroup.add(welder);
    const welderScr = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.04), arcBlue);
    welderScr.position.set(-1.15, 0.54, 0.70);
    slotGroup.add(welderScr);

    // 3. 중앙: 강철 용접 작업대 + T자 플랜지 배관 어셈블리 + 게이트 밸브 + 실시간 용접 불꽃
    const bench = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.12, 0.95), steelMat);
    bench.position.set(-0.02, 0.88, -0.10);
    bench.castShadow = true;
    slotGroup.add(bench);
    [[-0.64, -0.48], [0.60, -0.48], [-0.64, 0.28], [0.60, 0.28]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.70, 0.10), darkIron);
      leg.position.set(lx, 0.53, lz);
      slotGroup.add(leg);
    });
    // 작업대 위 조립 중인 대형 플랜지 배관 + 붉은 밸브
    const mainPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 1.18, 12), copperMat);
    mainPipe.rotation.z = Math.PI / 2;
    mainPipe.position.set(-0.02, 1.08, -0.10);
    slotGroup.add(mainPipe);
    const teePipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.48, 12), steelMat);
    teePipe.position.set(0.08, 1.28, -0.10);
    slotGroup.add(teePipe);
    const flange = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.06, 12), darkIron);
    flange.rotation.z = Math.PI / 2;
    flange.position.set(-0.56, 1.08, -0.10);
    slotGroup.add(flange);
    const valve = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.032, 8, 14), aceRed);
    valve.rotation.x = Math.PI / 2;
    valve.position.set(0.08, 1.54, -0.10);
    slotGroup.add(valve);

    // 용접 불꽃 조명 + 파티클 6개 (gundamBuild 애니메이션 재사용!)
    const sparkLight = new THREE.PointLight(0xfef08a, 0, 5.2);
    sparkLight.position.set(-0.22, 1.25, 0.02);
    slotGroup.add(sparkLight);
    const sparks = [];
    for (let si = 0; si < 6; si++) {
      const sp = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.055), sparkMat);
      sp.position.set(-0.22, 1.18, 0.0);
      slotGroup.add(sp);
      sparks.push({ mesh: sp, ox: -0.22, oy: 1.18, oz: 0.0, ang: si * 1.05 });
    }
    gymAnimators.push({ type: 'gundamBuild', builder: null, sparkLight, sparks, phase: 0.7 });

    // 4. 우측: 3단 대형 스틸·구리·배관 적재 랙
    const rackX = 1.24, rackZ = -0.05;
    [[-0.36, -0.52], [0.36, -0.52], [-0.36, 0.52], [0.36, 0.52]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.48, 0.08), hazardYlw);
      post.position.set(rackX + px, 0.92, rackZ + pz);
      slotGroup.add(post);
    });
    [[0.46, steelMat], [0.92, copperMat], [1.38, oxyGreen]].forEach(([ry, pmat]) => {
      [-0.22, 0.0, 0.22].forEach((oz) => {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.92, 10), pmat);
        p.rotation.z = Math.PI / 2;
        p.position.set(rackX, ry, rackZ + oz);
        slotGroup.add(p);
      });
    });

    // 5. 개미인력사무소 소장 데스크 + 자격증 액자 3종 + 일감 현황판
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.56, 0.44), darkIron);
    desk.position.set(0.0, 0.46, 0.88);
    desk.castShadow = true;
    slotGroup.add(desk);
    const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.48), hazardYlw);
    deskTop.position.set(0.0, 0.75, 0.88);
    slotGroup.add(deskTop);
    const jobBoard = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.64, 0.06), darkIron);
    jobBoard.position.set(-1.15, 1.48, 0.48);
    slotGroup.add(jobBoard);
    const boardFace = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.52, 0.07), new THREE.MeshStandardMaterial({ color: 0x0f172a, emissive: 0x1e293b, emissiveIntensity: 0.4 }));
    boardFace.position.set(-1.15, 1.48, 0.485);
    slotGroup.add(boardFace);
    // 벽면·보드 상단 자격증 액자 3개 (특수용접·배관·기밀시공)
    [-0.28, 0.0, 0.28].forEach((cx) => {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.04), hazardYlw);
      frame.position.set(cx, 1.72, -0.92);
      slotGroup.add(frame);
      const cert = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.05), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 }));
      cert.position.set(cx, 1.72, -0.915);
      slotGroup.add(cert);
    });

    // 6. 네온 간판 (개미인력사무소 · 배관·특수용접)
    const sign = makeSprite('🐜 개미인력사무소 · 배관·특수용접', '#fbbf24', 'rgba(30,41,59,0.95)', 2.75);
    sign.position.set(0, 2.38, -0.95);
    slotGroup.add(sign);
  }

  // 롤러장 (@canesis0519 · 네온 롤러 트랙 + 회전 미러볼 + DJ 부스 + 스케이터 2명)
  function buildRollerRink(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.35, metalness: 0.2 });
    const trackMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.35, metalness: 0.1 });
    const pinkNeon = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.35 });
    const cyanNeon = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.7), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    const track = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.05, 2.25), trackMat);
    track.position.set(0, 0.18, 0.05); slotGroup.add(track);
    const innerPad = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.06, 0.95), floorMat);
    innerPad.position.set(0, 0.19, 0.05); slotGroup.add(innerPad);
    [[3.35, 0.08, 0.08, 0, 0.42, -1.16, pinkNeon], [3.35, 0.08, 0.08, 0, 0.42, 1.24, cyanNeon], [0.08, 0.08, 2.42, -1.66, 0.42, 0.04, cyanNeon], [0.08, 0.08, 2.42, 1.66, 0.42, 0.04, pinkNeon]].forEach(([w, h, d, x, y, z, m]) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m);
      rail.position.set(x, y, z); slotGroup.add(rail);
    });
    const discoG = new THREE.Group();
    discoG.position.set(0, 1.85, 0.05);
    const ball = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1, emissive: 0x6366f1, emissiveIntensity: 0.45 }));
    discoG.add(ball);
    slotGroup.add(discoG);
    spinners.push(discoG);
    const dLight = new THREE.PointLight(0xec4899, 1.2, 6.5);
    dLight.position.set(0, 1.65, 0.05); slotGroup.add(dLight);
    const dj = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.55, 0.42), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }));
    dj.position.set(0, 0.48, -0.82); slotGroup.add(dj);
    const djGlow = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.12, 0.04), cyanNeon);
    djGlow.position.set(0, 0.62, -0.60); slotGroup.add(djGlow);
    [0xf472b6, 0x38bdf8].forEach((col, si) => {
      const sk = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.34, 0.16), new THREE.MeshStandardMaterial({ color: col }));
      body.position.y = 0.28; sk.add(body);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.20, 0.20), new THREE.MeshStandardMaterial({ color: 0xfed7aa }));
      head.position.y = 0.55; sk.add(head);
      slotGroup.add(sk);
      gymAnimators.push({ type: 'beeOrbit', mesh: sk, baseX: 0, baseY: 0.24, baseZ: 0.05, radius: 1.05, speed: 1.35, phase: si * Math.PI });
    });
    const sign = makeSprite('🛼 ROLLER RINK · 롤러장', '#f472b6', 'rgba(30,27,75,0.94)', 2.45);
    sign.position.set(0, 2.45, -1.05); slotGroup.add(sign);
  }

  // 대형 도서관 (@seojunraphael0210 · 3단 원목 책장 3동 + 알록달록 책 + 사다리 + 열람 테이블 + 초록 스탠드)
  function buildLibrary(slotGroup) {
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.72 });
    const woodFloor = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.65 });
    const brassMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.75, roughness: 0.25 });
    const lampGreen = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.15 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.7), woodFloor);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    const bookColors = [0xdc2626, 0x2563eb, 0x16a34a, 0xd97706, 0x7c3aed, 0xe2e8f0];
    [-1.12, 0, 1.12].forEach((sx, si) => {
      const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.96, 1.95, 0.42), woodDark);
      shelf.position.set(sx, 1.12, -0.92); shelf.castShadow = true; slotGroup.add(shelf);
      [0.52, 1.02, 1.52].forEach((by, bi) => {
        for (let k = 0; k < 5; k++) {
          const bMat = new THREE.MeshStandardMaterial({ color: bookColors[(si * 3 + bi * 2 + k) % bookColors.length], roughness: 0.6 });
          const bk = new THREE.Mesh(new THREE.BoxGeometry(0.13, 0.28 + (k % 2) * 0.05, 0.24), bMat);
          bk.position.set(sx - 0.34 + k * 0.17, by, -0.78); slotGroup.add(bk);
        }
      });
    });
    [-0.14, 0.14].forEach((lx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.85, 0.05), brassMat);
      rail.position.set(0.55 + lx, 1.05, -0.58); rail.rotation.x = -0.14; slotGroup.add(rail);
    });
    const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.10, 0.85), woodDark);
    tbl.position.set(0, 0.68, 0.42); tbl.castShadow = true; slotGroup.add(tbl);
    [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]].forEach(([tx, tz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.56, 0.09), woodDark);
      leg.position.set(tx, 0.38, 0.42 + tz); slotGroup.add(leg);
    });
    const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.10, 0.22, 8), brassMat);
    lampBase.position.set(-0.35, 0.84, 0.42); slotGroup.add(lampBase);
    const shade = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.12, 0.16), lampGreen);
    shade.position.set(-0.35, 0.98, 0.42); slotGroup.add(shade);
    const openBook = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.05, 0.24), new THREE.MeshStandardMaterial({ color: 0xfef3c7 }));
    openBook.position.set(0.28, 0.76, 0.46); slotGroup.add(openBook);
    const libLight = new THREE.PointLight(0xfde68a, 1.15, 6.0);
    libLight.position.set(0, 1.7, 0.2); slotGroup.add(libLight);
    const sign = makeSprite('📚 GRAND LIBRARY · 대형 도서관', '#fde68a', 'rgba(69,26,3,0.94)', 2.55);
    sign.position.set(0, 2.45, -1.05); slotGroup.add(sign);
  }

  // 대장간 (@kb_jun_x · 붉은 화덕 + 강철 모루 + 달궈진 검 + 냉각 물통 + 무기 거치대)
  function buildBlacksmith(slotGroup) {
    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.88 });
    const darkStone = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.9 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.8, roughness: 0.3 });
    const fireGlow = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.8 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.5, 0.16, 2.6), stoneMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    const hearth = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.85, 0.95), darkStone);
    hearth.position.set(-1.05, 0.58, -0.55); hearth.castShadow = true; slotGroup.add(hearth);
    const chimney = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.35, 0.65), darkStone);
    chimney.position.set(-1.05, 1.65, -0.68); slotGroup.add(chimney);
    const embers = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.22, 0.56), fireGlow);
    embers.position.set(-1.05, 1.06, -0.45); slotGroup.add(embers);
    const fLight = new THREE.PointLight(0xf97316, 1.6, 6.5);
    fLight.position.set(-1.05, 1.45, -0.35); slotGroup.add(fLight);
    gymAnimators.push({ type: 'bunkerWarning', mesh: embers, light: fLight, phase: 0.8 });
    const anvilBase = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.34, 0.36), ironMat);
    anvilBase.position.set(0.15, 0.33, 0.18); slotGroup.add(anvilBase);
    const anvilTop = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.22, 0.42), ironMat);
    anvilTop.position.set(0.15, 0.60, 0.18); anvilTop.castShadow = true; slotGroup.add(anvilTop);
    const hotBlade = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.05, 0.10), fireGlow);
    hotBlade.position.set(0.15, 0.74, 0.18); slotGroup.add(hotBlade);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.26, 0.56, 12), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 }));
    barrel.position.set(0.95, 0.44, 0.35); slotGroup.add(barrel);
    const bWater = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.05, 12), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.4 }));
    bWater.position.set(0.95, 0.72, 0.35); slotGroup.add(bWater);
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.16), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 }));
    rack.position.set(1.05, 0.74, -0.82); slotGroup.add(rack);
    [-0.22, 0.22].forEach((wx) => {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.04), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 }));
      blade.position.set(1.05 + wx, 0.88, -0.70); slotGroup.add(blade);
      const guard = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.06), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7 }));
      guard.position.set(1.05 + wx, 0.55, -0.70); slotGroup.add(guard);
    });
    const sign = makeSprite('⚒️ BLACKSMITH · 대장간', '#fb923c', 'rgba(67,20,7,0.94)', 2.4);
    sign.position.set(0, 2.42, -1.02); slotGroup.add(sign);
  }

  // 미사일 저장고 (@seo1234691 · 기립형 탄도미사일 + 수평 크래들 미사일 2기 + 방폭 벽 + 경고등)
  function buildMissileDepot(slotGroup) {
    const concMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7, roughness: 0.3 });
    const bodyWhite = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.35, metalness: 0.25 });
    const warheadRed = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35, metalness: 0.3 });
    const warnAmber = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xd97706, emissiveIntensity: 0.5 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.7), concMat);
    base.position.set(0, 0.09, 0); base.receiveShadow = true; slotGroup.add(base);
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.55, 0.22), steelMat);
    wall.position.set(0, 0.94, -1.15); wall.castShadow = true; slotGroup.add(wall);
    const makeMissile = (len = 1.65) => {
      const mg = new THREE.Group();
      const cyl = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.17, len, 12), bodyWhite);
      mg.add(cyl);
      const nose = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 12), warheadRed);
      nose.position.y = len * 0.5 + 0.21; mg.add(nose);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.165, 0.165, 0.12, 12), warnAmber);
      band.position.y = len * 0.28; mg.add(band);
      [0, Math.PI * 0.5].forEach((ry) => {
        const fin = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.26, 0.04), steelMat);
        fin.position.y = -len * 0.42; fin.rotation.y = ry; mg.add(fin);
      });
      return mg;
    };
    const siloPad = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.58, 0.28, 12), steelMat);
    siloPad.position.set(-1.05, 0.30, -0.35); slotGroup.add(siloPad);
    const vMissile = makeMissile(1.75);
    vMissile.position.set(-1.05, 1.32, -0.35); slotGroup.add(vMissile);
    [-0.25, 0.52].forEach((mz) => {
      const cradle = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 0.36), steelMat);
      cradle.position.set(0.68, 0.30, mz); slotGroup.add(cradle);
      const hMissile = makeMissile(1.45);
      hMissile.rotation.z = -Math.PI * 0.5;
      hMissile.position.set(0.58, 0.58, mz); slotGroup.add(hMissile);
    });
    const redL = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 1.6 }));
    redL.position.set(0, 1.78, -1.10); slotGroup.add(redL);
    const mLight = new THREE.PointLight(0xef4444, 1.1, 5.5);
    mLight.position.set(0, 1.85, -0.95); slotGroup.add(mLight);
    gymAnimators.push({ type: 'bunkerWarning', mesh: redL, light: mLight, phase: 1.5 });
    const sign = makeSprite('🚀 MISSILE DEPOT · 미사일 저장고', '#f87171', 'rgba(69,10,10,0.94)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 칼국수집 (@hxnul9 · 육수 가마솥 + 반죽 도마 & 밀대 + 원목 식탁 & 칼국수 그릇 + 김치 + 초롱등)
  function buildKalguksuShop(slotGroup) {
    const woodWarm = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.68 });
    const woodDark = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.75 });
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xd6d3d1, roughness: 0.7 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.82, roughness: 0.25 });
    const brothMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.35, roughness: 0.3 });
    const burnerGlow = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 1.5 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.16, 2.7), tileMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 주방 카운터 + 가마솥 육수통
    const counter = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.72, 0.72), woodDark);
    counter.position.set(0, 0.52, -0.82); counter.castShadow = true; slotGroup.add(counter);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.40, 0.36, 0.44, 16), steelMat);
    pot.position.set(-0.92, 1.06, -0.82); pot.castShadow = true; slotGroup.add(pot);
    const burner = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.05, 14), burnerGlow);
    burner.position.set(-0.92, 0.86, -0.82); slotGroup.add(burner);
    const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.35, 0.04, 14), brothMat);
    broth.position.set(-0.92, 1.27, -0.82); slotGroup.add(broth);
    // 김이 모락모락 나는 수증기
    for (let si = 0; si < 3; si++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.11 + si * 0.03, 8, 8),
        new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.55, roughness: 0.9 })
      );
      puff.position.set(-0.92 + (si - 1) * 0.10, 1.48 + si * 0.22, -0.82);
      slotGroup.add(puff);
      gymAnimators.push({ type: 'beeOrbit', mesh: puff, baseX: -0.92, baseY: 1.55 + si * 0.18, baseZ: -0.82, radius: 0.10, speed: 1.2 + si * 0.3, phase: si * 2.1 });
    }
    // 반죽 도마 & 밀대
    const board = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.06, 0.52), new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 }));
    board.position.set(0.12, 0.91, -0.82); slotGroup.add(board);
    const dough = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.05, 0.34), new THREE.MeshStandardMaterial({ color: 0xfffbeb, roughness: 0.85 }));
    dough.position.set(0.06, 0.96, -0.82); slotGroup.add(dough);
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.52, 8), woodWarm);
    pin.rotation.z = Math.PI * 0.5; pin.position.set(0.16, 1.00, -0.70); slotGroup.add(pin);
    // 우측 그릇 스택
    for (let bi = 0; bi < 4; bi++) {
      const bStack = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.11, 0.08, 12), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25 }));
      bStack.position.set(1.08, 0.92 + bi * 0.075, -0.82); slotGroup.add(bStack);
    }
    // 원목 식탁 2개 + 칼국수 그릇 + 김치 접시
    [-0.85, 0.85].forEach((tx) => {
      const tbl = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.08, 0.76), woodWarm);
      tbl.position.set(tx, 0.64, 0.45); tbl.castShadow = true; slotGroup.add(tbl);
      [[-0.46, -0.28], [0.46, -0.28], [-0.46, 0.28], [0.46, 0.28]].forEach(([lx, lz]) => {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.50, 0.08), woodDark);
        leg.position.set(tx + lx, 0.38, 0.45 + lz); slotGroup.add(leg);
      });
      // 칼국수 그릇 + 면/국물 + 파 고명
      const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.12, 0.12, 12), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.2 }));
      bowl.position.set(tx - 0.18, 0.74, 0.45); slotGroup.add(bowl);
      const soup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 0.03, 12), brothMat);
      soup.position.set(tx - 0.18, 0.79, 0.45); slotGroup.add(soup);
      const scallion = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.03, 0.09), new THREE.MeshStandardMaterial({ color: 0x22c55e }));
      scallion.position.set(tx - 0.18, 0.81, 0.45); slotGroup.add(scallion);
      // 김치 접시
      const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.10, 0.04, 10), new THREE.MeshStandardMaterial({ color: 0xe2e8f0 }));
      plate.position.set(tx + 0.24, 0.70, 0.48); slotGroup.add(plate);
      const kimchi = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.05, 0.10), new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.6 }));
      kimchi.position.set(tx + 0.24, 0.74, 0.48); slotGroup.add(kimchi);
    });
    // 초롱등 + 따뜻한 조명
    const lantern = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.34, 10), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 1.35 }));
    lantern.position.set(0, 1.88, -0.15); slotGroup.add(lantern);
    const kLight = new THREE.PointLight(0xfbbf24, 1.3, 6.2);
    kLight.position.set(0, 1.72, 0.0); slotGroup.add(kLight);
    const sign = makeSprite('🍜 KALGUKSU · 손칼국수집', '#fde68a', 'rgba(120,53,15,0.95)', 2.45);
    sign.position.set(0, 2.46, -1.05); slotGroup.add(sign);
  }

  // 반물질 연구소 (@mj.eon14 · 자기장 격리 챔버 + 부유 반물질 코어 + 이중 회전 자기장 링 + 초전도 코일 4기 + 제어 콘솔)
  function buildAntimatterLab(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.5 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.78, roughness: 0.25 });
    const violetNeon = new THREE.MeshStandardMaterial({ color: 0xd946ef, emissive: 0xc026d3, emissiveIntensity: 1.9 });
    const cyanNeon = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.5 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xa5f3fc, transparent: true, opacity: 0.24, roughness: 0.1, metalness: 0.3 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.18, 2.7), floorMat);
    base.position.set(0, 0.09, 0); base.receiveShadow = true; slotGroup.add(base);
    // 중앙 자기장 격리 챔버 받침대 + 상부 캡
    const pedBot = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.86, 0.26, 16), steelMat);
    pedBot.position.set(0, 0.30, -0.05); slotGroup.add(pedBot);
    const pedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.76, 0.76, 0.20, 16), steelMat);
    pedTop.position.set(0, 2.02, -0.05); slotGroup.add(pedTop);
    const chamber = new THREE.Mesh(new THREE.CylinderGeometry(0.64, 0.64, 1.50, 16), glassMat);
    chamber.position.set(0, 1.18, -0.05); slotGroup.add(chamber);
    // 부유하는 반물질 코어 + 이중 회전 자기장 링
    const coreG = new THREE.Group();
    coreG.position.set(0, 1.18, -0.05);
    const core = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 1), violetNeon);
    coreG.add(core);
    const ring1 = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.038, 8, 24), cyanNeon);
    ring1.rotation.x = Math.PI * 0.35; coreG.add(ring1);
    const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.032, 8, 24), violetNeon);
    ring2.rotation.y = Math.PI * 0.4; ring2.rotation.x = -Math.PI * 0.28; coreG.add(ring2);
    slotGroup.add(coreG);
    spinners.push(coreG);
    const amLight = new THREE.PointLight(0xd946ef, 1.75, 7.0);
    amLight.position.set(0, 1.25, -0.05); slotGroup.add(amLight);
    gymAnimators.push({ type: 'bunkerWarning', mesh: core, light: amLight, phase: 0.4 });
    // 4개 초전도 냉각·자기장 인젝터 타워
    [[-1.18, -0.78], [1.18, -0.78], [-1.18, 0.68], [1.18, 0.68]].forEach(([cx, cz]) => {
      const coil = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.24, 1.38, 10), steelMat);
      coil.position.set(cx, 0.86, cz); coil.castShadow = true; slotGroup.add(coil);
      const band = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.14, 10), cyanNeon);
      band.position.set(cx, 1.12, cz); slotGroup.add(band);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), violetNeon);
      cap.position.set(cx, 1.60, cz); slotGroup.add(cap);
    });
    // 우측 제어 콘솔 + 홀로그램 모니터
    const consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.62, 0.44), steelMat);
    consoleDesk.position.set(0, 0.48, 0.98); slotGroup.add(consoleDesk);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.32, 0.04), cyanNeon);
    screen.position.set(0, 0.96, 0.98); screen.rotation.x = -0.25; slotGroup.add(screen);
    const sign = makeSprite('⚛️ ANTIMATTER LAB · 반물질 연구소', '#f0abfc', 'rgba(59,7,100,0.95)', 2.6);
    sign.position.set(0, 2.52, -1.05); slotGroup.add(sign);
  }

  // 국악 연습실 (@1star.217 · 원목 마루 + 한지 창살 벽 + 대고(북) + 가야금 + 장구 + 방석)
  function buildGugakStudio(slotGroup) {
    const woodFloor = new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 });
    const darkWood = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.78 });
    const hanjiMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.28, roughness: 0.6 });
    const redLacquer = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.35, metalness: 0.15 });
    const drumSkin = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 });
    const silkBlue = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.7 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.7, roughness: 0.25 });

    // 원목 마루 바닥
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), woodFloor);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 뒤쪽 한지 창살 벽
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.95, 0.10), hanjiMat);
    backWall.position.set(0, 1.12, -1.12); slotGroup.add(backWall);
    [-1.4, -0.7, 0, 0.7, 1.4].forEach((gx) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.07, 1.98, 0.14), darkWood);
      bar.position.set(gx, 1.12, -1.12); slotGroup.add(bar);
    });
    [0.5, 1.15, 1.8, 2.08].forEach((gy) => {
      const bar = new THREE.Mesh(new THREE.BoxGeometry(2.96, 0.07, 0.14), darkWood);
      bar.position.set(0, gy, -1.12); slotGroup.add(bar);
    });
    // 중앙 대고 (큰 북 + 원목 거치대)
    const drumStandL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.55), darkWood);
    drumStandL.position.set(-0.95, 0.72, -0.35); slotGroup.add(drumStandL);
    const drumStandR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.15, 0.55), darkWood);
    drumStandR.position.set(-0.25, 0.72, -0.35); slotGroup.add(drumStandR);
    const bigDrum = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.56, 16), redLacquer);
    bigDrum.rotation.x = Math.PI / 2; bigDrum.position.set(-0.60, 0.98, -0.35); bigDrum.castShadow = true; slotGroup.add(bigDrum);
    const drumFace = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.59, 16), drumSkin);
    drumFace.rotation.x = Math.PI / 2; drumFace.position.set(-0.60, 0.98, -0.35); slotGroup.add(drumFace);
    // 우측 가야금 + 좌식 탁자
    const table = new THREE.Mesh(new THREE.BoxGeometry(1.35, 0.24, 0.48), darkWood);
    table.position.set(0.75, 0.28, -0.15); slotGroup.add(table);
    const gayageum = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.10, 0.30), woodFloor);
    gayageum.position.set(0.75, 0.45, -0.15); slotGroup.add(gayageum);
    [-0.42, -0.22, 0, 0.22, 0.42].forEach((ax) => {
      const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.24), goldMat);
      bridge.position.set(0.75 + ax, 0.52, -0.15); slotGroup.add(bridge);
    });
    // 앞쪽 방석 + 장구
    const cushion = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.08, 0.65), silkBlue);
    cushion.position.set(0.55, 0.20, 0.68); slotGroup.add(cushion);
    const jangguL = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.08, 0.26, 12), redLacquer);
    jangguL.rotation.z = Math.PI / 2; jangguL.position.set(0.42, 0.44, 0.68); slotGroup.add(jangguL);
    const jangguR = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.22, 0.26, 12), redLacquer);
    jangguR.rotation.z = Math.PI / 2; jangguR.position.set(0.68, 0.44, 0.68); slotGroup.add(jangguR);
    const sign = makeSprite('🥁 GUGAK STUDIO · 국악 연습실', '#fde68a', 'rgba(120,53,15,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 만화카페 (@ssinyunho973 · 원목 책장 2동 + 컬러 만화책 + 2층 다락방 굴방 + 빈백 + 라면/음료 카운터)
  function buildMangaCafe(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.72 });
    const shelfWood = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.75 });
    const loftMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.68 });
    const cushionMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.8 });
    const warmLight = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.85 });
    const bookColors = [0xef4444, 0x3b82f6, 0x10b981, 0xfacc15, 0xec4899, 0x8b5cf6, 0xf97316];

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 좌측 대형 만화책장
    const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.85, 0.38), shelfWood);
    shelf.position.set(-0.88, 1.08, -0.95); shelf.castShadow = true; slotGroup.add(shelf);
    [0.52, 0.92, 1.32, 1.70].forEach((by, rowIdx) => {
      for (let bi = 0; bi < 7; bi++) {
        const bMat = new THREE.MeshStandardMaterial({ color: bookColors[(bi + rowIdx * 2) % bookColors.length], roughness: 0.55 });
        const book = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.26, 0.24), bMat);
        book.position.set(-1.32 + bi * 0.145, by, -0.84); slotGroup.add(book);
      }
    });
    // 우측 2층 다락방 굴방 (복층 큐브 + 사다리 + 빈백)
    const loftBox = new THREE.Mesh(new THREE.BoxGeometry(1.35, 1.75, 1.15), loftMat);
    loftBox.position.set(0.82, 1.04, -0.52); loftBox.castShadow = true; slotGroup.add(loftBox);
    const upperNook = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.68, 0.12), warmLight);
    upperNook.position.set(0.82, 1.45, 0.06); slotGroup.add(upperNook);
    const lowerNook = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.68, 0.12), warmLight);
    lowerNook.position.set(0.82, 0.58, 0.06); slotGroup.add(lowerNook);
    // 사다리
    [-0.12, 0.12].forEach((lx) => {
      const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.65, 0.05), shelfWood);
      rail.position.set(0.18 + lx, 0.98, 0.12); slotGroup.add(rail);
    });
    // 앞쪽 빈백 소파 + 라면/아아 테이블
    const beanbag = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.34, 0.72), cushionMat);
    beanbag.position.set(-0.78, 0.33, 0.52); slotGroup.add(beanbag);
    const miniTbl = new THREE.Mesh(new THREE.BoxGeometry(0.65, 0.38, 0.48), shelfWood);
    miniTbl.position.set(0.05, 0.35, 0.68); slotGroup.add(miniTbl);
    const ramenBowl = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.10, 0.12, 10), new THREE.MeshStandardMaterial({ color: 0xfef08a, roughness: 0.4 }));
    ramenBowl.position.set(-0.10, 0.60, 0.68); slotGroup.add(ramenBowl);
    const coffeeCup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.16, 8), new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 }));
    coffeeCup.position.set(0.18, 0.62, 0.68); slotGroup.add(coffeeCup);
    const sign = makeSprite('📚 MANGA CAFE · 만화카페', '#fde047', 'rgba(120,53,15,0.95)', 2.45);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 질량형 제진 장치 TMD (@sing._0314 · 4주 강철 갠트리 + 대형 황금 TMD 진자 구체 + 4방향 유압 댐퍼 + 지진파 모니터)
  function buildTmdRoom(slotGroup) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65, metalness: 0.35 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.35, metalness: 0.75 });
    const goldSphereMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xb45309, emissiveIntensity: 0.32, metalness: 0.82, roughness: 0.22 });
    const hazardMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const pistonMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
    const cyanScreen = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.9 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.18, 2.5), baseMat);
    base.position.set(0, 0.09, 0); base.receiveShadow = true; slotGroup.add(base);
    // 안전 황색 테두리
    const trim = new THREE.Mesh(new THREE.BoxGeometry(3.26, 0.06, 2.56), hazardMat);
    trim.position.set(0, 0.19, 0); slotGroup.add(trim);
    // 4개 강철 갠트리 기둥 + 상부 프레임
    const corners = [[-1.05, -0.82], [1.05, -0.82], [-1.05, 0.68], [1.05, 0.68]];
    corners.forEach(([px, pz]) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.16, 2.15, 0.16), steelMat);
      col.position.set(px, 1.25, pz); col.castShadow = true; slotGroup.add(col);
    });
    const topBeamF = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 0.16), steelMat);
    topBeamF.position.set(0, 2.28, 0.68); slotGroup.add(topBeamF);
    const topBeamB = new THREE.Mesh(new THREE.BoxGeometry(2.26, 0.16, 0.16), steelMat);
    topBeamB.position.set(0, 2.28, -0.82); slotGroup.add(topBeamB);
    const topCross = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 1.66), hazardMat);
    topCross.position.set(0, 2.30, -0.07); slotGroup.add(topCross);
    // 대형 황금 TMD 질량 구체 (타이베이 101 스타일 - 상부 피벗 진자 그룹)
    const tmdPivot = new THREE.Group();
    tmdPivot.position.set(0, 2.26, -0.07);
    slotGroup.add(tmdPivot);
    const tmdSphere = new THREE.Mesh(new THREE.SphereGeometry(0.68, 16, 14), goldSphereMat);
    tmdSphere.position.set(0, -1.11, 0); tmdSphere.castShadow = true; tmdPivot.add(tmdSphere);
    // 적도 강철 밴드
    const eqRing = new THREE.Mesh(new THREE.TorusGeometry(0.70, 0.05, 8, 20), steelMat);
    eqRing.rotation.x = Math.PI / 2; eqRing.position.set(0, -1.11, 0); tmdPivot.add(eqRing);
    // 4개 현수 강철 케이블 + 4방향 유압 댐퍼 피스톤 (지진 시 시안 발광)
    const damperMats = [];
    corners.forEach(([px, pz]) => {
      const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 1.12, 6), pistonMat);
      cable.position.set(px * 0.35, -0.51, (pz + 0.07) * 0.35);
      cable.rotation.z = px > 0 ? 0.25 : -0.25;
      tmdPivot.add(cable);
      const dMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0x06b6d4, emissiveIntensity: 0.15, roughness: 0.35, metalness: 0.55 });
      damperMats.push(dMat);
      const damper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.82, 8), dMat);
      damper.position.set(px * 0.65, 0.58, -0.07 + (pz + 0.07) * 0.65);
      damper.rotation.z = px > 0 ? -0.78 : 0.78;
      slotGroup.add(damper);
    });
    const damperGlow = new THREE.PointLight(0x22d3ee, 0.25, 6.5);
    damperGlow.position.set(0, 1.15, 0.2);
    slotGroup.add(damperGlow);
    gymAnimators.push({
      type: 'tmdPendulum',
      mesh: tmdPivot,
      sphere: tmdSphere,
      damperGlow,
      damperMats,
      phase: 0
    });
    // 앞쪽 지진파 모니터링 콘솔
    const consoleDesk = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.56, 0.36), steelMat);
    consoleDesk.position.set(0, 0.46, 0.98); slotGroup.add(consoleDesk);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.04), cyanScreen);
    mon.position.set(0, 0.88, 0.98); mon.rotation.x = -0.25; slotGroup.add(mon);
    const sign = makeSprite('⚙️ TMD DAMPER · 질량형 제진 장치', '#fde047', 'rgba(15,23,42,0.95)', 2.65);
    sign.position.set(0, 2.58, -1.05); slotGroup.add(sign);
  }

  // 당구장 (@juj.zd · 블루 3쿠션 당구대 + 당구공 4구 + 큐대 거치대 + 디지털 점수판 + 팬던트 조명)
  function buildBilliardHall(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.72 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.55 });
    const baizeBlue = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.82 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.45 });
    const lampShade = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.4 });
    const lampGlow = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.0 });
    const scoreGlow = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 0.85 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 메인 블루 3쿠션 당구대 (다리 4개 + 마호가니 프레임 + 블루 라사지)
    [[-0.85, -0.42], [0.85, -0.42], [-0.85, 0.42], [0.85, 0.42]].forEach(([lx, lz]) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.62, 0.16), railMat);
      leg.position.set(lx, 0.45, lz + 0.15); slotGroup.add(leg);
    });
    const tableBody = new THREE.Mesh(new THREE.BoxGeometry(2.05, 0.22, 1.18), railMat);
    tableBody.position.set(0, 0.82, 0.15); tableBody.castShadow = true; slotGroup.add(tableBody);
    const cloth = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.04, 0.96), baizeBlue);
    cloth.position.set(0, 0.94, 0.15); slotGroup.add(cloth);
    // 당구공 4구 (흰공, 노란공, 빨간공 2개)
    const balls = [[0xf8fafc, -0.48, 0.18], [0xfacc15, 0.15, 0.02], [0xef4444, 0.46, 0.26], [0xef4444, -0.10, 0.34]];
    balls.forEach(([col, bx, bz]) => {
      const ball = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 10), new THREE.MeshStandardMaterial({ color: col, roughness: 0.2, metalness: 0.1 }));
      ball.position.set(bx, 1.02, bz); slotGroup.add(ball);
    });
    // 테이블 위 큐대 1자루
    const cue = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.026, 1.25, 8), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.5 }));
    cue.rotation.z = Math.PI / 2; cue.rotation.y = 0.22; cue.position.set(-0.25, 1.00, 0.58); slotGroup.add(cue);
    // 뒤쪽 큐대 거치대 + 디지털 점수판
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.35, 0.14), woodMat);
    rack.position.set(-0.72, 0.85, -1.02); slotGroup.add(rack);
    [-1.08, -0.84, -0.60, -0.36].forEach((cx) => {
      const standCue = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.024, 1.25, 6), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.5 }));
      standCue.position.set(cx, 0.88, -0.92); slotGroup.add(standCue);
    });
    const scoreBoard = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.56, 0.10), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
    scoreBoard.position.set(0.68, 1.38, -1.02); slotGroup.add(scoreBoard);
    const scoreScreen = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.40, 0.04), scoreGlow);
    scoreScreen.position.set(0.68, 1.38, -0.96); slotGroup.add(scoreScreen);
    // 상단 클래식 그린 당구대 팬던트 조명 2구
    [-0.45, 0.45].forEach((lx) => {
      const shade = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.18, 10), lampShade);
      shade.position.set(lx, 2.02, 0.15); slotGroup.add(shade);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.07, 8, 8), lampGlow);
      bulb.position.set(lx, 1.92, 0.15); slotGroup.add(bulb);
    });
    const sign = makeSprite('🎱 BILLIARDS · 당구장', '#38bdf8', 'rgba(15,23,42,0.95)', 2.45);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 청와대 (화강암 기단 + 청기와 팔작지붕 본관 + 4주 화강암 기둥 + 황금 봉황 문양 + 레드카펫 계단 + 브리핑 단상 + 국기 게양대)
  function buildBlueHouse(slotGroup) {
    const plazaMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.78 });
    const whiteStone = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.55 });
    const blueRoof = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.35, metalness: 0.25 });
    const blueRoofDark = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.4 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.82, roughness: 0.2 });
    const redCarpet = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.8 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2, metalness: 0.6 });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.8, roughness: 0.25 });

    // 화강암 광장 기단
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), plazaMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 본관 2단 기단 + 레드카펫 계단
    const podium = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.24, 1.35), whiteStone);
    podium.position.set(0, 0.28, -0.38); slotGroup.add(podium);
    const carpet = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.04, 1.25), redCarpet);
    carpet.position.set(0, 0.18, 0.45); slotGroup.add(carpet);
    // 본관 백색 건물 본체 + 4개 화강암 기둥
    const hall = new THREE.Mesh(new THREE.BoxGeometry(2.25, 1.02, 1.05), whiteStone);
    hall.position.set(0, 0.90, -0.45); hall.castShadow = true; slotGroup.add(hall);
    const entrance = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.08), glassMat);
    entrance.position.set(0, 0.76, 0.08); slotGroup.add(entrance);
    [-0.88, -0.38, 0.38, 0.88].forEach((cx) => {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.14, 1.02, 0.14), whiteStone);
      col.position.set(cx, 0.90, 0.10); col.castShadow = true; slotGroup.add(col);
    });
    // 청기와 팔작지붕 (3단 계단식 지붕 + 황금 용마루)
    const roof1 = new THREE.Mesh(new THREE.BoxGeometry(2.75, 0.22, 1.48), blueRoof);
    roof1.position.set(0, 1.52, -0.42); roof1.castShadow = true; slotGroup.add(roof1);
    const roof2 = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.22, 1.12), blueRoofDark);
    roof2.position.set(0, 1.74, -0.42); slotGroup.add(roof2);
    const roof3 = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.18, 0.72), blueRoof);
    roof3.position.set(0, 1.94, -0.42); slotGroup.add(roof3);
    const ridge = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.07, 0.10), goldMat);
    ridge.position.set(0, 2.06, -0.42); slotGroup.add(ridge);
    // 중앙 황금 봉황 문양
    const phoenix = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), goldMat);
    phoenix.position.set(0, 1.32, 0.16); slotGroup.add(phoenix);
    // 앞쪽 대통령 브리핑 단상
    const lectern = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.28), blueRoofDark);
    lectern.position.set(0, 0.44, 0.78); slotGroup.add(lectern);
    const seal = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.04, 10), goldMat);
    seal.rotation.x = Math.PI / 2; seal.position.set(0, 0.52, 0.93); slotGroup.add(seal);
    // 좌우 국기 게양대 2기
    [[-1.32, 0.72, 0xf8fafc], [1.32, 0.72, 0x1e3a8a]].forEach(([fx, fz, fCol]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.85, 8), poleMat);
      pole.position.set(fx, 1.08, fz); slotGroup.add(pole);
      const flag = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.26, 0.03), new THREE.MeshStandardMaterial({ color: fCol, roughness: 0.5 }));
      flag.position.set(fx + (fx < 0 ? 0.22 : -0.22), 1.82, fz); slotGroup.add(flag);
    });
    const sign = makeSprite('🏛️ BLUE HOUSE · 청와대', '#93c5fd', 'rgba(30,58,138,0.95)', 2.45);
    sign.position.set(0, 2.52, -1.05); slotGroup.add(sign);
  }

  // 야구 훈련장 (@_kia__tigers_ · 인조잔디 배팅 케이지 + 붉은 흙 마운드 + 홈플레이트 + 피칭 머신 + KIA 스타일 전광판)
  function buildBaseballPark(slotGroup) {
    const turfMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.85 });
    const clayMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.9 });
    const netFrame = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.4 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const scoreGlow = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.85 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), turfMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 붉은 흙 피처 마운드 + 홈플레이트
    const mound = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.68, 0.12, 12), clayMat);
    mound.position.set(-0.75, 0.20, -0.25); slotGroup.add(mound);
    const homePlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.03, 0.32), whiteMat);
    homePlate.rotation.y = Math.PI / 4; homePlate.position.set(0.85, 0.18, 0.35); slotGroup.add(homePlate);
    // 자동 피칭 머신
    const machine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.58, 0.38), redMat);
    machine.position.set(-0.75, 0.55, -0.25); slotGroup.add(machine);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.32, 8), netFrame);
    barrel.rotation.z = Math.PI / 2; barrel.position.set(-0.42, 0.68, -0.25); slotGroup.add(barrel);
    // 배팅 케이지 기둥 4개 + 상단 프레임
    [[-1.42, -1.05], [1.42, -1.05], [-1.42, 0.95], [1.42, 0.95]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.05, 6), netFrame);
      post.position.set(px, 1.18, pz); slotGroup.add(post);
    });
    const topBar = new THREE.Mesh(new THREE.BoxGeometry(2.90, 0.06, 0.06), netFrame);
    topBar.position.set(0, 2.18, -1.05); slotGroup.add(topBar);
    // 뒤쪽 KIA 스타일 전광판
    const board = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.72, 0.12), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 }));
    board.position.set(0, 1.65, -1.02); slotGroup.add(board);
    const screen = new THREE.Mesh(new THREE.BoxGeometry(1.38, 0.50, 0.04), scoreGlow);
    screen.position.set(0, 1.65, -0.95); slotGroup.add(screen);
    const sign = makeSprite('⚾ BASEBALL PARK · 야구 훈련장', '#fca5a5', 'rgba(127,29,29,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 코스어존 (@kxexonx · 네온 포토부스 무대 + 화이트 호리존 + 링라이트 2기 + 가발/코스튬 행거)
  function buildCosplayZone(slotGroup) {
    const stageMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, roughness: 0.5 });
    const backdropMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.25, roughness: 0.6 });
    const neonPink = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.1 });
    const neonCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.0 });
    const standMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), stageMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 화이트 포토 호리존 백드롭 + 네온 프레임
    const backdrop = new THREE.Mesh(new THREE.BoxGeometry(2.15, 1.85, 0.12), backdropMat);
    backdrop.position.set(-0.25, 1.08, -0.98); slotGroup.add(backdrop);
    const topNeon = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.08, 0.16), neonPink);
    topNeon.position.set(-0.25, 2.02, -0.96); slotGroup.add(topNeon);
    // 중앙 원형 포토 무대 단상
    const podium = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.74, 0.14, 16), neonCyan);
    podium.position.set(-0.25, 0.23, -0.15); slotGroup.add(podium);
    // 삼각대 링라이트 2기
    [[-1.15, 0.55], [0.65, 0.55]].forEach(([rx, rz]) => {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.04, 1.35, 6), standMat);
      pole.position.set(rx, 0.84, rz); slotGroup.add(pole);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.035, 8, 16), neonPink);
      ring.position.set(rx, 1.58, rz); ring.rotation.y = rx < 0 ? 0.4 : -0.4; slotGroup.add(ring);
    });
    // 우측 코스튬 & 가발 행거
    const rackBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 1.45, 0.85), standMat);
    rackBar.position.set(1.22, 0.88, -0.35); slotGroup.add(rackBar);
    [0xec4899, 0x38bdf8, 0xfacc15].forEach((col, ci) => {
      const outfit = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.65, 0.20), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 }));
      outfit.position.set(1.22, 1.05, -0.62 + ci * 0.28); slotGroup.add(outfit);
    });
    const sign = makeSprite('📸 COSPLAY ZONE · 코스어존', '#f472b6', 'rgba(88,28,135,0.95)', 2.45);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 카페 (@lehe7____t1 · 원목 바 카운터 + 크롬 에스프레소 머신 + 디저트 쇼케이스 + 원형 테이블 & 커피잔)
  function buildCoffeeCafe(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
    const counterMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.6 });
    const creamMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.5 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.18 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.45, roughness: 0.1 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x14532d, roughness: 0.6 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 뒤쪽 칠판 메뉴판
    const menu = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.85, 0.08), greenMat);
    menu.position.set(0, 1.65, -1.05); slotGroup.add(menu);
    // 원목 바 카운터 + 크롬 에스프레소 머신 + 케이크 쇼케이스
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.72, 0.62), counterMat);
    counter.position.set(0, 0.52, -0.45); counter.castShadow = true; slotGroup.add(counter);
    const espresso = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.46, 0.38), chromeMat);
    espresso.position.set(-0.65, 1.10, -0.45); slotGroup.add(espresso);
    const showcase = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.42), glassMat);
    showcase.position.set(0.55, 1.10, -0.45); slotGroup.add(showcase);
    const cake = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.14, 10), new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.5 }));
    cake.position.set(0.55, 0.96, -0.45); slotGroup.add(cake);
    // 앞쪽 원형 카페 테이블 + 커피잔 2개
    const tblTop = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.46, 0.08, 12), creamMat);
    tblTop.position.set(0, 0.68, 0.62); slotGroup.add(tblTop);
    const tblLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.52, 8), counterMat);
    tblLeg.position.set(0, 0.40, 0.62); slotGroup.add(tblLeg);
    [-0.18, 0.18].forEach((cx) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.12, 8), creamMat);
      cup.position.set(cx, 0.78, 0.62); slotGroup.add(cup);
    });
    const sign = makeSprite('☕ PIXEL CAFE · 카페', '#fde68a', 'rgba(20,83,45,0.95)', 2.35);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 우리집 화장실 (@jisangyun725 · 하늘색 타일 바닥 + 백색 도기 변기 + 욕조 & 샤워기 + 세면대 & 거울 + 두루마리 휴지)
  function buildHomeBathroom(slotGroup) {
    const tileMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, roughness: 0.35 });
    const whiteCeram = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2, metalness: 0.08 });
    const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.75, roughness: 0.1 });
    const chromeMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.15 });
    const mirrorMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 0.3, metalness: 0.9, roughness: 0.08 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), tileMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 좌측 백색 도기 욕조 + 따뜻한 물 + 샤워기
    const tub = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.58, 1.85), whiteCeram);
    tub.position.set(-0.92, 0.45, -0.15); tub.castShadow = true; slotGroup.add(tub);
    const tubWater = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.08, 1.66), waterMat);
    tubWater.position.set(-0.92, 0.72, -0.15); slotGroup.add(tubWater);
    const showerPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.55, 8), chromeMat);
    showerPipe.position.set(-0.92, 1.25, -1.02); slotGroup.add(showerPipe);
    const showerHead = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.06, 0.10, 10), chromeMat);
    showerHead.position.set(-0.92, 1.98, -0.82); showerHead.rotation.x = 0.45; slotGroup.add(showerHead);
    // 우측 뒤 세면대 + 거울
    const sink = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.76, 0.52), whiteCeram);
    sink.position.set(0.45, 0.54, -0.82); slotGroup.add(sink);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.86, 0.06), mirrorMat);
    mirror.position.set(0.45, 1.52, -1.04); slotGroup.add(mirror);
    // 우측 앞 백색 양변기 + 물탱크 + 두루마리 휴지
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.42, 12), whiteCeram);
    bowl.position.set(1.08, 0.37, 0.45); slotGroup.add(bowl);
    const tank = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.62, 0.22), whiteCeram);
    tank.position.set(1.08, 0.68, 0.18); slotGroup.add(tank);
    const tpRoll = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.14, 10), whiteCeram);
    tpRoll.rotation.z = Math.PI / 2; tpRoll.position.set(1.42, 0.62, 0.45); slotGroup.add(tpRoll);
    const sign = makeSprite('🚽 HOME BATHROOM · 우리집 화장실', '#e0f2fe', 'rgba(2,132,199,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 남측 사령부 (@gadokid11111 · 전술 홀로그램 작전 테이블 + 대형 상황판 3면 + 통신 안테나 + 모래주머니 진지 + 4성 사령부 깃발)
  function buildSouthernCommand(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    const oliveMat = new THREE.MeshStandardMaterial({ color: 0x365314, roughness: 0.68 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xb4976b, roughness: 0.9 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.35 });
    const radarGlow = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 0.95 });
    const holoBlue = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.85, transparent: true, opacity: 0.8 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.5, metalness: 0.8, roughness: 0.2 });

    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 후면 대형 전술 상황판 벽 (3분할 레이더·작전 지도)
    const wall = new THREE.Mesh(new THREE.BoxGeometry(2.65, 1.55, 0.16), oliveMat);
    wall.position.set(0, 0.94, -1.02); wall.castShadow = true; slotGroup.add(wall);
    [-0.78, 0, 0.78].forEach((sx, si) => {
      const scr = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.62, 0.04), si === 1 ? radarGlow : holoBlue);
      scr.position.set(sx, 1.05, -0.92); slotGroup.add(scr);
    });
    // 상단 4성 장군 별 문양
    [-0.36, -0.12, 0.12, 0.36].forEach((gx) => {
      const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.07, 0), goldMat);
      star.position.set(gx, 1.55, -0.92); slotGroup.add(star);
    });
    // 중앙 전술 홀로그램 작전 지휘 테이블
    const mapTable = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.62, 0.95), steelMat);
    mapTable.position.set(0, 0.47, 0.05); mapTable.castShadow = true; slotGroup.add(mapTable);
    const mapTop = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.05, 0.78), radarGlow);
    mapTop.position.set(0, 0.80, 0.05); slotGroup.add(mapTop);
    // 테이블 위 3D 전술 유닛 핀
    [[-0.32, 0.12, 0xef4444], [0.28, -0.10, 0x38bdf8], [0, 0.04, 0xfacc15]].forEach(([ux, uz, uCol]) => {
      const pin = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.22, 6), new THREE.MeshStandardMaterial({ color: uCol, emissive: uCol, emissiveIntensity: 0.7 }));
      pin.position.set(ux, 0.94, 0.05 + uz); slotGroup.add(pin);
    });
    // 좌측 통신 안테나 랙 + 우측 사령부 깃발
    const radio = new THREE.Mesh(new THREE.BoxGeometry(0.45, 1.15, 0.45), oliveMat);
    radio.position.set(-1.25, 0.74, -0.25); slotGroup.add(radio);
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 1.1, 6), steelMat);
    ant.position.set(-1.25, 1.78, -0.25); slotGroup.add(ant);
    const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 1.85, 8), goldMat);
    flagPole.position.set(1.28, 1.08, -0.25); slotGroup.add(flagPole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.30, 0.04), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.5 }));
    flag.position.set(1.04, 1.82, -0.25); slotGroup.add(flag);
    // 앞쪽 모래주머니 방호 바리케이드
    [-0.95, 0.95].forEach((bx) => {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.36, 0.32), sandMat);
      bag.position.set(bx, 0.34, 0.98); slotGroup.add(bag);
    });
    const sign = makeSprite('🎖️ SOUTHERN HQ · 남측 사령부', '#fde047', 'rgba(54,83,20,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 혼술바 (칸막이 1인석) (@kyungvely_96 · 원목 바 카운터 + 프라이빗 1인 칸막이 3석 + 위스키 백라이트 진열장 + 바 스툴)
  function buildSoloBar(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1c1917, roughness: 0.75 });
    const walnutMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.55 });
    const amberGlow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.9 });
    const stoolMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // 뒤쪽 백라이트 위스키 진열장
    const shelfBg = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.65, 0.22), walnutMat);
    shelfBg.position.set(0, 0.98, -1.02); slotGroup.add(shelfBg);
    const backGlow = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.12, 0.06), amberGlow);
    backGlow.position.set(0, 1.48, -0.89); slotGroup.add(backGlow);
    [0xf59e0b, 0x10b981, 0xef4444, 0x38bdf8, 0xfacc15].forEach((bc, bi) => {
      const btl = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.28, 8), new THREE.MeshStandardMaterial({ color: bc, roughness: 0.2 }));
      btl.position.set(-0.8 + bi * 0.4, 1.12, -0.86); slotGroup.add(btl);
    });
    // 중앙 원목 바 카운터 + 1인 칸막이 4개 + 바 스툴 3개
    const counter = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.76, 0.62), walnutMat);
    counter.position.set(0, 0.54, 0.05); counter.castShadow = true; slotGroup.add(counter);
    [-1.25, -0.42, 0.42, 1.25].forEach((px) => {
      const divider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.65, 0.72), walnutMat);
      divider.position.set(px, 1.15, 0.10); slotGroup.add(divider);
    });
    [-0.84, 0, 0.84].forEach((sx) => {
      const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.05, 0.14, 8), amberGlow);
      glass.position.set(sx, 0.99, 0.12); slotGroup.add(glass);
      const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.14, 0.52, 8), stoolMat);
      stool.position.set(sx, 0.42, 0.72); slotGroup.add(stool);
    });
    const sign = makeSprite('🥃 SOLO BAR · 혼술바 (1인석)', '#fde68a', 'rgba(69,26,3,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 레슬링장 (@ciruela_nueve · 사각 프로레슬링 링 + 4코너 포스트 + 3단 로프 + 챔피언 벨트 스탠드)
  function buildWrestlingRing(slotGroup) {
    const baseMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.7 });
    const matCanvas = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.82 });
    const apronMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    const ropeMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, emissive: 0xe2e8f0, emissiveIntensity: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.8 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 2.5), baseMat);
    base.position.set(0, 0.07, 0); slotGroup.add(base);
    // 링 단상 + 블루 매트
    const apron = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.46, 2.05), apronMat);
    apron.position.set(0, 0.37, 0); apron.castShadow = true; slotGroup.add(apron);
    const canvas = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.08, 1.95), matCanvas);
    canvas.position.set(0, 0.62, 0); slotGroup.add(canvas);
    // 4코너 포스트 + 3단 로프
    [[-1.12, -0.92, 0xdc2626], [1.12, -0.92, 0x2563eb], [-1.12, 0.92, 0x2563eb], [1.12, 0.92, 0xdc2626]].forEach(([px, pz, col]) => {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.25, 8), new THREE.MeshStandardMaterial({ color: col, roughness: 0.4 }));
      post.position.set(px, 1.22, pz); slotGroup.add(post);
    });
    [0.92, 1.22, 1.52].forEach((ry) => {
      const rF = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.04, 0.04), ropeMat); rF.position.set(0, ry, 0.92); slotGroup.add(rF);
      const rB = new THREE.Mesh(new THREE.BoxGeometry(2.24, 0.04, 0.04), ropeMat); rB.position.set(0, ry, -0.92); slotGroup.add(rB);
      const rL = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.84), ropeMat); rL.position.set(-1.12, ry, 0); slotGroup.add(rL);
      const rR = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.84), ropeMat); rR.position.set(1.12, ry, 0); slotGroup.add(rR);
    });
    // 중앙 챔피언 트로피/벨트
    const belt = new THREE.Mesh(new THREE.TorusGeometry(0.22, 0.06, 8, 16), goldMat);
    belt.position.set(0, 0.92, 0); slotGroup.add(belt);
    const sign = makeSprite('🤼 WRESTLING · 레슬링장', '#fca5a5', 'rgba(127,29,29,0.95)', 2.45);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 클럽 (@do_yul_s · 네온 LED 댄스플로어 + 대형 DJ 부스 + 서브우퍼 스피커 타워 2기 + 회전 미러볼)
  function buildNightClub(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.4 });
    const pinkNeon = new THREE.MeshStandardMaterial({ color: 0xf472b6, emissive: 0xec4899, emissiveIntensity: 1.35 });
    const cyanNeon = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.35 });
    const spkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); slotGroup.add(base);
    // LED 댄스플로어 타일
    for (let gx = -1; gx <= 1; gx++) {
      for (let gz = 0; gz <= 1; gz++) {
        const tile = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.04, 0.62), (gx + gz) % 2 === 0 ? pinkNeon : cyanNeon);
        tile.position.set(gx * 0.85, 0.18, 0.15 + gz * 0.72); slotGroup.add(tile);
      }
    }
    // DJ 부스 + 양옆 서브우퍼 타워
    const djDesk = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.88, 0.56), spkMat);
    djDesk.position.set(0, 0.58, -0.78); slotGroup.add(djDesk);
    const djBar = new THREE.Mesh(new THREE.BoxGeometry(1.25, 0.14, 0.06), cyanNeon);
    djBar.position.set(0, 0.85, -0.49); slotGroup.add(djBar);
    [-1.18, 1.18].forEach((sx) => {
      const spk = new THREE.Mesh(new THREE.BoxGeometry(0.56, 1.55, 0.56), spkMat);
      spk.position.set(sx, 0.92, -0.82); slotGroup.add(spk);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.04, 8, 14), pinkNeon);
      ring.position.set(sx, 1.25, -0.52); slotGroup.add(ring);
    });
    // 회전 미러볼
    const disco = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.95, roughness: 0.1, emissive: 0xa855f7, emissiveIntensity: 0.65 }));
    disco.position.set(0, 1.98, 0.25); slotGroup.add(disco);
    spinners.push(disco);
    const sign = makeSprite('🪩 PIXEL CLUB · 클럽', '#f0abfc', 'rgba(88,28,135,0.95)', 2.4);
    sign.position.set(0, 2.52, -1.05); slotGroup.add(sign);
  }

  // 아쿠아리움 (@y8un08 · 초대형 심해 유리 수조 + 산호초 + 유영하는 복셀 상어·열대어)
  function buildAquarium(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x0c192c, roughness: 0.5 });
    const tankGlass = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.42, transparent: true, opacity: 0.48, roughness: 0.1 });
    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.7, roughness: 0.35 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.9 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); slotGroup.add(base);
    // 초대형 유리 수조 + 바닥 모래 + 산호초
    const tankBase = new THREE.Mesh(new THREE.BoxGeometry(2.85, 0.42, 1.35), frameMat);
    tankBase.position.set(0, 0.36, -0.35); slotGroup.add(tankBase);
    const water = new THREE.Mesh(new THREE.BoxGeometry(2.68, 1.45, 1.18), tankGlass);
    water.position.set(0, 1.28, -0.35); slotGroup.add(water);
    const sand = new THREE.Mesh(new THREE.BoxGeometry(2.58, 0.14, 1.08), sandMat);
    sand.position.set(0, 0.64, -0.35); slotGroup.add(sand);
    [[-0.8, 0xf472b6], [0, 0xf97316], [0.8, 0x34d399]].forEach(([cx, col]) => {
      const coral = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.42, 0.32), new THREE.MeshStandardMaterial({ color: col, roughness: 0.7 }));
      coral.position.set(cx, 0.86, -0.45); slotGroup.add(coral);
    });
    // 수조 속 유영하는 복셀 상어 & 열대어
    const shark = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.22, 0.24), new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.4 }));
    shark.position.set(0, 1.45, -0.35); slotGroup.add(shark);
    gymAnimators.push({ type: 'beeOrbit', mesh: shark, baseX: 0, baseY: 1.45, baseZ: -0.35, radius: 0.65, speed: 1.1, phase: 0 });
    [0xfacc15, 0xfb7185].forEach((fc, fi) => {
      const fish = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.12), new THREE.MeshStandardMaterial({ color: fc, emissive: fc, emissiveIntensity: 0.35 }));
      fish.position.set(0, 1.15, -0.35); slotGroup.add(fish);
      gymAnimators.push({ type: 'beeOrbit', mesh: fish, baseX: 0, baseY: 1.12 + fi * 0.22, baseZ: -0.35, radius: 0.55, speed: 1.8, phase: fi * Math.PI });
    });
    const sign = makeSprite('🐠 AQUARIUM · 아쿠아리움', '#67e8f9', 'rgba(8,51,68,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 파충류샵 (@h.g.109 · 유리 테라리움 사육장 3동 + UVB 주황 열등 + 사막 모래·유목 + 초록 도마뱀/게코)
  function buildReptileShop(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x292524, roughness: 0.8 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.72 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.32, roughness: 0.1 });
    const heatGlow = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.25 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });
    const geckoMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, emissive: 0x16a34a, emissiveIntensity: 0.35 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); slotGroup.add(base);
    // 3동 유리 테라리움 진열대
    [-0.95, 0, 0.95].forEach((tx, ti) => {
      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.65, 0.85), woodMat);
      stand.position.set(tx, 0.48, -0.55); slotGroup.add(stand);
      const box = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.72, 0.76), glassMat);
      box.position.set(tx, 1.18, -0.55); slotGroup.add(box);
      const bed = new THREE.Mesh(new THREE.BoxGeometry(0.70, 0.10, 0.68), sandMat);
      bed.position.set(tx, 0.86, -0.55); slotGroup.add(bed);
      const lamp = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.14, 8), heatGlow);
      lamp.position.set(tx, 1.62, -0.55); slotGroup.add(lamp);
      const gecko = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.12, 0.16), geckoMat);
      gecko.position.set(tx, 0.98, -0.52); gecko.rotation.y = ti * 0.6; slotGroup.add(gecko);
    });
    const sign = makeSprite('🦎 REPTILE SHOP · 파충류샵', '#86efac', 'rgba(20,83,45,0.95)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  // 전차 제1사단 기지 (@cho_yeongj_0224 · K2 흑표 스타일 복셀 전차 + 탄약 보급함 + 모래주머니 진지 + 사단 깃발)
  function buildTankDivisionBase(slotGroup) {
    const floorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.78 });
    const armorMat = new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.58, metalness: 0.25 });
    const darkSteel = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.5, metalness: 0.65 });
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xb4976b, roughness: 0.9 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45 });
    const base = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.16, 2.5), floorMat);
    base.position.set(0, 0.08, 0); base.receiveShadow = true; slotGroup.add(base);
    // K2 스타일 복셀 전차 (궤도 + 차체 + 회전 포탑 + 120mm 주포)
    [-0.68, 0.68].forEach((tx) => {
      const track = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 1.85), darkSteel);
      track.position.set(tx, 0.34, -0.05); slotGroup.add(track);
    });
    const hull = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.42, 1.75), armorMat);
    hull.position.set(0, 0.48, -0.05); hull.castShadow = true; slotGroup.add(hull);
    const turret = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.44, 1.05), armorMat);
    turret.position.set(0, 0.88, -0.15); turret.castShadow = true; slotGroup.add(turret);
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 1.45, 8), darkSteel);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.90, 0.88); slotGroup.add(barrel);
    // 좌측 탄약 보급함 + 우측 1사단 깃발 + 모래주머니
    const ammo = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.42, 0.45), armorMat);
    ammo.position.set(-1.18, 0.37, -0.65); slotGroup.add(ammo);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1.75, 8), goldMat);
    pole.position.set(1.25, 1.04, -0.75); slotGroup.add(pole);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.28, 0.04), new THREE.MeshStandardMaterial({ color: 0xdc2626 }));
    flag.position.set(1.02, 1.74, -0.75); slotGroup.add(flag);
    [-1.05, 1.05].forEach((bx) => {
      const bag = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.28), sandMat);
      bag.position.set(bx, 0.32, 0.95); slotGroup.add(bag);
    });
    const sign = makeSprite('🛡️ 1ST TANK DIV · 전차 제1사단 기지', '#fde047', 'rgba(54,83,20,0.95)', 2.65);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  function buildRobotLab(slotGroup) {
    // 화이트 하이테크 실험실 바닥 + 시안 회로 테두리
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.3), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45, metalness: 0.15 }));
    floor.position.set(0, 0.07, 0); slotGroup.add(floor);
    const rimMat = new THREE.MeshStandardMaterial({ color: 0x0ea5e9, emissive: 0x0284c7, emissiveIntensity: 0.9 });
    const rimF = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.05, 0.06), rimMat); rimF.position.set(0, 0.15, 1.12); slotGroup.add(rimF);
    const rimB = new THREE.Mesh(new THREE.BoxGeometry(3.42, 0.05, 0.06), rimMat); rimB.position.set(0, 0.15, -1.12); slotGroup.add(rimB);

    // 후면 진단 벽면 + 듀얼 홀로그램 설계도 모니터 + 서버 랙
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.85, 0.12), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.3 }));
    wall.position.set(0, 1.06, -1.04); slotGroup.add(wall);
    const holoMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.25, transparent: true, opacity: 0.88 });
    [-0.78, 0.35].forEach((mx) => {
      const screen = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.58, 0.04), holoMat);
      screen.position.set(mx, 1.28, -0.96); slotGroup.add(screen);
    });
    const rack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.35, 0.36), new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.35 }));
    rack.position.set(1.32, 0.82, -0.78); slotGroup.add(rack);
    [0.55, 0.85, 1.15].forEach((ly, i) => {
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: i === 1 ? 0x22c55e : 0x38bdf8, emissive: i === 1 ? 0x22c55e : 0x38bdf8, emissiveIntensity: 1.5 }));
      led.position.set(1.32, ly, -0.59); slotGroup.add(led);
    });

    // 중앙 조립 플랫폼 + 휴머노이드 프로토타입 로봇 + 산업용 로봇팔
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.18, 16), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.5, roughness: 0.4 }));
    ped.position.set(-0.15, 0.23, 0.05); slotGroup.add(ped);
    const botWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, metalness: 0.35, roughness: 0.3 });
    const botJoint = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.7, roughness: 0.3 });
    const botEye = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 1.6 });
    const proto = new THREE.Group(); proto.position.set(-0.15, 0.32, 0.05);
    [-0.12, 0.12].forEach((lx) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.42, 0.12), botJoint); leg.position.set(lx, 0.21, 0); proto.add(leg);
    });
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.42, 0.22), botWhite); torso.position.set(0, 0.62, 0); proto.add(torso);
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.04, 10), botEye); core.rotation.x = Math.PI / 2; core.position.set(0, 0.64, 0.12); proto.add(core);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.22, 0.22), botWhite); head.position.set(0, 0.96, 0); proto.add(head);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.07, 0.04), botEye); visor.position.set(0, 0.97, 0.11); proto.add(visor);
    [-0.24, 0.24].forEach((ax) => {
      const arm = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.36, 0.10), botWhite); arm.position.set(ax, 0.60, 0); proto.add(arm);
    });
    slotGroup.add(proto);

    // 오렌지 다관절 산업용 로봇팔 (좌측)
    const armMat = new THREE.MeshStandardMaterial({ color: 0xf97316, metalness: 0.45, roughness: 0.35 });
    const armBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.20, 0.20, 12), botJoint);
    armBase.position.set(-1.12, 0.24, 0.15); slotGroup.add(armBase);
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.62, 0.12), armMat);
    arm1.position.set(-1.02, 0.62, 0.15); arm1.rotation.z = -0.35; slotGroup.add(arm1);
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.10, 0.10), armMat);
    arm2.position.set(-0.68, 0.88, 0.12); arm2.rotation.z = -0.12; slotGroup.add(arm2);

    // 우측 워크스테이션 책상 + 자율주행 미니 로버
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.44, 0.52), new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.5 }));
    desk.position.set(1.05, 0.36, 0.32); slotGroup.add(desk);
    const osc = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.14), new THREE.MeshStandardMaterial({ color: 0x0f172a }));
    osc.position.set(1.05, 0.70, 0.26); slotGroup.add(osc);
    const oscScr = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.02), new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x16a34a, emissiveIntensity: 1.3 }));
    oscScr.position.set(1.05, 0.70, 0.34); slotGroup.add(oscScr);
    const rover = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.16, 0.28), new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.4, roughness: 0.35 }));
    rover.position.set(0.52, 0.24, 0.76); slotGroup.add(rover);

    const labLight = new THREE.PointLight(0x38bdf8, 0.9, 6.5);
    labLight.position.set(0, 1.9, 0.4); slotGroup.add(labLight);
    const sign = makeSprite('🤖 ROBOTICS LAB · 로봇연구소', '#38bdf8', 'rgba(15,23,42,0.94)', 2.55);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  function buildPersonalHouse(slotGroup) {
    // 따뜻한 우드 바닥 + 민트/크림 러그
    const woodMat = new THREE.MeshStandardMaterial({ color: 0xb48252, roughness: 0.78 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.3), woodMat);
    floor.position.set(0, 0.07, 0); slotGroup.add(floor);
    const rug = new THREE.Mesh(new THREE.BoxGeometry(1.55, 0.02, 1.15), new THREE.MeshStandardMaterial({ color: 0x99f6e4, roughness: 0.92 }));
    rug.position.set(0.15, 0.15, 0.22); slotGroup.add(rug);

    // 아늑한 크림 벽면 + 창문(밤하늘 뷰) + 화분
    const wall = new THREE.Mesh(new THREE.BoxGeometry(3.3, 1.85, 0.12), new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.85 }));
    wall.position.set(0, 1.06, -1.04); slotGroup.add(wall);
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.68, 0.06), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }));
    winFrame.position.set(0, 1.25, -0.96); slotGroup.add(winFrame);
    const winGlass = new THREE.Mesh(new THREE.BoxGeometry(0.82, 0.56, 0.07), new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 }));
    winGlass.position.set(0, 1.25, -0.95); slotGroup.add(winGlass);

    // 좌측 포근한 침대 (하늘색 이불 + 흰 베개)
    const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.28, 1.38), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.75 }));
    bedFrame.position.set(-1.08, 0.28, -0.22); slotGroup.add(bedFrame);
    const blanket = new THREE.Mesh(new THREE.BoxGeometry(0.90, 0.14, 1.02), new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.88 }));
    blanket.position.set(-1.08, 0.46, -0.06); slotGroup.add(blanket);
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.12, 0.26), new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 }));
    pillow.position.set(-1.08, 0.48, -0.74); slotGroup.add(pillow);

    // 중앙 소파 + 커피 테이블
    const sofa = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.34, 0.46), new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.85 }));
    sofa.position.set(0.18, 0.31, -0.48); slotGroup.add(sofa);
    const sofaBack = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.36, 0.12), new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.85 }));
    sofaBack.position.set(0.18, 0.56, -0.66); slotGroup.add(sofaBack);
    const table = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.24, 0.40), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 }));
    table.position.set(0.18, 0.26, 0.18); slotGroup.add(table);

    // 우측 책상 + 모니터 + 화분
    const desk = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.44, 0.48), new THREE.MeshStandardMaterial({ color: 0x92400e, roughness: 0.72 }));
    desk.position.set(1.18, 0.36, -0.45); slotGroup.add(desk);
    const mon = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.26, 0.04), new THREE.MeshStandardMaterial({ color: 0x1e293b, emissive: 0x38bdf8, emissiveIntensity: 0.45 }));
    mon.position.set(1.18, 0.74, -0.58); slotGroup.add(mon);
    const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.10, 0.20, 8), new THREE.MeshStandardMaterial({ color: 0xc2410c, roughness: 0.8 }));
    pot.position.set(1.32, 0.24, 0.65); slotGroup.add(pot);
    const plant = new THREE.Mesh(new THREE.DodecahedronGeometry(0.22, 0), new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.8 }));
    plant.position.set(1.32, 0.48, 0.65); slotGroup.add(plant);

    const warmLight = new THREE.PointLight(0xfde68a, 0.9, 6.5);
    warmLight.position.set(0, 1.85, 0.2); slotGroup.add(warmLight);
    const sign = makeSprite('🏠 MY HOUSE · 개인 하우스', '#fde68a', 'rgba(120,53,15,0.94)', 2.45);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  function buildMegaSlaveFarm(slotGroup) {
    // 1. 기름진 경작지 베이스 + 중앙 관개 수로 (마인크래프트 초대형 농장 감성)
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 });
    const floor = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.14, 2.3), soilMat);
    floor.position.set(0, 0.07, 0); slotGroup.add(floor);
    const canal = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 2.15), new THREE.MeshStandardMaterial({ color: 0x0284c7, emissive: 0x0369a1, emissiveIntensity: 0.35, roughness: 0.2 }));
    canal.position.set(-0.15, 0.14, 0); slotGroup.add(canal);

    // 2. 황금 밀밭 줄 + 호박/수박 작물 패치
    const wheatMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.85 });
    const stalkMat = new THREE.MeshStandardMaterial({ color: 0x65a30d, roughness: 0.9 });
    [-1.15, -0.72, 0.42, 0.85].forEach((wx) => {
      for (let wz = -0.78; wz <= 0.82; wz += 0.32) {
        const stalk = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.20), stalkMat);
        stalk.position.set(wx, 0.24, wz); slotGroup.add(stalk);
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), wheatMat);
        head.position.set(wx, 0.40, wz); slotGroup.add(head);
      }
    });
    // 앞줄 호박 & 수박
    const pumpMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.75 });
    const melonMat = new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.7 });
    [-1.35, -0.95].forEach((px) => {
      const p = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.22), pumpMat);
      p.position.set(px, 0.24, 0.92); slotGroup.add(p);
    });
    [0.42, 0.78].forEach((mx) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.20, 0.22), melonMat);
      m.position.set(mx, 0.24, 0.92); slotGroup.add(m);
    });

    // 3. 후면 좌측 목조 감시탑 (농장주 감독대 + 서치라이트)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 });
    const lightWood = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.8 });
    [[-1.42, -0.92], [-0.88, -0.92], [-1.42, -0.42], [-0.88, -0.42]].forEach(([px, pz]) => {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.55, 0.08), woodMat);
      post.position.set(px, 0.91, pz); slotGroup.add(post);
    });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.08, 0.64), lightWood);
    deck.position.set(-1.15, 1.18, -0.67); slotGroup.add(deck);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.08, 0.72), new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.75 }));
    roof.position.set(-1.15, 1.72, -0.67); slotGroup.add(roof);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.14), new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.5 }));
    lamp.position.set(-1.15, 1.52, -0.34); slotGroup.add(lamp);

    // 4. 후면 우측 대형 곡물 사일로 + 건초 더미
    const silo = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 1.45, 12), new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 }));
    silo.position.set(1.26, 0.86, -0.66); slotGroup.add(silo);
    const siloCap = new THREE.Mesh(new THREE.ConeGeometry(0.40, 0.36, 12), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5, roughness: 0.4 }));
    siloCap.position.set(1.26, 1.76, -0.66); slotGroup.add(siloCap);
    const hayMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 });
    [[1.22, 0.28, 0.18], [1.22, 0.28, 0.56], [1.22, 0.54, 0.36]].forEach(([hx, hy, hz]) => {
      const hay = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.26, 0.32), hayMat);
      hay.position.set(hx, hy, hz); slotGroup.add(hay);
    });

    // 5. 24H 풀가동 노예 일꾼 5명 (전신 복셀 + 밀짚모자 + 괭이질/포대 운반 실시간 애니메이션!)
    const workerCloth1 = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
    const workerCloth2 = new THREE.MeshStandardMaterial({ color: 0x57534e, roughness: 0.9 });
    const pantsMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.9 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xfdba74, roughness: 0.8 });
    const hatMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.85 });
    const ironMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7, roughness: 0.35 });
    const sackMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.92 });
    const eyeMat = new THREE.MeshStandardMaterial({ color: 0x0f172a });

    const makeWorker = (cloth, hasSack) => {
      const wg = new THREE.Group();
      const legL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.11), pantsMat); legL.position.set(-0.07, 0.17, 0); wg.add(legL);
      const legR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.34, 0.11), pantsMat); legR.position.set(0.07, 0.17, 0); wg.add(legR);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.38, 0.18), cloth); torso.position.set(0, 0.53, 0); wg.add(torso);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.24, 0.24), skinMat); head.position.set(0, 0.84, 0); wg.add(head);
      [-0.05, 0.05].forEach((ex) => {
        const e = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.035, 0.02), eyeMat); e.position.set(ex, 0.85, 0.125); wg.add(e);
      });
      const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.04, 10), hatMat); hatBrim.position.set(0, 0.97, 0); wg.add(hatBrim);
      const hatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.10, 10), hatMat); hatTop.position.set(0, 1.03, 0); wg.add(hatTop);

      const armLPivot = new THREE.Group(); armLPivot.position.set(-0.19, 0.68, 0);
      const armL = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.09), cloth); armL.position.set(0, -0.14, 0); armLPivot.add(armL);
      wg.add(armLPivot);

      const armRPivot = new THREE.Group(); armRPivot.position.set(0.19, 0.68, 0);
      const armR = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.32, 0.09), cloth); armR.position.set(0, -0.14, 0); armRPivot.add(armR);
      if (!hasSack) {
        // 괭이 (손에 쥐고 위아래로 괭이질)
        const hoeStick = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.62, 0.04), woodMat);
        hoeStick.position.set(0, -0.24, 0.22); hoeStick.rotation.x = Math.PI * 0.42; armRPivot.add(hoeStick);
        const hoeBlade = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.18), ironMat);
        hoeBlade.position.set(0, -0.36, 0.48); armRPivot.add(hoeBlade);
      } else {
        // 등에 진 황금 곡물 포대
        const sack = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.26), sackMat);
        sack.position.set(0, 0.66, -0.18); wg.add(sack);
        armLPivot.rotation.x = -0.9; armRPivot.rotation.x = -0.9;
      }
      wg.add(armRPivot);
      wg.userData = { legL, legR, armLPivot, armRPivot, torso };
      return wg;
    };

    // 5-A. 밭에서 괭이질하는 일꾼 3명
    [
      { x: -1.12, z: 0.38, rot: 0.5, ph: 0.0, c: workerCloth1 },
      { x: -0.68, z: -0.12, rot: -0.4, ph: 1.7, c: workerCloth2 },
      { x: 0.58, z: 0.32, rot: -0.7, ph: 3.1, c: workerCloth1 },
    ].forEach((cfg) => {
      const w = makeWorker(cfg.c, false);
      w.position.set(cfg.x, 0.14, cfg.z);
      w.rotation.y = cfg.rot;
      slotGroup.add(w);
      gymAnimators.push({ type: 'slaveHoe', mesh: w, phase: cfg.ph });
    });

    // 5-B. 수확 포대 메고 사일로 ↔ 밭 왕복 운반하는 일꾼 2명
    [
      { sx: 0.12, sz: 0.65, ex: 0.92, ez: -0.32, sp: 0.85, ph: 0.0, c: workerCloth2 },
      { sx: -0.48, sz: 0.72, ex: 0.82, ez: 0.15, sp: 0.72, ph: 2.4, c: workerCloth1 },
    ].forEach((cfg) => {
      const w = makeWorker(cfg.c, true);
      w.position.set(cfg.sx, 0.14, cfg.sz);
      slotGroup.add(w);
      gymAnimators.push({ type: 'slaveCarry', mesh: w, sx: cfg.sx, sz: cfg.sz, ex: cfg.ex, ez: cfg.ez, speed: cfg.sp, phase: cfg.ph });
    });

    // 5-C. 감시탑 위 감독관 (확성기 들고 농장 감시 중)
    const overseer = makeWorker(new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.7 }), false);
    overseer.position.set(-1.15, 1.22, -0.67);
    overseer.scale.setScalar(0.88);
    // 확성기
    const mega = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.22, 8), new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.4, roughness: 0.3 }));
    mega.rotation.x = Math.PI / 2; mega.position.set(0.18, 0.78, 0.22); overseer.add(mega);
    slotGroup.add(overseer);
    gymAnimators.push({ type: 'slaveOverseer', mesh: overseer, phase: 0.4 });

    // 6. 울타리 + 24시간 생장 조명
    const fenceF = new THREE.Mesh(new THREE.BoxGeometry(3.35, 0.16, 0.06), woodMat);
    fenceF.position.set(0, 0.24, 1.12); slotGroup.add(fenceF);
    const farmLight = new THREE.PointLight(0xfef08a, 0.95, 6.8);
    farmLight.position.set(-0.2, 1.95, 0.1); slotGroup.add(farmLight);

    const sign = makeSprite('🌾 MEGA FARM · 초대형 농장 (노예농장)', '#fde047', 'rgba(120,53,15,0.95)', 2.75);
    sign.position.set(0, 2.48, -1.05); slotGroup.add(sign);
  }

  const _newFacilityEntries = typeof createNewFacilityEntries === 'function' ? createNewFacilityEntries(THREE, { makeSprite, gymAnimators }) : [];
  const FACILITY_REGISTRY = [ ..._newFacilityEntries, { name: '초대형 농장 (노예농장)', match: /노예농장|초대형\s?농장|농장주/i, build: buildMegaSlaveFarm }, { name: '로봇연구소', match: /로봇연구소|로봇공학|로봇|robotics|robot/i, build: buildRobotLab }, { name: '개인 하우스 (내 집)', match: /개인\s?하우스|내\s?집|하우스|마이홈|my\s?home|house/i, build: buildPersonalHouse }, { name: '전차 제1사단 기지', match: /전차|탱크|제1사단|기갑|tank/i, build: buildTankDivisionBase }, { name: '혼술바 (칸막이 1인석)', match: /혼술바|혼술|바텐더|칸막이|solobar/i, build: buildSoloBar }, { name: '레슬링장', match: /레슬링|wrestling/i, build: buildWrestlingRing }, { name: '클럽', match: /클럽|나이트|club/i, build: buildNightClub }, { name: '아쿠아리움', match: /아쿠아리움|수족관|물고기|상어|aquarium/i, build: buildAquarium }, { name: '파충류샵', match: /파충류|도마뱀|게코|테라리움|reptile/i, build: buildReptileShop }, { name: '남측 사령부', match: /남측\s?사령|사령부|사령관|command|general/i, build: buildSouthernCommand }, { name: '야구 훈련장', match: /야구|타격|배팅|baseball|kia/i, build: buildBaseballPark }, { name: '코스어존', match: /코스어|코스프레|cosplay/i, build: buildCosplayZone }, { name: '우리집 화장실', match: /화장실|변기|욕실|bathroom|toilet/i, build: buildHomeBathroom }, { name: '카페', match: /^(?!.*만화).*(카페|커피|바리스타|cafe|coffee)/i, build: buildCoffeeCafe }, { name: '청와대', match: /청와대|청화대|대통령|blue\s?house|president/i, build: buildBlueHouse }, { name: '당구장', match: /당구|포켓볼|3쿠션|큐대|billiard/i, build: buildBilliardHall }, { name: '국악 연습실', match: /국악|가야금|장구|사물놀이|gugak/i, build: buildGugakStudio }, { name: '만화카페', match: /만화카페|만화방|만화|코믹|manga|comic/i, build: buildMangaCafe }, { name: '질량형 제진 장치 (TMD)', match: /제진|TMD|구조진동|내진|댐퍼|damper/i, build: buildTmdRoom }, { name: '칼국수집', match: /칼국수|국수|면발|kalguksu|noodle/i, build: buildKalguksuShop }, { name: '반물질 연구소', match: /반물질|antimatter|입자|가속기/i, build: buildAntimatterLab }, { name: '롤러장', match: /롤러|스케이트|roller/i, build: buildRollerRink }, { name: '대형 도서관', match: /도서관|사서|library/i, build: buildLibrary }, { name: '대장간', match: /대장간|대장장이|모루|blacksmith|forge/i, build: buildBlacksmith }, { name: '미사일 저장고', match: /미사일|탄약|missile|depot/i, build: buildMissileDepot }, { name: '배관·용접 작업장', match: /배관|용접|파이프|welding|pipe/i, build: buildWeldingPipeShop }, { name: '대형냉각탑', match: /냉각탑|쿨링|냉각|cooling/i, build: buildCoolingTower }, { name: '천문대', match: /천문대|천문|별자리|망원경|관측소|observatory/i, build: buildObservatory }, { name: '제철소', match: /제철|용광로|철강|제강|압연|steel|foundry/i, build: buildSteelMill }, { name: '지하 수영장', match: /수영장|수영|풀장|pool|swim/i, build: buildSwimmingPool }, { name: '양봉장', match: /양봉|꿀벌|벌통|벌집|꿀|honey|bee|apiary/i, build: buildApiary }, { name: '스파이더맨 아지트', match: /스파이더|거미|spider|이나경/i, build: buildSpiderManHideout }, { name: '편의점', match: /편의점|마트|슈퍼|24시|cvs/i, build: buildConvenienceStore }, { name: '건담 격납고', match: /건담|격납고|메카|gundam|hangar/i, build: buildGundamHangar }, { name: '지하 농장', match: /농장|농부|텃밭|스마트팜|온실|농원|farm/i, build: buildFarm }, { name: 'PC방', match: /pc방|피시방|피씨방|게이밍|e스포츠|게임방|오락실/i, build: buildPcBang }, { name: '원자력 발전기', match: /원자력|원자로|핵융합|핵발전|핵/i, build: buildNuclearPowerPlant }, { name: 'VVIP 스위트룸', match: /스위트|호텔|펜트하우스|호화|vvip|vip룸|침실|라운지/i, build: buildVvipSuite }, { name: '헬스장', match: /헬스|PT|피트니스|운동|짐|gym|벤치|스쿼트/i, build: buildGym },
    {
      name: '정수장',
      match: /정수|물|수조|펌프|수력/i,
      build: buildWaterPlant, _legacy_build(slotGroup) {
             const base = new THREE.Mesh(
          new THREE.BoxGeometry(3.2, 0.24, 2.0),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 })
        );
        base.position.set(0, 0.12, 0);
        slotGroup.add(base);
        const tankMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, roughness: 0.35, metalness: 0.45 });
        const rimMat = new THREE.MeshStandardMaterial({ color: 0x60a5fa, roughness: 0.4, metalness: 0.5 });
        [-0.85, 0.85].forEach((dx) => {
          const tank = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 1.8, 16), tankMat);
          tank.position.set(dx, 1.14, 0);
          tank.castShadow = true;
          slotGroup.add(tank);
          const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.14, 16), rimMat);
          rim.position.set(dx, 2.05, 0);
          slotGroup.add(rim);
        });
        const pipeMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.65, roughness: 0.3 });
        const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.7, 10), pipeMat);
        topPipe.rotation.z = Math.PI * 0.5;
        topPipe.position.set(0, 1.75, 0);
        slotGroup.add(topPipe);
        const lowPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 1.7, 10), pipeMat);
        lowPipe.rotation.z = Math.PI * 0.5;
        lowPipe.position.set(0, 0.6, 0.35);
        slotGroup.add(lowPipe);
        const core = new THREE.Mesh(
          new THREE.CylinderGeometry(0.32, 0.32, 1.15, 12),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.7 })
        );
        core.position.set(0, 1.05, 0);
        slotGroup.add(core);
        spinners.push(core);
      }
    },
    {
      name: '고양이방',
      match: /고양이|냥|캣|야옹|cat|kitty/i,
      build: buildCatRoom, _legacyBuild(slotGroup, ctx) {
        const towerCat = new THREE.Group();
        [0, 0.9, 1.7].forEach((py) => {
          const plat = new THREE.Mesh(
            new THREE.CylinderGeometry(0.7, 0.7, 0.12, 12),
            new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.8 })
          );
          plat.position.y = py;
          towerCat.add(plat);
        });
        const post = new THREE.Mesh(
          new THREE.CylinderGeometry(0.12, 0.12, 1.7, 8),
          new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.9 })
        );
        post.position.y = 0.85;
        towerCat.add(post);
        const cushion = new THREE.Mesh(
          new THREE.BoxGeometry(0.5, 0.15, 0.5),
          new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.8 })
        );
        cushion.position.set(0, 1.82, 0);
        towerCat.add(cushion);
        towerCat.position.set(-1.2, 0.2, -0.8);
        slotGroup.add(towerCat);

        const roomCats = [
          { ox: ctx.x + 0.3, oz: ctx.z + 0.5, c: 0xfbbf24, ph: 0.2 },
          { ox: ctx.x + 1.1, oz: ctx.z - 0.6, c: 0xf8fafc, ph: 1.5 },
          { ox: ctx.x - 0.5, oz: ctx.z + 1.2, c: 0x94a3b8, ph: 2.8 },
          { ox: ctx.x + 1.2, oz: ctx.z + 1.1, c: 0xfb923c, ph: 4.1 },
          { ox: ctx.x - 1.3, oz: ctx.z + 0.4, c: 0x334155, ph: 5.2 }
        ];
        roomCats.forEach((rc, ci) => {
          const cat = makeVoxelCat(rc.c, 0xfda4af);
          cat.position.set(rc.ox, 0.17, rc.oz);
          worldGroup.add(cat);
          walkers.push({ group: cat, ox: rc.ox, oz: rc.oz, phase: rc.ph, range: 0.75, axis: ci % 2 === 0 ? 'x' : 'z' });
        });
      }
    },
    {
      name: '보급/식량/카페',
      match: /라면|치킨|식량|식당|카페|빵|피자/i,
      build(slotGroup) {
        const rackMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5, metalness: 0.3 });
        const crateMat = new THREE.MeshStandardMaterial({ color: 0xfb923c, roughness: 0.65 });
        const shelf = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.7, 0.6), rackMat);
        shelf.position.set(-1.0, 1.0, -0.9);
        shelf.castShadow = true;
        slotGroup.add(shelf);
        [[-1.3, 0.45, 0.1], [-0.5, 0.45, 0.3], [-0.9, 1.0, 0.2]].forEach(([bx, by, bz]) => {
          const box = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.55, 0.55), crateMat);
          box.position.set(bx, by, bz);
          box.castShadow = true;
          slotGroup.add(box);
        });
        const tbl = new THREE.Mesh(
          new THREE.BoxGeometry(1.3, 0.12, 0.9),
          new THREE.MeshStandardMaterial({ color: 0xfde68a, roughness: 0.6 })
        );
        tbl.position.set(0.95, 0.85, 0.5);
        slotGroup.add(tbl);
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.1, 0.12, 0.7, 8),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.6 })
        );
        leg.position.set(0.95, 0.5, 0.5);
        slotGroup.add(leg);
        const lamp = new THREE.Mesh(
          new THREE.SphereGeometry(0.24, 12, 12),
          new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.9 })
        );
        lamp.position.set(0.95, 1.12, 0.5);
        slotGroup.add(lamp);
        const warmLight = new THREE.PointLight(0xfbbf24, 0.9, 5.5);
        warmLight.position.set(0.95, 1.6, 0.5);
        slotGroup.add(warmLight);
      }
    },
    {
      name: '발전/PC/서버',
      match: /발전|전력|PC|서버|전기|배터리|원자로/i,
      build(slotGroup) {
        const core = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.55, 0),
          new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 0.95 })
        );
        core.position.set(0, 1.35, -0.5);
        slotGroup.add(core);
        spinners.push(core);
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.75, 0.07, 8, 20),
          new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xeab308, emissiveIntensity: 0.7 })
        );
        ring.position.set(0, 1.35, -0.5);
        ring.rotation.x = Math.PI / 2;
        slotGroup.add(ring);
        const rackMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.6 });
        [-1.25, 1.25].forEach((rx) => {
          const rack = new THREE.Mesh(new THREE.BoxGeometry(0.7, 2.0, 0.7), rackMat);
          rack.position.set(rx, 1.15, -0.5);
          rack.castShadow = true;
          slotGroup.add(rack);
          [0.6, 1.1, 1.6].forEach((ly, li) => {
            const led = new THREE.Mesh(
              new THREE.BoxGeometry(0.42, 0.08, 0.06),
              new THREE.MeshStandardMaterial({
                color: li % 2 === 0 ? 0x22d3ee : 0xfacc15,
                emissive: li % 2 === 0 ? 0x22d3ee : 0xfacc15,
                emissiveIntensity: 1.0
              })
            );
            led.position.set(rx, ly, -0.13);
            slotGroup.add(led);
          });
        });
      }
    },
    {
      name: '무기/방공/전차',
      match: /전차|미사일|포|레이더|방공|SAM|CIWS|탱크|드론/i,
      build(slotGroup) {
        const base = new THREE.Mesh(
          new THREE.CylinderGeometry(0.85, 1.0, 0.6, 12),
          new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.6, roughness: 0.45 })
        );
        base.position.set(-0.6, 0.45, -0.4);
        slotGroup.add(base);
        const turret = new THREE.Group();
        const head = new THREE.Mesh(
          new THREE.BoxGeometry(0.95, 0.55, 1.1),
          new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.65, roughness: 0.4 })
        );
        turret.add(head);
        [-0.2, 0.2].forEach((bx) => {
          const barrel = new THREE.Mesh(
            new THREE.CylinderGeometry(0.08, 0.08, 1.3, 8),
            new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8 })
          );
          barrel.rotation.x = Math.PI / 2.4;
          barrel.position.set(bx, 0.15, 0.75);
          turret.add(barrel);
        });
        turret.position.set(-0.6, 1.0, -0.4);
        slotGroup.add(turret);
        spinners.push(turret);

        const rack = new THREE.Mesh(
          new THREE.BoxGeometry(0.9, 0.9, 0.6),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.5 })
        );
        rack.position.set(1.15, 0.6, -0.6);
        slotGroup.add(rack);
        [0.95, 1.35].forEach((mx) => {
          const body = new THREE.Mesh(
            new THREE.CylinderGeometry(0.11, 0.11, 1.1, 8),
            new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.5 })
          );
          body.rotation.x = Math.PI / 4;
          body.position.set(mx, 1.25, -0.5);
          slotGroup.add(body);
          const tip = new THREE.Mesh(
            new THREE.ConeGeometry(0.11, 0.3, 8),
            new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0x991b1b, emissiveIntensity: 0.4 })
          );
          tip.rotation.x = Math.PI / 4;
          tip.position.set(mx, 1.7, -0.05);
          slotGroup.add(tip);
        });
        const ammo = new THREE.Mesh(
          new THREE.BoxGeometry(0.85, 0.5, 0.6),
          new THREE.MeshStandardMaterial({ color: 0x3f6212, roughness: 0.75 })
        );
        ammo.position.set(0.8, 0.4, 0.9);
        slotGroup.add(ammo);
      }
    },
    {
      name: '의무/병원',
      match: /의무|병원|약국|치료|구급/i,
      build(slotGroup) {
        const bedFrame = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 0.35, 1.9),
          new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.5 })
        );
        bedFrame.position.set(-0.9, 0.35, 0.2);
        slotGroup.add(bedFrame);
        const mattress = new THREE.Mesh(
          new THREE.BoxGeometry(1.1, 0.25, 1.8),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.8 })
        );
        mattress.position.set(-0.9, 0.62, 0.2);
        slotGroup.add(mattress);
        const board = new THREE.Mesh(
          new THREE.BoxGeometry(1.2, 1.1, 0.14),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 })
        );
        board.position.set(0, 1.55, -1.15);
        slotGroup.add(board);
        const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xef4444, emissiveIntensity: 0.5 });
        const crossV = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.72, 0.18), redMat);
        crossV.position.set(0, 1.55, -1.12);
        slotGroup.add(crossV);
        const crossH = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.22, 0.18), redMat);
        crossH.position.set(0, 1.55, -1.12);
        slotGroup.add(crossH);
        const cabinet = new THREE.Mesh(
          new THREE.BoxGeometry(0.8, 1.45, 0.6),
          new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.5 })
        );
        cabinet.position.set(1.15, 0.9, -0.5);
        slotGroup.add(cabinet);
      }
    }
  ];

  function buildDefaultFacility(slotGroup) {
    const desk = new THREE.Mesh(
      new THREE.BoxGeometry(1.8, 0.8, 1.0),
      new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.6 })
    );
    desk.position.set(0, 0.55, -0.2);
    desk.castShadow = true;
    slotGroup.add(desk);
    const mon = new THREE.Mesh(
      new THREE.BoxGeometry(0.95, 0.62, 0.1),
      new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 })
    );
    mon.position.set(0, 1.28, -0.3);
    slotGroup.add(mon);
    const screen = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.5, 0.12),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.75 })
    );
    screen.position.set(0, 1.28, -0.29);
    slotGroup.add(screen);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 1.9, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.7 })
    );
    pole.position.set(1.25, 1.1, -0.7);
    slotGroup.add(pole);
    const flag = new THREE.Mesh(
      new THREE.BoxGeometry(0.75, 0.45, 0.06),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.5 })
    );
    flag.position.set(1.62, 1.8, -0.7);
    slotGroup.add(flag);
  }

  function applyDamageEffect(slotGroup, x, z) {
    // 전력끊김(블랙아웃) 연출: 시설물은 온전하게 유지하되 모든 조명을 소등하고 어둡게 암전
    slotGroup.traverse((obj) => {
      if (obj.isMesh && obj.material) {
        const m = obj.material.clone();
        if (m.color) m.color.multiplyScalar(0.28);
        if (m.emissive) {
          m.emissive.setHex(0x050914);
          if (typeof m.emissiveIntensity === 'number') m.emissiveIntensity = 0.05;
        }
        obj.material = m;
      }
    });

    const fxGroup = new THREE.Group();
    fxGroup.position.set(x, 0, z);

    // 차단된 전원 배전반 + 끊어진 전력 케이블
    const boxMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85 });
    const copperMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.85, roughness: 0.25 });
    const breakerBox = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.56, 0.26), boxMat);
    breakerBox.position.set(1.42, 0.42, 1.05);
    fxGroup.add(breakerBox);
    const cable = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.65, 8), cableMat);
    cable.rotation.z = Math.PI / 2.4;
    cable.position.set(1.08, 0.22, 1.15);
    fxGroup.add(cable);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.06, 8, 8), copperMat);
    tip.position.set(0.82, 0.16, 1.18);
    fxGroup.add(tip);

    // 전력끊김 경고 링 (앰버/시안)
    const warnRing = new THREE.Mesh(
      new THREE.RingGeometry(1.78, 2.08, 24),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 0.75, side: THREE.DoubleSide })
    );
    warnRing.rotation.x = -Math.PI / 2;
    warnRing.position.y = 0.19;
    fxGroup.add(warnRing);

    // 깜빡이는 저전력 비상등 (청백색/앰버 스파크 조명)
    const warnLight = new THREE.PointLight(0x38bdf8, 1.4, 6.5);
    warnLight.position.set(0, 2.2, 0);
    fxGroup.add(warnLight);

    const beacon = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.18, 0),
      new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xf59e0b, emissiveIntensity: 1.15 })
    );
    beacon.position.set(0, 2.32, 0);
    fxGroup.add(beacon);

    // 간헐적 누전 전기 스파크 (시안 & 옐로우)
    const sparks = [];
    for (let si = 0; si < 8; si++) {
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(0.08, 0.08, 0.08),
        new THREE.MeshStandardMaterial({
          color: si % 2 === 0 ? 0x38bdf8 : 0xfacc15,
          emissive: si % 2 === 0 ? 0x0ea5e9 : 0xeab308,
          emissiveIntensity: 1.4
        })
      );
      const ang = (si / 8) * Math.PI * 2;
      sp.position.set(0.85 + Math.cos(ang) * 0.35, 0.35, 1.12 + Math.sin(ang) * 0.35);
      fxGroup.add(sp);
      sparks.push({ mesh: sp, ox: 0.85 + Math.cos(ang) * 0.35, oz: 1.12 + Math.sin(ang) * 0.35, idx: si });
    }

    worldGroup.add(fxGroup);
    damageEffects.push({ light: warnLight, beacon, sparks, smoke: [], phase: (Math.abs(x) + Math.abs(z)) * 0.37 });
  }


    function getFloorTheme(zone) {
      const zid = zone && zone.id ? zone.id : '';
      if (zid === 'c1') return { id: 'vip', wallBg: '#161120', wallLine: '#eab308', rivet: '#facc15', floorBg: '#181322', floorTile: '#221a30', floorLine: '#ca8a04', ledCol: 0xfef08a, lightCol: 0xfde68a, lightInt: 0.72 };
      if (zid === 'c2') return { id: 'ancient', wallBg: '#2b2218', wallLine: '#b45309', rivet: '#22d3ee', floorBg: '#231c14', floorTile: '#2f261b', floorLine: '#92400e', ledCol: 0xf59e0b, lightCol: 0xfdba74, lightInt: 0.65 };
      if (zid === 'c3') return { id: 'power', wallBg: '#142420', wallLine: '#10b981', rivet: '#34d399', floorBg: '#121d1a', floorTile: '#182924', floorLine: '#065f46', ledCol: 0x6ee7b7, lightCol: 0xa7f3d0, lightInt: 0.58 };
      if (zid === 'c4') return { id: 'aqua', wallBg: '#0f202c', wallLine: '#06b6d4', rivet: '#38bdf8', floorBg: '#0d1924', floorTile: '#132534', floorLine: '#0e7490', ledCol: 0x67e8f9, lightCol: 0xbae6fd, lightInt: 0.58 };
      if (zid === 'c5') return { id: 'titan', wallBg: '#24140e', wallLine: '#f97316', rivet: '#fb923c', floorBg: '#1c100c', floorTile: '#291711', floorLine: '#c2410c', ledCol: 0xfdba74, lightCol: 0xfed7aa, lightInt: 0.62 };
      return { id: 'default', wallBg: '#252b34', wallLine: '#14181e', rivet: '#475569', floorBg: '#1f252d', floorTile: '#242b35', floorLine: '#13171d', ledCol: 0xe2e8f0, lightCol: 0xdbeafe, lightInt: 0.5 };
    }
    function makeBunkerTextures(zone) {
      const th = getFloorTheme(zone);
      const wallC = document.createElement('canvas'); wallC.width = 512; wallC.height = 512; const wctx = wallC.getContext('2d');
      wctx.fillStyle = th.wallBg; wctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 600; i++) { wctx.fillStyle = i % 2 ? 'rgba(0,0,0,0.16)' : 'rgba(255,255,255,0.05)'; wctx.fillRect((i * 73) % 512, (i * 137) % 512, 3, 3); }
      wctx.strokeStyle = th.wallLine; wctx.lineWidth = th.id === 'vip' || th.id === 'ancient' ? 5 : 4;
      for (let x = 0; x <= 512; x += 256) { wctx.beginPath(); wctx.moveTo(x, 0); wctx.lineTo(x, 512); wctx.stroke(); }
      for (let y = 0; y <= 512; y += 256) { wctx.beginPath(); wctx.moveTo(0, y); wctx.lineTo(512, y); wctx.stroke(); }
      if (th.id === 'ancient') {
        wctx.strokeStyle = 'rgba(34,211,238,0.45)'; wctx.lineWidth = 3;
        wctx.strokeRect(44, 44, 168, 168); wctx.strokeRect(300, 300, 168, 168);
        wctx.beginPath(); wctx.moveTo(128, 44); wctx.lineTo(128, 212); wctx.moveTo(300, 384); wctx.lineTo(468, 384); wctx.stroke();
      } else if (th.id === 'vip') {
        wctx.strokeStyle = 'rgba(250,204,21,0.35)'; wctx.lineWidth = 3;
        wctx.strokeRect(20, 20, 216, 216); wctx.strokeRect(276, 276, 216, 216);
      }
      wctx.fillStyle = th.rivet;
      [16, 240, 272, 496].forEach((rx) => [16, 240, 272, 496].forEach((ry) => { wctx.beginPath(); wctx.arc(rx, ry, 3, 0, Math.PI * 2); wctx.fill(); }));
      const wallTex = new THREE.CanvasTexture(wallC); wallTex.wrapS = wallTex.wrapT = THREE.RepeatWrapping; wallTex.repeat.set(4, 2);
      const hazC = document.createElement('canvas'); hazC.width = 256; hazC.height = 64; const hctx = hazC.getContext('2d');
      hctx.fillStyle = th.id === 'vip' ? '#2e1065' : th.id === 'ancient' ? '#291d14' : '#181b20'; hctx.fillRect(0, 0, 256, 64);
      hctx.fillStyle = th.id === 'vip' ? '#facc15' : th.id === 'ancient' ? '#22d3ee' : '#d9a406';
      for (let x = -64; x < 320; x += 48) { hctx.beginPath(); hctx.moveTo(x, 64); hctx.lineTo(x + 24, 64); hctx.lineTo(x + 56, 0); hctx.lineTo(x + 32, 0); hctx.closePath(); hctx.fill(); }
      const hazardTex = new THREE.CanvasTexture(hazC); hazardTex.wrapS = hazardTex.wrapT = THREE.RepeatWrapping; hazardTex.repeat.set(16, 1);
      const flrC = document.createElement('canvas'); flrC.width = 512; flrC.height = 512; const fctx = flrC.getContext('2d');
      fctx.fillStyle = th.floorBg; fctx.fillRect(0, 0, 512, 512);
      for (let gx = 0; gx < 4; gx++) for (let gy = 0; gy < 4; gy++) {
        if ((gx + gy) % 2 === 0) { fctx.fillStyle = th.floorTile; fctx.fillRect(gx * 128 + 2, gy * 128 + 2, 124, 124); }
        fctx.fillStyle = th.rivet; fctx.fillRect(gx * 128 + 8, gy * 128 + 8, 4, 4); fctx.fillRect(gx * 128 + 116, gy * 128 + 8, 4, 4); fctx.fillRect(gx * 128 + 8, gy * 128 + 116, 4, 4); fctx.fillRect(gx * 128 + 116, gy * 128 + 116, 4, 4);
      }
      fctx.strokeStyle = th.floorLine; fctx.lineWidth = 3;
      for (let i = 0; i <= 512; i += 128) { fctx.beginPath(); fctx.moveTo(i, 0); fctx.lineTo(i, 512); fctx.stroke(); fctx.beginPath(); fctx.moveTo(0, i); fctx.lineTo(512, i); fctx.stroke(); }
      const floorTex = new THREE.CanvasTexture(flrC); floorTex.wrapS = floorTex.wrapT = THREE.RepeatWrapping; floorTex.repeat.set(6, 5);
      return { wallTex, hazardTex, floorTex, theme: th };
    } function buildBunkerWalls(state, tex, zone, hallW, hallD) { const W = hallW || 24, D = hallD || 18, hw = W / 2, hd = D / 2; const wallMat = new THREE.MeshStandardMaterial({ map: tex.wallTex, roughness: 0.85, metalness: 0.15 }); [[0, 4.5, -hd, W, 9, 0.6], [-hw, 4.5, 0, 0.6, 9, D], [hw, 4.5, 0, 0.6, 9, D]].forEach(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), wallMat); m.position.set(x, y, z); m.receiveShadow = true; worldGroup.add(m); }); const hazMat = new THREE.MeshStandardMaterial({ map: tex.hazardTex, roughness: 0.6, metalness: 0.2 }); [[0, 0.25, -hd + 0.34, W - 0.6, 0.5, 0.08], [-hw + 0.34, 0.25, 0, 0.08, 0.5, D - 0.6], [hw - 0.34, 0.25, 0, 0.08, 0.5, D - 0.6]].forEach(([x, y, z, w, h, d]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), hazMat); m.position.set(x, y, z); worldGroup.add(m); }); const pipeMat = new THREE.MeshStandardMaterial({ color: 0x4b5563, roughness: 0.4, metalness: 0.75 }); [7.4, 7.8].forEach((py) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, W - 0.8, 10), pipeMat); p.rotation.z = Math.PI / 2; p.position.set(0, py, -hd + 0.45); worldGroup.add(p); }); [-hw + 0.45, hw - 0.45].forEach((px) => { const p = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, D - 0.8, 10), pipeMat); p.rotation.x = Math.PI / 2; p.position.set(px, 7.4, 0); worldGroup.add(p); }); [-8, -4, 0, 4, 8].forEach((cx) => { const c = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.75, 0.3), pipeMat); c.position.set(cx, 7.6, -hd + 0.45); worldGroup.add(c); }); const ductMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55, metalness: 0.6 }); [[0, 8.35, -hd + 0.65, W - 1.2, 0.65, 0.7], [-hw + 0.65, 8.35, 0, 0.7, 0.65, D - 1.2], [hw - 0.65, 8.35, 0, 0.7, 0.65, D - 1.2]].forEach(([x, y, z, w, h, d]) => { const dM = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ductMat); dM.position.set(x, y, z); worldGroup.add(dM); }); [[-hw * 0.7, 6.7, -hd + 0.45, 0], [hw * 0.7, 6.7, -hd + 0.45, 1.5], [-hw + 0.45, 6.7, -3.5, 0.8], [hw - 0.45, 6.7, -3.5, 2.3]].forEach(([wx, wy, wz, phase]) => { const base = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.16, 0.26), new THREE.MeshStandardMaterial({ color: 0x1e293b })); base.position.set(wx, wy, wz); worldGroup.add(base); const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.11, 10, 8), new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xdc2626, emissiveIntensity: 0.9, roughness: 0.25 })); bulb.position.set(wx, wy - 0.12, wz); worldGroup.add(bulb); const lgt = new THREE.PointLight(0xef4444, 0.5, 5); lgt.position.set(wx, wy - 0.25, wz); worldGroup.add(lgt); gymAnimators.push({ type: 'bunkerWarning', mesh: bulb, light: lgt, phase }); }); const stC = document.createElement('canvas'); stC.width = 512; stC.height = 128; const sctx = stC.getContext('2d'); sctx.fillStyle = '#1e242c'; sctx.fillRect(0, 0, 512, 128); sctx.strokeStyle = '#64748b'; sctx.lineWidth = 4; sctx.strokeRect(8, 8, 496, 112); sctx.fillStyle = '#cbd5e1'; sctx.font = 'bold 42px monospace'; sctx.textAlign = 'center'; sctx.textBaseline = 'middle'; sctx.fillText((zone && zone.name) ? zone.name : (state && state.mode === 'civil' ? 'VIP CORE · B1' : 'FORTRESS-32 · HQ'), 256, 66); const stM = new THREE.Mesh(new THREE.PlaneGeometry(5.6, 1.4), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(stC), roughness: 0.7 })); stM.position.set(0, 5.4, -hd + 0.33); worldGroup.add(stM); const bdFrame = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.4, 3.4), new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.5 })); bdFrame.position.set(hw - 0.38, 2.2, 0); worldGroup.add(bdFrame); const bdLeaf = new THREE.Mesh(new THREE.BoxGeometry(0.28, 3.9, 2.8), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.7 })); bdLeaf.position.set(hw - 0.46, 1.98, 0); worldGroup.add(bdLeaf); const bdWheel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.05, 8, 16), new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 })); bdWheel.rotation.y = Math.PI / 2; bdWheel.position.set(hw - 0.64, 2.0, 0.45); worldGroup.add(bdWheel); const bdLight = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.14, 1.2), new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xf59e0b, emissiveIntensity: 1.1 })); bdLight.position.set(hw - 0.52, 4.55, 0); worldGroup.add(bdLight); const stFrame = new THREE.Mesh(new THREE.BoxGeometry(0.35, 4.4, 3.2), new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.7 })); stFrame.position.set(-hw + 0.38, 2.2, 0); worldGroup.add(stFrame); const stVoid = new THREE.Mesh(new THREE.BoxGeometry(0.15, 4.0, 2.6), new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 })); stVoid.position.set(-hw + 0.34, 2.0, 0); worldGroup.add(stVoid); for (let si = 0; si < 6; si++) { const step = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.25, 2.4), new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 })); step.position.set(-hw + 1.5 - si * 0.2, 0.125 + si * 0.28, 0); worldGroup.add(step); } } function buildBunkerStructure(hallW, hallD) { const W = hallW || 24, D = hallD || 18, hw = W / 2, hd = D / 2, pxEdge = hw - 0.65, pzEdge = hd - 0.65; const steelMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.65 }); [[-pxEdge, -pzEdge], [pxEdge, -pzEdge], [-pxEdge, pzEdge], [pxEdge, pzEdge], [-pxEdge, -hd * 0.35], [-pxEdge, hd * 0.35], [pxEdge, -hd * 0.35], [pxEdge, hd * 0.35], [-hw * 0.46, -pzEdge], [hw * 0.46, -pzEdge]].forEach(([px, pz]) => { [-0.18, 0.18].forEach((dz) => { const fl = new THREE.Mesh(new THREE.BoxGeometry(0.45, 8.6, 0.1), steelMat); fl.position.set(px, 4.3, pz + dz); worldGroup.add(fl); }); const wb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 8.6, 0.36), steelMat); wb.position.set(px, 4.3, pz); worldGroup.add(wb); }); [-pzEdge, -hd * 0.35, hd * 0.35, pzEdge].forEach((bz) => { const bm = new THREE.Mesh(new THREE.BoxGeometry(W - 0.8, 0.35, 0.35), steelMat); bm.position.set(0, 8.6, bz); worldGroup.add(bm); }); [-pxEdge, -hw * 0.46, hw * 0.46, pxEdge].forEach((bx) => { const bm = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.3, D - 0.8), steelMat); bm.position.set(bx, 8.6, 0); worldGroup.add(bm); }); const ceil = new THREE.Mesh(new THREE.BoxGeometry(W, 0.35, D), new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.2 })); ceil.position.set(0, 8.95, 0); worldGroup.add(ceil); [-hd * 0.35, hd * 0.35].forEach((lz) => { [-hw * 0.42, 0, hw * 0.42].forEach((lx) => { const led = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.12, 0.24), new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xe2e8f0, emissiveIntensity: 1.3 })); led.position.set(lx, 8.38, lz); worldGroup.add(led); }); const pl = new THREE.PointLight(0xdbeafe, 0.5, Math.max(16, W * 0.7)); pl.position.set(0, 8.0, lz); worldGroup.add(pl); }); } function buildBunkerFloor(tex, hallW, hallD, slotPositions) { const W = hallW || 24, D = hallD || 18; const floor = new THREE.Mesh(new THREE.BoxGeometry(W, 0.5, D), new THREE.MeshStandardMaterial({ map: tex.floorTex, roughness: 0.85, metalness: 0.15 })); floor.position.y = -0.25; floor.receiveShadow = true; worldGroup.add(floor); const yMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.5 }); [-0.7, 0.1].forEach((yz) => { const l = new THREE.Mesh(new THREE.BoxGeometry(W - 4, 0.015, 0.08), yMat); l.position.set(0, 0.01, yz); worldGroup.add(l); }); [-0.45, 0.45].forEach((yx) => { const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.015, Math.max(6, D - 7)), yMat); l.position.set(yx, 0.01, -1.2); worldGroup.add(l); }); [-5, 0, 5].forEach((dx) => { const pit = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.02, 0.5), new THREE.MeshStandardMaterial({ color: 0x090d16 })); pit.position.set(dx, 0.008, -0.3); worldGroup.add(pit); for (let gi = -2; gi <= 2; gi++) { const bar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.025, 0.46), new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.7 })); bar.position.set(dx + gi * 0.26, 0.014, -0.3); worldGroup.add(bar); } }); const fMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 }); const cMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.5 }); const slots = (slotPositions && slotPositions.length) ? slotPositions : Array.from({ length: 8 }, (_, i) => [((i % 4) - 1.5) * 5, i < 4 ? -3.8 : 3.2]); slots.forEach(([sx, sz]) => { [[0, -1.5, 3.6, 0.06], [0, 1.5, 3.6, 0.06], [-1.8, 0, 0.06, 3.0], [1.8, 0, 0.06, 3.0]].forEach(([ox, oz, w, d]) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.015, d), fMat); b.position.set(sx + ox, 0.012, sz + oz); worldGroup.add(b); }); [[-1.75, -1.45], [1.75, -1.45], [-1.75, 1.45], [1.75, 1.45]].forEach(([cx, cz]) => { const cm = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.02, 0.2), cMat); cm.position.set(sx + cx, 0.015, sz + cz); worldGroup.add(cm); }); }); } function buildSurfaceFieldShell(state, zone, hallW, hallD, slotPositions) {
      const tex = makeBunkerTextures();
      const W = hallW || 28, D = hallD || 18, hw = W / 2, hd = D / 2;
      // 1. 야외 지상 광장 지반 (천장 없음 — 밤하늘 개방!)
      const ground = new THREE.Mesh(
        new THREE.PlaneGeometry(W + 60, D + 60),
        new THREE.MeshStandardMaterial({ color: state.mode === 'civil' ? 0x111827 : 0x0b1220, roughness: 0.95 })
      );
      ground.rotation.x = -Math.PI / 2;
      ground.position.y = -0.3;
      ground.receiveShadow = true;
      worldGroup.add(ground);

      const pad = new THREE.Mesh(
        new THREE.BoxGeometry(W, 0.32, D),
        new THREE.MeshStandardMaterial({ map: tex.floorTex, color: state.mode === 'civil' ? 0x64748b : 0x475569, roughness: 0.88 })
      );
      pad.position.y = -0.16;
      pad.receiveShadow = true;
      worldGroup.add(pad);

      // 2. 야외 공사장 / 야전 기지 외곽 안전 펜스 & 바리케이드
      const hazMat = new THREE.MeshStandardMaterial({ map: tex.hazardTex, roughness: 0.6 });
      const barrierMat = new THREE.MeshStandardMaterial({ color: state.mode === 'civil' ? 0xfacc15 : 0x3f4e3c, roughness: 0.7 });
      const postMat = new THREE.MeshStandardMaterial({ color: 0x475569, metalness: 0.6, roughness: 0.45 });
      [[0, -hd, W, 0.95, 0.35], [-hw, 0, 0.35, 0.95, D], [hw, 0, 0.35, 0.95, D]].forEach(([x, z, w, h, d]) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), state.mode === 'civil' ? hazMat : barrierMat);
        b.position.set(x, 0.48, z);
        worldGroup.add(b);
      });

      // 3. 4모서리 지상 대형 투광등 타워 (야외 조명)
      const lampGlow = new THREE.MeshBasicMaterial({ color: 0xe0f2fe });
      [[-hw + 0.6, -hd + 0.6], [hw - 0.6, -hd + 0.6], [-hw + 0.6, hd - 0.6], [hw - 0.6, hd - 0.6]].forEach(([tx, tz]) => {
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.22, 8.2, 8), postMat);
        pole.position.set(tx, 4.1, tz);
        worldGroup.add(pole);
        const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.55), lampGlow);
        head.position.set(tx, 8.2, tz);
        worldGroup.add(head);
        const pl = new THREE.PointLight(0xdbeafe, 0.9, Math.max(22, W * 0.9));
        pl.position.set(tx, 7.6, tz);
        worldGroup.add(pl);
      });

      // 4. 후면 개방형 강철 아치 간판
      [-4.2, 4.2].forEach((gx) => {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.35, 6.2, 0.35), postMat);
        col.position.set(gx, 3.1, -hd + 0.4);
        worldGroup.add(col);
      });
      const beam = new THREE.Mesh(new THREE.BoxGeometry(9.0, 0.35, 0.35), postMat);
      beam.position.set(0, 6.1, -hd + 0.4);
      worldGroup.add(beam);

      // 5. 슬롯 마킹 라인
      const fMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
      const cMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0284c7, emissiveIntensity: 0.65 });
      (slotPositions || []).forEach(([sx, sz]) => {
        [[0, -1.5, 3.6, 0.06], [0, 1.5, 3.6, 0.06], [-1.8, 0, 0.06, 3.0], [1.8, 0, 0.06, 3.0]].forEach(([ox, oz, w, d]) => {
          const b = new THREE.Mesh(new THREE.BoxGeometry(w, 0.02, d), fMat);
          b.position.set(sx + ox, 0.015, sz + oz);
          worldGroup.add(b);
        });
        [[-1.75, -1.45], [1.75, -1.45], [-1.75, 1.45], [1.75, 1.45]].forEach(([cx, cz]) => {
          const cm = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.025, 0.22), cMat);
          cm.position.set(sx + cx, 0.018, sz + cz);
          worldGroup.add(cm);
        });
      });
    }
    function makeAncientDrone(scale = 1) {
      const g = new THREE.Group();
      const bodyMat = new THREE.MeshStandardMaterial({ color: 0x9c825a, roughness: 0.58, metalness: 0.35 });
      const sideMat = new THREE.MeshStandardMaterial({ color: 0x856d49, roughness: 0.65, metalness: 0.3 });
      const visorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.55 });
      const topHaloMat = new THREE.MeshStandardMaterial({ color: 0xa5f3fc, emissive: 0x38bdf8, emissiveIntensity: 1.45, roughness: 0.2 });
      const botHoverMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, emissive: 0xfbbf24, emissiveIntensity: 1.35, roughness: 0.25 });
      const eyeMat = new THREE.MeshStandardMaterial({ color: 0xe0f2fe, emissive: 0x38bdf8, emissiveIntensity: 1.85, roughness: 0.1 });

      // 원통형 청동/사암 본체
      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.44, 12), bodyMat);
      g.add(body);
      // 상단 시안 발광 링 디스크
      const topDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 16), topHaloMat);
      topDisc.position.y = 0.26;
      g.add(topDisc);
      // 하단 웜 앰버 호버링 디스크
      const botDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.50, 0.50, 0.08, 16), botHoverMat);
      botDisc.position.y = -0.26;
      g.add(botDisc);
      // 전면 어두운 사각 바이저 + 발광 원형 눈
      const visor = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.28, 0.14), visorMat);
      visor.position.set(0, 0.0, 0.36);
      g.add(visor);
      const eye = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.04, 14), eyeMat);
      eye.rotation.x = Math.PI / 2;
      eye.position.set(0, 0.0, 0.44);
      g.add(eye);
      // 좌우 측면 안정익 탭
      [-0.48, 0.48].forEach((sx) => {
        const tab = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.12), sideMat);
        tab.position.set(sx, -0.05, 0);
        g.add(tab);
      });
      g.scale.setScalar(scale);
      return g;
    }

    function buildFloorThemeDecor(state, zone, hallW, hallD) {
      if (!zone || state.mode !== 'civil') return;
      const W = hallW || 24, D = hallD || 18, hw = W / 2, hd = D / 2;
      if (zone.id === 'c1') {
        // ① VIP 코어: 럭셔리 골드 & 로열 레드 카펫 + 황금 샹들리에 + 골드 몰딩
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xca8a04, emissiveIntensity: 0.45, metalness: 0.85, roughness: 0.18 });
        const velvetMat = new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.85 });
        const glowGold = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.25 });
        // 중앙 레드 카펫 러너 + 양옆 골드 라인
        const carpet = new THREE.Mesh(new THREE.BoxGeometry(W - 3.2, 0.025, 1.35), velvetMat);
        carpet.position.set(0, 0.016, -0.3); worldGroup.add(carpet);
        [-0.72, 0.72].forEach((cz) => {
          const trim = new THREE.Mesh(new THREE.BoxGeometry(W - 3.0, 0.03, 0.10), goldMat);
          trim.position.set(0, 0.018, -0.3 + cz); worldGroup.add(trim);
        });
        // 상부 벽면 골드 크라운 몰딩
        [[0, 6.2, -hd + 0.36, W - 0.8, 0.18, 0.12], [-hw + 0.36, 6.2, 0, 0.12, 0.18, D - 0.8], [hw - 0.36, 6.2, 0, 0.12, 0.18, D - 0.8]].forEach(([x, y, z, w, h, d]) => {
          const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), goldMat);
          m.position.set(x, y, z); worldGroup.add(m);
        });
        // 천장 황금 링 샹들리에 3기
        [-W * 0.28, 0, W * 0.28].forEach((cx) => {
          const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8), goldMat);
          rod.position.set(cx, 8.2, 0); worldGroup.add(rod);
          const ring1 = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.08, 10, 24), goldMat);
          ring1.rotation.x = Math.PI / 2; ring1.position.set(cx, 7.55, 0); worldGroup.add(ring1);
          const ring2 = new THREE.Mesh(new THREE.TorusGeometry(0.68, 0.06, 8, 20), glowGold);
          ring2.rotation.x = Math.PI / 2; ring2.position.set(cx, 7.25, 0); worldGroup.add(ring2);
          const pl = new THREE.PointLight(0xfde047, 0.75, 14);
          pl.position.set(cx, 7.0, 0); worldGroup.add(pl);
        });
      } else if (zone.id === 'c2') {
        // ② B2F 기초 구역: 고대드론 유적 (Ancient Drone Sanctum)
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x574838, roughness: 0.88 });
        const bronzeMat = new THREE.MeshStandardMaterial({ color: 0xb45309, metalness: 0.72, roughness: 0.32 });
        const runeCyan = new THREE.MeshStandardMaterial({ color: 0x22d3ee, emissive: 0x06b6d4, emissiveIntensity: 1.2 });
        const amberGlow = new THREE.MeshStandardMaterial({ color: 0xf59e0b, emissive: 0xd97706, emissiveIntensity: 1.0 });
        // 후면 벽면 거대 고대드론 유물 엠블럼 (중앙 코어 + 좌우 석조 기계 날개)
        const relicCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.95, 0), bronzeMat);
        relicCore.position.set(0, 3.6, -hd + 0.55); worldGroup.add(relicCore);
        const coreEye = new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 12), runeCyan);
        coreEye.position.set(0, 3.6, -hd + 0.92); worldGroup.add(coreEye);
        [-1, 1].forEach((dir) => {
          const wing1 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 0.22), stoneMat);
          wing1.position.set(dir * 2.5, 4.1, -hd + 0.46); wing1.rotation.z = dir * 0.18; worldGroup.add(wing1);
          const wing2 = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.34, 0.22), bronzeMat);
          wing2.position.set(dir * 2.2, 3.35, -hd + 0.46); wing2.rotation.z = dir * -0.12; worldGroup.add(wing2);
          const runeStrip = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.08, 0.26), runeCyan);
          runeStrip.position.set(dir * 2.4, 4.1, -hd + 0.48); runeStrip.rotation.z = dir * 0.18; worldGroup.add(runeStrip);
        });
        // 양측 벽면 고대 룬 석주 토템 + 화로
        [-hd * 0.45, hd * 0.45].forEach((tz) => {
          [-hw + 0.85, hw - 0.85].forEach((tx) => {
            const totem = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.2, 0.65), stoneMat);
            totem.position.set(tx, 2.6, tz); worldGroup.add(totem);
            const runeRing = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.16, 0.72), runeCyan);
            runeRing.position.set(tx, 3.8, tz); worldGroup.add(runeRing);
            const brazier = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), amberGlow);
            brazier.position.set(tx, 5.42, tz); worldGroup.add(brazier);
          });
        });
        // B2F 내부 자유 비행 순찰 고대드론 4기
        [
          { cx: -W * 0.18, cz: -D * 0.12, rx: W * 0.22, rz: D * 0.20, y: 3.4, speed: 0.48, phase: 0.0, zFreq: 1 },
          { cx:  W * 0.18, cz:  D * 0.08, rx: W * 0.20, rz: D * 0.18, y: 4.3, speed: -0.42, phase: 1.6, zFreq: 1 },
          { cx:  0.0,      cz: -D * 0.05, rx: W * 0.30, rz: D * 0.24, y: 5.1, speed: 0.36, phase: 3.1, zFreq: 2 },
          { cx:  0.0,      cz:  D * 0.12, rx: W * 0.26, rz: D * 0.16, y: 3.8, speed: -0.52, phase: 4.7, zFreq: 1 },
        ].forEach((dp, idx) => {
          const drone = makeAncientDrone(1.05);
          drone.position.set(dp.cx, dp.y, dp.cz);
          drone.userData.interiorTarget = {
            kind: 'ancientDrone',
            mesh: drone,
            handle: `고대드론 순찰기 #${idx + 1}`,
            role: 'B2F 유적 정찰 드론',
            droneIdx: idx + 1,
            log: `🛰️ [고대드론 순찰 로그 #${idx + 1}] B3F 심해 대공동 공명 신호 감지 · 해독률 ${64 + idx * 8}%`
          };
          worldGroup.add(drone);
          interiorClickTargets.push(drone);
          gymAnimators.push({
            type: 'ancientDronePatrol',
            mesh: drone,
            cx: dp.cx, cz: dp.cz, rx: dp.rx, rz: dp.rz,
            baseY: dp.y, speed: dp.speed, phase: dp.phase, zFreq: dp.zFreq,
          });
        });
      } else if (zone.id === 'c3') {
        // ③ B3F 확장 구역: 에메랄드 파워 코어 & 에너지 버스바
        const emNeon = new THREE.MeshStandardMaterial({ color: 0x10b981, emissive: 0x059669, emissiveIntensity: 1.1 });
        [[0, 6.4, -hd + 0.36, W - 1.2, 0.14, 0.10], [-hw + 0.36, 6.4, 0, 0.10, 0.14, D - 1.2], [hw - 0.36, 6.4, 0, 0.10, 0.14, D - 1.2]].forEach(([x, y, z, w, h, d]) => {
          const bar = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), emNeon);
          bar.position.set(x, y, z); worldGroup.add(bar);
        });
      } else if (zone.id === 'c4') {
        // ④ B4F 심층 플랜트: 시안 바이오-아쿠아 파이프라인
        const aqNeon = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 1.1 });
        [[0, 6.4, -hd + 0.36, W - 1.2, 0.16, 0.12], [-hw + 0.36, 6.4, 0, 0.12, 0.16, D - 1.2], [hw - 0.36, 6.4, 0, 0.12, 0.16, D - 1.2]].forEach(([x, y, z, w, h, d]) => {
          const tube = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), aqNeon);
          tube.position.set(x, y, z); worldGroup.add(tube);
        });
      } else if (zone.id === 'c5') {
        // ⑤ B5F 타이탄 코어: 오렌지 초중장갑 리액터 스트립
        const tiNeon = new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.15 });
        [[0, 6.4, -hd + 0.36, W - 1.2, 0.18, 0.12], [-hw + 0.36, 6.4, 0, 0.12, 0.18, D - 1.2], [hw - 0.36, 6.4, 0, 0.12, 0.18, D - 1.2]].forEach(([x, y, z, w, h, d]) => {
          const strip = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), tiNeon);
          strip.position.set(x, y, z); worldGroup.add(strip);
        });
      }
    }
    function buildBunkerShell(state, zone, hallW, hallD, slotPositions) { const tex = makeBunkerTextures(zone); buildBunkerWalls(state, tex, zone, hallW, hallD); buildBunkerStructure(hallW, hallD); buildBunkerFloor(tex, hallW, hallD, slotPositions); buildFloorThemeDecor(state, zone, hallW, hallD); } function buildInterior(zone, state) {
      const zoneApproved = getZoneItems(zone, state);
      const clusters = clusterRoster(zoneApproved, state.mode, FACILITY_REGISTRY);
      const cols = zone.cols || 4;
      const baseSlots = zone.isFieldCamp ? Math.max(10, clusters.length) : Math.max(zone.cap || 8, clusters.length);
      const rows = Math.max(zone.rows || 2, Math.ceil(baseSlots / cols));
      zone._dynRows = rows;
      const cap = cols * rows;
      const hallW = Math.max(24, cols * 5 + 6), hallD = Math.max(16, rows * 4.6 + 6);
      const slotPositions = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const p = [(c - (cols - 1) / 2) * 5, (r - (rows - 1) / 2) * 4.6];
          p.x = p[0]; p.z = p[1];
          slotPositions.push(p);
        }
      }
      if (zone.isFieldCamp) {
        buildSurfaceFieldShell(state, zone, hallW, hallD, slotPositions);
      } else {
        buildBunkerShell(state, zone, hallW, hallD, slotPositions);
      }
      const title = makeSprite(`${zone.name}${zone.isFieldCamp ? ' (야외 지상)' : ' 내부'} · ${zoneApproved.length}명 배치 (${clusters.length}동)`, zone.hex, 'rgba(15,23,42,0.95)', 6);
      title.position.set(0, zone.isFieldCamp ? 6.8 : 7.2, -hallD / 2 + 0.7);
      worldGroup.add(title);

      clusters.forEach((grp, i) => {
        if (i >= slotPositions.length) return;
        const it = grp.primary;
        const x = slotPositions[i].x; const z = slotPositions[i].z;
        const isCluster = grp.members.length >= 2;
        const slotGroup = new THREE.Group();
        slotGroup.position.set(x, 0, z);
        if (isCluster) slotGroup.scale.setScalar(1.38);
        const slotName = grp.label || getSlotLabel(it, state.mode);
        const _status = String(it?.status || '').trim(); const _isBroken = _status === '전력끊김' || _status === '파손'; const _handle = getHandle(it, i); const _role = String(it?.role || '').trim();
        const entry = FACILITY_REGISTRY.find((f) => f.match.test(slotName + ' ' + _role));
        const ctx = { x, z, mode: state.mode, isBroken: _isBroken, status: _status, handle: _handle, role: _role, slotName, it, i, zone, state, isCluster, memberCount: grp.members.length };
        if (entry) {
          entry.build(slotGroup, ctx);
          if (entry.build === buildGundamHangar) {
            slotFocusMap['yoon_kkon99'] = { x, z, zone, handle: '@yoon_kkon99', facility: '건담 격납고 · 건담 제작가', targetMesh: slotGroup.userData.gundamBuilder || slotGroup, isCluster: false };
            if (slotGroup.userData.gundamBuilder) {
              slotGroup.userData.gundamBuilder.userData.interiorTarget = { mesh: slotGroup.userData.gundamBuilder, handle: '@yoon_kkon99', role: '건담 제작가', facility: '건담 격납고', kind: 'gundam' };
              interiorClickTargets.push(slotGroup.userData.gundamBuilder);
            }
          }
        } else {
          buildDefaultFacility(slotGroup, ctx);
        }
        slotGroup.userData.interiorTarget = { mesh: slotGroup, handle: '@' + String(_handle).replace(/^@/, ''), role: _role, facility: slotName, kind: 'facility' };
        interiorClickTargets.push(slotGroup);
        worldGroup.add(slotGroup);

        const status = String(it?.status || '').trim();
        const coHandles = grp.members.map((m, mi) => '@' + String(getHandle(m, mi)).replace(/^@/, ''));
        const handleText = coHandles[0];
        const facilityLabel = slotName;
        coHandles.forEach((chStr) => {
          const normKey = chStr.replace(/^@+/, '').toLowerCase();
          slotFocusMap[normKey] = { x, z, zone, handle: chStr, facility: facilityLabel, coDesigners: coHandles, isCluster };
        });

        let slotLbl;
        if (isCluster) {
          const clRing = new THREE.Mesh(
            new THREE.RingGeometry(2.05, 2.35, 28),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.85, side: THREE.DoubleSide })
          );
          clRing.rotation.x = -Math.PI / 2;
          clRing.position.set(x, 0.18, z);
          worldGroup.add(clRing);
          const previewIds = coHandles.slice(0, 2).join(', ') + (coHandles.length > 2 ? ` 외 ${coHandles.length - 2}명` : '');
          slotLbl = makeSprite(`★ [합동 ${coHandles.length}명] ${facilityLabel} · ${previewIds}`, '#fde047', 'rgba(30,27,75,0.94)', 3.8);
        } else if (status === '전력끊김' || status === '파손') {
          applyDamageEffect(slotGroup, x, z);
          slotLbl = makeSprite(`⚡ [전력끊김] ${handleText} · ${facilityLabel}`, '#fde047', 'rgba(66,32,6,0.94)', 3.6);
        } else if (status === 'MVP') {
          const mvpRing = new THREE.Mesh(
            new THREE.RingGeometry(1.78, 2.08, 24),
            new THREE.MeshStandardMaterial({ color: 0xfacc15, emissive: 0xfacc15, emissiveIntensity: 0.95, side: THREE.DoubleSide })
          );
          mvpRing.rotation.x = -Math.PI / 2;
          mvpRing.position.set(x, 0.19, z);
          worldGroup.add(mvpRing);
          const mvpLight = new THREE.PointLight(0xfacc15, 1.3, 6.5);
          mvpLight.position.set(x, 2.4, z);
          worldGroup.add(mvpLight);
          slotLbl = makeSprite(`★ [MVP] ${handleText} · ${facilityLabel}`, '#facc15', 'rgba(66,32,6,0.92)', 3.5);
        } else if (status === '생존') {
          slotLbl = makeSprite(`[생존] ${handleText} · ${facilityLabel}`, '#4ade80', 'rgba(5,46,22,0.90)', 3.3);
        } else {
          slotLbl = makeSprite(`${handleText} · ${facilityLabel}`, zone.hex, 'rgba(2,6,23,0.88)', 3.2);
        }

        slotLbl.position.set(x, isCluster ? 3.05 : 2.4, z - 0.25);
        worldGroup.add(slotLbl);

        const repCount = isCluster ? Math.min(3, grp.members.length) : 1;
        for (let ri = 0; ri < repCount; ri++) {
          const rm = grp.members[ri];
          const rHandle = getHandle(rm, i + ri);
          const rTag = '@' + String(rHandle).replace(/^@/, '');
          const rRole = String(rm?.role || '').trim();
          const ox = x + (repCount > 1 ? (ri - (repCount - 1) / 2) * 1.15 : 0);
          const oz = z + (isCluster ? 1.55 : 1.15);
          const ch = makeVoxelPerson(rHandle, state.mode, { colorHex: zone.color, tag: rTag, index: i + ri, role: rRole, slotName: facilityLabel });
          if (/원자력|원자로|핵/i.test(String(rRole) + ' ' + String(facilityLabel))) { ch.userData.nuclearInspect = true; gymAnimators.push({ type: 'nuclearInspect', mesh: ch, phase: (i + ri) * 1.1 }); }
          ch.position.set(ox, 0, oz);
          ch.rotation.y = Math.PI;
          ch.userData.interiorTarget = { mesh: ch, handle: rTag, role: rRole, facility: facilityLabel, kind: 'resident' };
          interiorClickTargets.push(ch);
          worldGroup.add(ch);
          const rNorm = String(rHandle).replace(/^@+/, '').toLowerCase();
          if (slotFocusMap[rNorm]) slotFocusMap[rNorm].targetMesh = ch;
          walkers.push({ group: ch, ox, oz, range: isCluster ? 0.65 : 1.1, speed: 0.75 + ((i + ri) % 3) * 0.15, phase: (i + ri) * 1.4, horizontal: true });
        }
      });
      for (let i = clusters.length; i < cap && i < slotPositions.length; i++) { const x = slotPositions[i].x; const z = slotPositions[i].z; const emptyMat = new THREE.MeshBasicMaterial({ color: zone.color, wireframe: true, transparent: true, opacity: 0.35 }); const emptyBox = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.5, 2.8), emptyMat); emptyBox.position.set(x, 0.75, z); worldGroup.add(emptyBox); const emptyText = state.mode === 'military' ? '[빈 무기 거치대 · 댓글 모집중]' : '[빈 시설 슬롯 · 댓글 모집중]'; const emptyLbl = makeSprite(emptyText, zone.hex, 'rgba(15,23,42,0.85)', 3.2); emptyLbl.position.set(x, 2.1, z); worldGroup.add(emptyLbl); }

      // 벙커 각층 벽면 방사능 종합 계측·경보 스테이션 (@eintergen 예외 요청 — 고디테일 3D)
      if (state.mode === 'civil' && !zone.isFieldCamp) {
        const makeTrefoilTexture = () => {
          const c = document.createElement('canvas');
          c.width = 256; c.height = 256;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#facc15';
          ctx.fillRect(0, 0, 256, 256);
          // 외곽 사선 경고 띠
          ctx.fillStyle = '#0f172a';
          for (let i = -256; i < 512; i += 28) {
            ctx.beginPath();
            ctx.moveTo(i, 0); ctx.lineTo(i + 14, 0); ctx.lineTo(i - 8, 22); ctx.lineTo(i - 22, 22); ctx.fill();
            ctx.beginPath();
            ctx.moveTo(i, 234); ctx.lineTo(i + 14, 234); ctx.lineTo(i - 8, 256); ctx.lineTo(i - 22, 256); ctx.fill();
          }
          ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 6;
          ctx.strokeRect(10, 26, 236, 204);
          // 국제 표준 방사능 트레포일(☢) 심볼
          const cx = 128, cy = 114;
          ctx.fillStyle = '#0f172a';
          [0, 120, 240].forEach((deg) => {
            const a0 = (deg - 30) * Math.PI / 180;
            const a1 = (deg + 30) * Math.PI / 180;
            ctx.beginPath();
            ctx.arc(cx, cy, 62, a0, a1);
            ctx.arc(cx, cy, 20, a1, a0, true);
            ctx.closePath();
            ctx.fill();
          });
          ctx.beginPath(); ctx.arc(cx, cy, 13, 0, Math.PI * 2); ctx.fill();
          // 하단 경고 텍스트
          ctx.fillStyle = '#0f172a';
          ctx.font = 'bold 21px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText('CAUTION · 방사능 계측', 128, 214);
          const tex = new THREE.CanvasTexture(c);
          tex.needsUpdate = true;
          return tex;
        };

        const makeAnalogMeterTexture = () => {
          const c = document.createElement('canvas');
          c.width = 160; c.height = 120;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(0, 0, 160, 120);
          ctx.strokeStyle = '#1e293b'; ctx.lineWidth = 5;
          ctx.strokeRect(4, 4, 152, 112);
          // 녹/황/적 아크
          const arcs = [
            ['#22c55e', Math.PI * 1.05, Math.PI * 1.48],
            ['#f59e0b', Math.PI * 1.48, Math.PI * 1.75],
            ['#ef4444', Math.PI * 1.75, Math.PI * 1.95]
          ];
          arcs.forEach(([col, a0, a1]) => {
            ctx.strokeStyle = col; ctx.lineWidth = 12;
            ctx.beginPath(); ctx.arc(80, 96, 56, a0, a1); ctx.stroke();
          });
          // 눈금 & 바늘
          ctx.strokeStyle = '#0f172a'; ctx.lineWidth = 3;
          ctx.beginPath(); ctx.moveTo(80, 96); ctx.lineTo(44, 54); ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.beginPath(); ctx.arc(80, 96, 7, 0, Math.PI * 2); ctx.fill();
          ctx.font = 'bold 14px monospace'; ctx.textAlign = 'center';
          ctx.fillText('μSv/h', 80, 78);
          const tex = new THREE.CanvasTexture(c);
          tex.needsUpdate = true;
          return tex;
        };

        const trefoilTex = makeTrefoilTexture();
        const analogTex = makeAnalogMeterTexture();

        const makeGeigerUnit = (gx, gy, gz, rotY, isHero) => {
          const g = new THREE.Group();
          const caseMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32, metalness: 0.28 });
          const panelDark = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.45, metalness: 0.55 });
          const steelMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.28, metalness: 0.85 });
          const darkSteel = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.75 });
          const redBtnMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xb91c1c, emissiveIntensity: 0.85 });
          const beaconMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, emissive: 0x22c55e, emissiveIntensity: 1.4, transparent: true, opacity: 0.88 });

          // 1. 벽면 고정 강철 마운팅 플레이트 + 4코너 육각 볼트 + 상/하부 배관 전선관
          const backPlate = new THREE.Mesh(new THREE.BoxGeometry(1.48, 1.62, 0.06), darkSteel);
          backPlate.position.set(0, 0, -0.02);
          g.add(backPlate);
          [[-0.64, 0.72], [0.64, 0.72], [-0.64, -0.72], [0.64, -0.72]].forEach(([bx, by]) => {
            const bolt = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.08, 6), steelMat);
            bolt.rotation.x = Math.PI / 2;
            bolt.position.set(bx, by, 0.03);
            g.add(bolt);
          });
          [-0.22, 0.22].forEach((px) => {
            const topPipe = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.35, 10), steelMat);
            topPipe.position.set(px, 1.42, 0.02);
            g.add(topPipe);
            const clamp = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 0.12), caseMat);
            clamp.position.set(px, 1.25, 0.02);
            g.add(clamp);
          });
          const botConduit = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 1.55, 10), darkSteel);
          botConduit.position.set(0, -1.52, 0.02);
          g.add(botConduit);

          // 2. 메인 황색 방호 계측 캐비닛
          const housing = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.38, 0.28), caseMat);
          housing.position.set(0, 0, 0.14);
          housing.castShadow = true;
          g.add(housing);
          // 전면 계기판 리세스
          const frontPanel = new THREE.Mesh(new THREE.BoxGeometry(1.04, 1.24, 0.05), panelDark);
          frontPanel.position.set(0, 0, 0.27);
          g.add(frontPanel);

          // 3. 실시간 업데이트되는 디지털 OLED 방사선량 디스플레이 (CanvasTexture)
          const scrCanvas = document.createElement('canvas');
          scrCanvas.width = 256; scrCanvas.height = 140;
          const scrCtx = scrCanvas.getContext('2d');
          const scrTex = new THREE.CanvasTexture(scrCanvas);
          const drawScreen = (val, cpm, phase) => {
            scrCtx.fillStyle = '#03120c';
            scrCtx.fillRect(0, 0, 256, 140);
            scrCtx.strokeStyle = '#16a34a'; scrCtx.lineWidth = 3;
            scrCtx.strokeRect(3, 3, 250, 134);
            scrCtx.fillStyle = '#86efac'; scrCtx.font = 'bold 14px monospace';
            scrCtx.fillText('RAD-SAFE GM-3000 · ' + zone.id.toUpperCase(), 12, 22);
            scrCtx.fillStyle = '#4ade80'; scrCtx.font = 'bold 34px monospace';
            scrCtx.fillText(val.toFixed(2) + ' μSv/h', 14, 62);
            scrCtx.fillStyle = '#fde047'; scrCtx.font = 'bold 15px monospace';
            scrCtx.fillText('CPM: ' + String(cpm).padStart(2, '0') + '  [STATUS: NORMAL]', 14, 86);
            // 실시간 가이거 파형
            scrCtx.strokeStyle = '#22c55e'; scrCtx.lineWidth = 2;
            scrCtx.beginPath();
            for (let x = 12; x <= 244; x += 6) {
              const s = Math.sin(x * 0.14 + phase * 5.0);
              const spike = (Math.sin(x * 0.43 + phase * 8.0) > 0.86) ? -18 : 0;
              const y = 118 + s * 6 + spike;
              if (x === 12) scrCtx.moveTo(x, y); else scrCtx.lineTo(x, y);
            }
            scrCtx.stroke();
            scrTex.needsUpdate = true;
          };
          drawScreen(0.12, 18, 0);
          const oledMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.92, 0.48),
            new THREE.MeshBasicMaterial({ map: scrTex })
          );
          oledMesh.position.set(0, 0.30, 0.302);
          g.add(oledMesh);

          // 4. 좌하단: 아날로그 바늘 계기판 + 비상 경보 버튼 (투명 커버)
          const analogMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.42, 0.30),
            new THREE.MeshBasicMaterial({ map: analogTex })
          );
          analogMesh.position.set(-0.26, -0.16, 0.302);
          g.add(analogMesh);
          const emgBase = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.06), caseMat);
          emgBase.position.set(-0.28, -0.46, 0.30);
          g.add(emgBase);
          const emgBtn = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.075, 0.06, 12), redBtnMat);
          emgBtn.rotation.x = Math.PI / 2;
          emgBtn.position.set(-0.28, -0.46, 0.34);
          g.add(emgBtn);

          // 5. 우하단: 국제 표준 방사능 트레포일(☢) 경고 명판 + 공기 채집 팬
          const trefoilMesh = new THREE.Mesh(
            new THREE.PlaneGeometry(0.44, 0.44),
            new THREE.MeshBasicMaterial({ map: trefoilTex })
          );
          trefoilMesh.position.set(0.24, -0.22, 0.302);
          g.add(trefoilMesh);
          const fanRim = new THREE.Mesh(new THREE.TorusGeometry(0.09, 0.018, 8, 14), steelMat);
          fanRim.position.set(0.24, -0.51, 0.30);
          g.add(fanRim);
          const fanBlade = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.03, 0.02), steelMat);
          fanBlade.position.set(0.24, -0.51, 0.30);
          g.add(fanBlade);

          // 6. 상단 보호 철망 경광등 (Beacon Dome)
          const beaconBase = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.10, 12), darkSteel);
          beaconBase.position.set(0, 0.74, 0.14);
          g.add(beaconBase);
          const beaconDome = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.22, 12), beaconMat);
          beaconDome.position.set(0, 0.89, 0.14);
          g.add(beaconDome);
          const cageTop = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.015, 6, 12), steelMat);
          cageTop.rotation.x = Math.PI / 2;
          cageTop.position.set(0, 0.99, 0.14);
          g.add(cageTop);

          // 7. 우측 핸드헬드 가이거-뮐러 탐침봉 (GM Wand) + 나선형 케이블 + 거치대
          const cradle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.26, 0.18), darkSteel);
          cradle.position.set(0.67, -0.02, 0.14);
          g.add(cradle);
          const wandGrip = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.28, 10), caseMat);
          wandGrip.position.set(0.68, -0.20, 0.18);
          g.add(wandGrip);
          const wandTube = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.062, 0.44, 12), steelMat);
          wandTube.position.set(0.68, 0.16, 0.18);
          g.add(wandTube);
          const wandCap = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.068, 0.10, 12), panelDark);
          wandCap.position.set(0.68, 0.40, 0.18);
          g.add(wandCap);
          // 나선형 케이블 고리 4단
          for (let ci = 0; ci < 4; ci++) {
            const loop = new THREE.Mesh(new THREE.TorusGeometry(0.065, 0.016, 6, 10), panelDark);
            loop.position.set(0.62, -0.38 - ci * 0.07, 0.16);
            loop.rotation.y = Math.PI / 3;
            g.add(loop);
          }

          // 8. VIP 코어 메인 스테이션 전용 추가 디테일 (좌측 개인 선량계 충전독 3개 + 하단 방호장비함)
          if (isHero) {
            // 좌측 개인용 포켓 선량계(Dosimeter) 3구 충전 스테이션
            const dock = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.56, 0.14), darkSteel);
            dock.position.set(-0.96, 0.06, 0.10);
            g.add(dock);
            [-0.14, 0.0, 0.14].forEach((dx) => {
              const badge = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.24, 0.06), caseMat);
              badge.position.set(-0.96 + dx, 0.12, 0.18);
              g.add(badge);
              const bLed = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.03, 0.03), beaconMat);
              bLed.position.set(-0.96 + dx, 0.20, 0.21);
              g.add(bLed);
            });
            // 대형 보조 방사능 표지판 (좌측 상단 벽면)
            const bigSign = new THREE.Mesh(
              new THREE.PlaneGeometry(0.62, 0.62),
              new THREE.MeshBasicMaterial({ map: trefoilTex })
            );
            bigSign.position.set(-0.96, 0.72, 0.05);
            g.add(bigSign);
            // 하단 비상 요오드·방호 키트 박스
            const kitBox = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.42, 0.24), caseMat);
            kitBox.position.set(0, -1.04, 0.12);
            g.add(kitBox);
            const kitStripe = new THREE.Mesh(new THREE.BoxGeometry(0.88, 0.08, 0.26), panelDark);
            kitStripe.position.set(0, -1.04, 0.12);
            g.add(kitStripe);
          }

          // 상단 네온 계측기 라벨
          const lbl = makeSprite(
            isHero ? '☢ @eintergen · 방사능 종합 계측 스테이션 (0.12 μSv/h)' : '☢ RADIATION MONITOR · 0.12 μSv/h',
            '#fde047', 'rgba(15,23,42,0.94)', isHero ? 2.9 : 1.9
          );
          lbl.position.set(0, 1.32, 0.18);
          g.add(lbl);

          const glow = isHero ? new THREE.PointLight(0x22c55e, 1.35, 6.2) : null;
          if (glow) {
            glow.position.set(0, 0.85, 0.75);
            g.add(glow);
          }

          gymAnimators.push({
            type: 'geigerPulse',
            beaconMat,
            glow,
            fanBlade,
            drawScreen: isHero ? drawScreen : null,
            phase: gx * 0.7 + gz * 0.3,
            lastTick: -1
          });

          g.position.set(gx, gy, gz);
          g.rotation.y = rotY;
          g.userData.interiorTarget = {
            mesh: g,
            handle: '@eintergen',
            role: '방사능 안전관리관',
            facility: '☢ 벽면 방사능 종합 계측 스테이션 (가이거 계수기)',
            kind: 'geiger'
          };
          interiorClickTargets.push(g);
          worldGroup.add(g);
          return g;
        };

        const backZ = -hallD / 2 + 0.24;
        const heroGeiger = makeGeigerUnit(-5.2, 2.85, backZ, 0, zone.id === 'c1');
        makeGeigerUnit(-hallW / 2 + 0.24, 2.85, 0, Math.PI / 2, false);
        makeGeigerUnit(hallW / 2 - 0.24, 2.85, 0, -Math.PI / 2, false);

        // VIP 코어(c1) 벽면 계측기 -> @eintergen '3D 시점' 클릭 시 바로 벽면 계측기로 이동!
        if (zone.id === 'c1') {
          slotFocusMap['eintergen'] = {
            x: -5.2,
            z: backZ,
            zone,
            handle: '@eintergen',
            facility: '☢ 벽면 방사능 종합 계측 스테이션 (가이거 계수기)',
            targetMesh: heroGeiger,
            camPos: new THREE.Vector3(-5.2, 3.05, backZ + 3.85),
            camLook: new THREE.Vector3(-5.2, 2.75, backZ),
            isCluster: false
          };
        }
      }

      if (state.mode === 'civil' && zone.id === 'c1') {
        // 1. VIP 코어 후면 벽 환기구 (고양이가 들어온 통로)
        const ventZ = -hallD / 2 + 0.28;
        const ventX = 5.6;
        const ventY = 4.9;
        const ventFrameMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.4, metalness: 0.7 });
        const ventDarkMat = new THREE.MeshStandardMaterial({ color: 0x090d16, roughness: 0.9 });
        const ventSlatMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.75 });

        const ventHole = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.05, 0.16), ventDarkMat);
        ventHole.position.set(ventX, ventY, ventZ);
        worldGroup.add(ventHole);

        // 환기구 외곽 프레임
        [
          [1.95, 0.12, 0.22, 0, 0.56],
          [1.95, 0.12, 0.22, 0, -0.56],
          [0.12, 1.24, 0.22, -0.92, 0],
          [0.12, 1.24, 0.22, 0.92, 0]
        ].forEach(([w, h, d, ox, oy]) => {
          const fm = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), ventFrameMat);
          fm.position.set(ventX + ox, ventY + oy, ventZ + 0.04);
          worldGroup.add(fm);
        });

        // 살짝 비뚤어져 열린 환기구 그릴 살 (고양이가 빠져나온 흔적)
        const grilleGroup = new THREE.Group();
        grilleGroup.position.set(ventX - 0.85, ventY, ventZ + 0.14);
        grilleGroup.rotation.y = 0.26;
        for (let si = -2; si <= 2; si++) {
          const slat = new THREE.Mesh(new THREE.BoxGeometry(1.70, 0.06, 0.04), ventSlatMat);
          slat.position.set(0.85, si * 0.18, 0);
          slat.rotation.x = 0.22;
          grilleGroup.add(slat);
        }
        worldGroup.add(grilleGroup);

        const ventLbl = makeSprite('환기구 · AIR VENT', '#cbd5e1', 'rgba(15,23,42,0.85)', 2.1);
        ventLbl.position.set(ventX, ventY + 0.95, ventZ + 0.2);
        worldGroup.add(ventLbl);

        // 2. VIP 코어 내부를 자유롭게 돌아다니는 환기구 고양이 (@kimhyunseo185)
        const ventCat = new THREE.Group();
        const catFur = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.7 });
        const catCream = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
        const catStripe = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.75 });
        const catEye = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.2 });
        const catNose = new THREE.MeshStandardMaterial({ color: 0xfb7185, roughness: 0.5 });

        const cBody = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.26, 0.26), catFur);
        cBody.position.set(0, 0.20, 0);
        cBody.castShadow = true;
        ventCat.add(cBody);
        const cBelly = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.08, 0.24), catCream);
        cBelly.position.set(0, 0.09, 0);
        ventCat.add(cBelly);
        [-0.08, 0.08].forEach((sx) => {
          const st = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.04, 0.27), catStripe);
          st.position.set(sx, 0.32, 0);
          ventCat.add(st);
        });
        // 머리 그룹 (두리번거릴 수 있게 분리)
        const cHeadGroup = new THREE.Group();
        cHeadGroup.position.set(0.28, 0.32, 0);
        const cHead = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.26, 0.28), catFur);
        cHead.castShadow = true;
        cHeadGroup.add(cHead);
        [-0.09, 0.09].forEach((ez) => {
          const ear = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, 0.07), catFur);
          ear.position.set(0, 0.17, ez);
          cHeadGroup.add(ear);
          const eye = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.05, 0.04), catEye);
          eye.position.set(0.14, 0.03, ez * 0.7);
          cHeadGroup.add(eye);
        });
        const cNose = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.035, 0.05), catNose);
        cNose.position.set(0.15, -0.03, 0);
        cHeadGroup.add(cNose);
        ventCat.add(cHeadGroup);

        // 네 다리 피벗 (실제로 걷고 뛰는 동작)
        const catPaws = [];
        [[-0.16, -0.08], [-0.16, 0.08], [0.16, -0.08], [0.16, 0.08]].forEach(([px, pz]) => {
          const pivot = new THREE.Group();
          pivot.position.set(px, 0.12, pz);
          const paw = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.12, 0.08), catCream);
          paw.position.set(0, -0.06, 0);
          pivot.add(paw);
          ventCat.add(pivot);
          catPaws.push(pivot);
        });

        // 살랑거리는 꼬리 피벗
        const cTailPivot = new THREE.Group();
        cTailPivot.position.set(-0.22, 0.24, 0);
        const cTail = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.32, 0.07), catStripe);
        cTail.position.set(-0.04, 0.14, 0);
        cTail.rotation.z = 0.28;
        cTailPivot.add(cTail);
        ventCat.add(cTailPivot);

        // 고양이 이름표
        const catTag = makeSprite('@kimhyunseo185 · 환기구 고양이', '#fde047', 'rgba(15,23,42,0.88)', 2.4);
        catTag.position.set(0, 1.05, 0);
        ventCat.add(catTag);

        ventCat.position.set(4.5, 0.02, -0.2);
        ventCat.userData = { headGroup: cHeadGroup, tailPivot: cTailPivot, paws: catPaws, interiorTarget: { mesh: ventCat, handle: '@kimhyunseo185', role: '고양이', facility: '환기구 고양이', kind: 'cat' } };
        interiorClickTargets.push(ventCat);
        worldGroup.add(ventCat);
        slotFocusMap['kimhyunseo185'] = {
          x: ventCat.position.x,
          z: ventCat.position.z,
          zone,
          handle: '@kimhyunseo185',
          facility: '환기구 고양이',
          targetMesh: ventCat,
          getPos: () => ({ x: ventCat.position.x, z: ventCat.position.z }),
          isCluster: false
        };

        // VIP 코어 전역을 자유롭게 탐색·우다다·휴식·점프하는 자율 고양이 AI
        const catWaypoints = [
          [0, 0], [-6.8, -0.2], [6.8, -0.2], [0, -5.2], [0, 5.2],
          [-8.5, -4.8], [8.5, -4.8], [-8.5, 4.8], [8.5, 4.8],
          [-2.6, -2.0], [2.6, -2.0], [-2.6, 2.0], [2.6, 2.0], [5.4, -5.0]
        ];
        gymAnimators.push({
          type: 'ventCatRoam',
          mesh: ventCat,
          waypoints: catWaypoints,
          tx: -2.6, tz: 0.2,
          mode: 'walk',
          timer: 0,
          speed: 2.0,
          hopT: 0,
          lastT: null
        });
      }
      if (zone.id === 'c1' || zone.id === 'm1') {
        (state.roster || []).filter((r) => r && r.isException).forEach((r, ei) => {
          const nk = String(getHandle(r, ei)).replace(/^@+/, '').toLowerCase();
          if (nk && !slotFocusMap[nk]) {
            slotFocusMap[nk] = { x: 0, z: 0, zone, handle: '@' + nk, facility: getSlotLabel(r, state.mode), isCluster: false };
          }
        });
      }
    }

    let slotFocusMap = {};
    let focusBeacon = null;
    let activeFollowTarget = null;
    const _followPos = new THREE.Vector3();
    const _prevFollowPos = new THREE.Vector3();
    const _followLookVec = new THREE.Vector3();
    let _hasPrevFollowPos = false;

    function getOrCreateFollowBadge() {
      let badge = document.getElementById('btnFollowBadge3D');
      if (!badge) {
        badge = document.createElement('button');
        badge.id = 'btnFollowBadge3D';
        badge.type = 'button';
        badge.style.cssText = 'position:absolute; bottom:40px; left:50%; transform:translateX(-50%); z-index:55; display:none; align-items:center; gap:6px; padding:6px 12px; border-radius:9999px; background:rgba(15,23,42,0.92); color:#fde047; border:1px solid #facc15; font-size:12px; font-weight:800; cursor:pointer; box-shadow:0 4px 14px rgba(0,0,0,0.5); white-space:nowrap;';
        badge.addEventListener('click', () => clearFollowTarget());
        container.appendChild(badge);
      }
      return badge;
    }

    function showFollowBadge(handle) {
      const badge = getOrCreateFollowBadge();
      badge.textContent = `🎯 추적 중: ${handle}  [해제 ✕]`;
      badge.style.display = 'inline-flex';
    }

    function clearFollowTarget(removeBeacon = true) {
      activeFollowTarget = null;
      _hasPrevFollowPos = false;
      if (removeBeacon && focusBeacon) {
        if (focusBeacon.parent) focusBeacon.parent.remove(focusBeacon);
        focusBeacon = null;
      }
      const badge = document.getElementById('btnFollowBadge3D');
      if (badge) badge.style.display = 'none';
    }

    function rebuildScene() {
      if (exploreCtrl && exploreCtrl.isActive()) return;
      const state = getState();
      while (worldGroup.children.length) worldGroup.remove(worldGroup.children[0]);
      clickTargets = []; interiorClickTargets = []; speechBubbles = []; jumpReactions = []; shadowEntities = [];
      clearDefenseDrill();
      slotFocusMap = {}; focusBeacon = null;
      socialVisit = null;
      clearFollowTarget();
      walkers = [];
      spinners = [];
      elevators = [];
    damageEffects = []; gymAnimators = [];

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
    const activePointerIds = new Set();
    let multiTouchUsed = false;

    renderer.domElement.addEventListener('pointerdown', (e) => {
      if (exploreCtrl && exploreCtrl.isActive()) return;
      activePointerIds.add(e.pointerId);
      if (activePointerIds.size > 1) multiTouchUsed = true;
      downPos = { x: e.clientX, y: e.clientY };
      if (camAnim && !camAnim.onDone) camAnim = null;
      if (cinemaTour) stopCinematicTour();
      if (touchPanMode && activeFollowTarget) clearFollowTarget(false);
    });

    renderer.domElement.addEventListener('pointercancel', (e) => {
      activePointerIds.delete(e.pointerId);
      if (activePointerIds.size === 0) multiTouchUsed = false;
    });

    function findInteriorTarget(obj) {
      let cur = obj;
      while (cur && cur !== worldGroup && cur !== scene) {
        if (cur.userData && cur.userData.interiorTarget) return cur.userData.interiorTarget;
        cur = cur.parent;
      }
      return null;
    }

    function findDrillTarget(obj) {
      let cur = obj;
      while (cur && cur !== drillGroup && cur !== scene) {
        if (cur.userData && cur.userData.drillProjectile) return cur.userData.drillProjectile;
        cur = cur.parent;
      }
      return null;
    }

    renderer.domElement.addEventListener('pointermove', (e) => {
      if (exploreCtrl && exploreCtrl.isActive()) return;
      if (e.pointerType !== 'mouse' || e.buttons > 0) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      let hoverHit = false;
      if (drillTargets.length) {
        hoverHit = raycaster.intersectObjects(drillTargets, true).length > 0;
      }
      if (!hoverHit) {
        if (currentZone) {
          hoverHit = raycaster.intersectObjects(interiorClickTargets, true).length > 0;
        } else {
          hoverHit = raycaster.intersectObjects(clickTargets, false).length > 0;
        }
      }
      renderer.domElement.style.cursor = hoverHit ? 'pointer' : '';
    });

    renderer.domElement.addEventListener('pointerup', (e) => {
      if (exploreCtrl && exploreCtrl.isActive()) return;
      activePointerIds.delete(e.pointerId);
      const wasMulti = multiTouchUsed;
      if (activePointerIds.size === 0) multiTouchUsed = false;
      if (wasMulti) return;
      if (Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y) > 8) return;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);

      if (drillTargets.length) {
        const dHits = raycaster.intersectObjects(drillTargets, true);
        if (dHits.length) {
          const proj = findDrillTarget(dHits[0].object);
          if (proj && !proj.intercepted) {
            interceptDrillProjectile(proj, true);
            return;
          }
        }
      }

      if (currentZone) {
        const iHits = raycaster.intersectObjects(interiorClickTargets, true);
        if (!iHits.length) return;
        const info = findInteriorTarget(iHits[0].object);
        if (!info || !info.mesh) return;
        if (info.kind === 'ancientDrone') {
          playSfx('sonar');
          const logMsg = info.log || '🛰️ [고대드론 순찰 로그] B3F 심해 대공동 공명 신호 감지 · 해독률 64%';
          const pop = document.getElementById('canvasUnitPopup');
          if (pop) { pop.style.display = 'block'; pop.textContent = logMsg; }
          if (typeof window.showToast === 'function') window.showToast(logMsg);
          showResidentSpeechBubble(info.mesh, '🛰️ 심해 대공동 공명 신호 감지 · 64%', 2.2);
          info.mesh.getWorldPosition(_followPos);
          spawnFocusBeacon(_followPos.x, _followPos.z, 0x22d3ee);
          return;
        }
        playSfx('blip');
        const msg = getResidentDialogue(info);
        showResidentSpeechBubble(info.mesh, msg, info.kind === 'cat' ? 1.65 : (info.kind === 'facility' ? 3.55 : 3.25));
        if (info.kind !== 'facility') triggerJumpReaction(info.mesh);
        info.mesh.getWorldPosition(_followPos);
        spawnFocusBeacon(_followPos.x, _followPos.z, 0x38bdf8);
        if (info.kind !== 'facility') {
          activeFollowTarget = { mesh: info.mesh, handle: info.handle || info.facility || '주민', zoneId: currentZone.id };
          _prevFollowPos.copy(_followPos);
          _hasPrevFollowPos = true;
          showFollowBadge(activeFollowTarget.handle);
        } else {
          clearFollowTarget(false);
        }
        camAnim = {
          targetPos: new THREE.Vector3(_followPos.x + 2.6, 5.4, _followPos.z + 6.8),
          targetLook: new THREE.Vector3(_followPos.x, 1.35, _followPos.z),
          onDone: null
        };
        return;
      }

      if (!currentZone && interiorClickTargets.length) {
        const extDroneHits = raycaster.intersectObjects(interiorClickTargets, true);
        if (extDroneHits.length) {
          const info = findInteriorTarget(extDroneHits[0].object);
          if (info && info.kind === 'ancientDrone' && info.mesh) {
            playSfx('sonar');
            const logMsg = info.log || '🛰️ [고대드론 순찰 로그] B3F 심해 대공동 공명 신호 감지 · 해독률 64%';
            const pop = document.getElementById('canvasUnitPopup');
            if (pop) { pop.style.display = 'block'; pop.textContent = logMsg; }
            if (typeof window.showToast === 'function') window.showToast(logMsg);
            showResidentSpeechBubble(info.mesh, '🛰️ 심해 대공동 공명 신호 감지 · 64%', 1.8);
            return;
          }
        }
      }

      const hits = raycaster.intersectObjects(clickTargets, false);
      if (!hits.length) return;

      const { zone, unlocked } = hits[0].object.userData;
      if (!unlocked) {
        playSfx('lock');
        if (typeof window.showToast === 'function') {
          const _m = getState().members || 0; window.showToast('🔒 팔로워 ' + zone.req.toLocaleString() + '명 달성 시 해금됩니다 (현재 ' + _m.toLocaleString() + ' / ' + zone.req.toLocaleString() + '명) · ⚠️ 내부 미확인 그림자 신호 감지');
        }
        return;
      }

      playSfx('enter');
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
    if (btnReset) btnReset.addEventListener('click', () => { clearFollowTarget(); resetCam(); });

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
    clearFollowTarget();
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

  const btnAutoRotate = document.getElementById('btnAutoRotate3D');
  if (btnAutoRotate && !btnAutoRotate.dataset.rotateBound) {
    btnAutoRotate.dataset.rotateBound = '1';
    controls.autoRotateSpeed = 1.6;
    btnAutoRotate.addEventListener('click', () => {
      controls.autoRotate = !controls.autoRotate;
      btnAutoRotate.setAttribute('aria-pressed', controls.autoRotate ? 'true' : 'false');
      btnAutoRotate.classList.toggle('active', controls.autoRotate);
      playSfx('blip');
    });
  }

  getOrCreateExitBtn();

    function spawnFocusBeacon(x, z, hexColor) {
      if (focusBeacon && focusBeacon.parent) focusBeacon.parent.remove(focusBeacon);
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.9, 2.35, 32),
        new THREE.MeshBasicMaterial({ color: hexColor || 0xfacc15, side: THREE.DoubleSide, transparent: true, opacity: 0.92 })
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.24;
      g.add(ring);
      const beam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 5.5, 16, 1, true),
        new THREE.MeshBasicMaterial({ color: hexColor || 0xfacc15, transparent: true, opacity: 0.22, side: THREE.DoubleSide })
      );
      beam.position.y = 2.8;
      g.add(beam);
      g.position.set(x, 0, z);
      worldGroup.add(g);
      focusBeacon = g;
    }

    function focusWorld3DByHandle(rawHandle) {
      const norm = String(rawHandle || '').trim().replace(/^@+/, '').toLowerCase();
      if (!norm) return false;
      const st = getState();
      const zones = ZONES_BY_MODE[st.mode] || [];
      if (!zones.length) return false;
      const approved = (st.roster || []).filter(isApproved);
      const excEntry = approved.find((it, idx) => it && it.isException && String(getHandle(it, idx)).replace(/^@+/, '').toLowerCase() === norm);
      const { baseItems, tempItems } = splitRosterByTempCamp(approved, st.mode, st.members || 0);
      const inTemp = !excEntry && tempItems.some((it, idx) => String(getHandle(it, idx)).replace(/^@+/, '').toLowerCase() === norm);
      const baseIdx = excEntry ? -1 : baseItems.findIndex((it, idx) => String(getHandle(it, idx)).replace(/^@+/, '').toLowerCase() === norm);
      const fieldZone = zones.find((z) => z.isFieldCamp);
      let targetZone = zones[0];
      if (excEntry) {
        targetZone = zones[0];
      } else if (inTemp && fieldZone) {
        targetZone = fieldZone;
      } else if (baseIdx >= 0) {
        for (const z of zones) {
          if (z.isFieldCamp) continue;
          const zStart = z.startIdx || 0;
          const zCap = z.cap || ((z.cols || 4) * (z.rows || 2));
          if (baseIdx >= zStart && baseIdx < zStart + zCap) {
            targetZone = z;
            break;
          }
        }
      }
      const focusSlotInZone = () => {
        const hit = slotFocusMap[norm];
        if (hit) {
          let fx = hit.x, fz = hit.z;
          if (hit.targetMesh && hit.targetMesh.parent) {
            hit.targetMesh.getWorldPosition(_followPos);
            fx = _followPos.x;
            fz = _followPos.z;
          } else if (typeof hit.getPos === 'function') {
            const pos = hit.getPos();
            fx = pos.x; fz = pos.z;
          }
          spawnFocusBeacon(fx, fz, 0xfacc15);
          spawnArrivalCelebration(fx, fz);
          camAnim = {
            targetPos: hit.camPos ? hit.camPos.clone() : new THREE.Vector3(fx + 2.8, 5.8, fz + 7.2),
            targetLook: hit.camLook ? hit.camLook.clone() : new THREE.Vector3(fx, 1.35, fz),
            onDone: null
          };
          if (hit.targetMesh) {
            activeFollowTarget = { mesh: hit.targetMesh, handle: hit.handle || ('@' + norm), zoneId: targetZone.id };
            _prevFollowPos.set(fx, 0, fz);
            _hasPrevFollowPos = true;
            showFollowBadge(activeFollowTarget.handle);
          } else {
            clearFollowTarget(false);
          }
          if (hit.isCluster && typeof window.showGridToast === 'function') {
            window.showGridToast(`★ [합동 ${hit.coDesigners.length}명] ${hit.facility}: ${hit.coDesigners.join(', ')}`);
          }
          return true;
        }
        clearFollowTarget();
        resetCam();
        return !!excEntry;
      };
      if (currentZone && currentZone.id === targetZone.id) {
        return focusSlotInZone();
      }
      currentZone = targetZone;
      showExitInteriorBtn(st.mode);
      rebuildScene();
      return focusSlotInZone();
    }

    function setWorld3DAtmosphere(mode) {
      const m = mode === 'day' || mode === 'alert' ? mode : 'night';
      atmosphereMode = m;
      if (m === 'day') {
        scene.background.setHex(0x38bdf8);
        scene.fog.color.setHex(0x7dd3fc);
        scene.fog.density = 0.0055;
        ambientLight.color.setHex(0xffffff);
        ambientLight.intensity = 1.35;
        sun.color.setHex(0xfff7ed);
        sun.intensity = 2.0;
        rim.color.setHex(0xfde047);
        rim.intensity = 0.9;
      } else if (m === 'alert') {
        scene.background.setHex(0x1a0505);
        scene.fog.color.setHex(0x2a0606);
        scene.fog.density = 0.011;
        ambientLight.color.setHex(0xfca5a5);
        ambientLight.intensity = 0.65;
        sun.color.setHex(0xef4444);
        sun.intensity = 1.1;
        rim.color.setHex(0xff1111);
        rim.intensity = 3.2;
        playSfx('alert');
      } else {
        scene.background.setHex(0x070b14);
        scene.fog.color.setHex(0x070b14);
        scene.fog.density = 0.0085;
        ambientLight.color.setHex(0xdbeafe);
        ambientLight.intensity = 0.85;
        sun.color.setHex(0xfffbeb);
        sun.intensity = 1.35;
        rim.color.setHex(0x38bdf8);
        rim.intensity = 1.2;
      }
      return m;
    }

    function clearDefenseDrill() {
      defenseDrill = null;
      drillTargets = [];
      drillBeams = [];
      drillParticles = [];
      while (drillGroup.children.length) drillGroup.remove(drillGroup.children[0]);
    }

    function makeDrillProjectileMesh(mode) {
      const g = new THREE.Group();
      if (mode === 'military') {
        const bodyMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.7 });
        const eyeMat = new THREE.MeshStandardMaterial({ color: 0xef4444, emissive: 0xff2222, emissiveIntensity: 2.2 });
        const rotorMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.3, metalness: 0.8 });
        const core = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.45, 1.1), bodyMat);
        g.add(core);
        const eye = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.22, 0.2), eyeMat);
        eye.position.set(0, 0, 0.56);
        g.add(eye);
        [[-0.75, -0.75], [0.75, -0.75], [-0.75, 0.75], [0.75, 0.75]].forEach(([rx, rz]) => {
          const arm = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.18), bodyMat);
          arm.position.set(rx, 0.15, rz);
          g.add(arm);
          const prop = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.05, 0.12), rotorMat);
          prop.position.set(rx, 0.24, rz);
          g.add(prop);
        });
      } else {
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x451a03, emissive: 0xea580c, emissiveIntensity: 1.4, roughness: 0.85 });
        const glowMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf97316, emissiveIntensity: 2.0 });
        const core = new THREE.Mesh(new THREE.BoxGeometry(1.15, 1.15, 1.15), rockMat);
        g.add(core);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.4, 0.65), glowMat);
        tail.position.set(0, 0.95, 0);
        g.add(tail);
      }
      return g;
    }

    function interceptDrillProjectile(proj, manual = false) {
      if (!proj || proj.intercepted) return;
      proj.intercepted = true;
      const hitPos = proj.mesh.position.clone();
      if (proj.mesh.parent) proj.mesh.parent.remove(proj.mesh);
      drillTargets = drillTargets.filter((m) => m !== proj.mesh);

      const origin = new THREE.Vector3((Math.random() - 0.5) * 6, 1.6, (Math.random() - 0.5) * 6);
      const dist = origin.distanceTo(hitPos);
      const beamColor = manual ? 0xfacc15 : 0x38bdf8;
      const beamGeo = new THREE.CylinderGeometry(0.12, 0.12, dist, 6);
      const beamMat = new THREE.MeshBasicMaterial({ color: beamColor, transparent: true, opacity: 0.95 });
      const beam = new THREE.Mesh(beamGeo, beamMat);
      beam.position.copy(origin).add(hitPos).multiplyScalar(0.5);
      beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), hitPos.clone().sub(origin).normalize());
      drillGroup.add(beam);
      drillBeams.push({ mesh: beam, bornAt: clock.getElapsedTime(), duration: 0.32 });

      const colors = manual ? [0xfacc15, 0x38bdf8, 0xffffff] : [0xf97316, 0xef4444, 0xfde047];
      for (let i = 0; i < 12; i++) {
        const pMat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1.0 });
        const p = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), pMat);
        p.position.copy(hitPos);
        drillGroup.add(p);
        drillParticles.push({
          mesh: p,
          vel: new THREE.Vector3((Math.random() - 0.5) * 11, (Math.random() - 0.2) * 9, (Math.random() - 0.5) * 11),
          bornAt: clock.getElapsedTime(),
          duration: 0.65
        });
      }

      if (manual) {
        const tag = makeSprite('⚡ 요격 성공!', '#fde047', 'rgba(15,23,42,0.92)', 3.2);
        tag.position.copy(hitPos);
        drillGroup.add(tag);
        drillBeams.push({ mesh: tag, bornAt: clock.getElapsedTime(), duration: 0.85, floatUp: true });
      }

      playSfx('laser');
      playSfx('explosion');
    }

    function triggerWorld3DDefenseDrill() {
      clearDefenseDrill();
      const st = getState();
      const now = clock.getElapsedTime();
      const total = 7;
      const queue = [];
      for (let i = 0; i < total; i++) {
        const ang = (i / total) * Math.PI * 2 + Math.random() * 0.6;
        const rad = 10 + Math.random() * 14;
        queue.push({
          spawnAt: now + i * 0.85,
          spawned: false,
          intercepted: false,
          startX: Math.cos(ang) * rad,
          startY: 26 + Math.random() * 7,
          startZ: Math.sin(ang) * rad,
          targetX: (Math.random() - 0.5) * 8,
          targetZ: (Math.random() - 0.5) * 8,
          speed: 4.8 + Math.random() * 1.8,
          mesh: null
        });
      }
      defenseDrill = { startedAt: now, endAt: now + 10.0, mode: st.mode, items: queue };
      playSfx('alert');
      if (typeof window.showToast === 'function') {
        window.showToast(st.mode === 'military'
          ? '🚨 방공 모의 훈련 개시! (10초) 적 드론을 클릭해 직접 요격하세요!'
          : '☄️ 운석 방호 훈련 개시! (10초) 낙하 운석을 클릭해 직접 요격하세요!');
      }
      return true;
    }

    function jumpWorld3DZone(zoneId) {
      if (zoneId === 'surface' || zoneId === 'sonar_b3f') {
        if (exploreCtrl) {
          exploreCtrl.jumpToZone(zoneId);
          return true;
        }
      }
      if (exploreCtrl && exploreCtrl.isActive()) {
        if (!zoneId || zoneId === 'overview') {
          exploreCtrl.exitWalkMode();
          playSfx('enter');
          return true;
        }
        const stWalk = getState();
        const zWalk = (ZONES_BY_MODE[stWalk.mode] || []).find((z) => z.id === zoneId);
        if (zWalk && (stWalk.members || 0) >= (zWalk.req || 0)) {
          exploreCtrl.jumpToZone(zoneId);
          return true;
        }
      }
      if (!zoneId || zoneId === 'overview') {
        exitInterior();
        playSfx('enter');
        return true;
      }
      const st = getState();
      const zones = ZONES_BY_MODE[st.mode] || [];
      const target = zones.find((z) => z.id === zoneId);
      if (!target) return false;
      const unlocked = (st.members || 0) >= (target.req || 0);
      if (!unlocked) {
        playSfx('lock');
        if (typeof window.showToast === 'function') {
          window.showToast('🔒 팔로워 ' + target.req.toLocaleString() + '명 달성 시 해금됩니다 (현재 ' + (st.members || 0).toLocaleString() + ' / ' + target.req.toLocaleString() + '명)');
        }
        return false;
      }
      clearFollowTarget();
      currentZone = target;
      showExitInteriorBtn(st.mode);
      rebuildScene();
      resetCam();
      playSfx('enter');
      return true;
    }

    let arrivalBeams = [];
    function spawnArrivalCelebration(x, z) {
      const nowT = clock ? clock.getElapsedTime() : 0;
      const beamMat = new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.34, side: THREE.DoubleSide, depthWrite: false });
      const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 1.45, 9.5, 14, 1, true), beamMat);
      beam.position.set(x, 4.75, z);
      worldGroup.add(beam);
      arrivalBeams.push({ mesh: beam, bornAt: nowT, duration: 2.2 });
      const colors = [0xfacc15, 0x38bdf8, 0x34d399, 0xf472b6, 0xffffff];
      for (let i = 0; i < 18; i++) {
        const cMat = new THREE.MeshBasicMaterial({ color: colors[i % colors.length], transparent: true, opacity: 1 });
        const pt = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.16, 0.16), cMat);
        pt.position.set(x, 1.35, z);
        worldGroup.add(pt);
        const ang = (i / 18) * Math.PI * 2 + Math.random() * 0.3;
        const spd = 2.2 + Math.random() * 2.8;
        drillParticles.push({
          mesh: pt,
          vel: new THREE.Vector3(Math.cos(ang) * spd, 4.2 + Math.random() * 3.4, Math.sin(ang) * spd),
          bornAt: nowT,
          duration: 1.35 + Math.random() * 0.45
        });
      }
      playSfx('enter');
    }

    let cinemaTour = null;
    function getOrCreateCinemaOverlay() {
      let top = document.getElementById('w3dCinemaTop');
      let bot = document.getElementById('w3dCinemaBot');
      if (!top) {
        top = document.createElement('div');
        top.id = 'w3dCinemaTop';
        top.style.cssText = 'position:absolute;top:0;left:0;right:0;height:0;background:rgba(2,6,23,0.92);z-index:25;transition:height 0.35s ease;pointer-events:none;display:flex;align-items:center;padding:0 12px;overflow:hidden;';
        top.innerHTML = '<span style="font-size:10px;font-weight:900;color:#ef4444;letter-spacing:0.08em;">● REC</span><span style="margin-left:8px;font-size:10px;font-weight:800;color:#94a3b8;">32-BIT CINEMATIC DRONE TOUR</span>';
        container.appendChild(top);
      }
      if (!bot) {
        bot = document.createElement('div');
        bot.id = 'w3dCinemaBot';
        bot.style.cssText = 'position:absolute;bottom:0;left:0;right:0;height:0;background:rgba(2,6,23,0.92);z-index:25;transition:height 0.35s ease;pointer-events:none;display:flex;align-items:center;justify-content:center;overflow:hidden;font-size:11px;font-weight:900;color:#f8fafc;letter-spacing:0.04em;';
        container.appendChild(bot);
      }
      return { top, bot };
    }

    function stopCinematicTour() {
      cinemaTour = null;
      const top = document.getElementById('w3dCinemaTop');
      const bot = document.getElementById('w3dCinemaBot');
      if (top) top.style.height = '0';
      if (bot) bot.style.height = '0';
      const btn = document.getElementById('btnCinemaTour3D');
      if (btn) btn.style.borderColor = '#475569';
    }

    function toggleWorld3DCinematicTour() {
      if (cinemaTour) {
        stopCinematicTour();
        return false;
      }
      clearFollowTarget();
      const st = getState();
      const isCivil = st.mode === 'civil';
      const stops = currentZone
        ? [
            { pos: new THREE.Vector3(0, 12, 20), look: new THREE.Vector3(0, 1, 0), label: `🎬 ${currentZone.name} 전경 스캔` },
            { pos: new THREE.Vector3(-10, 6.5, 11), look: new THREE.Vector3(-3, 1.2, -1), label: '🎬 좌측 시설 구역 근접 비행' },
            { pos: new THREE.Vector3(10, 6.5, 11), look: new THREE.Vector3(3, 1.2, -1), label: '🎬 우측 시설 구역 근접 비행' },
            { pos: new THREE.Vector3(0, 14, 22), look: new THREE.Vector3(0, 1, 0), label: '🎬 투어 완료 · 자유 탐색 가능' }
          ]
        : (isCivil
            ? [
                { pos: new THREE.Vector3(18, 18, 22), look: new THREE.Vector3(0, 9.5, 0), label: '🎬 지상 임시 작업장 상공' },
                { pos: new THREE.Vector3(-14, 11, 18), look: new THREE.Vector3(0, 5.2, 0), label: '🎬 VIP 코어 지하 벙커 진입' },
                { pos: new THREE.Vector3(15, 2, 20), look: new THREE.Vector3(0, -2.5, 0), label: '🎬 미해금 심층 구역 홀로그램 스캔' },
                { pos: new THREE.Vector3(0, 12, 34), look: new THREE.Vector3(0, 2, 0), label: '🎬 PROJECT BUNKER-100 전체 도면' }
              ]
            : [
                { pos: new THREE.Vector3(22, 16, 22), look: new THREE.Vector3(0, 2, 0), label: '🎬 PROJECT FORTRESS-32 전진기지' },
                { pos: new THREE.Vector3(-18, 10, 16), look: new THREE.Vector3(-4, 2, -2), label: '🎬 창립 벙커 & 방공 구역' },
                { pos: new THREE.Vector3(16, 12, -16), look: new THREE.Vector3(4, 2, 4), label: '🎬 미해금 전략 사일로 홀로그램' },
                { pos: new THREE.Vector3(0, 22, 34), look: new THREE.Vector3(0, 1, 0), label: '🎬 요새 전체 전술 뷰' }
              ]);
      const { top, bot } = getOrCreateCinemaOverlay();
      top.style.height = '26px';
      bot.style.height = '30px';
      bot.textContent = stops[0].label;
      const btn = document.getElementById('btnCinemaTour3D');
      if (btn) btn.style.borderColor = '#f43f5e';
      cinemaTour = { stops, idx: 0, segStart: clock.getElapsedTime(), segDur: 3.4 };
      playSfx('enter');
      return true;
    }

    renderer.domElement.addEventListener('pointerdown', () => {
      if (cinemaTour) stopCinematicTour();
    });

    let socialVisit = null;
    let nextSocialVisitAt = 5.0;
    let nextCatReactAt = 4.0;

    function getSocialChatPair(vInfo, hInfo) {
      const vf = String((vInfo && (vInfo.facility + ' ' + vInfo.role)) || '');
      if (/전차|탱크|제1사단|기갑|tank/i.test(vf)) return ['🛡️ 전차 제1사단 기지 점검 완료! 화력 지원 언제든 가능합니다!', '와 K2 전차가 지하 벙커에 있다니 든든하네요 🫡'];
      if (/혼술바|혼술|바텐더|solobar/i.test(vf)) return ['🥃 혼술바 1인석 비어있어요! 하이볼 한 잔 하실래요?', '오 프라이빗 칸막이 최고네요! 퇴근하고 바로 갈게요 🍸'];
      if (/레슬링|wrestling/i.test(vf)) return ['🤼 레슬링장 스파링 한 판 붙으실래요?', '우와 챔피언 벨트 멋지네요! 구경 갈게요 💪'];
      if (/클럽|나이트|club/i.test(vf)) return ['🪩 오늘 밤 클럽 미러볼 풀가동! 놀러 오세요!', '오 비트 미쳤다! 바로 달려갈게요 🎧'];
      if (/아쿠아리움|수족관|aquarium/i.test(vf)) return ['🐠 아쿠아리움 상어 피딩 타임이에요! 구경 오세요!', '와 지하 벙커에 아쿠아리움이라니 물멍하러 갈게요 🦈'];
      if (/파충류|도마뱀|게코|reptile/i.test(vf)) return ['🦎 새로 온 크레스티드 게코 구경하러 오세요!', '우와 테라리움 조명 진짜 따뜻하고 예쁘네요 🌿'];
      if (/남측\s?사령|사령부|사령관|command|general/i.test(vf)) return ['🎖️ 남측 사령부 순찰 중! 전 구역 방어 태세 이상 무!', '충성! 사령관님 덕분에 남측 방어선 든든합니다 🫡'];
      if (/야구|타격|배팅|baseball|kia/i.test(vf)) return ['⚾ 야구 훈련장 배팅 연습하러 오세요! 홈런 치고 가세요!', '오 150km 강속구 한 번 도전해볼게요 🔥'];
      if (/코스어|코스프레|cosplay/i.test(vf)) return ['📸 코스어존 링라이트 켰어요! 인생샷 찍으러 오세요 ✨', '우와 코스프레 의상 퀄리티 대박이네요!'];
      if (/화장실|변기|욕실|bathroom|toilet/i.test(vf)) return ['🚽 우리집 화장실 비데·욕조 완비! 제일 깨끗해요!', 'ㅋㅋㅋ 벙커에서 제일 중요한 시설이죠 👍'];
      if (/카페|커피|바리스타|cafe|coffee/i.test(vf) && !/만화/i.test(vf)) return ['☕ 갓 내린 아메리카노 한 잔 드릴까요?', '향 너무 좋아요! 크루아상도 하나 주세요 🥐'];
      if (/청와대|청화대|대통령|blue\s?house|president/i.test(vf)) return ['🏛️ 벙커 민생 시찰 나왔습니다! 불편한 점 없으신가요?', '대통령님 반갑습니다! 벙커 아주 안전하고 쾌적합니다 🫡'];
      if (/당구|포켓볼|3쿠션|큐대|billiard/i.test(vf)) return ['🎱 당구 한 게임 치러 오실래요? 짜장면 내기!', '오 콜이죠! 3쿠션 한 판 붙어봅시다 🔥'];
      if (/국악|가야금|장구|gugak/i.test(vf)) return ['🥁 국악 연습실 합주 시작했어요! 구경 오세요!', '우와 가야금 소리 진짜 신명나네요 🎶'];
      if (/만화카페|만화방|만화|manga|comic/i.test(vf)) return ['📖 신간 만화책 들어왔어요! 다락방 굴방 놀러 오세요!', '오 짜파게티에 만화 정주행하러 갈게요 🍜'];
      if (/제진|TMD|구조진동|내진|댐퍼|damper/i.test(vf)) return ['⚙️ 660톤 TMD 제진 장치 점검 완료! 진동 0%!', '와 타이베이 101급 내진 설계라니 든든합니다 🏗️'];
      if (/롤러|스케이트|roller/i.test(vf)) return ['🛼 롤러장 놀러 오세요! 미러볼 켰어요 🪩', '오 신난다! 이따 스케이트 타러 갈게요!'];
      if (/칼국수|국수|면발|kalguksu|noodle/i.test(vf)) return ['🍜 방금 끓인 바지락 칼국수 한 그릇 하세요!', '우와 국물 냄새 최고예요! 김치도 주세요 🥢'];
      if (/반물질|antimatter|입자|가속기/i.test(vf)) return ['⚛️ 반물질 격리 챔버 안정화 완료! 구경 오세요!', '와 보라색 코어 진짜 멋지네요… 폭발 안 하죠?! 😅'];
      if (/도서관|사서|책|library/i.test(vf)) return ['📚 새로 들어온 생존 매뉴얼 빌려 가세요!', '감사합니다! 조용히 읽으러 갈게요 📖'];
      if (/대장간|대장장이|blacksmith/i.test(vf)) return ['⚒️ 방금 벼려낸 특제 공구 가져왔어요!', '우와 대장간 퀄리티 진짜 단단하네요 🔥'];
      if (/미사일|탄약|missile/i.test(vf)) return ['🚀 미사일 저장고 점검 완료! 이상 무!', '든든하네요! 벙커 방어 부탁드립니다 🫡'];
      if (/배관|용접|파이프|개미인력|특수용접|welding|pipe/i.test(vf)) return ['🐜 개미인력사무소 출동! 특수용접·기밀시공 완벽! 🔧', '누수 0.0% 보증합니다! 자격증 다수 보유 소장입니다 ⚡'];
      if (/냉각탑|쿨링|냉각|cooling/i.test(vf)) return ['대형 냉각탑 100% 가동 중! ❄️', '이제 원자로 과열 걱정 끝입니다! 💨'];
      if (/천문대|천문대장|별자리/i.test(vf)) return ['오늘 밤 별자리 관측하러 오실래요? 🔭', '우와 토성 고리 꼭 보고 싶어요! ✨'];
      if (/편의점|마트|점장/i.test(vf)) return ['삼각김밥 하나 드실래요? 🍙', '오 감사합니다! 최고예요 👍'];
      if (/농장|농부|텃밭/i.test(vf)) return ['방금 수확한 상추 좀 드려요 🥬', '우와 지하 농장 퀄리티 대박!'];
      if (/건담|격납고/i.test(vf)) return ['건담 정비 잠깐 쉬러 왔어요 🤖', '완성되면 구경 갈게요!'];
      if (/스파이더|이나경/i.test(vf)) return ['거미줄 순찰 돌다 들렀어요 🕸️', '덕분에 벙커가 안전하네요!'];
      if (/양봉|꿀벌/i.test(vf)) return ['신선한 꿀 한 스푼 하실래요? 🍯', '달달하니 힘 나네요!'];
      if (/PC방|게이밍/i.test(vf)) return ['잠깐 한 판 하러 오실래요? 🎮', '일 끝나고 바로 갈게요 ㅋㅋ'];
      if (/원자력|원자로/i.test(vf)) return ['전력 공급 이상 없으시죠? ⚡', '네! 아주 빵빵합니다!'];
      if (/제철|용광로|철강/i.test(vf)) return ['용광로 1500도 풀가동 중 🔥', '벙커 보강용 H-빔 뽑아놨습니다!'];
      if (/수영장/i.test(vf)) return ['수영장 물 온도 딱 좋아요 🏊', '이따 수영하러 갈게요!'];
      const pairs = [
        ['옆집 마실 왔어요~ 잘 지내시죠? 👋', '어서 오세요! 놀다 가세요 😊'],
        ['오늘 벙커 분위기 좋네요! ✨', '맞아요, 다들 열심히네요!'],
        ['다음 구역 언제 열릴까요? 👀', '곧 팔로워 달성하면 열릴 듯!'],
        ['잠깐 쉬었다 가세요~ ☕', '고마워요! 잠깐 수다 떨죠!']
      ];
      return pairs[Math.floor(Math.random() * pairs.length)];
    }

    function updateSocialSystem(t, dt) {
      if (!currentZone) { socialVisit = null; return; }
      const residents = walkers.filter((w) => w && w.group && w.group.userData && w.group.userData.interiorTarget && w.group.userData.interiorTarget.kind === 'resident');

      // 1. 환기구 고양이 조우 리액션
      if (t >= nextCatReactAt && residents.length) {
        const catObj = interiorClickTargets.find((o) => o && o.userData && o.userData.interiorTarget && o.userData.interiorTarget.kind === 'cat');
        if (catObj && catObj.parent) {
          const near = residents.find((r) => !r.group.userData.socialBusy && r.group.position.distanceTo(catObj.position) < 2.5);
          if (near) {
            const catLines = ['어? 환기구 고양이 또 탈출했네! 🐱', '야옹아 여기 간식 있어~ 🐟', '고양이 너무 귀엽다 ㅋㅋ', '환기구 순찰 중이구나! 🐾'];
            showResidentSpeechBubble(near.group, catLines[Math.floor(Math.random() * catLines.length)], 3.25);
            showResidentSpeechBubble(catObj, '야옹~ 🐱', 1.65);
            nextCatReactAt = t + 9.5 + Math.random() * 5.0;
          }
        }
      }

      // 2. 1명씩 이웃 마실 & 3초 대화 (80% 자기 자리 + 20% 마실)
      if (!socialVisit && t >= nextSocialVisitAt && residents.length >= 2) {
        const vi = Math.floor(Math.random() * residents.length);
        const visitor = residents[vi];
        const others = residents.filter((_, idx) => idx !== vi);
        others.sort((a, b) => a.group.position.distanceTo(visitor.group.position) - b.group.position.distanceTo(visitor.group.position));
        const host = others[Math.floor(Math.random() * Math.min(3, others.length))];
        if (visitor && host) {
          visitor.group.userData.socialBusy = true;
          const [line1, line2] = getSocialChatPair(visitor.group.userData.interiorTarget, host.group.userData.interiorTarget);
          socialVisit = { visitor, host, phase: 'toHost', phaseAt: t, line1, line2, replied: false };
        }
      }
      if (!socialVisit) return;
      const sv = socialVisit;
      const vg = sv.visitor.group;
      const hg = sv.host.group;
      if (!vg || !vg.parent || !hg || !hg.parent) {
        if (vg && vg.userData) vg.userData.socialBusy = false;
        socialVisit = null;
        return;
      }
      const resetLimbs = (grp, lerpAmt) => {
        const ud = grp && grp.userData;
        if (!ud) return;
        const k = lerpAmt === undefined ? 1 : lerpAmt;
        if (ud.leftLegPivot) ud.leftLegPivot.rotation.x *= (1 - k);
        if (ud.rightLegPivot) ud.rightLegPivot.rotation.x *= (1 - k);
        if (!ud.nuclearInspect) {
          if (ud.leftArmPivot) ud.leftArmPivot.rotation.x *= (1 - k);
          if (ud.rightArmPivot) ud.rightArmPivot.rotation.x *= (1 - k);
        }
      };
      const swingWalkLimbs = (grp, phaseVal) => {
        const ud = grp && grp.userData;
        if (!ud) return;
        const s = Math.sin(phaseVal);
        if (ud.leftLegPivot) ud.leftLegPivot.rotation.x = s * 0.58;
        if (ud.rightLegPivot) ud.rightLegPivot.rotation.x = -s * 0.58;
        if (!ud.nuclearInspect) {
          if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -s * 0.46;
          if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = s * 0.46;
        }
      };
      if (sv.phase === 'toHost') {
        const dx = hg.position.x - vg.position.x;
        const dz = hg.position.z - vg.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 1.35) {
          vg.position.y = 0;
          vg.rotation.y = Math.atan2(dx, dz);
          resetLimbs(vg, 1);
          sv.phase = 'chat';
          sv.phaseAt = t;
          showResidentSpeechBubble(vg, sv.line1, 3.25);
        } else {
          const step = Math.min(dist - 1.25, 2.5 * dt);
          vg.position.x += (dx / dist) * step;
          vg.position.z += (dz / dist) * step;
          vg.position.y = Math.abs(Math.sin(t * 10)) * 0.08;
          vg.rotation.y = Math.atan2(dx, dz);
          swingWalkLimbs(vg, t * 10);
        }
      } else if (sv.phase === 'chat') {
        const dx = hg.position.x - vg.position.x;
        const dz = hg.position.z - vg.position.z;
        vg.rotation.y = Math.atan2(dx, dz);
        resetLimbs(vg, 0.25);
        if (!sv.replied && t - sv.phaseAt >= 1.7) {
          sv.replied = true;
          showResidentSpeechBubble(hg, sv.line2, 3.25);
        }
        if (t - sv.phaseAt >= 4.2) {
          sv.phase = 'toHome';
          sv.phaseAt = t;
        }
      } else if (sv.phase === 'toHome') {
        const dx = sv.visitor.ox - vg.position.x;
        const dz = sv.visitor.oz - vg.position.z;
        const dist = Math.hypot(dx, dz);
        if (dist <= 0.15) {
          vg.position.set(sv.visitor.ox, 0, sv.visitor.oz);
          resetLimbs(vg, 1);
          vg.userData.socialBusy = false;
          socialVisit = null;
          nextSocialVisitAt = t + 7.5 + Math.random() * 5.0;
        } else {
          const step = Math.min(dist, 2.6 * dt);
          vg.position.x += (dx / dist) * step;
          vg.position.z += (dz / dist) * step;
          vg.position.y = Math.abs(Math.sin(t * 10)) * 0.08;
          vg.rotation.y = Math.atan2(dx, dz);
          swingWalkLimbs(vg, t * 10);
        }
      }
    }

    function captureWorld3DSnapshot() {
      renderer.render(scene, camera);
      return renderer.domElement.toDataURL('image/png');
    }

    window.syncWorld3D = rebuildScene;
    window.focusWorld3DByHandle = focusWorld3DByHandle;
    window.setWorld3DAtmosphere = setWorld3DAtmosphere;
    window.triggerWorld3DDefenseDrill = triggerWorld3DDefenseDrill;
    window.jumpWorld3DZone = jumpWorld3DZone;
    window.captureWorld3DSnapshot = captureWorld3DSnapshot;
    window.toggleWorld3DCinematicTour = toggleWorld3DCinematicTour;
    let quakeSim = null;
    let powerSurgeSim = null;

    function playEarthquakeRumble(durationSec = 3.5) {
      if (window.__pwSfxEnabled === false) return;
      try {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC) return;
        if (!audioCtx) audioCtx = new AC();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const now = audioCtx.currentTime;
        const osc = audioCtx.createOscillator();
        const sub = audioCtx.createOscillator();
        const filter = audioCtx.createBiquadFilter();
        const gain = audioCtx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(52, now);
        osc.frequency.linearRampToValueAtTime(36, now + durationSec);
        sub.type = 'sine';
        sub.frequency.setValueAtTime(42, now);
        sub.frequency.linearRampToValueAtTime(28, now + durationSec);
        filter.type = 'lowpass';
        filter.frequency.setValueAtTime(110, now);
        gain.gain.setValueAtTime(0.001, now);
        gain.gain.linearRampToValueAtTime(0.11, now + 0.35);
        gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);
        osc.connect(filter);
        sub.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);
        osc.start(now);
        sub.start(now);
        osc.stop(now + durationSec + 0.05);
        sub.stop(now + durationSec + 0.05);
      } catch {}
    }

    function updateQuakeHud({ visible, title, mag, safetyPct, status, color }) {
      const ov = document.getElementById('quakeHudOverlay');
      if (!ov) return;
      if (!visible) {
        ov.classList.add('hidden');
        ov.style.display = 'none';
        return;
      }
      ov.classList.remove('hidden');
      ov.style.display = '';
      const tEl = document.getElementById('quakeHudTitle');
      const mEl = document.getElementById('quakeHudMag');
      const fEl = document.getElementById('quakeHudSafetyFill');
      const pEl = document.getElementById('quakeHudSafetyPct');
      const sEl = document.getElementById('quakeHudStatus');
      if (tEl && title !== undefined) tEl.textContent = title;
      if (mEl && mag !== undefined) mEl.textContent = mag;
      if (fEl && safetyPct !== undefined) {
        fEl.style.width = `${Math.max(0, Math.min(100, safetyPct)).toFixed(1)}%`;
        if (color) fEl.style.background = color;
      }
      if (pEl && safetyPct !== undefined) pEl.textContent = `${safetyPct.toFixed(1)}%`;
      if (sEl && status !== undefined) sEl.textContent = status;
    }

    function broadcastQuakeSpeech(text) {
      const candidates = [];
      walkers.forEach((w) => {
        if (w && w.group && w.group.parent && !w.isCat) candidates.push({ mesh: w.group, y: 3.1 });
      });
      if (!candidates.length) {
        interiorClickTargets.forEach((o) => {
          if (o && o.parent && o.userData && o.userData.interiorTarget && o.userData.interiorTarget.kind !== 'ancientDrone') {
            candidates.push({ mesh: o, y: 3.3 });
          }
        });
      }
      candidates.slice(0, 3).forEach((c) => showResidentSpeechBubble(c.mesh, text, c.y));
    }

    function triggerEarthquakeTest() {
      const nowT = clock.getElapsedTime();
      quakeSim = { startT: nowT, duration: 8.0, hideAt: 10.0, beat: 0 };
      playSfx('explosion');
      playEarthquakeRumble(3.8);
      if (typeof window.showToast === 'function') {
        window.showToast('🚨 규모 5.5 지진 시뮬레이션 시작! @sing._0314 TMD 제진 장치 가동 대기...');
      }
      updateQuakeHud({
        visible: true,
        title: '🚨 SEISMIC ALERT · 지진파 감지',
        mag: 'M 5.5',
        safetyPct: 92.0,
        status: '초기 진동 감지 — TMD 센서 동기화 중...',
        color: '#f59e0b'
      });
      broadcastQuakeSpeech('으악 규모 5.5 지진이다!');
      quakeSim.beat = 1;
    }

    function triggerPowerSurgeTest() {
      const nowT = clock.getElapsedTime();
      if (!powerSurgeSim) {
        powerSurgeSim = {
          startT: nowT,
          duration: 5.0,
          beat: 0,
          savedAmbientColor: ambientLight.color.clone(),
          savedAmbientInt: ambientLight.intensity,
          savedRimColor: rim.color.clone(),
          savedRimInt: rim.intensity,
          savedSunInt: sun.intensity,
        };
      } else {
        powerSurgeSim.startT = nowT;
        powerSurgeSim.beat = 0;
      }
      playSfx('alert');
      if (typeof window.showToast === 'function') {
        window.showToast('⚡ 팔로우 전력 순간 저하 감지...');
      }
      updateQuakeHud({
        visible: true,
        title: '⚡ FOLLOW POWER SURGE',
        mag: 'LOW PWR',
        safetyPct: 48.0,
        status: '⚡ 팔로우 전력 순간 저하 감지...',
        color: '#f59e0b'
      });
      powerSurgeSim.beat = 1;
    }

    window.triggerEarthquakeTest = triggerEarthquakeTest;
    window.triggerPowerSurgeTest = triggerPowerSurgeTest;
    window.toggleWorld3DTouchMode = toggleWorld3DTouchMode;
    window.playWorld3DSfx = playSfx;

    if (createExploreController) {
      exploreCtrl = createExploreController({
        THREE, scene, camera, renderer, controls, container, worldGroup,
        ambientLight, sun, rim, getState, makeVoxelPerson, makeVoxelCat,
        makeSprite,
        showSpeechBubble: (mesh, text, _col, yOffset) => showResidentSpeechBubble(mesh, text, yOffset || 2.85),
        playSfx, buildInterior, rebuildScene,
        resetCam, ZONES_BY_MODE, getHandle, getSlotLabel, isApproved,
        getZoneItems, clusterRoster, FACILITY_REGISTRY,
        getWalkers: () => walkers, getGymAnimators: () => gymAnimators
      });
      window.exploreWorld3D = exploreCtrl;

      const modal = document.getElementById('walkNicknameModal');
      const nickInput = document.getElementById('walkNicknameInput');
      document.getElementById('btnModeWalk')?.addEventListener('click', () => {
        if (exploreCtrl.isActive()) return;
        if (modal) {
          if (nickInput) nickInput.value = sessionStorage.getItem('pw_walk_nick') || '';
          modal.classList.remove('hidden');
          nickInput?.focus();
        } else {
          exploreCtrl.enterWalkMode('@방문자');
        }
      });
      document.getElementById('btnModeOrbit')?.addEventListener('click', () => {
        if (exploreCtrl.isActive()) exploreCtrl.exitWalkMode();
      });
      document.getElementById('btnPhotoMode3D')?.addEventListener('click', () => {
        exploreCtrl.togglePhotoMode();
      });
      document.getElementById('btnStartWalkConfirm')?.addEventListener('click', () => {
        nickInput?.blur();
        modal?.classList.add('hidden');
        exploreCtrl.enterWalkMode(nickInput ? nickInput.value : '@방문자');
      });
      document.getElementById('btnStartWalkSkip')?.addEventListener('click', () => {
        nickInput?.blur();
        modal?.classList.add('hidden');
        exploreCtrl.enterWalkMode('@방문자');
      });
      document.getElementById('btnCloseWalkModal')?.addEventListener('click', () => {
        nickInput?.blur();
        modal?.classList.add('hidden');
      });
      nickInput?.addEventListener('keydown', (e) => {
        if (e.key === 'Enter') {
          nickInput.blur();
          modal?.classList.add('hidden');
          exploreCtrl.enterWalkMode(nickInput.value);
        }
      });
    }

    rebuildScene();

    window.addEventListener('resize', () => {
      const w = container.clientWidth || 960;
      const h = container.clientHeight || 560;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });

    const clock = new THREE.Clock();
    let lastAnimT = 0;
    function animate() {
      requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const frameDt = Math.min(0.05, Math.max(0.001, t - lastAnimT));
      lastAnimT = t;
      const inWalk = !!(exploreCtrl && exploreCtrl.isActive());

      if (!inWalk && camAnim) {
        camera.position.lerp(camAnim.targetPos, 0.12);
        controls.target.lerp(camAnim.targetLook, 0.12);
        if (camera.position.distanceTo(camAnim.targetPos) < 0.35) {
          const done = camAnim.onDone;
          camAnim = null;
          if (done) done();
        }
      }

      gymAnimators.forEach((g) => { if (g.type === 'tmdPendulum') { const p = g.mesh; if (!p) return; const qElapsed = quakeSim ? (t - quakeSim.startT) : -1; const qActive = quakeSim && qElapsed >= 0 && qElapsed < quakeSim.duration; let swayX = Math.sin(t * 1.15 + (g.phase || 0)) * 0.035; let swayZ = Math.cos(t * 0.92 + (g.phase || 0)) * 0.025; let glow = 0.18 + 0.08 * Math.sin(t * 2.0); if (qActive) { const ramp = qElapsed < 1.8 ? (qElapsed / 1.8) : (qElapsed < 4.5 ? 1.0 : Math.max(0, 1 - (qElapsed - 4.5) / 3.5)); const counterAmp = 0.06 + ramp * 0.34; swayX = -Math.sin(t * 7.2) * counterAmp; swayZ = -Math.cos(t * 5.8) * (counterAmp * 0.55); glow = 0.65 + ramp * 2.4 * (0.6 + 0.4 * Math.sin(t * 12.0)); } p.rotation.z = swayX; p.rotation.x = swayZ; if (g.damperGlow) g.damperGlow.intensity = glow; if (g.damperMats) g.damperMats.forEach((dm) => { dm.emissiveIntensity = qActive ? Math.min(2.6, 0.7 + glow * 0.75) : 0.15; }); return; } if (g.type === 'slaveHoe') { const ud = g.mesh && g.mesh.userData; if (!ud) return; const sw = Math.sin(t * 5.2 + (g.phase || 0)); if (ud.armRPivot) ud.armRPivot.rotation.x = -0.65 + sw * 0.72; if (ud.armLPivot) ud.armLPivot.rotation.x = -0.45 + sw * 0.35; if (ud.torso) ud.torso.rotation.x = 0.18 + Math.max(0, sw) * 0.18; return; } if (g.type === 'slaveCarry') { const m = g.mesh; const ud = m && m.userData; if (!m || !ud) return; const p = 0.5 + 0.5 * Math.sin(t * (g.speed || 0.8) + (g.phase || 0)); const nx = g.sx + (g.ex - g.sx) * p; const nz = g.sz + (g.ez - g.sz) * p; const dx = nx - m.position.x; const dz = nz - m.position.z; m.position.x = nx; m.position.z = nz; if (Math.abs(dx) + Math.abs(dz) > 0.0003) m.rotation.y = Math.atan2(dx, dz); const wk = Math.sin(t * 9.5 + (g.phase || 0)); if (ud.legL) ud.legL.rotation.x = wk * 0.45; if (ud.legR) ud.legR.rotation.x = -wk * 0.45; m.position.y = 0.14 + Math.abs(wk) * 0.035; return; } if (g.type === 'slaveOverseer') { if (g.mesh) g.mesh.rotation.y = 0.35 + Math.sin(t * 1.1 + (g.phase || 0)) * 0.65; return; } if (g.type === 'ancientDronePatrol') { const m = g.mesh; if (!m) return; const a = t * (g.speed || 0.45) + (g.phase || 0); const nx = g.cx + Math.cos(a) * (g.rx || 3.0); const nz = g.cz + Math.sin(a * (g.zFreq || 1)) * (g.rz || 1.5); const dx = nx - m.position.x; const dz = nz - m.position.z; m.position.x = nx; m.position.z = nz; m.position.y = g.baseY + Math.sin(t * 2.4 + (g.phase || 0)) * 0.22; if (Math.abs(dx) + Math.abs(dz) > 0.0004) { m.rotation.y = Math.atan2(dx, dz); } m.rotation.x = 0.07; return; } if (g.type === 'obsDome') { if (g.mesh) g.mesh.rotation.y = Math.sin(t * 0.45 + (g.phase || 0)) * 0.65; return; } if (g.type === 'orrery') { if (g.mesh) g.mesh.rotation.y = t * 1.15 + (g.phase || 0); return; } if (g.type === 'geigerPulse') { const p = 0.5 + 0.5 * Math.sin(t * 3.8 + (g.phase || 0)); if (g.beaconMat) g.beaconMat.emissiveIntensity = 0.65 + p * 1.15; if (g.glow) g.glow.intensity = 0.8 + p * 0.9; if (g.fanBlade) g.fanBlade.rotation.z = t * 8.5; if (g.drawScreen && Math.floor(t * 4) !== g.lastTick) { g.lastTick = Math.floor(t * 4); const val = 0.11 + (Math.sin(t * 1.7) * 0.5 + 0.5) * 0.03; const cpm = 16 + Math.floor((Math.sin(t * 2.9) * 0.5 + 0.5) * 6); g.drawScreen(val, cpm, t); } return; } if (g.type === 'gundamBuild') { const ud = g.builder && g.builder.userData; const ph = t * 5.2 + (g.phase || 0); if (ud) { if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = -1.15 + Math.sin(ph) * 0.38; if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -0.65 + Math.cos(ph * 0.7) * 0.14; if (ud.headGroup) ud.headGroup.rotation.x = 0.08 + Math.sin(ph * 0.5) * 0.08; } const burst = (Math.sin(t * 2.4 + (g.phase || 0)) > 0.35) && (Math.sin(t * 28.0) > 0); if (g.sparkLight) g.sparkLight.intensity = burst ? 2.6 : 0; if (g.sparks) g.sparks.forEach((sp, idx) => { sp.mesh.visible = burst; if (burst) { const r = 0.12 + ((t * 4.5 + idx * 0.37) % 0.28); sp.mesh.position.set(sp.ox + Math.cos(sp.ang + t * 6) * r, sp.oy + Math.sin(t * 9 + idx) * 0.18, sp.oz + Math.sin(sp.ang + t * 6) * r); } }); return; } if (g.type === 'idolWave') { const ph = t * 3.8 + (g.phase || 0); if (g.rightArm) { g.rightArm.rotation.z = 2.45 + Math.sin(ph) * 0.35; g.rightArm.rotation.x = -0.25; } if (g.head) { g.head.rotation.z = Math.sin(t * 2.0 + (g.phase || 0)) * 0.09; g.head.rotation.y = Math.sin(t * 1.4) * 0.16; } if (g.hearts) g.hearts.forEach((h) => { h.mesh.position.y = h.baseY + Math.sin(t * 2.6 + h.phase) * 0.14; h.mesh.rotation.y = t * 1.4 + h.phase; }); return; } if (g.type === 'beeOrbit') { const m = g.mesh; if (!m) return; const a = t * (g.speed || 2.5) + (g.phase || 0); m.position.x = g.baseX + Math.cos(a) * (g.radius || 0.35); m.position.z = g.baseZ + Math.sin(a) * (g.radius || 0.35); m.position.y = g.baseY + Math.sin(a * 2.3) * 0.12; m.rotation.y = -a; return; } if (g.type === 'ventCatRoam') { const m = g.mesh; if (!m) return; const dt = g.lastT === null ? 0.016 : Math.min(0.05, Math.max(0.001, t - g.lastT)); g.lastT = t; const ud = m.userData || {}; if (ud.tailPivot) { ud.tailPivot.rotation.x = Math.sin(t * (g.mode === 'sprint' ? 11 : 4.5)) * 0.42; } if (g.mode === 'idle') { g.timer -= dt; m.position.y = 0.02; if (ud.headGroup) { ud.headGroup.rotation.y = Math.sin(t * 2.2) * 0.55; ud.headGroup.rotation.z = Math.sin(t * 1.4) * 0.10; } if (ud.paws) ud.paws.forEach((p) => { p.rotation.z *= 0.85; }); if (g.timer <= 0) { const wp = g.waypoints[Math.floor(Math.random() * g.waypoints.length)]; g.tx = wp[0] + (Math.random() - 0.5) * 1.6; g.tz = wp[1] + (Math.random() - 0.5) * 1.2; g.mode = Math.random() < 0.32 ? 'sprint' : 'walk'; g.speed = g.mode === 'sprint' ? 4.4 : (1.7 + Math.random() * 1.0); g.hopT = Math.random() < 0.35 ? 0.35 : 0; } } else { const dx = g.tx - m.position.x; const dz = g.tz - m.position.z; const dist = Math.hypot(dx, dz); if (dist < 0.25) { g.mode = 'idle'; g.timer = 1.2 + Math.random() * 2.4; } else { const step = Math.min(dist, g.speed * dt); m.position.x += (dx / dist) * step; m.position.z += (dz / dist) * step; const targetYaw = Math.atan2(-dz, dx); let diff = targetYaw - m.rotation.y; while (diff > Math.PI) diff -= Math.PI * 2; while (diff < -Math.PI) diff += Math.PI * 2; m.rotation.y += diff * Math.min(1, dt * 8.0); const freq = g.mode === 'sprint' ? 16 : 9; const amp = g.mode === 'sprint' ? 0.65 : 0.42; if (ud.paws && ud.paws.length === 4) { ud.paws[0].rotation.z = Math.sin(t * freq) * amp; ud.paws[3].rotation.z = Math.sin(t * freq) * amp; ud.paws[1].rotation.z = -Math.sin(t * freq) * amp; ud.paws[2].rotation.z = -Math.sin(t * freq) * amp; } if (ud.headGroup) { ud.headGroup.rotation.y *= 0.88; ud.headGroup.rotation.z = Math.sin(t * freq * 0.5) * 0.06; } let hopY = 0; if (g.hopT > 0) { g.hopT = Math.max(0, g.hopT - dt); hopY = Math.sin((g.hopT / 0.35) * Math.PI) * 0.45; } m.position.y = 0.02 + Math.abs(Math.sin(t * freq)) * (g.mode === 'sprint' ? 0.12 : 0.05) + hopY; } } return; } if (g.type === 'pcBangRgb') { const hue = (t * 0.14 + (g.phase || 0)) % 1; if (g.light) { g.light.color.setHSL(0.55 + 0.30 * Math.sin(t * 0.8), 0.9, 0.58); g.light.intensity = 1.05 + 0.35 * Math.sin(t * 2.2); } if (g.strips) g.strips.forEach((st, idx) => { if (st && st.material && st.material.emissive) { const h = (hue + idx * 0.09) % 1; st.material.color.setHSL(h, 0.95, 0.62); st.material.emissive.setHSL(h, 0.95, 0.52); st.material.emissiveIntensity = 1.05 + 0.45 * Math.sin(t * 3.5 + idx); } }); return; } if (g.type === 'pcGamer') { const ud = g.mesh && g.mesh.userData; if (!ud) return; const ph = t * 9.0 + (g.phase || 0); if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -1.05 + Math.sin(ph) * 0.16; if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = -1.05 + Math.cos(ph * 1.15) * 0.14; if (ud.headGroup) { ud.headGroup.rotation.y = Math.sin(t * 1.6 + (g.phase || 0)) * 0.14; ud.headGroup.rotation.x = 0.08 + Math.sin(t * 3.2 + (g.phase || 0)) * 0.04; } return; } if (g.type === 'cherenkovPulse') { const p = 0.5 + 0.5 * Math.sin(t * 2.4 + (g.phase || 0)); if (g.mesh && g.mesh.material) g.mesh.material.emissiveIntensity = 0.9 + p * 0.95; if (g.light) g.light.intensity = 0.8 + p * 0.85; if (g.leds) g.leds.forEach((ld, idx) => { if (ld.material) ld.material.emissiveIntensity = 0.4 + 0.8 * (0.5 + 0.5 * Math.sin(t * 4.0 + idx * 1.3)); }); return; } if (g.type === 'nuclearInspect') { const ud = g.mesh && g.mesh.userData; if (!ud) return; const ph = t * 2.0 + (g.phase || 0); if (ud.rightArm) ud.rightArm.rotation.x = -0.75 + Math.sin(ph * 1.4) * 0.14; if (ud.leftArm) ud.leftArm.rotation.x = -0.55 + Math.cos(ph) * 0.08; if (ud.head) { ud.head.rotation.y = Math.sin(ph * 0.6) * 0.18; ud.head.rotation.x = 0.12; } return; } if (g.type === 'bunkerWarning') { const b = 0.5 + 0.5 * Math.sin(t * 2.2 + (g.phase || 0)); if (g.mesh && g.mesh.material) g.mesh.material.emissiveIntensity = 0.2 + b * 1.3; if (g.light) g.light.intensity = 0.15 + b * 0.9; return; } if (g.type === 'waterBubble') { g.mesh.position.y = g.minY + ((t * g.speed + g.phase) % g.span); g.mesh.position.x = g.baseX + Math.sin(t * 2.5 + g.phase) * 0.05; return; } if (g.type === 'swimmerLap') { const a = t * (g.speed || 0.6) + (g.phase || 0); const dir = Math.cos(a); g.mesh.position.x = g.centerX + Math.sin(a) * g.rangeX; g.mesh.position.y = g.baseY + Math.sin(t * 4.5 + (g.phase || 0)) * 0.018; g.mesh.rotation.y = dir >= 0 ? 0 : Math.PI; const st = t * 6.5 + (g.phase || 0); if (g.leftArm) g.leftArm.rotation.z = st; if (g.rightArm) g.rightArm.rotation.z = st + Math.PI; const kick = Math.sin(t * 14.0 + (g.phase || 0)) * 0.35; if (g.leftLeg) g.leftLeg.rotation.z = kick; if (g.rightLeg) g.rightLeg.rotation.z = -kick; if (g.splashes) g.splashes.forEach((sp, idx) => { sp.position.y = 0.03 + Math.abs(Math.sin(t * 12 + idx * 1.4 + (g.phase || 0))) * 0.09; sp.scale.setScalar(0.75 + Math.abs(Math.cos(t * 10 + idx)) * 0.5); }); return; } if (g.type === 'holoScan') { const s = (Math.sin(t * 1.8 + (g.phase || 0)) + 1) * 0.5; g.mesh.position.y = g.minY + (g.maxY - g.minY) * s; if (g.core) g.core.rotation.y = t * 0.55; return; } if (g.type === 'waterWave') { g.mesh.position.y = g.baseY + Math.sin(t * 2.2 + g.phase) * 0.025; return; } const ud = g.mesh && g.mesh.userData; if (!ud) return; if (g.type === 'coach') { ud.rightArmPivot.rotation.x = -Math.PI * 0.65 + Math.sin(t * 4.2 + g.phase) * 0.45; ud.leftArmPivot.rotation.x = Math.sin(t * 2.1 + g.phase) * 0.15; ud.headGroup.rotation.y = Math.sin(t * 1.8 + g.phase) * 0.25; } else if (g.type === 'squat') { const sq = (Math.sin(t * 3.0 + g.phase) + 1) * 0.5; g.mesh.position.y = g.baseY - sq * 0.22; ud.leftLegPivot.rotation.x = -sq * 0.55; ud.rightLegPivot.rotation.x = -sq * 0.55; ud.leftArmPivot.rotation.x = -0.7 - sq * 0.4; ud.rightArmPivot.rotation.x = -0.7 - sq * 0.4; if (g.barbell) g.barbell.position.y = 0.86 + sq * 0.32; } else if (g.type === 'curl') { ud.leftArmPivot.rotation.x = -0.4 - Math.max(0, Math.sin(t * 3.4 + g.phase)) * 1.15; ud.rightArmPivot.rotation.x = -0.4 - Math.max(0, Math.sin(t * 3.4 + g.phase + Math.PI)) * 1.15; } }); spinners.forEach((s) => {
        s.rotation.y = t * 0.9;
      if (s.userData && s.userData.beacon) s.userData.beacon.visible = Math.floor(t * 2.5) % 2 === 0;
      });

      shadowEntities.forEach((se) => { const ang = t * se.speed + se.phase; const nx = se.baseX + Math.sin(ang) * se.rangeX; const nz = se.baseZ + Math.cos(ang * 0.7) * se.rangeZ; const dx = nx - se.group.position.x; const dz = nz - se.group.position.z; se.group.position.x = nx; se.group.position.z = nz; if (Math.abs(dx) + Math.abs(dz) > 0.0005) se.group.rotation.y = Math.atan2(dx, dz); se.blinkTimer -= 0.016; if (se.blinkTimer <= 0) { se.eyes.forEach((e) => (e.scale.y = 0.1)); if (se.blinkTimer <= -0.12) { se.eyes.forEach((e) => (e.scale.y = 1)); se.blinkTimer = 2.0 + Math.random() * 3.5; } } se.glanceTimer -= 0.016; if (se.glanceTimer <= 0 && se.glanceTimer > -1.2) { const wp = new THREE.Vector3(); se.group.getWorldPosition(wp); const targetYaw = Math.atan2(camera.position.x - wp.x, camera.position.z - wp.z) - se.group.rotation.y; se.head.rotation.y += (Math.max(-0.9, Math.min(0.9, targetYaw)) - se.head.rotation.y) * 0.08; } else { if (se.glanceTimer <= -1.2) se.glanceTimer = 2.5 + Math.random() * 4.5; se.head.rotation.y += (0 - se.head.rotation.y) * 0.08; } const pulse = 0.5 + 0.5 * Math.sin(t * (se.isGiant ? 2.4 : 3.2) + se.phase); se.ringMat.opacity = (se.isGiant ? 0.2 : 0.14) + pulse * 0.22; se.ring.scale.setScalar(0.92 + pulse * 0.16); se.smokeParticles.forEach((p) => { const pa = t * p.userData.speed + p.userData.angle; p.position.set(Math.cos(pa) * p.userData.radius, p.userData.yBase + Math.sin(t * 2 + p.userData.angle) * 0.12, Math.sin(pa) * p.userData.radius); }); }); walkers.forEach((w) => {
        if (w.group && w.group.userData && w.group.userData.socialBusy) return;
        const a = t * w.speed + w.phase;
        if (w.baseY === undefined && w.group) w.baseY = w.group.position.y;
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
        if (!w.isCat && w.range > 0 && w.group && w.group.userData) {
          const ud = w.group.userData;
          const strideFreq = Math.max(4.5, (w.speed || 0.75) * 8.0);
          const stride = Math.sin(t * strideFreq + w.phase);
          const moveAmp = w.horizontal ? Math.min(1, Math.abs(Math.cos(a)) * 1.35 + 0.15) : 1;
          if (ud.leftLegPivot) ud.leftLegPivot.rotation.x = stride * 0.52 * moveAmp;
          if (ud.rightLegPivot) ud.rightLegPivot.rotation.x = -stride * 0.52 * moveAmp;
          if (!ud.nuclearInspect) {
            if (ud.leftArmPivot) ud.leftArmPivot.rotation.x = -stride * 0.42 * moveAmp;
            if (ud.rightArmPivot) ud.rightArmPivot.rotation.x = stride * 0.42 * moveAmp;
          }
          w.group.position.y = (w.baseY || 0) + Math.abs(stride) * 0.055 * moveAmp;
        }
      });

      if (!inWalk) updateSocialSystem(t, 0.016);

      elevators.forEach((el) => {
        const mid = (el.minY + el.maxY) * 0.5;
        const amp = (el.maxY - el.minY) * 0.5;
        el.group.position.y = mid + Math.sin(t * el.speed) * amp;
      });

      if (!inWalk && activeFollowTarget && activeFollowTarget.mesh && activeFollowTarget.mesh.parent) {
        activeFollowTarget.mesh.getWorldPosition(_followPos);
        if (focusBeacon) {
          focusBeacon.position.x = _followPos.x;
          focusBeacon.position.z = _followPos.z;
        }
        if (camAnim) {
          camAnim.targetLook.set(_followPos.x, 1.35, _followPos.z);
          _prevFollowPos.copy(_followPos);
          _hasPrevFollowPos = true;
        } else {
          if (_hasPrevFollowPos) {
            const dx = _followPos.x - _prevFollowPos.x;
            const dz = _followPos.z - _prevFollowPos.z;
            camera.position.x += dx;
            camera.position.z += dz;
          }
          _followLookVec.set(_followPos.x, 1.35, _followPos.z);
          controls.target.lerp(_followLookVec, 0.14);
          _prevFollowPos.copy(_followPos);
          _hasPrevFollowPos = true;
        }
      }

           damageEffects.forEach((d) => {
        const blink = 0.5 + 0.5 * Math.sin(t * 7 + d.phase);
        if (d.light) d.light.intensity = blink * 2.5;
        if (d.beacon && d.beacon.material) d.beacon.material.emissiveIntensity = 0.2 + blink * 1.4;
        if (d.sparks) {
          d.sparks.forEach((sp) => {
            const k = (t * 2.4 + sp.idx * 0.4 + d.phase) % 1;
            sp.mesh.position.x = sp.ox * (0.4 + k * 0.8);
            sp.mesh.position.y = 0.35 + Math.abs(Math.sin(k * Math.PI)) * 1.2;
            sp.mesh.position.z = sp.oz * (0.4 + k * 0.8);
            sp.mesh.scale.setScalar(1 - k * 0.6);
          });
        }
        if (d.smoke) {
          d.smoke.forEach((sm) => {
            const k = (t * 0.65 + sm.idx * 0.25 + d.phase) % 1;
            sm.mesh.position.x = sm.ox + Math.sin(t * 1.5 + sm.idx) * 0.2;
            sm.mesh.position.y = 0.8 + k * 2.6;
            sm.mesh.position.z = sm.oz + Math.cos(t * 1.3 + sm.idx) * 0.2;
            sm.mesh.scale.setScalar(0.6 + k * 1.1);
          });
        }
      });
      if (speechBubbles.length) {
        speechBubbles = speechBubbles.filter((b) => {
          const age = t - b.bornAt;
          if (age >= b.duration) {
            if (b.sprite.parent) b.sprite.parent.remove(b.sprite);
            return false;
          }
          b.sprite.position.y += 0.002;
          return true;
        });
      }

      if (jumpReactions.length) {
        jumpReactions = jumpReactions.filter((j) => {
          const p = (t - j.bornAt) / j.duration;
          if (p >= 1) {
            j.mesh.position.y = j.baseY;
            return false;
          }
          j.mesh.position.y = j.baseY + Math.sin(p * Math.PI) * j.height;
          return true;
        });
      }

      if (atmosphereMode === 'alert') {
        rim.intensity = 1.6 + Math.abs(Math.sin(t * 7.5)) * 3.4;
      }

      if (defenseDrill) {
        const dt = 0.016;
        defenseDrill.items.forEach((item) => {
          if (!item.spawned && t >= item.spawnAt) {
            item.spawned = true;
            const m = makeDrillProjectileMesh(defenseDrill.mode);
            m.position.set(item.startX, item.startY, item.startZ);
            m.userData.drillProjectile = item;
            drillGroup.add(m);
            drillTargets.push(m);
            item.mesh = m;
          }
          if (item.spawned && !item.intercepted && item.mesh) {
            const dx = item.targetX - item.mesh.position.x;
            const dy = 1.5 - item.mesh.position.y;
            const dz = item.targetZ - item.mesh.position.z;
            const d = Math.hypot(dx, dy, dz) || 1;
            const step = item.speed * dt;
            item.mesh.position.x += (dx / d) * step;
            item.mesh.position.y += (dy / d) * step;
            item.mesh.position.z += (dz / d) * step;
            item.mesh.rotation.y += 0.08;
            if (defenseDrill.mode === 'civil') item.mesh.rotation.x += 0.06;
            if (item.mesh.position.y <= 7.2) {
              interceptDrillProjectile(item, false);
            }
          }
        });
        if (t >= defenseDrill.endAt) {
          clearDefenseDrill();
        }
      }

      if (drillBeams.length) {
        drillBeams = drillBeams.filter((b) => {
          const p = (t - b.bornAt) / b.duration;
          if (p >= 1) {
            if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
            return false;
          }
          if (b.floatUp) b.mesh.position.y += 0.04;
          if (b.mesh.material && b.mesh.material.opacity !== undefined) {
            b.mesh.material.opacity = Math.max(0, 1 - p);
          }
          return true;
        });
      }

      if (drillParticles.length) {
        drillParticles = drillParticles.filter((pt) => {
          const p = (t - pt.bornAt) / pt.duration;
          if (p >= 1) {
            if (pt.mesh.parent) pt.mesh.parent.remove(pt.mesh);
            return false;
          }
          pt.mesh.position.addScaledVector(pt.vel, 0.016);
          pt.vel.y -= 0.22;
          pt.mesh.scale.setScalar(Math.max(0.1, 1 - p * 0.85));
          if (pt.mesh.material) pt.mesh.material.opacity = Math.max(0, 1 - p);
          return true;
        });
      }

      if (arrivalBeams.length) {
        arrivalBeams = arrivalBeams.filter((b) => {
          const p = (t - b.bornAt) / b.duration;
          if (p >= 1) {
            if (b.mesh.parent) b.mesh.parent.remove(b.mesh);
            return false;
          }
          b.mesh.rotation.y = t * 1.6;
          if (b.mesh.material) b.mesh.material.opacity = 0.36 * (1 - p);
          return true;
        });
      }

      if (cinemaTour) {
        const stop = cinemaTour.stops[cinemaTour.idx];
        camera.position.lerp(stop.pos, 0.045);
        controls.target.lerp(stop.look, 0.055);
        if (t - cinemaTour.segStart >= cinemaTour.segDur) {
          cinemaTour.idx++;
          if (cinemaTour.idx >= cinemaTour.stops.length) {
            stopCinematicTour();
          } else {
            cinemaTour.segStart = t;
            const bot = document.getElementById('w3dCinemaBot');
            if (bot) bot.textContent = cinemaTour.stops[cinemaTour.idx].label;
          }
        }
      }

      if (quakeSim) {
        const qe = t - quakeSim.startT;
        if (qe >= 0 && qe < quakeSim.duration) {
          let safetyPct = 99.4;
          let magText = 'M 5.5';
          let title = '🚨 SEISMIC ALERT · 지진파 감지';
          let status = '';
          let barColor = '#f59e0b';
          if (qe < 2.4) {
            const p = qe / 2.4;
            safetyPct = 96 - p * 18.0; // drops to ~78%
            title = '🚨 SEISMIC ALERT · 규모 5.5 강진';
            status = '지진파 충격 도달! 구조 안전도 급감 중...';
            barColor = safetyPct < 84 ? '#ef4444' : '#f59e0b';
          } else if (qe < 5.6) {
            const p = (qe - 2.4) / 3.2;
            safetyPct = 78.0 + p * 19.6;
            title = '⚙️ @sing._0314 TMD 제진 가동';
            magText = 'TMD ON';
            status = '660t 질량 진자 역위상 감쇄! 진동 상쇄 중...';
            barColor = '#06b6d4';
            if (quakeSim.beat < 2) {
              quakeSim.beat = 2;
              playSfx('blip');
              broadcastQuakeSpeech('@sing._0314 TMD 가동! 진동 상쇄 중!');
            }
          } else {
            const p = Math.min(1, (qe - 5.6) / 2.4);
            safetyPct = 97.6 + p * 1.8;
            title = '✅ STRUCTURAL STABLE';
            magText = 'SAFE';
            status = '구조 안전도 99.4% SAFE 확보! 정상 복구';
            barColor = '#10b981';
            if (quakeSim.beat < 3) {
              quakeSim.beat = 3;
              playSfx('enter');
              broadcastQuakeSpeech('구조 안전도 99.4% 확보!');
            }
          }
          updateQuakeHud({ visible: true, title, mag: magText, safetyPct, status, color: barColor });
        } else if (qe >= quakeSim.duration && qe < quakeSim.hideAt) {
          if (quakeSim.beat < 4) {
            quakeSim.beat = 4;
            updateQuakeHud({
              visible: true,
              title: '✅ STRUCTURAL STABLE',
              mag: '99.4%',
              safetyPct: 99.4,
              status: '99.4% SAFE · @sing._0314 TMD 대기 모드 전환',
              color: '#10b981'
            });
          }
        } else if (qe >= quakeSim.hideAt) {
          if (!powerSurgeSim) updateQuakeHud({ visible: false });
          quakeSim = null;
        }
      }

      if (powerSurgeSim) {
        const pe = t - powerSurgeSim.startT;
        if (pe >= 0 && pe < 2.4) {
          const dip = Math.sin((pe / 2.4) * Math.PI);
          ambientLight.color.setHex(0xf59e0b);
          ambientLight.intensity = Math.max(0.28, powerSurgeSim.savedAmbientInt * (1 - 0.62 * dip));
          rim.color.setHex(0xf97316);
          rim.intensity = 0.8 + 0.9 * Math.abs(Math.sin(t * 14.0));
          sun.intensity = Math.max(0.35, powerSurgeSim.savedSunInt * (1 - 0.6 * dip));
          updateQuakeHud({
            visible: true,
            title: '⚡ FOLLOW POWER SURGE',
            mag: 'LOW PWR',
            safetyPct: 48.0 - dip * 14.0,
            status: '⚡ 팔로우 전력 순간 저하 감지...',
            color: '#f59e0b'
          });
        } else if (pe >= 2.4 && pe < powerSurgeSim.duration) {
          const rec = Math.min(1, (pe - 2.4) / 1.4);
          if (powerSurgeSim.beat < 2) {
            powerSurgeSim.beat = 2;
            playSfx('enter');
            if (typeof window.showToast === 'function') {
              window.showToast('⚡ 팔로우 전력 100% 복구 완료!');
            }
          }
          ambientLight.color.setHex(rec < 0.7 ? 0x10b981 : 0xdbeafe);
          ambientLight.intensity = powerSurgeSim.savedAmbientInt * (0.85 + 0.4 * (1 - rec));
          rim.color.setHex(rec < 0.8 ? 0x34d399 : 0x38bdf8);
          rim.intensity = powerSurgeSim.savedRimInt + (1 - rec) * 1.4;
          sun.intensity = powerSurgeSim.savedSunInt * (0.75 + 0.25 * rec);
          updateQuakeHud({
            visible: true,
            title: '⚡ POWER RESTORED',
            mag: '100%',
            safetyPct: 70.0 + rec * 30.0,
            status: '⚡ 팔로우 전력 100% 복구 완료!',
            color: '#10b981'
          });
        } else if (pe >= powerSurgeSim.duration) {
          ambientLight.color.copy(powerSurgeSim.savedAmbientColor);
          ambientLight.intensity = powerSurgeSim.savedAmbientInt;
          rim.color.copy(powerSurgeSim.savedRimColor);
          rim.intensity = powerSurgeSim.savedRimInt;
          sun.intensity = powerSurgeSim.savedSunInt;
          powerSurgeSim = null;
          if (!quakeSim) updateQuakeHud({ visible: false });
        }
      }

      if (inWalk) {
        try { exploreCtrl.update(frameDt, t); } catch (e) { console.error('exploreCtrl.update:', e); }
      } else {
        controls.update();
      }
      let qShakeX = 0, qShakeY = 0;
      if (quakeSim) {
        const qe = t - quakeSim.startT;
        if (qe >= 0 && qe < quakeSim.duration) {
          const env = qe < 1.2 ? (qe / 1.2) : (qe < 3.2 ? 1.0 : Math.max(0, 1 - (qe - 3.2) / 4.8));
          const amp = (inWalk ? 0.08 : 0.28) * env;
          qShakeX = Math.sin(t * 43.0) * amp;
          qShakeY = Math.cos(t * 51.0) * amp * 0.7;
        }
      }
      if ((atmosphereMode === 'alert' && !inWalk) || qShakeX !== 0 || qShakeY !== 0) {
        const sx = (atmosphereMode === 'alert' && !inWalk ? Math.sin(t * 47.0) * 0.07 : 0) + qShakeX;
        const sy = (atmosphereMode === 'alert' && !inWalk ? Math.cos(t * 53.0) * 0.05 : 0) + qShakeY;
        camera.position.x += sx;
        camera.position.y += sy;
        renderer.render(scene, camera);
        camera.position.x -= sx;
        camera.position.y -= sy;
      } else {
        renderer.render(scene, camera);
      }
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
