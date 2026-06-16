const STORAGE_KEY = "lottery-h5-cache-v1";
const THEME_KEY = "lottery-h5-theme";
// 如需绕过 CORS，在此填写你的代理前缀，例如 "https://your-proxy.example.com/?url="
const DEFAULT_PROXY_PREFIX = "";
const SNAPSHOT_URL = "./data/latest.json";

const LOTTERIES = {
  dlt: {
    id: "dlt",
    name: "大乐透",
    endpoint:
      "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=85&provinceId=0&pageSize={count}&isVerify=1&pageNo=1",
    groups: [
      { key: "front", label: "前区", min: 1, max: 35, count: 5, unique: true, color: "red" },
      { key: "back", label: "后区", min: 1, max: 12, count: 2, unique: true, color: "blue" }
    ]
  },
  ssq: {
    id: "ssq",
    name: "双色球",
    endpoint:
      "https://www.cwl.gov.cn/cwl_admin/front/cwlkj/search/kjxx/findDrawNotice?name=ssq&pageNo=1&pageSize={count}&systemType=PC",
    groups: [
      { key: "red", label: "红球", min: 1, max: 33, count: 6, unique: true, color: "red" },
      { key: "blue", label: "蓝球", min: 1, max: 16, count: 1, unique: true, color: "blue" }
    ]
  },
  pl3: {
    id: "pl3",
    name: "排列三",
    endpoint:
      "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=35&provinceId=0&pageSize={count}&isVerify=1&pageNo=1",
    groups: [{ key: "digits", label: "号码", min: 0, max: 9, count: 3, unique: false, color: "green" }]
  },
  pl5: {
    id: "pl5",
    name: "排列五",
    endpoint:
      "https://webapi.sporttery.cn/gateway/lottery/getHistoryPageListV1.qry?gameNo=350133&provinceId=0&pageSize={count}&isVerify=1&pageNo=1",
    groups: [{ key: "digits", label: "号码", min: 0, max: 9, count: 5, unique: false, color: "green" }]
  }
};

const el = {
  tabs: [...document.querySelectorAll(".tab")],
  periodCount: document.querySelector("#period-count"),
  windowSize: document.querySelector("#window-size"),
  modelType: document.querySelector("#model-type"),
  pickCount: document.querySelector("#pick-count"),
  hotWeight: document.querySelector("#hot-weight"),
  missWeight: document.querySelector("#miss-weight"),
  noiseWeight: document.querySelector("#noise-weight"),
  statusLine: document.querySelector("#status-line"),
  latestDraw: document.querySelector("#latest-draw"),
  sourcePill: document.querySelector("#source-pill"),
  pickList: document.querySelector("#pick-list"),
  frequencyChart: document.querySelector("#frequency-chart"),
  omissionGrid: document.querySelector("#omission-grid"),
  statsGrid: document.querySelector("#stats-grid"),
  historyCount: document.querySelector("#history-count"),
  maxMiss: document.querySelector("#max-miss"),
  historyHead: document.querySelector("#history-head"),
  historyBody: document.querySelector("#history-body"),
  historySearch: document.querySelector("#history-search"),
  sourceUrl: document.querySelector("#source-url"),
  proxyPrefix: document.querySelector("#proxy-prefix"),
  importFile: document.querySelector("#import-file"),
  themeToggle: document.querySelector("#theme-toggle")
};

const state = {
  lottery: "dlt",
  data: { dlt: [], ssq: [], pl3: [], pl5: [] },
  picks: [],
  sourceLabel: "未加载"
};

init();

async function init() {
  initTheme();
  bindEvents();
  hydrateCache();
  el.sourceUrl.value = resolveEndpoint(state.lottery);

  const hasCachedData = hasAnyData();
  const loadedSnapshot = await loadSnapshotData(hasCachedData);
  if (!loadedSnapshot && !hasCachedData) {
    await loadDemoData();
  } else {
    render();
  }
}

function bindEvents() {
  el.tabs.forEach((tab) => {
    tab.addEventListener("click", () => {
      state.lottery = tab.dataset.lottery;
      el.tabs.forEach((item) => item.classList.toggle("is-active", item === tab));
      el.sourceUrl.dataset.custom = "";
      el.sourceUrl.value = resolveEndpoint(state.lottery);
      state.picks = [];
      render();
    });
  });

  [
    el.windowSize,
    el.modelType,
    el.pickCount,
    el.hotWeight,
    el.missWeight,
    el.noiseWeight,
    el.historySearch
  ].forEach((node) => node.addEventListener("input", render));

  el.periodCount.addEventListener("input", () => {
    if (el.sourceUrl.dataset.custom !== "1") el.sourceUrl.value = resolveEndpoint(state.lottery);
  });
  el.sourceUrl.addEventListener("input", () => {
    el.sourceUrl.dataset.custom = "1";
  });

  document.querySelector("#load-demo").addEventListener("click", loadDemoData);
  document.querySelector("#generate-picks").addEventListener("click", () => {
    state.picks = buildPicks();
    render();
  });
  document.querySelector("#fetch-latest").addEventListener("click", fetchHistory);
  document.querySelector("#fetch-history").addEventListener("click", fetchHistory);
  document.querySelector("#copy-picks").addEventListener("click", copyPicks);
  document.querySelector("#export-data").addEventListener("click", exportData);
  el.importFile.addEventListener("change", importData);
  el.themeToggle.addEventListener("click", toggleTheme);
}

function initTheme() {
  const saved = localStorage.getItem(THEME_KEY) || "light";
  applyTheme(saved === "light" ? "light" : "dark");
}

function toggleTheme() {
  const next = document.documentElement.dataset.theme === "light" ? "dark" : "light";
  applyTheme(next);
  localStorage.setItem(THEME_KEY, next);
  drawFrequencyChart(analyze(), LOTTERIES[state.lottery]);
}

function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  const isLight = theme === "light";
  el.themeToggle.setAttribute("aria-label", isLight ? "切换黑夜模式" : "切换白天模式");
  el.themeToggle.setAttribute("title", isLight ? "切换黑夜模式" : "切换白天模式");
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", isLight ? "#eef5fb" : "#070a12");
}

function hydrateCache() {
  try {
    const cached = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    if (cached?.data) {
      state.data = {
        dlt: normalizeDrawList("dlt", cached.data.dlt || []),
        ssq: normalizeDrawList("ssq", cached.data.ssq || []),
        pl3: normalizeDrawList("pl3", cached.data.pl3 || []),
        pl5: normalizeDrawList("pl5", cached.data.pl5 || [])
      };
      state.sourceLabel = cached.sourceLabel || "本地缓存";
    }
    el.proxyPrefix.value = cached.proxyPrefix || DEFAULT_PROXY_PREFIX;
  } catch {
    setStatus("本地缓存读取失败，已忽略。", true);
  }
}

function persistCache() {
  localStorage.setItem(
    STORAGE_KEY,
    JSON.stringify({
      data: state.data,
      sourceLabel: state.sourceLabel,
      proxyPrefix: el.proxyPrefix.value.trim(),
      savedAt: new Date().toISOString()
    })
  );
}

function hasAnyData() {
  return Boolean(state.data.dlt.length || state.data.ssq.length || state.data.pl3.length || state.data.pl5.length);
}

async function loadSnapshotData(silent = false) {
  try {
    if (!silent) setStatus("正在载入自动更新数据...");
    const response = await fetch(`${SNAPSHOT_URL}?t=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    applyDataPayload(payload, payload.meta?.name || "自动更新数据");
    persistCache();
    setStatus(`已载入自动更新数据${payload.meta?.updatedAt ? `，更新时间 ${formatDateTime(payload.meta.updatedAt)}` : ""}。`);
    return true;
  } catch (error) {
    if (!silent) setStatus(`自动更新数据载入失败：${error.message}。`, true);
    return false;
  }
}

async function loadDemoData() {
  try {
    setStatus("正在载入本地示例数据...");
    const response = await fetch("./data/sample-lottery.json", { cache: "no-store" });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const payload = await response.json();
    applyDataPayload(payload, payload.meta?.name || "本地示例");
    persistCache();
    setStatus("已载入本地演示数据。真实部署时请接入官方接口、代理接口或导入真实 JSON。");
    render();
  } catch (error) {
    setStatus(`示例数据载入失败：${error.message}`, true);
  }
}

function applyDataPayload(payload, label) {
  state.data = {
    dlt: normalizeDrawList("dlt", payload.dlt || payload.data?.dlt || []),
    ssq: normalizeDrawList("ssq", payload.ssq || payload.data?.ssq || []),
    pl3: normalizeDrawList("pl3", payload.pl3 || payload.data?.pl3 || []),
    pl5: normalizeDrawList("pl5", payload.pl5 || payload.data?.pl5 || [])
  };
  state.sourceLabel = label;
}

async function fetchHistory() {
  const lottery = state.lottery;
  const count = clampNumber(Number(el.periodCount.value), 10, 300, 80);
  const baseUrl = (el.sourceUrl.value.trim() || resolveEndpoint(lottery)).replace("{count}", String(count));
  const requestUrl = withProxy(baseUrl);

  try {
    setStatus(`正在查询 ${LOTTERIES[lottery].name} 开奖数据...`);
    const payload = await fetchJsonWithRetry(requestUrl);
    const rows = parseOfficialPayload(lottery, payload);
    if (!rows.length) {
      throw new Error("接口返回中没有识别到开奖列表，请检查接口或改用 JSON 导入。");
    }
    state.data[lottery] = normalizeDrawList(lottery, rows).slice(0, count);
    state.sourceLabel = "在线接口";
    persistCache();
    setStatus(`已更新 ${LOTTERIES[lottery].name} ${state.data[lottery].length} 期开奖数据。`);
    render();
  } catch (error) {
    setStatus(`在线查询失败：${error.message}。可使用 CORS 代理或导入 JSON。`, true);
  }
}

async function fetchJsonWithRetry(url, attempts = 5) {
  let lastError;
  for (let attempt = 1; attempt <= attempts; attempt += 1) {
    try {
      const response = await fetch(url, { cache: "no-store" });
      if (!response.ok) {
        const transient = [502, 503, 504].includes(response.status);
        if (transient && attempt < attempts) {
          await sleep(700 * attempt);
          continue;
        }
        throw new Error(`HTTP ${response.status}`);
      }
      return await response.json();
    } catch (error) {
      lastError = error;
      if (attempt >= attempts) break;
      await sleep(700 * attempt);
    }
  }
  throw lastError;
}

function sleep(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

function withProxy(url) {
  const proxy = el.proxyPrefix.value.trim();
  if (!proxy) return url;
  if (proxy.includes("{url}")) return proxy.replace("{url}", encodeURIComponent(url));
  return `${proxy}${encodeURIComponent(url)}`;
}

function resolveEndpoint(lottery) {
  const count = clampNumber(Number(el.periodCount.value), 10, 300, 80);
  return LOTTERIES[lottery].endpoint.replace("{count}", String(count));
}

function parseOfficialPayload(lottery, payload) {
  const list = findBestArray(payload);
  return list.map((row, index) => parseOfficialRow(lottery, row, index)).filter(Boolean);
}

function findBestArray(payload) {
  const arrays = [];
  walk(payload, (value) => {
    if (Array.isArray(value) && value.length && typeof value[0] === "object") {
      const sample = value[0] || {};
      const keys = Object.keys(sample).join("|");
      const score = [
        /issue|code|draw|lottery/i.test(keys),
        /date|time/i.test(keys),
        /red|blue|result|number|ball/i.test(keys)
      ].filter(Boolean).length;
      arrays.push({ value, score, length: value.length });
    }
  });
  arrays.sort((a, b) => b.score - a.score || b.length - a.length);
  return arrays[0]?.value || [];
}

function walk(value, visitor, depth = 0) {
  if (depth > 6 || value == null) return;
  visitor(value);
  if (Array.isArray(value)) {
    value.forEach((item) => walk(item, visitor, depth + 1));
  } else if (typeof value === "object") {
    Object.values(value).forEach((item) => walk(item, visitor, depth + 1));
  }
}

function parseOfficialRow(lottery, row, index) {
  const issue =
    row.issue ||
    row.code ||
    row.drawNo ||
    row.drawNum ||
    row.lotteryDrawNum ||
    row.lotteryDrawIssue ||
    `ROW-${index + 1}`;
  const date =
    row.date ||
    row.drawDate ||
    row.drawTime ||
    row.lotteryDrawTime ||
    row.lotteryDrawDate ||
    row.openTime ||
    "";

  if (lottery === "ssq") {
    const all = numberList(row.lotteryDrawResult || row.number || row.result || row.winNumber);
    const explicitRed = numberList(row.red || row.redBalls || row.redBall);
    const explicitBlue = numberList(row.blue || row.blueBalls || row.blueBall);
    const red = (explicitRed.length ? explicitRed : all).slice(0, 6);
    const blue = explicitBlue.length ? explicitBlue.slice(0, 1) : all.slice(6, 7);
    return red.length >= 6
      ? { issue: String(issue), date: String(date), red, blue: blue.length ? blue : all.slice(6, 7), source: "online" }
      : null;
  }

  const nums = numberList(
    row.lotteryDrawResult || row.result || row.number || row.winNumber || row.prizeNumbers || row.openCode
  );

  if (lottery === "dlt" && nums.length >= 7) {
    return {
      issue: String(issue),
      date: String(date),
      front: nums.slice(0, 5),
      back: nums.slice(5, 7),
      source: "online"
    };
  }

  if ((lottery === "pl3" || lottery === "pl5") && nums.length >= LOTTERIES[lottery].groups[0].count) {
    return {
      issue: String(issue),
      date: String(date),
      digits: nums.slice(0, LOTTERIES[lottery].groups[0].count),
      source: "online"
    };
  }

  return null;
}

function numberList(value) {
  if (Array.isArray(value)) return value.map(Number).filter((item) => Number.isFinite(item));
  if (value == null) return [];
  return String(value)
    .match(/\d+/g)
    ?.map(Number)
    .filter((item) => Number.isFinite(item)) || [];
}

function normalizeDrawList(lottery, list) {
  return list
    .map((draw) => normalizeDraw(lottery, draw))
    .filter(Boolean)
    .sort((a, b) => String(b.issue).localeCompare(String(a.issue), "zh-CN", { numeric: true }));
}

function normalizeDraw(lottery, draw) {
  const rule = LOTTERIES[lottery];
  const normalized = {
    issue: String(draw.issue || ""),
    date: String(draw.date || ""),
    source: draw.source || state.sourceLabel || "import"
  };

  for (const group of rule.groups) {
    const values = numberList(draw[group.key]).slice(0, group.count);
    if (values.length < group.count) return null;
    if (!values.every((num) => num >= group.min && num <= group.max)) return null;
    if (group.unique && new Set(values).size !== values.length) return null;
    normalized[group.key] = group.unique ? [...values].sort((a, b) => a - b) : values;
  }

  return normalized;
}

function currentRows() {
  const all = state.data[state.lottery] || [];
  const windowSize = Number(el.windowSize.value);
  return windowSize > 0 ? all.slice(0, windowSize) : all;
}

function analyze() {
  const rows = currentRows();
  const rule = LOTTERIES[state.lottery];
  const groupStats = {};

  for (const group of rule.groups) {
    const numbers = range(group.min, group.max);
    const freq = Object.fromEntries(numbers.map((num) => [num, 0]));
    const latestIndex = Object.fromEntries(numbers.map((num) => [num, null]));

    rows.forEach((draw, drawIndex) => {
      for (const num of draw[group.key] || []) {
        freq[num] += 1;
        if (latestIndex[num] === null) latestIndex[num] = drawIndex;
      }
    });

    const omissions = Object.fromEntries(
      numbers.map((num) => [num, latestIndex[num] === null ? rows.length : latestIndex[num]])
    );
    const entries = numbers.map((num) => ({
      num,
      freq: freq[num],
      miss: omissions[num],
      rate: rows.length ? freq[num] / rows.length : 0
    }));
    const hot = [...entries].sort((a, b) => b.freq - a.freq || a.num - b.num).slice(0, group.count + 2);
    const cold = [...entries].sort((a, b) => a.freq - b.freq || b.miss - a.miss || a.num - b.num).slice(0, group.count + 2);
    const missed = [...entries].sort((a, b) => b.miss - a.miss || a.freq - b.freq).slice(0, group.count + 2);

    groupStats[group.key] = { group, entries, hot, cold, missed };
  }

  return { rows, groupStats };
}

function buildPicks() {
  const rule = LOTTERIES[state.lottery];
  const { groupStats } = analyze();
  const pickCount = clampNumber(Number(el.pickCount.value), 1, 12, 5);
  const result = [];
  const model = el.modelType.value;

  for (let i = 0; i < pickCount; i += 1) {
    let bestPick = null;
    let bestScore = Infinity;
    const attempts = model === "random" ? 1 : 28;

    for (let attempt = 0; attempt < attempts; attempt += 1) {
      const pick = {};
      for (const group of rule.groups) {
        const stats = groupStats[group.key];
        const serial = i * 97 + attempt * 13;
        pick[group.key] = chooseNumbers(stats.entries, group, serial).sort((a, b) => a - b);
        if (!group.unique) pick[group.key] = chooseNumbers(stats.entries, group, serial);
      }

      const score = scorePickDiversity(pick, result, rule, model);
      if (score < bestScore) {
        bestPick = pick;
        bestScore = score;
      }
    }

    result.push(bestPick);
  }

  return result;
}

function scorePickDiversity(pick, existingPicks, rule, model) {
  if (model === "random") return 0;
  let score = 0;

  for (const group of rule.groups) {
    const values = pick[group.key] || [];
    const midpoint = (group.min + group.max) / 2;
    const oddCount = values.filter((num) => num % 2 === 1).length;
    const highCount = values.filter((num) => num > midpoint).length;
    const targetBalance = group.count / 2;

    score += Math.abs(oddCount - targetBalance) * 0.75;
    score += Math.abs(highCount - targetBalance) * 0.65;

    if (group.unique) {
      score += countConsecutivePairs(values) * 0.85;
    } else {
      score += countDuplicateDigits(values) * 1.25;
      score += countAdjacentSame(values) * 0.8;
    }

    for (const previous of existingPicks) {
      const previousValues = previous[group.key] || [];
      if (group.unique) {
        score += intersectionSize(values, previousValues) * 1.45;
      } else {
        score += samePositionCount(values, previousValues) * 1.6;
        score += multisetOverlap(values, previousValues) * 0.55;
      }
    }
  }

  score += existingPicks.some((previous) => samePick(previous, pick, rule)) ? 100 : 0;
  return score;
}

function chooseNumbers(entries, group, serial) {
  const model = el.modelType.value;
  if (model === "random") return randomPick(entries.map((item) => item.num), group.count, group.unique);

  const maxFreq = Math.max(...entries.map((item) => item.freq), 1);
  const maxMiss = Math.max(...entries.map((item) => item.miss), 1);
  const weights = getWeights(model);
  const scored = entries.map((entry) => {
    const hotScore = entry.freq / maxFreq;
    const coldScore = 1 - hotScore;
    const missScore = entry.miss / maxMiss;
    const randomScore = seededNoise(`${state.lottery}-${group.key}-${serial}-${entry.num}-${Date.now()}`);
    const score =
      weights.hot * hotScore +
      weights.cold * coldScore +
      weights.miss * missScore +
      weights.noise * randomScore;
    return { num: entry.num, score };
  });

  if (!group.unique) {
    return Array.from({ length: group.count }, (_, index) => weightedOne(scored, serial + index));
  }

  const selected = [];
  const pool = [...scored];
  while (selected.length < group.count && pool.length) {
    const chosen = weightedOne(pool, serial + selected.length);
    selected.push(chosen);
    const idx = pool.findIndex((item) => item.num === chosen);
    pool.splice(idx, 1);
  }
  return selected;
}

function getWeights(model) {
  if (model === "hot") return { hot: 0.75, cold: 0, miss: 0.1, noise: 0.15 };
  if (model === "cold") return { hot: 0, cold: 0.75, miss: 0.1, noise: 0.15 };
  if (model === "omission") return { hot: 0.1, cold: 0, miss: 0.75, noise: 0.15 };

  const total = Math.max(Number(el.hotWeight.value) + Number(el.missWeight.value) + Number(el.noiseWeight.value), 1);
  return {
    hot: Number(el.hotWeight.value) / total,
    cold: 0,
    miss: Number(el.missWeight.value) / total,
    noise: Number(el.noiseWeight.value) / total
  };
}

function weightedOne(pool, salt) {
  const minScore = Math.min(...pool.map((item) => item.score));
  const adjusted = pool.map((item) => ({ ...item, score: item.score - minScore + 0.02 }));
  const total = adjusted.reduce((sum, item) => sum + item.score, 0);
  let roll = Math.random() * total + salt * 0.000001;
  for (const item of adjusted) {
    roll -= item.score;
    if (roll <= 0) return item.num;
  }
  return adjusted.at(-1).num;
}

function intersectionSize(a, b) {
  const set = new Set(b);
  return a.filter((item) => set.has(item)).length;
}

function samePositionCount(a, b) {
  return a.reduce((count, value, index) => count + (value === b[index] ? 1 : 0), 0);
}

function multisetOverlap(a, b) {
  const counts = new Map();
  b.forEach((item) => counts.set(item, (counts.get(item) || 0) + 1));
  let total = 0;
  for (const item of a) {
    const count = counts.get(item) || 0;
    if (count > 0) {
      total += 1;
      counts.set(item, count - 1);
    }
  }
  return total;
}

function countDuplicateDigits(values) {
  return values.length - new Set(values).size;
}

function countAdjacentSame(values) {
  return values.reduce((count, value, index) => count + (index > 0 && value === values[index - 1] ? 1 : 0), 0);
}

function countConsecutivePairs(values) {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted.reduce((count, value, index) => count + (index > 0 && value === sorted[index - 1] + 1 ? 1 : 0), 0);
}

function samePick(a, b, rule) {
  return rule.groups.every((group) => serializeNumbers(a[group.key] || []) === serializeNumbers(b[group.key] || []));
}

function serializeNumbers(values) {
  return values.join(",");
}

function seededNoise(seed) {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0) / 4294967295;
}

function randomPick(numbers, count, unique) {
  if (!unique) {
    return Array.from({ length: count }, () => numbers[Math.floor(Math.random() * numbers.length)]);
  }
  return [...numbers].sort(() => Math.random() - 0.5).slice(0, count);
}

function render() {
  const rule = LOTTERIES[state.lottery];
  const rows = currentRows();
  const latest = state.data[state.lottery]?.[0];
  const analysis = analyze();

  el.sourcePill.textContent = state.sourceLabel;
  el.historyCount.textContent = `${rows.length} 期`;
  renderLatest(latest, rule);
  renderPicks(rule);
  renderStats(analysis, rule);
  renderOmissions(analysis);
  renderHistory(rule);
  drawFrequencyChart(analysis, rule);
}

function renderLatest(draw, rule) {
  if (!draw) {
    el.latestDraw.className = "draw-card empty-state";
    el.latestDraw.textContent = "暂无数据";
    return;
  }
  el.latestDraw.className = "draw-card";
  el.latestDraw.innerHTML = `
    <div class="draw-meta">
      <span>${escapeHtml(rule.name)} ${escapeHtml(draw.issue)}</span>
      <span>${escapeHtml(draw.date || "-")}</span>
    </div>
    ${renderCombinedBallRow(draw, rule)}
  `;
}

function renderPicks(rule) {
  if (!state.picks.length) {
    el.pickList.className = "pick-list empty-state";
    el.pickList.textContent = "点击“生成选号”后显示。";
    return;
  }
  el.pickList.className = "pick-list";
  el.pickList.innerHTML = state.picks
    .map(
      (pick, index) => `
      <article class="pick-item">
        <div class="pick-meta">
          <span>第 ${index + 1} 注</span>
          <span>${escapeHtml(modelLabel(el.modelType.value))}</span>
        </div>
        ${renderCombinedBallRow(pick, rule)}
      </article>
    `
    )
    .join("");
}

function renderCombinedBallRow(draw, rule) {
  return `
    <div class="ball-row" aria-label="${escapeHtml(rule.name)}号码">
      ${rule.groups
        .map((group) =>
          (draw[group.key] || [])
            .map((num) => `<span class="ball ${group.color}" title="${escapeHtml(group.label)}">${pad(num)}</span>`)
            .join("")
        )
        .join("")}
    </div>
  `;
}

function renderBallRow(values, group) {
  return `
    <div class="ball-row" aria-label="${escapeHtml(group.label)}">
      ${(values || [])
        .map((num) => `<span class="ball ${group.color}" title="${escapeHtml(group.label)}">${pad(num)}</span>`)
        .join("")}
    </div>
  `;
}

function renderStats({ rows, groupStats }, rule) {
  const blocks = [
    ["数据窗口", `${rows.length} 期`],
    ["当前模型", modelLabel(el.modelType.value)]
  ];

  for (const group of rule.groups) {
    const stats = groupStats[group.key];
    blocks.push([`${group.label}热号`, stats.hot.slice(0, group.count).map((item) => pad(item.num)).join(" ") || "-"]);
    blocks.push([`${group.label}冷号`, stats.cold.slice(0, group.count).map((item) => pad(item.num)).join(" ") || "-"]);
  }

  el.statsGrid.innerHTML = blocks
    .map(([label, value]) => `<div class="stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>`)
    .join("");
}

function renderOmissions({ groupStats }) {
  const firstGroup = Object.values(groupStats)[0];
  if (!firstGroup?.entries.length) {
    el.omissionGrid.className = "number-grid empty-state";
    el.omissionGrid.textContent = "暂无数据";
    el.maxMiss.textContent = "最大遗漏 -";
    return;
  }

  const sorted = [...firstGroup.entries].sort((a, b) => b.miss - a.miss || a.num - b.num);
  el.maxMiss.textContent = `最大遗漏 ${sorted[0].miss}`;
  el.omissionGrid.className = "number-grid";
  el.omissionGrid.innerHTML = sorted
    .slice(0, 18)
    .map(
      (entry) => `
      <div class="number-cell">
        <strong>${pad(entry.num)}</strong>
        <span>遗漏 ${entry.miss} 期</span>
        <span>出现 ${entry.freq} 次</span>
      </div>
    `
    )
    .join("");
}

function renderHistory(rule) {
  const query = el.historySearch.value.trim();
  const rows = (state.data[state.lottery] || [])
    .filter((draw) => !query || `${draw.issue} ${draw.date}`.includes(query))
    .slice(0, 150);

  el.historyHead.innerHTML = `
    <tr>
      <th>期号</th>
      <th>开奖日期</th>
      ${rule.groups.map((group) => `<th>${escapeHtml(group.label)}</th>`).join("")}
      <th>来源</th>
    </tr>
  `;
  el.historyBody.innerHTML =
    rows
      .map(
        (draw) => `
      <tr>
        <td>${escapeHtml(draw.issue)}</td>
        <td>${escapeHtml(draw.date || "-")}</td>
        ${rule.groups
          .map(
            (group) => `<td><div class="mini-balls">${(draw[group.key] || [])
              .map((num) => `<span class="mini-ball ${group.color}">${pad(num)}</span>`)
              .join("")}</div></td>`
          )
          .join("")}
        <td>${escapeHtml(draw.source || "-")}</td>
      </tr>
    `
      )
      .join("") || `<tr><td colspan="${rule.groups.length + 3}">没有匹配记录</td></tr>`;
}

function drawFrequencyChart({ groupStats }, rule) {
  const canvas = el.frequencyChart;
  const ctx = canvas.getContext("2d");
  const ratio = window.devicePixelRatio || 1;
  const rect = canvas.getBoundingClientRect();
  const isLight = document.documentElement.dataset.theme === "light";
  const chartColors = isLight
    ? {
        background: "#ffffff",
        grid: "rgba(17, 121, 200, 0.16)",
        hot: "#d8243d",
        bar: "#1179c8",
        text: "#101827",
        muted: "#617289"
      }
    : {
        background: "#070c17",
        grid: "rgba(35, 201, 255, 0.16)",
        hot: "#ff3156",
        bar: "#23c9ff",
        text: "#eef7ff",
        muted: "#8ea4bf"
      };
  canvas.width = Math.max(640, Math.floor(rect.width * ratio));
  canvas.height = Math.floor(320 * ratio);
  ctx.scale(ratio, ratio);

  const width = canvas.width / ratio;
  const height = canvas.height / ratio;
  ctx.clearRect(0, 0, width, height);
  ctx.fillStyle = chartColors.background;
  ctx.fillRect(0, 0, width, height);

  const stats = groupStats[rule.groups[0].key];
  if (!stats?.entries.length) {
    ctx.fillStyle = chartColors.muted;
    ctx.font = "14px Microsoft YaHei, sans-serif";
    ctx.fillText("暂无数据", 24, 36);
    return;
  }

  const padding = { top: 28, right: 18, bottom: 38, left: 34 };
  const chartW = width - padding.left - padding.right;
  const chartH = height - padding.top - padding.bottom;
  const maxFreq = Math.max(...stats.entries.map((item) => item.freq), 1);
  const barGap = 3;
  const barW = Math.max(5, chartW / stats.entries.length - barGap);

  ctx.strokeStyle = chartColors.grid;
  ctx.lineWidth = 1;
  for (let i = 0; i <= 4; i += 1) {
    const y = padding.top + (chartH / 4) * i;
    ctx.beginPath();
    ctx.moveTo(padding.left, y);
    ctx.lineTo(width - padding.right, y);
    ctx.stroke();
  }

  stats.entries.forEach((entry, index) => {
    const x = padding.left + index * (barW + barGap);
    const h = (entry.freq / maxFreq) * chartH;
    const y = padding.top + chartH - h;
    ctx.fillStyle = entry.freq >= maxFreq ? chartColors.hot : chartColors.bar;
    ctx.fillRect(x, y, barW, h);

    if (index % Math.ceil(stats.entries.length / 12) === 0 || stats.entries.length <= 16) {
      ctx.fillStyle = chartColors.muted;
      ctx.font = "11px Microsoft YaHei, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText(pad(entry.num), x + barW / 2, height - 14);
    }
  });

  ctx.fillStyle = chartColors.text;
  ctx.font = "13px Microsoft YaHei, sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`${rule.groups[0].label}出现频次`, padding.left, 18);
}

async function importData(event) {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const payload = JSON.parse(await file.text());
    applyDataPayload(payload, payload.meta?.name || "JSON 导入");
    persistCache();
    setStatus("JSON 数据导入完成。");
    render();
  } catch (error) {
    setStatus(`JSON 导入失败：${error.message}`, true);
  } finally {
    event.target.value = "";
  }
}

function exportData() {
  const blob = new Blob([JSON.stringify({ meta: { exportedAt: new Date().toISOString() }, ...state.data }, null, 2)], {
    type: "application/json"
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "lottery-data.json";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

async function copyPicks() {
  if (!state.picks.length) {
    setStatus("没有可复制的选号。", true);
    return;
  }
  const rule = LOTTERIES[state.lottery];
  const text = state.picks
    .map((pick, index) => {
      const parts = rule.groups.map((group) => `${group.label}: ${pick[group.key].map(pad).join(" ")}`);
      return `${rule.name} 第${index + 1}注 ${parts.join(" | ")}`;
    })
    .join("\n");
  try {
    await navigator.clipboard.writeText(text);
    setStatus("选号结果已复制。");
  } catch {
    setStatus("浏览器未开放剪贴板权限，可手动选中页面中的选号结果复制。", true);
  }
}

function modelLabel(value) {
  return (
    {
      balanced: "分散均衡模型",
      hot: "热号倾向",
      cold: "冷号倾向",
      omission: "遗漏补位",
      random: "纯随机"
    }[value] || value
  );
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("zh-CN", { hour12: false });
}

function range(min, max) {
  return Array.from({ length: max - min + 1 }, (_, index) => min + index);
}

function pad(num) {
  return String(num).padStart(2, "0");
}

function clampNumber(value, min, max, fallback) {
  if (!Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function setStatus(message, isError = false) {
  el.statusLine.textContent = message;
  el.statusLine.style.color = isError ? "#9e1830" : "";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}
