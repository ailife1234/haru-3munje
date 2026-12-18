"use strict";

/* 하루 3문제 — 인적성(gsat)·PSAT(psat)·NCS(ncs) 트랙별 1문제씩
   문제은행: data/questions.sample.json (스키마: data/questions.schema.json)
   기록: localStorage에만 저장됩니다. 서버로 전송되지 않습니다. */

const TRACKS = ["gsat", "psat", "ncs"];
const TRACK_LABEL = { gsat: "인적성", psat: "PSAT", ncs: "NCS" };
const CIRCLED = ["①", "②", "③", "④", "⑤", "⑥", "⑦"];
const STORAGE_KEY = "haru-han-munje-v1";
const QUESTIONS_URL = "data/questions.sample.json";

/* fetch가 막힌 환경(file:// 등)에서도 바로 열리도록 내장한 샘플.
   questions.sample.json과 같은 자체 제작 샘플 문항입니다. */
const FALLBACK_QUESTIONS = [
  {
    id: "sample-gsat-001", track: "gsat", subject: "수리논리 · 샘플",
    stem: "[샘플] 어떤 수에 15를 더한 뒤 3으로 나누면 12가 된다. 원래 수는?",
    choices: ["18", "21", "24", "27", "30"], answerIndex: 1,
    explanation: "원래 수를 x라 두면 (x + 15) / 3 = 12이므로 x + 15 = 36, x = 21이다.",
    source: "자체 제작 샘플 문항", sourceUrl: null,
  },
  {
    id: "sample-psat-001", track: "psat", subject: "언어논리 · 샘플",
    stem: "[샘플] 모든 A는 B이다. 어떤 C는 A가 아니다. 이로부터 반드시 참인 것은?",
    choices: ["모든 C는 B가 아니다", "어떤 C는 B가 아니다", "어떤 C는 B일 수도 있다", "모든 B는 A이다", "어떤 A는 C이다"],
    answerIndex: 2,
    explanation: "C 중 A가 아닌 것이 있어도, 그 C가 B인지 아닌지는 주어진 정보만으로 정해지지 않는다. 따라서 'B일 수도 있다'는 반드시 참이다.",
    source: "자체 제작 샘플 문항", sourceUrl: null,
  },
  {
    id: "sample-ncs-001", track: "ncs", subject: "자료해석 · 샘플",
    stem: "[샘플] 어느 부서의 분기별 교육 이수 인원이 1분기 40명, 2분기 50명, 3분기 45명, 4분기 65명이다. 전년 같은 기간 합계가 160명이었다면, 올해 합계의 전년 대비 증가율은?",
    choices: ["15%", "20%", "25%", "30%", "35%"], answerIndex: 2,
    explanation: "올해 합계는 40 + 50 + 45 + 65 = 200명이다. 증가량은 40명, 증가율은 40 / 160 × 100 = 25%이다.",
    source: "자체 제작 샘플 문항", sourceUrl: null,
  },
];

/* ---------- 날짜 ---------- */
function todayStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
function dayDiff(a, b) {
  // a, b: "YYYY-MM-DD" → b - a (일)
  return Math.round((Date.parse(b + "T00:00:00") - Date.parse(a + "T00:00:00")) / 86400000);
}
function fmtTime(sec) {
  if (sec == null || !isFinite(sec)) return "-";
  sec = Math.round(sec);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m > 0 ? `${m}분 ${s}초` : `${s}초`;
}

/* ---------- 상태 ---------- */
function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return JSON.parse(raw);
  } catch (e) { /* 무시하고 새로 시작 */ }
  return { startDate: todayStr(), attempts: [], wrongIds: [] };
}
let state = loadState();
function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
}
saveState();

function dayNumber() {
  return Math.max(1, dayDiff(state.startDate, todayStr()) + 1);
}
/* 3일 풀고 다음 날(4일째, 7일째, …)이 복습일 */
function isReviewDay(day = dayNumber()) {
  return day > 1 && (day - 1) % 3 === 0;
}

/* ---------- 문제 선택 ---------- */
let questions = FALLBACK_QUESTIONS;

function questionForDayTrack(day, track) {
  const pool = questions.filter((q) => q.track === track);
  if (!pool.length) return null;
  return pool[(day - 1) % pool.length];
}
function questionsForDay(day) {
  return TRACKS.map((track) => questionForDayTrack(day, track)).filter(Boolean);
}
function reviewQuestions() {
  const day = dayNumber();
  const seen = new Set();
  const out = [];
  for (let d = day - 1; d >= Math.max(1, day - 3); d--) {
    for (const q of questionsForDay(d)) {
      if (!seen.has(q.id)) { seen.add(q.id); out.push(q); }
    }
  }
  for (const id of state.wrongIds) {
    const q = questions.find((x) => x.id === id);
    if (q && !seen.has(q.id)) { seen.add(q.id); out.push(q); }
  }
  return out;
}

/* ---------- 렌더링 ---------- */
function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text != null) n.textContent = text;
  return n;
}

function renderQuestionCard(q, kind, opts = {}) {
  const card = el("div", "card");
  const meta = el("div", "meta");
  meta.appendChild(el("span", "chip", TRACK_LABEL[q.track] || q.track));
  meta.appendChild(el("span", null, q.subject || ""));
  if (opts.label) meta.appendChild(el("span", null, opts.label));
  const timer = el("span", "timer", "0초");
  meta.appendChild(timer);
  card.appendChild(meta);

  if (q.image) {
    const img = el("img", "qimage");
    img.src = q.image;
    img.alt = "문제 표·그래프 이미지";
    card.appendChild(img);
  }
  card.appendChild(el("p", "stem", q.stem));

  const choicesBox = el("div", "choices");
  let selected = null;
  let submitted = false;
  let startedAt = null;
  let tick = null;

  function startTimer() {
    if (startedAt != null) return;
    startedAt = Date.now();
    tick = setInterval(() => {
      timer.textContent = fmtTime((Date.now() - startedAt) / 1000);
    }, 500);
  }
  if (opts.autoStartTimer) startTimer();

  const choiceBtns = q.choices.map((text, i) => {
    const b = el("button", "choice", `${CIRCLED[i] || i + 1} ${text}`);
    b.addEventListener("click", () => {
      if (submitted) return;
      startTimer();
      selected = i;
      choiceBtns.forEach((x) => x.classList.remove("selected"));
      b.classList.add("selected");
      submitBtn.disabled = false;
    });
    choicesBox.appendChild(b);
    return b;
  });
  card.appendChild(choicesBox);

  const actions = el("div", "actions");
  const submitBtn = el("button", "btn", "제출");
  submitBtn.disabled = true;
  const explainBtn = el("button", "btn secondary", "해설 보기");
  explainBtn.hidden = true;
  actions.appendChild(submitBtn);
  actions.appendChild(explainBtn);
  card.appendChild(actions);

  const result = el("p", "result");
  result.hidden = true;
  card.appendChild(result);

  const explanation = el("div", "explanation", q.explanation || "해설이 아직 없습니다.");
  explanation.hidden = true;
  card.appendChild(explanation);
  explainBtn.addEventListener("click", () => {
    explanation.hidden = !explanation.hidden;
    explainBtn.textContent = explanation.hidden ? "해설 보기" : "해설 닫기";
  });

  if (q.source) {
    const src = el("p", "source", `출처: ${q.source}`);
    if (q.sourceUrl) {
      src.appendChild(document.createTextNode(" · "));
      const a = el("a", null, "원문 링크");
      a.href = q.sourceUrl;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      src.appendChild(a);
    }
    card.appendChild(src);
  }

  submitBtn.addEventListener("click", () => {
    if (submitted || selected == null) return;
    submitted = true;
    if (tick) clearInterval(tick);
    const seconds = startedAt ? Math.round((Date.now() - startedAt) / 1000) : 0;
    timer.textContent = fmtTime(seconds);
    const correct = selected === q.answerIndex;

    choiceBtns.forEach((b, i) => {
      b.disabled = true;
      if (i === q.answerIndex) b.classList.add("correct");
      else if (i === selected) b.classList.add("wrong");
    });
    result.hidden = false;
    result.className = "result " + (correct ? "good" : "bad");
    result.textContent = correct
      ? `정답입니다! (${fmtTime(seconds)})`
      : `오답입니다. 정답은 ${CIRCLED[q.answerIndex]} ${q.choices[q.answerIndex]} (${fmtTime(seconds)})`;
    submitBtn.disabled = true;
    explainBtn.hidden = false;

    state.attempts.push({
      date: todayStr(), questionId: q.id, track: q.track,
      correct, seconds, kind,
    });
    if (correct) {
      state.wrongIds = state.wrongIds.filter((id) => id !== q.id);
    } else if (!state.wrongIds.includes(q.id)) {
      state.wrongIds.push(q.id);
    }
    saveState();
    updateReviewBadge();
    if (opts.onSubmit) opts.onSubmit(correct);
  });

  return card;
}

function renderToday() {
  const view = document.getElementById("view-today");
  view.innerHTML = "";
  const day = dayNumber();
  const todays = questionsForDay(day);
  const doneIds = new Set(state.attempts
    .filter((a) => a.date === todayStr() && a.kind === "daily")
    .map((a) => a.questionId));
  const head = el("div", "card");
  head.appendChild(el("h2", null, `${day}일째 · 오늘의 3문제 (${doneIds.size}/3 완료)`));
  head.appendChild(el("p", null,
    isReviewDay(day)
      ? "오늘은 복습일입니다. 인적성·PSAT·NCS 1문제씩 풀고, 복습 탭에서 지난 3일 9문제와 오답노트를 다시 풀어보세요."
      : "인적성·PSAT·NCS 각 1문제씩입니다. 선택지를 고르면 타이머가 시작됩니다."));
  view.appendChild(head);
  if (!todays.length) {
    view.appendChild(el("div", "card empty", "문제은행이 비어 있습니다. data/questions.sample.json을 확인하세요."));
    return;
  }
  todays.forEach((q, i) => {
    view.appendChild(renderQuestionCard(q, "daily", {
      label: `오늘 ${i + 1}/3${doneIds.has(q.id) ? " · 이미 풀었어요" : ""}`,
    }));
  });
}

function renderReview() {
  const view = document.getElementById("view-review");
  view.innerHTML = "";
  const day = dayNumber();
  const list = reviewQuestions();
  const head = el("div", "card");
  head.appendChild(el("h2", null, "복습 세트"));
  head.appendChild(el("p", null, isReviewDay(day)
    ? "지난 3일 9문제와 오답노트입니다. 틀린 문제는 맞힐 때까지 계속 나옵니다."
    : `복습일은 3일 풀고 다음 날입니다. 지금은 오답노트 ${state.wrongIds.length}문제를 미리 풀 수 있어요.`));
  view.appendChild(head);
  if (!list.length) {
    view.appendChild(el("div", "card empty", "아직 복습할 문제가 없습니다."));
    return;
  }
  list.forEach((q, i) => {
    view.appendChild(renderQuestionCard(q, "review", { label: `복습 ${i + 1}/${list.length}` }));
  });
}

function streak() {
  const days = new Set(state.attempts.filter((a) => a.kind === "daily").map((a) => a.date));
  let count = 0;
  const cursor = new Date();
  if (!days.has(todayStr(cursor))) cursor.setDate(cursor.getDate() - 1);
  while (days.has(todayStr(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function renderStats() {
  const view = document.getElementById("view-stats");
  view.innerHTML = "";
  const attempts = state.attempts;
  const correct = attempts.filter((a) => a.correct).length;
  const avg = attempts.length
    ? attempts.reduce((s, a) => s + (a.seconds || 0), 0) / attempts.length
    : null;

  const grid = el("div", "stat-grid");
  const stats = [
    [`${streak()}일`, "연속 풀이일"],
    [`${attempts.length}문제`, "총 풀이"],
    [attempts.length ? `${Math.round((correct / attempts.length) * 100)}%` : "-", "전체 정답률"],
    [fmtTime(avg), "평균 풀이 시간"],
  ];
  for (const [num, label] of stats) {
    const box = el("div", "stat");
    box.appendChild(el("div", "num", num));
    box.appendChild(el("div", "label", label));
    grid.appendChild(box);
  }
  view.appendChild(grid);

  const trackCard = el("div", "card");
  trackCard.appendChild(el("h2", null, "트랙별 기록"));
  const table = el("table");
  const thead = el("tr");
  ["트랙", "푼 문제", "정답률", "평균 시간"].forEach((h) => thead.appendChild(el("th", null, h)));
  table.appendChild(thead);
  for (const track of TRACKS) {
    const list = attempts.filter((a) => a.track === track);
    const c = list.filter((a) => a.correct).length;
    const tr = el("tr");
    tr.appendChild(el("td", null, TRACK_LABEL[track]));
    tr.appendChild(el("td", null, `${list.length}`));
    tr.appendChild(el("td", null, list.length ? `${Math.round((c / list.length) * 100)}%` : "-"));
    tr.appendChild(el("td", null, list.length
      ? fmtTime(list.reduce((s, a) => s + (a.seconds || 0), 0) / list.length) : "-"));
    table.appendChild(tr);
  }
  trackCard.appendChild(table);
  view.appendChild(trackCard);

  const wrongCard = el("div", "card");
  wrongCard.appendChild(el("h2", null, `오답노트 (${state.wrongIds.length})`));
  if (!state.wrongIds.length) {
    wrongCard.appendChild(el("p", "empty", "틀린 문제가 없습니다."));
  } else {
    for (const id of state.wrongIds) {
      const q = questions.find((x) => x.id === id);
      const item = el("div", "wrong-item");
      item.appendChild(el("strong", null,
        q ? `[${TRACK_LABEL[q.track] || q.track}] ${q.subject || ""}` : id));
      item.appendChild(el("div", null, q ? q.stem : "(문제은행에서 찾을 수 없음)"));
      wrongCard.appendChild(item);
    }
  }
  view.appendChild(wrongCard);

  const resetCard = el("div", "card");
  const resetBtn = el("button", "btn secondary", "기록 초기화");
  resetBtn.addEventListener("click", () => {
    if (!confirm("풀이 기록과 오답노트를 모두 지울까요?")) return;
    state = { startDate: todayStr(), attempts: [], wrongIds: [] };
    saveState();
    renderAll();
  });
  resetCard.appendChild(resetBtn);
  view.appendChild(resetCard);
}

function updateReviewBadge() {
  const badge = document.getElementById("review-badge");
  const n = state.wrongIds.length;
  badge.hidden = n === 0;
  badge.textContent = n;
}

function renderAll() {
  renderToday();
  renderReview();
  renderStats();
  updateReviewBadge();
}

/* ---------- 탭 ---------- */
document.querySelectorAll(".tab").forEach((tab) => {
  tab.addEventListener("click", () => {
    document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
    tab.classList.add("active");
    for (const name of ["today", "review", "stats"]) {
      document.getElementById(`view-${name}`).hidden = name !== tab.dataset.tab;
    }
    if (tab.dataset.tab === "stats") renderStats();
    if (tab.dataset.tab === "review") renderReview();
  });
});

/* ---------- 시작 ---------- */
fetch(QUESTIONS_URL)
  .then((r) => (r.ok ? r.json() : Promise.reject(new Error(r.status))))
  .then((data) => {
    if (data && Array.isArray(data.questions) && data.questions.length) {
      questions = data.questions;
    }
  })
  .catch(() => { /* 내장 샘플 사용 */ })
  .finally(renderAll);
