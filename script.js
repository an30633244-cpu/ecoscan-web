const MODEL_URL = "https://teachablemachine.withgoogle.com/models/86jU3a0RO/"

// 분리수거 가이드 데이터
const GUIDE_DATA = {
  plastic: {
    icon: "🧴",
    title: "플라스틱 / 페트병",
    desc: "내용물을 비우고 깨끗이 헹군 뒤 배출하세요.",
    tips: [
      "라벨(비닐)은 떼어서 비닐류로 따로 배출",
      "페트병은 찌그러뜨려 뚜껑을 닫아 배출",
      "음식물이 묻어 지워지지 않으면 일반쓰레기"
    ]
  },
  can: {
    icon: "🥫",
    title: "캔 / 고철류",
    desc: "물로 헹군 뒤 압착해서 배출하면 좋습니다.",
    tips: [
      "담배꽁초 등 이물질을 넣지 않기",
      "부탄가스·스프레이는 구멍을 뚫어 가스 제거",
      "플라스틱 뚜껑은 분리해서 플라스틱으로 배출"
    ]
  },
  paper: {
    icon: "📦",
    title: "종이류",
    desc: "물기에 젖지 않게 펼쳐서 차곡차곡 배출하세요.",
    tips: [
      "택배 상자의 테이프와 송장 스티커는 꼭 제거",
      "영수증, 코팅된 전단지, 오염된 휴지는 일반쓰레기",
      "종이컵은 내용물을 비우고 헹군 뒤 따로 모으기"
    ]
  },
  general: {
    icon: "🗑️",
    title: "일반쓰레기 (종량제)",
    desc: "재활용이 어려운 쓰레기입니다. 종량제 봉투에 버려주세요.",
    tips: [
      "음식물이 묻은 휴지, 스티로폼, 용기",
      "영수증, 깨진 유리(신문지로 감싸서), 칫솔 등",
      "물기는 최대한 제거해서 배출"
    ]
  }
};

let model, webcam, isRunning = false;
let currentStableClass = null;
let candidateClass = null;
let candidateStartTime = 0;
const STABLE_MS = 1000; // 1초 이상 유지해야 확정
const THRESHOLD = 0.80; // 80% 이상 신뢰도

// LocalStorage에서 기록 불러오기
let stats = JSON.parse(localStorage.getItem("ecoScanStats")) || {
  points: 0,
  total: 0,
  counts: { plastic: 0, can: 0, paper: 0, general: 0 }
};

// DOM 요소
const startBtn = document.getElementById("start-btn");
const stopBtn = document.getElementById("stop-btn");
const resetBtn = document.getElementById("reset-btn");
const collectBtn = document.getElementById("collect-btn");
const labelContainer = document.getElementById("label-container");
const stabilityBar = document.getElementById("stability-bar");
const statusText = document.getElementById("status-text");

// 초기 UI 렌더링
updateStatsUI();

startBtn.addEventListener("click", startCamera);
stopBtn.addEventListener("click", stopCamera);
resetBtn.addEventListener("click", resetStats);
collectBtn.addEventListener("click", collectItem);

async function startCamera() {
  if (MODEL_URL.includes("YOUR_MODEL_ID")) {
    alert("script.js의 MODEL_URL에 Teachable Machine 모델 주소를 먼저 입력해 주세요!\n(하단의 테스트 버튼으로 기능을 미리 체험할 수 있습니다.)");
    return;
  }

  startBtn.disabled = true;
  labelContainer.innerText = "AI 모델을 불러오는 중...";

  try {
    const modelURL = MODEL_URL + "model.json";
    const metadataURL = MODEL_URL + "metadata.json";

    model = await tmImage.load(modelURL, metadataURL);
    webcam = new tmImage.Webcam(320, 240, true);
    await webcam.setup();
    await webcam.play();

    const container = document.getElementById("webcam-container");
    container.innerHTML = "";
    container.appendChild(webcam.canvas);

    isRunning = true;
    stopBtn.disabled = false;
    labelContainer.innerText = "인식 시작!";
    window.requestAnimationFrame(loop);
  } catch (err) {
    console.error(err);
    alert("카메라 또는 모델을 불러오지 못했습니다. 권한과 URL을 확인해 주세요.");
    startBtn.disabled = false;
  }
}

function stopCamera() {
  isRunning = false;
  if (webcam) webcam.stop();
  startBtn.disabled = false;
  stopBtn.disabled = true;
  stabilityBar.style.width = "0%";
  labelContainer.innerText = "정지됨";
}

async function loop() {
  if (!isRunning) return;
  webcam.update();
  await predict();
  window.requestAnimationFrame(loop);
}

async function predict() {
  const predictions = await model.predict(webcam.canvas);
  // 가장 높은 확률 찾기
  let top = predictions[0];
  for (let i = 1; i < predictions.length; i++) {
    if (predictions[i].probability > top.probability) {
      top = predictions[i];
    }
  }

  const pct = (top.probability * 100).toFixed(1);
  labelContainer.innerText = `현재 예측: ${top.className} (${pct}%)`;

  const key = top.className.toLowerCase();

  // 'none'이거나 정확도가 80% 미만이면 게이지 리셋
  if (!GUIDE_DATA[key] || top.probability < THRESHOLD) {
    candidateClass = null;
    stabilityBar.style.width = "0%";
    statusText.innerText = "물체를 카메라 가까이 비춰주세요.";
    return;
  }

  // 같은 클래스가 유지되는 시간 측정 (깜빡임 방지)
  if (candidateClass !== key) {
    candidateClass = key;
    candidateStartTime = Date.now();
  }

  const elapsed = Date.now() - candidateStartTime;
  const progress = Math.min(100, (elapsed / STABLE_MS) * 100);
  stabilityBar.style.width = `${progress}%`;

  if (elapsed >= STABLE_MS && currentStableClass !== key) {
    showGuide(key);
    statusText.innerText = "인식 완료! 아래 가이드를 확인하세요.";
  }
}

// 가이드 카드 업데이트
function showGuide(key) {
  const data = GUIDE_DATA[key];
  if (!data) return;

  currentStableClass = key;
  const card = document.getElementById("guide-card");
  card.classList.add("active");

  document.getElementById("guide-icon").innerText = data.icon;
  document.getElementById("guide-title").innerText = data.title;
  document.getElementById("guide-desc").innerText = data.desc;

  const tipsEl = document.getElementById("guide-tips");
  tipsEl.innerHTML = data.tips.map(t => `<li>${t}</li>`).join("");

  collectBtn.disabled = false;
}

// 테스트 버튼용 함수
function simulateResult(key) {
  showGuide(key);
  labelContainer.innerText = `테스트 인식: ${key} (100%)`;
  stabilityBar.style.width = "100%";
  statusText.innerText = "테스트 모드로 가이드를 표시했습니다.";
}

// 분리수거 완료 처리
function collectItem() {
  if (!currentStableClass) return;

  stats.points += 10;
  stats.total += 1;
  stats.counts[currentStableClass] += 1;

  localStorage.setItem("ecoScanStats", JSON.stringify(stats));
  updateStatsUI();

  // 시각적 피드백
  collectBtn.innerText = "🎉 적립 완료! (+10 P)";
  collectBtn.disabled = true;
  setTimeout(() => {
    collectBtn.innerText = "✅ 분리수거 완료 (+10 P)";
    currentStableClass = null;
    stabilityBar.style.width = "0%";
  }, 1000);
}

function updateStatsUI() {
  document.getElementById("eco-points").innerText = `${stats.points} P`;
  document.getElementById("total-count").innerText = `${stats.total} 회`;
  document.getElementById("cnt-plastic").innerText = stats.counts.plastic;
  document.getElementById("cnt-can").innerText = stats.counts.can;
  document.getElementById("cnt-paper").innerText = stats.counts.paper;
  document.getElementById("cnt-general").innerText = stats.counts.general;
}

function resetStats() {
  if (!confirm("모든 포인트와 분리수거 기록을 초기화할까요?")) return;
  stats = {
    points: 0,
    total: 0,
    counts: { plastic: 0, can: 0, paper: 0, general: 0 }
  };
  localStorage.removeItem("ecoScanStats");
  updateStatsUI();
}