// 宣告全域變數儲存 Three.js 的場景、渲染器與透視攝影機
let scene, renderer, camera;
// 宣告陣列儲存所有走路路人與騎腳踏車公仔的動態控制資料
let movers = [];
// 宣告陣列儲存所有靜態障礙物（樹、長椅、路燈、石頭、灌木）的碰撞資料
let staticObstacles = [];
// 宣告陣列儲存平台與橋樑的可行走區域範圍，用來限制玩家不能走水面
let walkableAreas = [];
// 宣告變數儲存水面網格與原始頂點座標，用於製作微弱波浪動畫
let waterMesh = null;
let waterBasePositions = null;
// 宣告陣列儲存平台周圍的水波圈網格
let rippleRings = [];

// 宣告集章點相關全域變數
let stampPoints = [];          // 儲存 5 個集章點資料與 3D 網格參考
let activeStampPoint = null;   // 目前正在作答的集章點物件
let isQuizOpen = false;        // 是否正在顯示數學選擇題視窗

// 宣告玩家相關全域變數
let playerRig = null;          // 玩家角色 3D 骨架與關節參考
let playerNickname = '玩家';   // 玩家暱稱
let playerTarget = null;       // 玩家點擊地面後要前往的目標點（THREE.Vector3）
let playerMovePhase = 0;       // 玩家走路擺動相位
let playerIsMoving = false;    // 玩家目前是否正在移動中
let playerStarted = false;     // 是否已經完成開始設定並進入遊戲
let targetMarker = null;       // 玩家點擊地面時的 3D 目標光圈標記

// 建立膠囊幾何體（圓柱 + 上下兩顆半球體），相容 Three.js r128
function createCapsuleGeometry(radius, length, capSegments = 12, radialSegments = 16) {
  // 建立群組組合圓柱與上下半球
  const group = new THREE.Group();
  // 建立中間圓柱幾何體
  const cylGeo = new THREE.CylinderGeometry(radius, radius, length, radialSegments, 1);
  // 建立圓柱網格
  const cylMesh = new THREE.Mesh(cylGeo);
  // 加入群組
  group.add(cylMesh);

  // 建立頂部半球體幾何體
  const topCapGeo = new THREE.SphereGeometry(radius, radialSegments, capSegments, 0, Math.PI * 2, 0, Math.PI / 2);
  // 建立頂部半球網格
  const topCapMesh = new THREE.Mesh(topCapGeo);
  // 移到圓柱頂端
  topCapMesh.position.y = length / 2;
  // 加入群組
  group.add(topCapMesh);

  // 建立底部半球體幾何體
  const botCapGeo = new THREE.SphereGeometry(radius, radialSegments, capSegments, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2);
  // 建立底部半球網格
  const botCapMesh = new THREE.Mesh(botCapGeo);
  // 移到圓柱底端
  botCapMesh.position.y = -length / 2;
  // 加入群組
  group.add(botCapMesh);

  // 回傳膠囊群組
  return group;
}

// 建立將膠囊群組套用材質並設定陰影的輔助函式
function buildCapsuleMesh(radius, length, material, castShadow = true, receiveShadow = true) {
  // 取得膠囊結構群組
  const capGroup = createCapsuleGeometry(radius, length, 12, 16);
  // 走訪群組內所有子網格設定材質與陰影
  capGroup.traverse((child) => {
    // 確認為網格物件
    if (child.isMesh) {
      // 套用指定材質
      child.material = material;
      // 設定投射陰影
      child.castShadow = castShadow;
      // 設定接收陰影
      child.receiveShadow = receiveShadow;
    }
  });
  // 回傳完成材質設定的膠囊物件
  return capGroup;
}

// 建立玩家暱稱頭頂牌 Sprite 的輔助函式
function createNicknameSprite(nickname) {
  // 建立 2D 畫布繪製暱稱文字
  const canvas = document.createElement('canvas');
  // 設定畫布寬度
  canvas.width = 256;
  // 設定畫布高度
  canvas.height = 64;
  // 取得 2D 繪圖環境
  const ctx = canvas.getContext('2d');

  // 繪製半透明深色背景框
  ctx.fillStyle = 'rgba(20, 35, 55, 0.85)';
  // 填充背景矩形
  ctx.fillRect(16, 10, canvas.width - 32, canvas.height - 20);

  // 設定暱稱文字樣式
  ctx.fillStyle = '#FFFFFF';
  // 設定粗體字型與大小
  ctx.font = 'bold 26px sans-serif';
  // 水平置中對齊
  ctx.textAlign = 'center';
  // 垂直置中對齊
  ctx.textBaseline = 'middle';
  // 繪製暱稱文字
  ctx.fillText((nickname && nickname.trim()) ? nickname.trim() : '玩家', canvas.width / 2, canvas.height / 2);

  // 轉為 Three.js 貼圖
  const tex = new THREE.CanvasTexture(canvas);
  // 設定色彩編碼
  tex.encoding = THREE.sRGBEncoding;

  // 建立 Sprite 材質
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true });
  // 建立 Sprite 物件
  const sprite = new THREE.Sprite(mat);
  // 設定頭頂牌在 3D 空間中的大小
  sprite.scale.set(1.9, 0.48, 1);
  // 回傳暱稱牌
  return sprite;
}

// 建立黃黑斜條紋畫布貼圖的函式
function createHazardTexture() {
  // 建立 2D 畫布元素
  const canvas = document.createElement('canvas');
  // 設定畫布寬度為 256 像素
  canvas.width = 256;
  // 設定畫布高度為 128 像素
  canvas.height = 128;
  // 取得 2D 繪圖環境
  const ctx = canvas.getContext('2d');

  // 設定亮黃色底色
  ctx.fillStyle = '#FFD500';
  // 填滿整個畫布
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // 設定深黑色斜條紋
  ctx.fillStyle = '#1E242B';
  // 迴圈繪製連續斜向黑條紋
  for (let i = -128; i < canvas.width + 128; i += 32) {
    // 開始路徑
    ctx.beginPath();
    // 左上起點
    ctx.moveTo(i, 0);
    // 右上點
    ctx.lineTo(i + 16, 0);
    // 右下點
    ctx.lineTo(i - 112, canvas.height);
    // 左下點
    ctx.lineTo(i - 128, canvas.height);
    // 封閉路徑
    ctx.closePath();
    // 填滿黑色
    ctx.fill();
  }

  // 轉為 Three.js 貼圖
  const texture = new THREE.CanvasTexture(canvas);
  // 水平重複
  texture.wrapS = THREE.RepeatWrapping;
  // 垂直重複
  texture.wrapT = THREE.RepeatWrapping;
  // 重複次數
  texture.repeat.set(8, 1);
  // 設定 sRGB 色彩編碼
  texture.encoding = THREE.sRGBEncoding;
  // 回傳貼圖
  return texture;
}

// 初始化 Three.js 場景、攝影機、渲染器與所有 3D 物件
function initThreeScene() {
  // 若已有舊渲染器畫布先移除
  if (renderer && renderer.domElement && renderer.domElement.parentNode) {
    // 移除舊畫布
    renderer.domElement.parentNode.removeChild(renderer.domElement);
  }
  // 清空各陣列與狀態
  movers = [];
  staticObstacles = [];
  walkableAreas = [];
  rippleRings = [];
  stampPoints = [];
  activeStampPoint = null;
  isQuizOpen = false;
  playerRig = null;
  playerTarget = null;
  playerIsMoving = false;
  targetMarker = null;

  // 建立場景
  scene = new THREE.Scene();
  // 設定柔和天空淡藍背景色
  scene.background = new THREE.Color(0xC6ECFF);
  // 加入淡藍霧氣讓遠景水面與天空融合
  scene.fog = new THREE.Fog(0xC6ECFF, 75, 240);

  // 取得視窗寬高
  const w = window.innerWidth || 800;
  const h = window.innerHeight || 600;

  // 建立透視攝影機
  camera = new THREE.PerspectiveCamera(45, w / h, 0.1, 1000);

  // 建立 WebGL 渲染器並開啟反鋸齒
  renderer = new THREE.WebGLRenderer({ antialias: true });
  // 設定像素比
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  // 設定渲染尺寸
  renderer.setSize(w, h);
  // 設定色彩輸出
  renderer.outputEncoding = THREE.sRGBEncoding;
  // 開啟柔和陰影
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  // 固定在視窗底層
  renderer.domElement.style.position = 'fixed';
  renderer.domElement.style.top = '0px';
  renderer.domElement.style.left = '0px';
  renderer.domElement.style.zIndex = '0';
  // 加入網頁 body
  document.body.appendChild(renderer.domElement);

  // 設定燈光與柔和陰影
  setupLights();
  // 建立淡藍色波浪水面
  createWater();
  // 建立 3 塊方形平台與黃色欄杆橋
  createPlatformsAndBridges();
  // 建立多邊形樹、長椅、路燈、灌木、花朵與石頭裝飾
  populateProps();
  // 建立 5 個集章點與四選一數學考題（原本空心橘色圓圈）
  createStampPoints();
  // 建立玩家點擊地面時的目標光圈標記
  createTargetMarker();
  // 建立多點走路路人與騎腳踏車公仔
  createMovers();
}

// 設定環境光與平行光（產生柔和陰影）
function setupLights() {
  // 建立半球光
  const hemiLight = new THREE.HemisphereLight(0xffffff, 0x7CC4FA, 0.85);
  // 設定位置
  hemiLight.position.set(0, 65, 0);
  // 加入場景
  scene.add(hemiLight);

  // 建立平行光
  const dirLight = new THREE.DirectionalLight(0xFFF7E8, 0.98);
  // 設定在右上方
  dirLight.position.set(34, 52, 34);
  // 開啟投射陰影
  dirLight.castShadow = true;
  // 高解析度柔和陰影貼圖
  dirLight.shadow.mapSize.width = 2048;
  dirLight.shadow.mapSize.height = 2048;
  // 陰影可視範圍
  dirLight.shadow.camera.left = -45;
  dirLight.shadow.camera.right = 45;
  dirLight.shadow.camera.top = 45;
  dirLight.shadow.camera.bottom = -45;
  dirLight.shadow.camera.near = 5;
  dirLight.shadow.camera.far = 140;
  // 微調陰影偏移避免條紋
  dirLight.shadow.bias = -0.0005;
  // 加入場景
  scene.add(dirLight);
}

// 建立淡藍色水面（支援微弱波浪動畫）
function createWater() {
  // 建立具有足夠細分的平面幾何體以呈現柔和波浪
  const waterGeo = new THREE.PlaneGeometry(450, 450, 90, 90);
  // 儲存原始頂點座標供波浪計算使用
  waterBasePositions = waterGeo.attributes.position.array.slice();

  // 建立淡藍色標準材質
  const waterMat = new THREE.MeshStandardMaterial({
    // 清爽淡藍色水面
    color: 0x8AD4FF,
    // 表面粗糙度與微弱光澤
    roughness: 0.26,
    metalness: 0.08
  });

  // 建立水面網格
  waterMesh = new THREE.Mesh(waterGeo, waterMat);
  // 旋轉為水平
  waterMesh.rotation.x = -Math.PI / 2;
  // 高度設在 Y = 0
  waterMesh.position.y = 0;
  // 接收平台與物體的柔和陰影
  waterMesh.receiveShadow = true;
  // 加入場景
  scene.add(waterMesh);
}

// 每幀更新水面微弱波浪與平台周圍水波圈動畫
function updateWaterAnimation() {
  // 取得時間變數
  const t = performance.now() * 0.0022;

  // 更新水面頂點波浪起伏
  if (waterMesh && waterBasePositions) {
    const posAttr = waterMesh.geometry.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const bx = waterBasePositions[i * 3];
      const by = waterBasePositions[i * 3 + 1];
      const distSq = bx * bx + by * by;
      if (distSq < 3600) {
        const wave = Math.sin(bx * 0.22 + t) * 0.05 + Math.cos(by * 0.22 + t * 0.85) * 0.05;
        posAttr.setZ(i, wave);
      }
    }
    posAttr.needsUpdate = true;
    waterMesh.geometry.computeVertexNormals();
  }

  // 更新每座平台周圍的水波圈擴散呼吸效果
  rippleRings.forEach((ring, idx) => {
    const pulse = (Math.sin(t * 1.4 + idx * 1.2) + 1) * 0.5;
    const scale = 1.0 + pulse * 0.04;
    ring.scale.set(scale, scale, 1);
    ring.material.opacity = 0.45 - pulse * 0.22;
  });
}

// 建立單一方形平台（側面為黃黑斜條紋＋草地、步道、花朵與水波圈）並登記可行走區域
function buildPlatform(x, z, width, depth) {
  // 平台厚度
  const height = 1.2;
  // 方塊幾何體
  const geo = new THREE.BoxGeometry(width, height, depth);
  // 黃黑斜條紋貼圖
  const hazardTex = createHazardTexture();

  // 頂面材質
  const topMat = new THREE.MeshStandardMaterial({ color: 0xF5F7FA, roughness: 0.78 });
  // 底面材質
  const bottomMat = new THREE.MeshStandardMaterial({ color: 0x455A64, roughness: 0.85 });
  // 側面黃黑斜條紋材質
  const sideMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.55 });

  // 六面材質：[右, 左, 上, 下, 前, 後]
  const materials = [sideMat, sideMat, topMat, bottomMat, sideMat, sideMat];
  // 建立平台網格
  const platform = new THREE.Mesh(geo, materials);
  // 底部貼齊水面 Y=0
  platform.position.set(x, height / 2, z);
  // 接收陰影
  platform.receiveShadow = true;
  // 投射陰影
  platform.castShadow = true;
  // 加入場景
  scene.add(platform);

  // 平台頂面柔和草地內襯
  const lawnMat = new THREE.MeshStandardMaterial({ color: 0xCFF0DA, roughness: 0.85 });
  const lawnPatch = new THREE.Mesh(new THREE.BoxGeometry(width - 1.4, 0.03, depth - 1.4), lawnMat);
  lawnPatch.position.set(x, height + 0.015, z);
  lawnPatch.receiveShadow = true;
  scene.add(lawnPatch);

  // 平台對角線石板小徑
  const pathMat = new THREE.MeshStandardMaterial({ color: 0xFFF3D6, roughness: 0.75 });
  const pathDiag = new THREE.Mesh(new THREE.BoxGeometry(width * 0.78, 0.04, 1.7), pathMat);
  pathDiag.position.set(x, height + 0.02, z);
  pathDiag.rotation.y = Math.PI / 4;
  pathDiag.receiveShadow = true;
  scene.add(pathDiag);

  // 平台中央圓形小廣場裝飾
  const plaza = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 2.0, 0.045, 24), pathMat);
  plaza.position.set(x, height + 0.022, z);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // 彩色小花朵裝飾
  const flowerColors = [0xFF7EB6, 0xFFD166, 0xA0C4FF, 0xFF9EBB];
  const flowerOffsets = [
    [-width * 0.34, -depth * 0.16],
    [-width * 0.16, -depth * 0.34],
    [width * 0.34, depth * 0.16],
    [width * 0.16, depth * 0.34],
    [-width * 0.32, depth * 0.24],
    [width * 0.32, -depth * 0.24]
  ];
  flowerOffsets.forEach(([ox, oz], idx) => {
    const fGroup = new THREE.Group();
    fGroup.position.set(x + ox, height + 0.04, z + oz);
    const stem = new THREE.Mesh(
      new THREE.CylinderGeometry(0.03, 0.03, 0.22, 6),
      new THREE.MeshStandardMaterial({ color: 0x4CAF50, roughness: 0.8 })
    );
    stem.position.y = 0.11;
    fGroup.add(stem);

    const petal = new THREE.Mesh(
      new THREE.SphereGeometry(0.13, 10, 10),
      new THREE.MeshStandardMaterial({ color: flowerColors[idx % flowerColors.length], roughness: 0.5 })
    );
    petal.position.y = 0.24;
    petal.castShadow = true;
    fGroup.add(petal);

    scene.add(fGroup);
  });

  // 水面交接處水波圈
  const ringGeo = new THREE.RingGeometry(width * 0.495, width * 0.535, 4);
  const ringMat = new THREE.MeshBasicMaterial({
    color: 0xFFFFFF,
    transparent: true,
    opacity: 0.35,
    side: THREE.DoubleSide
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.rotation.x = -Math.PI / 2;
  ringMesh.rotation.z = Math.PI / 4;
  ringMesh.position.set(x, 0.03, z);
  scene.add(ringMesh);
  rippleRings.push(ringMesh);

  // 記錄可行走矩形區域
  walkableAreas.push({
    type: 'box',
    cx: x,
    cz: z,
    halfW: width / 2 - 0.45,
    halfD: depth / 2 - 0.45
  });
}

// 建立連接平台的橋樑與黃色欄杆，並登記可行走橋面區域
function buildBridge(x1, z1, x2, z2, width) {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const length = Math.hypot(dx, dz) + 0.8;
  const angle = Math.atan2(dx, dz);

  const bridgeGroup = new THREE.Group();
  const midX = (x1 + x2) / 2;
  const midZ = (z1 + z2) / 2;
  bridgeGroup.position.set(midX, 1.15, midZ);
  bridgeGroup.rotation.y = angle;

  const deck = new THREE.Mesh(
    new THREE.BoxGeometry(width, 0.24, length),
    new THREE.MeshStandardMaterial({ color: 0xDEB887, roughness: 0.72 })
  );
  deck.receiveShadow = true;
  deck.castShadow = true;
  bridgeGroup.add(deck);

  const railMat = new THREE.MeshStandardMaterial({ color: 0xFFD500, roughness: 0.38 });
  const sideOffset = width / 2 - 0.12;

  [-1, 1].forEach(side => {
    const topRail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.12, length), railMat);
    topRail.position.set(side * sideOffset, 0.92, 0);
    topRail.castShadow = true;
    bridgeGroup.add(topRail);

    const midRail = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, length), railMat);
    midRail.position.set(side * sideOffset, 0.5, 0);
    midRail.castShadow = true;
    bridgeGroup.add(midRail);

    const postCount = Math.max(2, Math.floor(length / 1.4));
    for (let i = 0; i <= postCount; i++) {
      const pz = -length / 2 + (length / postCount) * i;
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.94, 8), railMat);
      post.position.set(side * sideOffset, 0.47, pz);
      post.castShadow = true;
      bridgeGroup.add(post);
    }
  });

  scene.add(bridgeGroup);

  const dirX = Math.sin(angle);
  const dirZ = Math.cos(angle);
  const rightX = Math.cos(angle);
  const rightZ = -Math.sin(angle);
  walkableAreas.push({
    type: 'orientedBox',
    cx: midX,
    cz: midZ,
    dirX,
    dirZ,
    rightX,
    rightZ,
    halfLen: length / 2 + 0.9,
    halfWid: width / 2 - 0.35
  });
}

// 建立 3 塊方形平台與 2 座黃色欄杆連接橋
function createPlatformsAndBridges() {
  buildPlatform(-15, -15, 16, 16);
  buildPlatform(0, 0, 16, 16);
  buildPlatform(15, 15, 16, 16);

  buildBridge(-9.4, -9.4, -5.6, -5.6, 3.2);
  buildBridge(5.6, 5.6, 9.4, 9.4, 3.2);
}

// 建立多邊形樹木（圓柱樹幹 ＋ 三顆大小不同的綠色或紫色多面體球）並登記障礙物
function createTree(x, z, isPurple = false) {
  const treeGroup = new THREE.Group();
  treeGroup.position.set(x, 1.2, z);

  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.38, 2.4, 8),
    new THREE.MeshStandardMaterial({ color: 0x6D4C41, roughness: 0.9 })
  );
  trunk.position.y = 1.2;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  const palette = isPurple
    ? [0x9B59B6, 0x8E44AD, 0xBB8FCE]
    : [0x4CAF50, 0x388E3C, 0x81C784];

  const spheres = [
    { radius: 1.48, x: 0, y: 2.95, z: 0, color: palette[0] },
    { radius: 1.12, x: 0.82, y: 2.5, z: 0.45, color: palette[1] },
    { radius: 0.92, x: -0.75, y: 2.65, z: -0.48, color: palette[2] }
  ];

  spheres.forEach(s => {
    const leafGeo = new THREE.IcosahedronGeometry(s.radius, 0);
    const leafMat = new THREE.MeshStandardMaterial({
      color: s.color,
      roughness: 0.7,
      flatShading: true
    });
    const leaf = new THREE.Mesh(leafGeo, leafMat);
    leaf.position.set(s.x, s.y, s.z);
    leaf.rotation.set(s.x * 0.5, s.z * 0.5, 0);
    leaf.castShadow = true;
    leaf.receiveShadow = true;
    treeGroup.add(leaf);
  });

  scene.add(treeGroup);
  staticObstacles.push({ x, z, radius: 1.0 });
}

// 建立長椅（方塊椅面與椅背 + 圓柱椅腳與扶手）並登記障礙物
function createBench(x, z, rotY = 0) {
  const benchGroup = new THREE.Group();
  benchGroup.position.set(x, 1.2, z);
  benchGroup.rotation.y = rotY;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0xA0522D, roughness: 0.75 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0x37474F, roughness: 0.5 });

  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.14, 0.78), woodMat);
  seat.position.set(0, 0.5, 0);
  seat.castShadow = true;
  seat.receiveShadow = true;
  benchGroup.add(seat);

  const back = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.68, 0.12), woodMat);
  back.position.set(0, 0.86, -0.34);
  back.rotation.x = -0.18;
  back.castShadow = true;
  benchGroup.add(back);

  [-1.0, 1.0].forEach((ax) => {
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.74), woodMat);
    arm.position.set(ax, 0.72, 0);
    arm.castShadow = true;
    benchGroup.add(arm);
  });

  [[-0.85, -0.26], [0.85, -0.26], [-0.85, 0.26], [0.85, 0.26]].forEach(([lx, lz]) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.5, 8), legMat);
    leg.position.set(lx, 0.25, lz);
    leg.castShadow = true;
    benchGroup.add(leg);
  });

  scene.add(benchGroup);
  staticObstacles.push({ x, z, radius: 1.08 });
}

// 建立路燈（圓柱底座 + 圓柱燈柱 + 燈帽 + 球體發光燈罩）並登記障礙物
function createStreetLamp(x, z) {
  const lampGroup = new THREE.Group();
  lampGroup.position.set(x, 1.2, z);

  const metalMat = new THREE.MeshStandardMaterial({ color: 0x2C3E50, roughness: 0.45 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.38, 0.32, 12), metalMat);
  base.position.y = 0.16;
  base.castShadow = true;
  lampGroup.add(base);

  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.125, 3.7, 12), metalMat);
  pole.position.y = 1.85;
  pole.castShadow = true;
  lampGroup.add(pole);

  const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.5, 0.16, 14), metalMat);
  cap.position.y = 4.12;
  cap.castShadow = true;
  lampGroup.add(cap);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.38, 16, 16),
    new THREE.MeshStandardMaterial({
      color: 0xFFF9C4,
      emissive: 0xFFEE58,
      emissiveIntensity: 0.95
    })
  );
  bulb.position.y = 3.85;
  lampGroup.add(bulb);

  scene.add(lampGroup);
  staticObstacles.push({ x, z, radius: 0.58 });
}

// 建立平台邊角的小灌木與小石頭裝飾
function createIslandDecor(x, z, isRock = false) {
  if (isRock) {
    const rock = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.42, 0),
      new THREE.MeshStandardMaterial({ color: 0x90A4AE, roughness: 0.85, flatShading: true })
    );
    rock.position.set(x, 1.2 + 0.24, z);
    rock.castShadow = true;
    rock.receiveShadow = true;
    scene.add(rock);
    staticObstacles.push({ x, z, radius: 0.5 });
  } else {
    const bushMat = new THREE.MeshStandardMaterial({ color: 0x56C596, roughness: 0.75 });
    const bush1 = new THREE.Mesh(new THREE.SphereGeometry(0.36, 12, 12), bushMat);
    bush1.position.set(x, 1.2 + 0.25, z);
    bush1.castShadow = true;
    bush1.receiveShadow = true;
    scene.add(bush1);

    const bush2 = new THREE.Mesh(new THREE.SphereGeometry(0.26, 10, 10), bushMat);
    bush2.position.set(x + 0.26, 1.2 + 0.18, z + 0.12);
    bush2.castShadow = true;
    scene.add(bush2);
    staticObstacles.push({ x, z, radius: 0.52 });
  }
}

// 在放大後的 3 塊平台上配置多邊形樹、長椅、路燈與裝飾
function populateProps() {
  // 平台 1
  createTree(-20.2, -19.5, false);
  createTree(-9.8, -20.2, true);
  createTree(-20.5, -10.2, true);
  createBench(-19.2, -13.5, Math.PI / 4);
  createStreetLamp(-10.5, -11.2);
  createIslandDecor(-12.2, -19.8, false);
  createIslandDecor(-10.2, -20.8, true);

  // 平台 2
  createTree(-5.8, 5.6, true);
  createTree(5.6, -5.8, false);
  createBench(-5.5, -4.8, Math.PI / 4);
  createStreetLamp(5.2, 4.2);
  createIslandDecor(6.2, 6.0, true);
  createIslandDecor(-6.2, -6.0, false);

  // 平台 3
  createTree(20.2, 10.5, false);
  createTree(19.8, 20.2, true);
  createTree(10.5, 20.2, false);
  createBench(11.5, 19.2, -Math.PI / 4);
  createStreetLamp(11.2, 10.5);
  createIslandDecor(20.6, 15.2, false);
  createIslandDecor(15.2, 20.6, true);
}

// 建立 5 個集章點（原本為空心橘色圓圈，答對後變為實心橘色圓圈）與四選一數學題目
function createStampPoints() {
  // 5 個集章點座標與四選一數學選擇題資料
  const quizConfigs = [
    {
      id: 1,
      x: -15.0,
      z: -15.0,
      question: '第 1 關： 18 + 27 等於多少？',
      options: ['43', '45', '47', '35'],
      answerIndex: 1
    },
    {
      id: 2,
      x: -11.0,
      z: -11.0,
      question: '第 2 關： 9 × 6 等於多少？',
      options: ['48', '52', '54', '63'],
      answerIndex: 2
    },
    {
      id: 3,
      x: 3.5,
      z: -2.5,
      question: '第 3 關： 84 − 39 等於多少？',
      options: ['45', '55', '41', '49'],
      answerIndex: 0
    },
    {
      id: 4,
      x: -3.5,
      z: 3.5,
      question: '第 4 關： 72 ÷ 8 等於多少？',
      options: ['7', '8', '9', '6'],
      answerIndex: 1
    },
    {
      id: 5,
      x: 15.0,
      z: 15.0,
      question: '第 5 關： (12 + 8) × 3 等於多少？',
      options: ['36', '44', '50', '60'],
      answerIndex: 3
    }
  ];

  // 橘色材質設定
  const orangeColor = 0xFF7A00;

  quizConfigs.forEach((cfg) => {
    const group = new THREE.Group();
    group.position.set(cfg.x, 1.24, cfg.z);

    // 原本的空心橘色圓圈（外環）
    const hollowGeo = new THREE.RingGeometry(0.62, 0.86, 32);
    const hollowMat = new THREE.MeshBasicMaterial({
      color: orangeColor,
      side: THREE.DoubleSide
    });
    const hollowCircle = new THREE.Mesh(hollowGeo, hollowMat);
    hollowCircle.rotation.x = -Math.PI / 2;
    hollowCircle.position.y = 0.01;
    group.add(hollowCircle);

    // 答對後才顯示的實心橘色圓圈（內填滿圓盤）
    const solidGeo = new THREE.CircleGeometry(0.84, 32);
    const solidMat = new THREE.MeshBasicMaterial({
      color: orangeColor,
      side: THREE.DoubleSide
    });
    const solidCircle = new THREE.Mesh(solidGeo, solidMat);
    solidCircle.rotation.x = -Math.PI / 2;
    solidCircle.position.y = 0.015;
    solidCircle.visible = false;
    group.add(solidCircle);

    scene.add(group);

    stampPoints.push({
      id: cfg.id,
      x: cfg.x,
      z: cfg.z,
      question: cfg.question,
      options: cfg.options,
      answerIndex: cfg.answerIndex,
      completed: false,
      triggeredOnce: false,
      group,
      hollowCircle,
      solidCircle
    });
  });
}

// 將指定集章點切換為已答對狀態（原本地點改為實心橘色圓圈）
function markStampCompleted(stampObj) {
  if (!stampObj) return;
  stampObj.completed = true;
  if (stampObj.solidCircle) {
    stampObj.solidCircle.visible = true;
  }
}

// 每幀更新空心橘色圓圈微幅呼吸提示動畫
function updateStampPointsAnimation() {
  const t = performance.now() * 0.003;
  stampPoints.forEach((sp, idx) => {
    if (!sp.completed && sp.hollowCircle) {
      const s = 1.0 + Math.sin(t + idx) * 0.06;
      sp.hollowCircle.scale.set(s, s, 1);
    }
  });
}

// 取得目前已完成集章的數量
function getCompletedStampCount() {
  return stampPoints.filter((s) => s.completed).length;
}

// 建立玩家點擊地面移動時的 3D 目標光圈標記
function createTargetMarker() {
  const geo = new THREE.RingGeometry(0.28, 0.5, 24);
  const mat = new THREE.MeshBasicMaterial({
    color: 0x2563EB,
    transparent: true,
    opacity: 0.8,
    side: THREE.DoubleSide
  });
  targetMarker = new THREE.Mesh(geo, mat);
  targetMarker.rotation.x = -Math.PI / 2;
  targetMarker.position.set(0, 1.25, 0);
  targetMarker.visible = false;
  scene.add(targetMarker);
}

// 建立超可愛精緻的「球頭＋膠囊身體與手腳」角色（頭身比約 1:1.5，立體五官、蓬鬆髮型、帽子、背包、鞋子與寵物）
function createCuteCapsulePerson(opts) {
  const shirtColor = opts.shirtColor || 0x4FC3F7;
  const hairColor = opts.hairColor || 0x4E342E;
  const skinColor = opts.skinColor || 0xFFE6CC;
  const pantsColor = opts.pantsColor || 0x37474F;
  const hasHat = Boolean(opts.hasHat);
  const hatColor = opts.hatColor || 0xFF7043;
  const hasBackpack = Boolean(opts.hasBackpack);
  const backpackColor = opts.backpackColor || 0x8D6E63;
  const hasPet = Boolean(opts.hasPet);
  const petColor = opts.petColor || 0xFFB74D;

  const root = new THREE.Group();

  const headRadius = 0.42;
  const bodyRadius = 0.21;
  const bodyCylLen = 0.52;
  const legRadius = 0.095;
  const legCylLen = 0.24;
  const armRadius = 0.082;
  const armCylLen = 0.24;

  const hipY = 0.44;
  const shoulderY = hipY + 0.52;
  const headY = shoulderY + 0.54;

  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.65 });
  const skinMat = new THREE.MeshStandardMaterial({ color: skinColor, roughness: 0.48 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: pantsColor, roughness: 0.7 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0xFFFFFF, roughness: 0.35 });
  const soleMat = new THREE.MeshStandardMaterial({ color: 0xFF6F61, roughness: 0.5 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xFF8FA3, transparent: true, opacity: 0.85 });

  const torso = buildCapsuleMesh(bodyRadius, bodyCylLen, shirtMat);
  torso.position.set(0, hipY + 0.24, 0);
  root.add(torso);

  const collar = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 10, 18), shoeMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, shoulderY - 0.04, 0.02);
  collar.castShadow = true;
  root.add(collar);

  [shoulderY - 0.18, shoulderY - 0.3].forEach((by) => {
    const btn = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 8), shoeMat);
    btn.position.set(0, by, bodyRadius * 0.98);
    root.add(btn);
  });

  const headGroup = new THREE.Group();
  headGroup.position.set(0, headY, 0);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 24, 24), skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius * 1.055, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
    hairMat
  );
  hairMesh.rotation.x = -0.2;
  hairMesh.castShadow = true;
  headGroup.add(hairMesh);

  [-1, 1].forEach((side) => {
    const sideHair = new THREE.Mesh(new THREE.SphereGeometry(0.145, 14, 14), hairMat);
    sideHair.position.set(side * (headRadius * 0.88), 0.04, -0.02);
    sideHair.castShadow = true;
    headGroup.add(sideHair);
  });

  [-0.2, -0.07, 0.07, 0.2].forEach((bx, i) => {
    const bang = new THREE.Mesh(new THREE.SphereGeometry(0.105, 12, 12), hairMat);
    bang.position.set(bx, headRadius * 0.54 - (i % 2) * 0.025, headRadius * 0.8);
    bang.castShadow = true;
    headGroup.add(bang);
  });

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1A202C, roughness: 0.15 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
  [-0.15, 0.15].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 14, 14), eyeMat);
    eye.position.set(ex, -0.01, headRadius * 0.93);
    headGroup.add(eye);

    const glint1 = new THREE.Mesh(new THREE.SphereGeometry(0.025, 8, 8), glintMat);
    glint1.position.set(ex + 0.022, 0.018, headRadius * 0.985);
    headGroup.add(glint1);

    const glint2 = new THREE.Mesh(new THREE.SphereGeometry(0.012, 8, 8), glintMat);
    glint2.position.set(ex - 0.02, -0.022, headRadius * 0.985);
    headGroup.add(glint2);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 12), blushMat);
    blush.scale.set(1.2, 0.75, 0.25);
    blush.position.set(ex * 1.22, -0.1, headRadius * 0.92);
    blush.rotation.y = ex < 0 ? -0.25 : 0.25;
    headGroup.add(blush);
  });

  const mouthMat = new THREE.MeshBasicMaterial({ color: 0xE05A47 });
  const smile = new THREE.Mesh(new THREE.TorusGeometry(0.056, 0.017, 10, 16, Math.PI), mouthMat);
  smile.rotation.x = Math.PI;
  smile.position.set(0, -0.105, headRadius * 0.96);
  headGroup.add(smile);

  if (hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.45 });
    const badgeMat = new THREE.MeshStandardMaterial({ color: 0xFFF176, roughness: 0.35 });

    const hatCrown = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.32, 0.22, 18), hatMat);
    hatCrown.position.set(0, headRadius * 0.93, 0.03);
    hatCrown.rotation.x = -0.15;
    hatCrown.castShadow = true;
    headGroup.add(hatCrown);

    const hatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.44, 0.04, 20), hatMat);
    hatBrim.position.set(0, headRadius * 0.83, 0.1);
    hatBrim.castShadow = true;
    headGroup.add(hatBrim);

    const badge = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), badgeMat);
    badge.position.set(0, headRadius * 0.96, 0.32);
    headGroup.add(badge);

    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.1, 14, 14), shoeMat);
    pom.position.set(0, headRadius * 1.24, 0.01);
    pom.castShadow = true;
    headGroup.add(pom);
  }

  let nameSprite = null;
  if (opts.nickname) {
    nameSprite = createNicknameSprite(opts.nickname);
    nameSprite.position.set(0, headRadius + 0.56, 0);
    headGroup.add(nameSprite);
  }

  root.add(headGroup);

  if (hasBackpack) {
    const packMat = new THREE.MeshStandardMaterial({ color: backpackColor, roughness: 0.7 });
    const pocketMat = new THREE.MeshStandardMaterial({ color: 0xFFE082, roughness: 0.55 });
    const buckleMat = new THREE.MeshStandardMaterial({ color: 0xFFD54F, roughness: 0.35 });

    const packBody = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.46, 0.2), packMat);
    packBody.position.set(0, shoulderY - 0.22, -bodyRadius - 0.08);
    packBody.castShadow = true;
    root.add(packBody);

    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.2, 0.07), pocketMat);
    pocket.position.set(0, shoulderY - 0.28, -bodyRadius - 0.18);
    pocket.castShadow = true;
    root.add(pocket);

    const buckle = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.03), buckleMat);
    buckle.position.set(0, shoulderY - 0.22, -bodyRadius - 0.215);
    root.add(buckle);

    [-0.13, 0.13].forEach((sx) => {
      const strap = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.4, 0.055), packMat);
      strap.position.set(sx, shoulderY - 0.22, 0.01);
      root.add(strap);
    });
  }

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-bodyRadius - 0.04, shoulderY - 0.05, 0);
  const leftArmMesh = buildCapsuleMesh(armRadius, armCylLen, shirtMat);
  leftArmMesh.position.set(0, -(armCylLen / 2 + armRadius * 0.6), 0);
  leftArmPivot.add(leftArmMesh);
  const leftHand = new THREE.Mesh(new THREE.SphereGeometry(armRadius * 1.05, 10, 10), skinMat);
  leftHand.position.set(0, -(armCylLen + armRadius * 0.8), 0);
  leftHand.castShadow = true;
  leftArmPivot.add(leftHand);
  root.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(bodyRadius + 0.04, shoulderY - 0.05, 0);
  const rightArmMesh = buildCapsuleMesh(armRadius, armCylLen, shirtMat);
  rightArmMesh.position.set(0, -(armCylLen / 2 + armRadius * 0.6), 0);
  rightArmPivot.add(rightArmMesh);
  const rightHand = new THREE.Mesh(new THREE.SphereGeometry(armRadius * 1.05, 10, 10), skinMat);
  rightHand.position.set(0, -(armCylLen + armRadius * 0.8), 0);
  rightHand.castShadow = true;
  rightArmPivot.add(rightHand);
  root.add(rightArmPivot);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.11, hipY, 0);
  const leftLegMesh = buildCapsuleMesh(legRadius, legCylLen, pantsMat);
  leftLegMesh.position.set(0, -(legCylLen / 2 + legRadius * 0.5), 0);
  leftLegPivot.add(leftLegMesh);
  const leftShoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.27), shoeMat);
  leftShoe.position.set(0, -(legCylLen + legRadius * 0.75), 0.04);
  leftShoe.castShadow = true;
  leftLegPivot.add(leftShoe);
  const leftSole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.28), soleMat);
  leftSole.position.set(0, -(legCylLen + legRadius * 0.75) - 0.045, 0.04);
  leftLegPivot.add(leftSole);
  root.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.11, hipY, 0);
  const rightLegMesh = buildCapsuleMesh(legRadius, legCylLen, pantsMat);
  rightLegMesh.position.set(0, -(legCylLen / 2 + legRadius * 0.5), 0);
  rightLegPivot.add(rightLegMesh);
  const rightShoe = new THREE.Mesh(new THREE.BoxGeometry(0.19, 0.08, 0.27), shoeMat);
  rightShoe.position.set(0, -(legCylLen + legRadius * 0.75), 0.04);
  rightShoe.castShadow = true;
  rightLegPivot.add(rightShoe);
  const rightSole = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.03, 0.28), soleMat);
  rightSole.position.set(0, -(legCylLen + legRadius * 0.75) - 0.045, 0.04);
  rightLegPivot.add(rightSole);
  root.add(rightLegPivot);

  let petGroup = null;
  if (hasPet) {
    petGroup = new THREE.Group();
    const petMat = new THREE.MeshStandardMaterial({ color: petColor, roughness: 0.6 });
    const petBody = buildCapsuleMesh(0.12, 0.24, petMat);
    petBody.rotation.x = Math.PI / 2;
    petBody.position.set(0, 0.17, 0);
    petGroup.add(petBody);

    const petHead = new THREE.Mesh(new THREE.SphereGeometry(0.165, 16, 16), petMat);
    petHead.position.set(0, 0.3, 0.15);
    petHead.castShadow = true;
    petGroup.add(petHead);

    [-0.065, 0.065].forEach((px) => {
      const pEye = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), eyeMat);
      pEye.position.set(px, 0.32, 0.3);
      petGroup.add(pEye);

      const pGlint = new THREE.Mesh(new THREE.SphereGeometry(0.012, 6, 6), glintMat);
      pGlint.position.set(px + 0.01, 0.33, 0.325);
      petGroup.add(pGlint);
    });

    const nose = new THREE.Mesh(new THREE.SphereGeometry(0.032, 10, 10), blushMat);
    nose.position.set(0, 0.28, 0.315);
    petGroup.add(nose);

    [-0.095, 0.095].forEach((px) => {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.13, 0.065), petMat);
      ear.position.set(px, 0.44, 0.15);
      ear.rotation.z = px < 0 ? 0.22 : -0.22;
      ear.castShadow = true;
      petGroup.add(ear);
    });

    const tail = buildCapsuleMesh(0.04, 0.16, petMat);
    tail.position.set(0, 0.27, -0.17);
    tail.rotation.x = -0.65;
    petGroup.add(tail);

    petGroup.position.set(-0.65, 0, -0.55);
    scene.add(petGroup);
  }

  return {
    root,
    leftArmPivot,
    rightArmPivot,
    leftLegPivot,
    rightLegPivot,
    petGroup,
    nameSprite
  };
}

// 根據玩家自訂設定建立玩家角色並放在中央平台出發點
function spawnPlayer(config) {
  if (playerRig) {
    if (playerRig.root && playerRig.root.parent) {
      playerRig.root.parent.remove(playerRig.root);
    }
    if (playerRig.petGroup && playerRig.petGroup.parent) {
      playerRig.petGroup.parent.remove(playerRig.petGroup);
    }
  }

  playerNickname = config.nickname || '玩家';

  playerRig = createCuteCapsulePerson({
    nickname: playerNickname,
    shirtColor: config.shirtColor,
    hairColor: config.hairColor,
    hasHat: config.hasHat,
    hatColor: config.hatColor,
    hasBackpack: config.hasBackpack,
    backpackColor: 0x8D6E63,
    hasPet: config.hasPet,
    petColor: 0xFFB74D
  });

  playerRig.root.position.set(0, 1.2, 0);
  scene.add(playerRig.root);

  playerTarget = null;
  playerIsMoving = false;
  playerStarted = true;
}

// 檢查某個 (x, z) 座標是否落在可行走區域（平台或橋樑上，而非水面）
function isPositionWalkable(x, z) {
  for (let i = 0; i < walkableAreas.length; i++) {
    const area = walkableAreas[i];
    if (area.type === 'box') {
      if (Math.abs(x - area.cx) <= area.halfW && Math.abs(z - area.cz) <= area.halfD) {
        return true;
      }
    } else if (area.type === 'orientedBox') {
      const relX = x - area.cx;
      const relZ = z - area.cz;
      const along = Math.abs(relX * area.dirX + relZ * area.dirZ);
      const across = Math.abs(relX * area.rightX + relZ * area.rightZ);
      if (along <= area.halfLen && across <= area.halfWid) {
        return true;
      }
    }
  }
  return false;
}

// 解析玩家滑鼠點擊畫面座標（ndcX, ndcY 範圍 -1~1），設定玩家前往的合法目標點
function setPlayerTargetFromScreen(ndcX, ndcY) {
  // 正在作答考題時不允許點擊移動
  if (!playerStarted || !camera || !scene || !playerRig || isQuizOpen) return;

  const raycaster = new THREE.Raycaster();
  raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), camera);

  const groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -1.2);
  const hitPoint = new THREE.Vector3();
  const hit = raycaster.ray.intersectPlane(groundPlane, hitPoint);
  if (!hit) return;

  if (!isPositionWalkable(hitPoint.x, hitPoint.z)) {
    const stepVec = new THREE.Vector3(-hitPoint.x, 0, -hitPoint.z);
    const totalLen = stepVec.length();
    if (totalLen < 0.01) return;
    stepVec.normalize();

    let foundValid = null;
    for (let d = 0.5; d <= totalLen; d += 0.5) {
      const testX = hitPoint.x + stepVec.x * d;
      const testZ = hitPoint.z + stepVec.z * d;
      if (isPositionWalkable(testX, testZ)) {
        foundValid = new THREE.Vector3(testX, 1.2, testZ);
        break;
      }
    }

    if (!foundValid) return;
    playerTarget = foundValid;
  } else {
    playerTarget = new THREE.Vector3(hitPoint.x, 1.2, hitPoint.z);
  }

  const playerRadius = 0.42;
  for (let i = 0; i < staticObstacles.length; i++) {
    const obs = staticObstacles[i];
    const dx = playerTarget.x - obs.x;
    const dz = playerTarget.z - obs.z;
    const dist = Math.hypot(dx, dz);
    const minDist = obs.radius + playerRadius;
    if (dist < minDist) {
      const nx = dist > 0.001 ? dx / dist : 1;
      const nz = dist > 0.001 ? dz / dist : 0;
      const candidateX = obs.x + nx * minDist;
      const candidateZ = obs.z + nz * minDist;
      if (isPositionWalkable(candidateX, candidateZ)) {
        playerTarget.x = candidateX;
        playerTarget.z = candidateZ;
      }
    }
  }

  playerIsMoving = true;
  if (targetMarker) {
    targetMarker.position.set(playerTarget.x, 1.25, playerTarget.z);
    targetMarker.visible = true;
  }
}

// 檢查玩家是否走到尚未完成的集章點附近，若靠近則觸發四選一數學考題
function checkStampProximity() {
  if (!playerStarted || !playerRig || isQuizOpen) return;

  const pos = playerRig.root.position;
  for (let i = 0; i < stampPoints.length; i++) {
    const sp = stampPoints[i];
    if (sp.completed) continue;

    const d = Math.hypot(pos.x - sp.x, pos.z - sp.z);
    if (d <= 1.25 && !sp.triggeredOnce) {
      // 停止玩家繼續移動並開啟數學選擇題視窗
      sp.triggeredOnce = true;
      playerIsMoving = false;
      playerTarget = null;
      if (targetMarker) targetMarker.visible = false;
      activeStampPoint = sp;
      if (typeof openMathQuizModal === 'function') {
        openMathQuizModal(sp);
      }
      break;
    } else if (d > 1.8) {
      // 離開集章點一段距離後重設觸發旗標，方便再次挑戰
      sp.triggeredOnce = false;
    }
  }
}

// 每幀更新玩家角色移動、碰撞阻擋（水面、人、樹、物品）、集章觸發與走路擺動動畫
function updatePlayer() {
  if (!playerStarted || !playerRig) return;

  if (playerRig.nameSprite && camera) {
    playerRig.nameSprite.quaternion.copy(camera.quaternion);
  }

  const pos = playerRig.root.position;
  const speed = 0.095;
  const playerRadius = 0.42;

  if (!isQuizOpen && playerIsMoving && playerTarget) {
    const dx = playerTarget.x - pos.x;
    const dz = playerTarget.z - pos.z;
    const dist = Math.hypot(dx, dz);

    if (dist < 0.14) {
      playerIsMoving = false;
      playerTarget = null;
      if (targetMarker) targetMarker.visible = false;
    } else {
      const dirX = dx / dist;
      const dirZ = dz / dist;
      const nextX = pos.x + dirX * speed;
      const nextZ = pos.z + dirZ * speed;

      if (!isPositionWalkable(nextX, nextZ)) {
        playerIsMoving = false;
        playerTarget = null;
        if (targetMarker) targetMarker.visible = false;
      } else {
        pos.x = nextX;
        pos.z = nextZ;
        playerRig.root.lookAt(playerTarget.x, pos.y, playerTarget.z);
      }
    }
  }

  for (let i = 0; i < staticObstacles.length; i++) {
    const obs = staticObstacles[i];
    const ox = pos.x - obs.x;
    const oz = pos.z - obs.z;
    const oDist = Math.hypot(ox, oz);
    const minDist = obs.radius + playerRadius;
    if (oDist < minDist && oDist > 0.0001) {
      const push = minDist - oDist;
      const pushX = pos.x + (ox / oDist) * push;
      const pushZ = pos.z + (oz / oDist) * push;
      if (isPositionWalkable(pushX, pushZ)) {
        pos.x = pushX;
        pos.z = pushZ;
      }
    }
  }

  for (let i = 0; i < movers.length; i++) {
    const mPos = movers[i].rig.root.position;
    const mx = pos.x - mPos.x;
    const mz = pos.z - mPos.z;
    const mDist = Math.hypot(mx, mz);
    const minPersonDist = 0.85;
    if (mDist < minPersonDist && mDist > 0.0001) {
      const push = minPersonDist - mDist;
      const pushX = pos.x + (mx / mDist) * push;
      const pushZ = pos.z + (mz / mDist) * push;
      if (isPositionWalkable(pushX, pushZ)) {
        pos.x = pushX;
        pos.z = pushZ;
      }
    }
  }

  // 檢查是否靠近未完成集章點
  checkStampProximity();

  if (!isQuizOpen && playerIsMoving) {
    playerMovePhase += 0.18;
    const swing = Math.sin(playerMovePhase) * 0.65;
    playerRig.leftLegPivot.rotation.x = swing;
    playerRig.rightLegPivot.rotation.x = -swing;
    playerRig.leftArmPivot.rotation.x = -swing * 0.85;
    playerRig.rightArmPivot.rotation.x = swing * 0.85;
    pos.y = 1.2 + Math.abs(Math.cos(playerMovePhase)) * 0.04;
  } else {
    playerRig.leftLegPivot.rotation.x *= 0.75;
    playerRig.rightLegPivot.rotation.x *= 0.75;
    playerRig.leftArmPivot.rotation.x *= 0.75;
    playerRig.rightArmPivot.rotation.x *= 0.75;
    pos.y = 1.2;
  }

  if (playerRig.petGroup) {
    const backOffset = new THREE.Vector3(-0.55, 0, -0.65).applyQuaternion(playerRig.root.quaternion);
    const petX = pos.x + backOffset.x;
    const petZ = pos.z + backOffset.z;
    if (isPositionWalkable(petX, petZ)) {
      playerRig.petGroup.position.x = petX;
      playerRig.petGroup.position.z = petZ;
    }
    const bounceSpeed = (!isQuizOpen && playerIsMoving) ? 0.25 : 0.08;
    playerRig.petGroup.position.y = 1.2 + Math.abs(Math.sin(performance.now() * 0.008 * bounceSpeed * 12)) * 0.07;
    playerRig.petGroup.rotation.y = playerRig.root.rotation.y;
  }
}

// 建立坐在腳踏車上的精緻可愛公仔（雙手在前面握把手，雙腳用 sin 作腳踏板）
function createCyclistFigure(shirtColor, hairColor, hasHat, hatColor) {
  const bikeGroup = new THREE.Group();

  const frameMat = new THREE.MeshStandardMaterial({ color: 0xEF5350, roughness: 0.38 });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.85 });
  const metalMat = new THREE.MeshStandardMaterial({ color: 0xCFD8DC, roughness: 0.32 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x6D4C41, roughness: 0.7 });

  const wheelRadius = 0.36;
  const frontWheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.09, 18), tireMat);
  frontWheel.rotation.z = Math.PI / 2;
  frontWheel.position.set(0, wheelRadius, 0.68);
  frontWheel.castShadow = true;
  bikeGroup.add(frontWheel);

  const frontHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), metalMat);
  frontHub.rotation.z = Math.PI / 2;
  frontHub.position.set(0, wheelRadius, 0.68);
  bikeGroup.add(frontHub);

  const backWheel = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.09, 18), tireMat);
  backWheel.rotation.z = Math.PI / 2;
  backWheel.position.set(0, wheelRadius, -0.68);
  backWheel.castShadow = true;
  bikeGroup.add(backWheel);

  const backHub = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.1, 12), metalMat);
  backHub.rotation.z = Math.PI / 2;
  backHub.position.set(0, wheelRadius, -0.68);
  bikeGroup.add(backHub);

  const mainBeam = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.35), frameMat);
  mainBeam.position.set(0, 0.56, 0);
  mainBeam.castShadow = true;
  bikeGroup.add(mainBeam);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.08, 0.3), seatMat);
  saddle.position.set(0, 0.68, -0.14);
  saddle.castShadow = true;
  bikeGroup.add(saddle);

  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.45, 8), metalMat);
  stem.position.set(0, 0.78, 0.52);
  bikeGroup.add(stem);

  const handleBar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.06, 0.06), metalMat);
  handleBar.position.set(0, 0.98, 0.52);
  handleBar.castShadow = true;
  bikeGroup.add(handleBar);

  [-0.33, 0.33].forEach((gx) => {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.12, 10), seatMat);
    grip.rotation.z = Math.PI / 2;
    grip.position.set(gx, 0.98, 0.52);
    bikeGroup.add(grip);
  });

  const crankRadius = 0.16;

  const riderRoot = new THREE.Group();
  riderRoot.position.set(0, 0.68, -0.12);

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xFFE6CC, roughness: 0.48 });
  const shirtMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.55 });
  const hairMat = new THREE.MeshStandardMaterial({ color: hairColor, roughness: 0.65 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x37474F, roughness: 0.7 });
  const blushMat = new THREE.MeshBasicMaterial({ color: 0xFF8FA3, transparent: true, opacity: 0.85 });

  const torso = buildCapsuleMesh(0.19, 0.54, shirtMat);
  torso.position.set(0, 0.25, 0.05);
  torso.rotation.x = 0.25;
  riderRoot.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.92, 0.14);

  const headMesh = new THREE.Mesh(new THREE.SphereGeometry(0.38, 22, 22), skinMat);
  headMesh.castShadow = true;
  headGroup.add(headMesh);

  const hairMesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.398, 22, 18, 0, Math.PI * 2, 0, Math.PI * 0.65),
    hairMat
  );
  hairMesh.rotation.x = -0.2;
  hairMesh.castShadow = true;
  headGroup.add(hairMesh);

  [-0.17, 0, 0.17].forEach((bx) => {
    const bang = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), hairMat);
    bang.position.set(bx, 0.21, 0.32);
    headGroup.add(bang);
  });

  const eyeMat = new THREE.MeshStandardMaterial({ color: 0x1A202C, roughness: 0.15 });
  const glintMat = new THREE.MeshBasicMaterial({ color: 0xFFFFFF });
  [-0.13, 0.13].forEach((ex) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.058, 12, 12), eyeMat);
    eye.position.set(ex, -0.01, 0.355);
    headGroup.add(eye);

    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.02, 8, 8), glintMat);
    glint.position.set(ex + 0.018, 0.015, 0.395);
    headGroup.add(glint);

    const blush = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 10), blushMat);
    blush.scale.set(1.2, 0.75, 0.25);
    blush.position.set(ex * 1.22, -0.09, 0.345);
    blush.rotation.y = ex < 0 ? -0.22 : 0.22;
    headGroup.add(blush);
  });

  if (hasHat) {
    const hatMat = new THREE.MeshStandardMaterial({ color: hatColor, roughness: 0.45 });
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.27, 0.2, 16), hatMat);
    crown.position.set(0, 0.35, 0.02);
    crown.rotation.x = -0.15;
    crown.castShadow = true;
    headGroup.add(crown);
  }

  riderRoot.add(headGroup);

  const leftShoulderWorld = new THREE.Vector3(-0.23, 0.54, 0.14);
  const rightShoulderWorld = new THREE.Vector3(0.23, 0.54, 0.14);

  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.copy(leftShoulderWorld);
  const leftArmCapsule = buildCapsuleMesh(0.072, 0.38, shirtMat);
  leftArmCapsule.rotation.x = Math.PI / 2;
  leftArmCapsule.position.set(0, -0.04, 0.22);
  leftArmPivot.add(leftArmCapsule);
  riderRoot.add(leftArmPivot);

  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.copy(rightShoulderWorld);
  const rightArmCapsule = buildCapsuleMesh(0.072, 0.38, shirtMat);
  rightArmCapsule.rotation.x = Math.PI / 2;
  rightArmCapsule.position.set(0, -0.04, 0.22);
  rightArmPivot.add(rightArmCapsule);
  riderRoot.add(rightArmPivot);

  const leftHipLocal = new THREE.Vector3(-0.11, 0.02, 0.02);
  const rightHipLocal = new THREE.Vector3(0.11, 0.02, 0.02);

  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.copy(leftHipLocal);
  const leftLegCapsule = buildCapsuleMesh(0.08, 0.32, pantsMat);
  leftLegCapsule.position.set(0, -0.18, 0.06);
  leftLegPivot.add(leftLegCapsule);
  riderRoot.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.copy(rightHipLocal);
  const rightLegCapsule = buildCapsuleMesh(0.08, 0.32, pantsMat);
  rightLegCapsule.position.set(0, -0.18, 0.06);
  rightLegPivot.add(rightLegCapsule);
  riderRoot.add(rightLegPivot);

  bikeGroup.add(riderRoot);

  return {
    root: bikeGroup,
    leftLegPivot,
    rightLegPivot,
    crankRadius
  };
}

// 建立多個多點巡邏走路路人與騎腳踏車公仔
function createMovers() {
  const walkerA = createCuteCapsulePerson({
    shirtColor: 0xFF7043,
    hairColor: 0x3E2723,
    hasHat: true,
    hatColor: 0x29B6F6,
    hasBackpack: true,
    backpackColor: 0x8D6E63,
    hasPet: false
  });
  const waypointsA = [
    new THREE.Vector3(-17, 1.2, -16),
    new THREE.Vector3(-8, 1.2, -8),
    new THREE.Vector3(-2, 1.2, -2),
    new THREE.Vector3(3, 1.2, 3),
    new THREE.Vector3(-4, 1.2, 2)
  ];
  walkerA.root.position.copy(waypointsA[0]);
  scene.add(walkerA.root);
  movers.push({
    type: 'walker',
    rig: walkerA,
    waypoints: waypointsA,
    waypointIndex: 1,
    speed: 0.036,
    phase: 0
  });

  const walkerB = createCuteCapsulePerson({
    shirtColor: 0x66BB6A,
    hairColor: 0x1A237E,
    hasHat: false,
    hasBackpack: false,
    hasPet: true,
    petColor: 0xFFB74D
  });
  const waypointsB = [
    new THREE.Vector3(17, 1.2, 17),
    new THREE.Vector3(11, 1.2, 11),
    new THREE.Vector3(18, 1.2, 11),
    new THREE.Vector3(11, 1.2, 18)
  ];
  walkerB.root.position.copy(waypointsB[0]);
  scene.add(walkerB.root);
  movers.push({
    type: 'walker',
    rig: walkerB,
    waypoints: waypointsB,
    waypointIndex: 1,
    speed: 0.032,
    phase: 2.1
  });

  const walkerC = createCuteCapsulePerson({
    shirtColor: 0xAB47BC,
    hairColor: 0x5D4037,
    hasHat: true,
    hatColor: 0xFFEE58,
    hasBackpack: false,
    hasPet: true,
    petColor: 0xF48FB1
  });
  const waypointsC = [
    new THREE.Vector3(-11, 1.2, -17.5),
    new THREE.Vector3(-17.5, 1.2, -11),
    new THREE.Vector3(-8, 1.2, -8),
    new THREE.Vector3(-1, 1.2, -1)
  ];
  walkerC.root.position.copy(waypointsC[0]);
  scene.add(walkerC.root);
  movers.push({
    type: 'walker',
    rig: walkerC,
    waypoints: waypointsC,
    waypointIndex: 1,
    speed: 0.034,
    phase: 4.2
  });

  const cyclist1 = createCyclistFigure(0x29B6F6, 0x3E2723, true, 0xFFA726);
  const bikeWaypoints1 = [
    new THREE.Vector3(-15, 1.2, -15),
    new THREE.Vector3(0, 1.2, 0),
    new THREE.Vector3(15, 1.2, 15),
    new THREE.Vector3(0, 1.2, 0)
  ];
  cyclist1.root.position.copy(bikeWaypoints1[0]);
  scene.add(cyclist1.root);
  movers.push({
    type: 'cyclist',
    rig: cyclist1,
    waypoints: bikeWaypoints1,
    waypointIndex: 1,
    speed: 0.075,
    phase: 0
  });

  const cyclist2 = createCyclistFigure(0xEC407A, 0x212121, false, 0x000000);
  const bikeWaypoints2 = [
    new THREE.Vector3(17, 1.2, 12),
    new THREE.Vector3(5, 1.2, 5),
    new THREE.Vector3(-5, 1.2, -5)
  ];
  cyclist2.root.position.copy(bikeWaypoints2[0]);
  scene.add(cyclist2.root);
  movers.push({
    type: 'cyclist',
    rig: cyclist2,
    waypoints: bikeWaypoints2,
    waypointIndex: 1,
    speed: 0.068,
    phase: 1.5
  });
}

// 每幀更新所有走路路人與騎腳踏車公仔的動畫與位置
function updateMovers() {
  const t = performance.now() * 0.008;

  movers.forEach((m) => {
    const target = m.waypoints[m.waypointIndex];
    const dir = new THREE.Vector3().subVectors(target, m.rig.root.position);
    const dist = dir.length();

    if (dist < 0.2) {
      m.waypointIndex = (m.waypointIndex + 1) % m.waypoints.length;
    } else {
      dir.normalize();
      m.rig.root.position.addScaledVector(dir, m.speed);
      m.rig.root.lookAt(target.x, m.rig.root.position.y, target.z);
    }

    if (m.type === 'walker') {
      const swing = Math.sin(t * 1.3 + m.phase) * 0.65;
      m.rig.leftLegPivot.rotation.x = swing;
      m.rig.rightLegPivot.rotation.x = -swing;
      m.rig.leftArmPivot.rotation.x = -swing * 0.85;
      m.rig.rightArmPivot.rotation.x = swing * 0.85;
      m.rig.root.position.y = 1.2 + Math.abs(Math.cos(t * 1.3 + m.phase)) * 0.04;

      if (m.rig.petGroup) {
        const backOffset = new THREE.Vector3(-0.55, 0, -0.65).applyQuaternion(m.rig.root.quaternion);
        m.rig.petGroup.position.x = m.rig.root.position.x + backOffset.x;
        m.rig.petGroup.position.z = m.rig.root.position.z + backOffset.z;
        m.rig.petGroup.position.y = 1.2 + Math.abs(Math.sin(t * 2.2 + m.phase)) * 0.08;
        m.rig.petGroup.rotation.y = m.rig.root.rotation.y;
      }
    }

    if (m.type === 'cyclist') {
      const pedalPhase = t * 2.0 + m.phase;
      m.rig.leftLegPivot.rotation.x = Math.sin(pedalPhase) * 0.55;
      m.rig.rightLegPivot.rotation.x = Math.sin(pedalPhase + Math.PI) * 0.55;
      m.rig.root.position.y = 1.2 + Math.abs(Math.sin(pedalPhase * 2)) * 0.025;
    }
  });
}