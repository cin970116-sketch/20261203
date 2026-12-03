// 攝影機縮放距離變數（滑鼠滾輪調整）
let viewSize = 46;
// 攝影機水平旋轉角度（預設右上方 45 度）
let camAngleH = Math.PI / 4;
// 攝影機垂直俯視角度（預設往下 45 度）
let camAngleV = Math.PI / 4;
// 記錄上次滑鼠左鍵拖曳的 X 座標
let prevMouseX = 0;
// 記錄上次滑鼠左鍵拖曳的 Y 座標
let prevMouseY = 0;
// 記錄按下滑鼠左鍵時的起始座標
let downMouseX = 0;
let downMouseY = 0;
// 標記是否正在按住滑鼠左鍵拖曳
let isDraggingLeft = false;
// 標記此次左鍵操作是否已發生明顯拖曳位移
let movedDuringDrag = false;
// 記錄最新游標 Y 座標（用於控制視角 50 度到 20 度）
let currentCursorY = 0;
// 避免重複綁定事件旗標
let eventsBound = false;

// 開啟指定集章點的「四選一數學選擇題」視窗
function openMathQuizModal(stampObj) {
  // 若已有題目視窗先移除
  const existing = document.getElementById('math-quiz-modal');
  if (existing) existing.remove();

  // 設定作答狀態旗標
  isQuizOpen = true;

  // 建立遮罩層
  const overlay = document.createElement('div');
  overlay.id = 'math-quiz-modal';
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:60',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:rgba(15, 23, 42, 0.45)',
    'font-family:sans-serif'
  ].join(';');

  // 建立考題卡片
  const card = document.createElement('div');
  card.style.cssText = [
    'width:360px',
    'max-width:92vw',
    'background:#FFFFFF',
    'border-radius:16px',
    'padding:22px 24px',
    'box-shadow:0 14px 36px rgba(0,0,0,0.25)',
    'color:#1E293B'
  ].join(';');

  // 標題標籤
  const badge = document.createElement('div');
  badge.textContent = `集章點 #${stampObj.id}｜數學選擇題`;
  badge.style.cssText = 'display:inline-block;padding:4px 10px;border-radius:999px;background:#FFF3E0;color:#EA580C;font-size:12px;font-weight:700;margin-bottom:10px;';
  card.appendChild(badge);

  // 題目文字
  const qEl = document.createElement('div');
  qEl.textContent = stampObj.question;
  qEl.style.cssText = 'font-size:18px;font-weight:700;margin-bottom:16px;line-height:1.45;';
  card.appendChild(qEl);

  // 顯示答對或打叉（✕）回饋的訊息列
  const feedbackEl = document.createElement('div');
  feedbackEl.style.cssText = 'min-height:28px;margin-top:12px;font-size:15px;font-weight:700;text-align:center;';

  // 建立四個選項按鈕
  const labels = ['A', 'B', 'C', 'D'];
  stampObj.options.forEach((optText, idx) => {
    const btn = document.createElement('button');
    btn.textContent = `${labels[idx]}. ${optText}`;
    btn.style.cssText = [
      'width:100%',
      'text-align:left',
      'padding:10px 14px',
      'margin-bottom:8px',
      'border:2px solid #E2E8F0',
      'border-radius:10px',
      'background:#F8FAFC',
      'color:#0F172A',
      'font-size:15px',
      'font-weight:600',
      'cursor:pointer'
    ].join(';');

    btn.addEventListener('click', () => {
      if (idx === stampObj.answerIndex) {
        // 答對：原本地點改為實心橘色圓圈，更新進度
        markStampCompleted(stampObj);
        btn.style.borderColor = '#EA580C';
        btn.style.background = '#FFEDD5';
        feedbackEl.style.color = '#15803D';
        feedbackEl.textContent = '答對了！原本地點已畫上實心橘色圓圈';

        setTimeout(() => {
          overlay.remove();
          isQuizOpen = false;
          activeStampPoint = null;
        }, 650);
      } else {
        // 答錯：顯示打叉符號
        btn.style.borderColor = '#DC2626';
        btn.style.background = '#FEE2E2';
        feedbackEl.style.color = '#DC2626';
        feedbackEl.textContent = '✕ 答錯了，再試一次！';
      }
    });

    card.appendChild(btn);
  });

  card.appendChild(feedbackEl);

  // 防止考題視窗操作穿透到 3D 場景
  overlay.addEventListener('mousedown', (e) => e.stopPropagation());
  overlay.addEventListener('mousemove', (e) => e.stopPropagation());
  overlay.addEventListener('mouseup', (e) => e.stopPropagation());

  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

// 建立遊戲開始時的玩家自訂設定面板
function createStartSetupUI() {
  if (document.getElementById('player-setup-modal')) return;

  const overlay = document.createElement('div');
  overlay.id = 'player-setup-modal';
  overlay.style.cssText = [
    'position:fixed',
    'inset:0',
    'z-index:50',
    'display:flex',
    'align-items:center',
    'justify-content:center',
    'background:rgba(15, 35, 58, 0.45)',
    'font-family:sans-serif'
  ].join(';');

  const card = document.createElement('div');
  card.style.cssText = [
    'width:340px',
    'max-width:92vw',
    'background:#FFFFFF',
    'border-radius:14px',
    'padding:22px 24px',
    'box-shadow:0 12px 32px rgba(0,0,0,0.22)',
    'color:#1E293B'
  ].join(';');

  const title = document.createElement('h2');
  title.textContent = '建立你的可愛角色';
  title.style.cssText = 'margin:0 0 14px 0;font-size:20px;text-align:center;';
  card.appendChild(title);

  function makeRow(labelText) {
    const row = document.createElement('div');
    row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;margin-bottom:12px;font-size:14px;';
    const lbl = document.createElement('label');
    lbl.textContent = labelText;
    lbl.style.fontWeight = '600';
    row.appendChild(lbl);
    return { row, lbl };
  }

  // 1. 暱稱輸入框
  const nickRow = makeRow('玩家暱稱');
  const nickInput = document.createElement('input');
  nickInput.type = 'text';
  nickInput.placeholder = '輸入暱稱';
  nickInput.value = '小沁';
  nickInput.maxLength = 12;
  nickInput.style.cssText = 'width:155px;padding:6px 10px;border:1px solid #CBD5E1;border-radius:8px;font-size:14px;';
  nickRow.row.appendChild(nickInput);
  card.appendChild(nickRow.row);

  // 2. 上衣顏色選擇器
  const shirtRow = makeRow('上衣顏色');
  const shirtInput = document.createElement('input');
  shirtInput.type = 'color';
  shirtInput.value = '#FF7043';
  shirtInput.style.cssText = 'width:52px;height:32px;border:none;background:none;cursor:pointer;';
  shirtRow.row.appendChild(shirtInput);
  card.appendChild(shirtRow.row);

  // 3. 頭髮顏色選擇器
  const hairRow = makeRow('頭髮顏色');
  const hairInput = document.createElement('input');
  hairInput.type = 'color';
  hairInput.value = '#3E2723';
  hairInput.style.cssText = 'width:52px;height:32px;border:none;background:none;cursor:pointer;';
  hairRow.row.appendChild(hairInput);
  card.appendChild(hairRow.row);

  function makeCheckRow(text, checkedDefault) {
    const row = makeRow(text);
    const chk = document.createElement('input');
    chk.type = 'checkbox';
    chk.checked = checkedDefault;
    chk.style.cssText = 'width:18px;height:18px;cursor:pointer;';
    row.row.appendChild(chk);
    card.appendChild(row.row);
    return chk;
  }

  // 4. 是否戴帽子
  const hatCheck = makeCheckRow('是否戴帽子', true);
  // 5. 是否背背包
  const packCheck = makeCheckRow('是否背背包', true);
  // 6. 是否帶著寵物
  const petCheck = makeCheckRow('是否帶著寵物', true);

  // 開始遊戲按鈕
  const startBtn = document.createElement('button');
  startBtn.textContent = '開始遊戲';
  startBtn.style.cssText = [
    'width:100%',
    'margin-top:8px',
    'padding:10px 0',
    'border:none',
    'border-radius:10px',
    'background:#2563EB',
    'color:#FFFFFF',
    'font-size:15px',
    'font-weight:700',
    'cursor:pointer'
  ].join(';');

  startBtn.addEventListener('click', () => {
    spawnPlayer({
      nickname: nickInput.value,
      shirtColor: parseInt(shirtInput.value.replace('#', ''), 16),
      hairColor: parseInt(hairInput.value.replace('#', ''), 16),
      hasHat: hatCheck.checked,
      hatColor: 0xFFEE58,
      hasBackpack: packCheck.checked,
      hasPet: petCheck.checked
    });
    overlay.remove();
  });

  overlay.addEventListener('mousedown', (e) => e.stopPropagation());
  overlay.addEventListener('mousemove', (e) => e.stopPropagation());
  overlay.addEventListener('mouseup', (e) => e.stopPropagation());

  card.appendChild(startBtn);
  overlay.appendChild(card);
  document.body.appendChild(overlay);
}

// 綁定滑鼠左鍵點擊移動、拖曳旋轉視角與游標移動事件
function bindCameraControls() {
  if (eventsBound) return;
  eventsBound = true;

  document.addEventListener('mousedown', function (e) {
    if (document.getElementById('player-setup-modal') || isQuizOpen) return;
    if (e.button === 0) {
      isDraggingLeft = true;
      movedDuringDrag = false;
      downMouseX = e.clientX;
      downMouseY = e.clientY;
      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    }
  }, true);

  document.addEventListener('mousemove', function (e) {
    currentCursorY = e.clientY;
    if (document.getElementById('player-setup-modal') || isQuizOpen) return;

    if (isDraggingLeft && (e.buttons & 1) === 1) {
      const totalMove = Math.hypot(e.clientX - downMouseX, e.clientY - downMouseY);
      if (totalMove > 6) {
        movedDuringDrag = true;
      }

      const dx = e.clientX - prevMouseX;
      const dy = e.clientY - prevMouseY;

      camAngleH -= dx * 0.008;
      camAngleV += dy * 0.008;
      camAngleV = Math.max(0.25, Math.min(1.4, camAngleV));

      prevMouseX = e.clientX;
      prevMouseY = e.clientY;
    } else if ((e.buttons & 1) === 0) {
      isDraggingLeft = false;
    }
  }, true);

  document.addEventListener('mouseup', function (e) {
    if (document.getElementById('player-setup-modal') || isQuizOpen) return;

    if (e.button === 0) {
      if (isDraggingLeft && !movedDuringDrag && playerStarted) {
        const w = window.innerWidth || 800;
        const h = window.innerHeight || 600;
        const ndcX = (e.clientX / w) * 2 - 1;
        const ndcY = -(e.clientY / h) * 2 + 1;
        setPlayerTargetFromScreen(ndcX, ndcY);
      }
      isDraggingLeft = false;
      movedDuringDrag = false;
    }
  }, true);
}

// p5.js 初始設定函式
function setup() {
  const cnv = createCanvas(windowWidth, windowHeight);
  cnv.style('position', 'fixed');
  cnv.style('top', '0px');
  cnv.style('left', '0px');
  cnv.style('background', 'transparent');
  cnv.style('pointer-events', 'none');
  cnv.style('z-index', '10');

  bindCameraControls();
  initThreeScene();
  createStartSetupUI();
}

// p5.js 每幀繪製函式
function draw() {
  clear();

  if (!camera || !renderer || !scene) return;

  const h = window.innerHeight || 600;
  const fov = map(currentCursorY, 0, h, 50, 20, true);
  camera.fov = fov;
  camera.updateProjectionMatrix();

  const horizDist = viewSize * Math.cos(camAngleV);
  camera.position.x = horizDist * Math.sin(camAngleH);
  camera.position.y = viewSize * Math.sin(camAngleV);
  camera.position.z = horizDist * Math.cos(camAngleH);
  camera.lookAt(0, 1.2, 0);

  updateWaterAnimation();
  updateStampPointsAnimation();
  updateMovers();
  updatePlayer();

  renderer.render(scene, camera);

  // 計算集章打勾進度字串（例如 ✓ ✓ ○ ○ ○）
  const doneCount = getCompletedStampCount();
  const totalStamps = stampPoints.length || 5;
  const checkMarks = stampPoints.map((s) => (s.completed ? '✓' : '○')).join(' ');
  const isAllDone = doneCount === totalStamps && totalStamps > 0;

  // 繪製左上角狀態與集章進度提示框
  fill(20, 40, 60, 190);
  noStroke();
  rect(14, 14, 385, isAllDone ? 162 : 142, 8);
  fill(255);
  textSize(13);
  text(`${playerStarted ? playerNickname : '尚未開始'}｜點擊地面移動，左鍵拖曳旋轉`, 24, 36);
  text(`集章進度: ${checkMarks} (${doneCount}/${totalStamps})`, 24, 58);
  text(`水平: ${degrees(camAngleH).toFixed(0)}° 俯角: ${degrees(camAngleV).toFixed(0)}°`, 24, 80);
  text(`游標上下視角 (FOV 50°~20°): ${fov.toFixed(1)}°`, 24, 102);
  text(`滾輪縮放 (viewSize): ${viewSize.toFixed(1)}`, 24, 124);

  // 全部答對時顯示完成訊息
  if (isAllDone) {
    fill(255, 224, 102);
    textStyle(BOLD);
    text('恭喜完成全部 5 題集章挑戰！', 24, 150);
    textStyle(NORMAL);
  }
}

// p5.js 滑鼠滾輪事件（改變 viewSize 縮放）
function mouseWheel(event) {
  if (document.getElementById('player-setup-modal') || isQuizOpen) return true;
  viewSize += event.delta * 0.025;
  viewSize = constrain(viewSize, 12, 100);
  return false;
}

// p5.js 視窗大小改變事件
function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
  if (!camera || !renderer) return;
  const w = window.innerWidth || 800;
  const h = window.innerHeight || 600;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h);
}