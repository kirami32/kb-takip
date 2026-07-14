let state = Storage.load();
let prices = { gramAltin: null, ceyrekAltin: null };
let pollTimer = null;
const pendingTimeouts = {};
const history = { gramAltin: [], ceyrekAltin: [], hisseler: {} };
const charts = {};

const fmtTL = (n) =>
  n.toLocaleString("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 0 });
const fmtTL2 = (n) =>
  n.toLocaleString("tr-TR", { style: "currency", currency: "TRY", maximumFractionDigits: 2 });

function persist() {
  Storage.save(state);
}

// ---------- Sekme geçişleri ----------
function showScreen(name) {
  document.querySelectorAll(".screen").forEach((el) => el.classList.remove("active"));
  document.querySelectorAll("nav.tabbar button").forEach((el) => el.classList.remove("active"));
  document.getElementById(`screen-${name}`).classList.add("active");
  document.getElementById(`tab-${name}`).classList.add("active");
  if (name === "varlik") renderVarlik();
}

// ---------- Fiyat çekme ----------
function pushHistory(arr, value) {
  arr.push(value);
  if (arr.length > 30) arr.shift();
}

async function refreshPrices(showSpinner = true) {
  const btn = document.getElementById("refresh-btn");
  if (showSpinner && btn) btn.classList.add("spinning");
  try {
    const gold = await Api.fetchGold();
    prices.gramAltin = gold.gramAltin;
    prices.ceyrekAltin = gold.ceyrekAltin;
    pushHistory(history.gramAltin, parseFloat(gold.gramAltin.alis));
    pushHistory(history.ceyrekAltin, parseFloat(gold.ceyrekAltin.alis));

    document.getElementById("last-update").textContent =
      "Son güncelleme: " + new Date().toLocaleTimeString("tr-TR");
  } catch (e) {
    document.getElementById("last-update").textContent = "Güncellenemedi: " + e.message;
  } finally {
    if (showSpinner && btn) setTimeout(() => btn.classList.remove("spinning"), 400);
    renderYatirimlar();
    if (document.getElementById("screen-varlik").classList.contains("active")) renderVarlik();
  }
}

function startPolling() {
  if (pollTimer) clearInterval(pollTimer);
  pollTimer = setInterval(() => {
    if (!document.hidden) refreshPrices(false);
  }, state.settings.pollMs);
}

document.addEventListener("visibilitychange", () => {
  if (!document.hidden) refreshPrices(false);
});

// ---------- Yatırımlar ekranı ----------
function gramAltinUnit() {
  return prices.gramAltin ? parseFloat(prices.gramAltin.alis) : 0;
}
function ceyrekAltinUnit() {
  return prices.ceyrekAltin ? parseFloat(prices.ceyrekAltin.alis) : 0;
}
function hisseTotal(h) {
  return h.manuelFiyat * h.qty;
}
function hisseChangePct(h) {
  if (!h.oncekiFiyat || h.oncekiFiyat === h.manuelFiyat) return null;
  return ((h.manuelFiyat - h.oncekiFiyat) / h.oncekiFiyat) * 100;
}

function changeBadgeHtml(pct) {
  if (pct === null || pct === undefined || Number.isNaN(pct)) {
    return `<span class="asset-change flat">—</span>`;
  }
  const cls = pct >= 0 ? "up" : "down";
  const sign = pct >= 0 ? "+" : "";
  return `<span class="asset-change ${cls}">${sign}${pct.toFixed(2)}%</span>`;
}

function sparklineColor(arr) {
  if (arr.length < 2) return "#9aa3b2";
  return arr[arr.length - 1] >= arr[0] ? "#3ecf8e" : "#e5675f";
}

function renderSparkline(canvasId, dataArr) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  const color = sparklineColor(dataArr);
  const cfg = {
    type: "line",
    data: {
      labels: dataArr.map((_, i) => i),
      datasets: [
        {
          data: dataArr,
          borderColor: color,
          borderWidth: 2,
          pointRadius: 0,
          tension: 0.35,
          fill: true,
          backgroundColor: color + "22"
        }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      animation: false,
      scales: { x: { display: false }, y: { display: false } },
      plugins: { legend: { display: false }, tooltip: { enabled: false } }
    }
  };
  if (charts[canvasId]) {
    charts[canvasId].data.datasets[0].data = dataArr;
    charts[canvasId].data.datasets[0].borderColor = color;
    charts[canvasId].data.datasets[0].backgroundColor = color + "22";
    charts[canvasId].data.labels = cfg.data.labels;
    charts[canvasId].update();
  } else if (dataArr.length >= 2) {
    charts[canvasId] = new Chart(canvas, cfg);
  }
}

function tickerCard({ id, symbol, name, unitPrice, unitLabel, pct, totalValue, qty, qtyLabel, sparkArr, priceEditable, manuelValue, onQtyChange, onPriceChange }) {
  const priceHtml = priceEditable
    ? `<input class="price-input" type="number" min="0" step="0.01" value="${manuelValue}"
        onchange="${onPriceChange}" />`
    : `<div class="ticker-price">${fmtTL2(unitPrice)}</div>`;

  return `
    <div class="ticker-card">
      <div class="ticker-top">
        <div class="ticker-id">
          <span class="ticker-symbol">${symbol}</span>
          <span class="ticker-name">${name}</span>
        </div>
        ${changeBadgeHtml(pct)}
      </div>
      <div class="ticker-mid">
        <div class="ticker-price-wrap">
          <div class="ticker-price-label">${unitLabel}</div>
          ${priceHtml}
        </div>
        <canvas class="sparkline" id="spark-${id}"></canvas>
      </div>
      <div class="ticker-bottom">
        <div class="qty-control">
          <label>${qtyLabel}</label>
          <input class="holding-input" type="number" min="0" step="0.01" value="${qty}"
            onchange="${onQtyChange}" />
        </div>
        <div class="ticker-total">
          <div class="total-label-sm">Toplam</div>
          <div class="total-value-sm">${fmtTL(totalValue)}</div>
        </div>
      </div>
    </div>`;
}

function renderYatirimlar() {
  const el = document.getElementById("yatirim-list");
  const g = state.holdings.gramAltin;
  const c = state.holdings.ceyrekAltin;

  let html = "";

  html += tickerCard({
    id: "gram",
    symbol: "GRAM ALTIN",
    name: "1 gram",
    unitPrice: gramAltinUnit(),
    unitLabel: "1 adet fiyatı",
    pct: prices.gramAltin ? parseFloat(prices.gramAltin.degisim) : null,
    totalValue: gramAltinUnit() * g.qty,
    qty: g.qty,
    qtyLabel: "Miktarın (gr)",
    onQtyChange: `updateQty('gramAltin', this.value)`
  });

  html += tickerCard({
    id: "ceyrek",
    symbol: "ÇEYREK ALTIN",
    name: "1 çeyrek",
    unitPrice: ceyrekAltinUnit(),
    unitLabel: "1 adet fiyatı",
    pct: prices.ceyrekAltin ? parseFloat(prices.ceyrekAltin.degisim) : null,
    totalValue: ceyrekAltinUnit() * c.qty,
    qty: c.qty,
    qtyLabel: "Miktarın (adet)",
    onQtyChange: `updateQty('ceyrekAltin', this.value)`
  });

  state.holdings.hisseler.forEach((h, i) => {
    if (!history.hisseler[h.sembol]) history.hisseler[h.sembol] = [h.manuelFiyat];
    html += tickerCard({
      id: `hisse-${i}`,
      symbol: h.sembol,
      name: h.ad,
      unitLabel: "1 adet fiyatı (manuel)",
      pct: hisseChangePct(h),
      totalValue: hisseTotal(h),
      qty: h.qty,
      qtyLabel: "Miktarın (adet)",
      priceEditable: true,
      manuelValue: h.manuelFiyat,
      onQtyChange: `updateHisse(${i}, 'qty', this.value)`,
      onPriceChange: `updateHisse(${i}, 'manuelFiyat', this.value)`
    });
  });

  el.innerHTML = html;

  renderSparkline("spark-gram", history.gramAltin);
  renderSparkline("spark-ceyrek", history.ceyrekAltin);
  state.holdings.hisseler.forEach((h, i) => {
    renderSparkline(`spark-hisse-${i}`, history.hisseler[h.sembol]);
  });
}

function updateQty(key, val) {
  state.holdings[key].qty = parseFloat(val) || 0;
  persist();
  renderYatirimlar();
}
function updateHisse(i, field, val) {
  const h = state.holdings.hisseler[i];
  if (field === "manuelFiyat") {
    const yeni = parseFloat(val) || 0;
    if (yeni !== h.manuelFiyat) {
      h.oncekiFiyat = h.manuelFiyat;
      h.manuelFiyat = yeni;
      pushHistory(history.hisseler[h.sembol] || (history.hisseler[h.sembol] = []), yeni);
    }
  } else {
    h[field] = parseFloat(val) || 0;
  }
  persist();
  renderYatirimlar();
}

// ---------- Görevler ekranı ----------
function renderGorevler() {
  const el = document.getElementById("todo-list");
  if (!state.todos.length) {
    el.innerHTML = `<div class="empty-state">Henüz görev yok. Aşağıdan ekleyebilirsin.</div>`;
    return;
  }
  const sorted = [...state.todos].sort((a, b) => {
    if (a.done !== b.done) return a.done ? 1 : -1;
    return (a.due || "9999") > (b.due || "9999") ? 1 : -1;
  });
  el.innerHTML = sorted
    .map((t) => {
      const due = t.due
        ? new Date(t.due).toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" })
        : "";
      return `
        <div class="todo-item">
          <div class="todo-check ${t.done ? "done" : ""}" onclick="toggleTodo('${t.id}')"></div>
          <div style="flex:1">
            <div class="todo-text ${t.done ? "done" : ""}">${escapeHtml(t.text)}</div>
            ${due ? `<div class="todo-due">⏰ ${due}</div>` : ""}
          </div>
          <button class="todo-del" onclick="deleteTodo('${t.id}')">✕</button>
        </div>`;
    })
    .join("");
}

function escapeHtml(s) {
  const div = document.createElement("div");
  div.textContent = s;
  return div.innerHTML;
}

function addTodo() {
  const textEl = document.getElementById("todo-text-input");
  const dueEl = document.getElementById("todo-due-input");
  const text = textEl.value.trim();
  if (!text) return;
  const todo = {
    id: crypto.randomUUID(),
    text,
    done: false,
    due: dueEl.value || null,
    notified: false
  };
  state.todos.push(todo);
  persist();
  textEl.value = "";
  dueEl.value = "";
  renderGorevler();
  scheduleReminder(todo);
}

function toggleTodo(id) {
  const t = state.todos.find((x) => x.id === id);
  if (t) t.done = !t.done;
  persist();
  renderGorevler();
}

function deleteTodo(id) {
  state.todos = state.todos.filter((x) => x.id !== id);
  if (pendingTimeouts[id]) clearTimeout(pendingTimeouts[id]);
  persist();
  renderGorevler();
}

function scheduleReminder(todo) {
  if (!todo.due || todo.done || todo.notified) return;
  const ms = new Date(todo.due).getTime() - Date.now();
  if (ms <= 0) return;
  if (ms > 2147000000) return; // setTimeout üst sınırı (~24.8 gün)
  pendingTimeouts[todo.id] = setTimeout(() => {
    notify("Hatırlatma", todo.text);
    todo.notified = true;
    persist();
  }, ms);
}

function scheduleAllReminders() {
  state.todos.forEach(scheduleReminder);
}

function notify(title, body) {
  if (Notification.permission === "granted") {
    new Notification(title, { body, icon: "icons/icon.svg" });
  }
}

function ensureNotificationPermission() {
  if (Notification.permission === "default") {
    Notification.requestPermission();
  }
}

// ---------- Varlık (net worth) ekranı ----------
function renderVarlik() {
  const el = document.getElementById("varlik-content");
  const items = [
    { ad: "Gram Altın", tutar: gramAltinUnit() * state.holdings.gramAltin.qty },
    { ad: "Çeyrek Altın", tutar: ceyrekAltinUnit() * state.holdings.ceyrekAltin.qty }
  ];
  state.holdings.hisseler.forEach((h) => items.push({ ad: `${h.ad} (${h.sembol})`, tutar: hisseTotal(h) }));

  const total = items.reduce((sum, i) => sum + i.tutar, 0);

  let html = `
    <div class="card total-card">
      <div class="total-label">Toplam Mal Varlığı</div>
      <div class="total-amount">${fmtTL(total)}</div>
    </div>
    <div class="section-title">Dağılım</div>
    <div class="card">`;

  items
    .filter((i) => i.tutar > 0)
    .sort((a, b) => b.tutar - a.tutar)
    .forEach((i) => {
      const pct = total > 0 ? ((i.tutar / total) * 100).toFixed(1) : "0.0";
      html += `
        <div class="breakdown-item">
          <span>${i.ad}</span>
          <span>${fmtTL(i.tutar)} <span class="pct">(%${pct})</span></span>
        </div>`;
    });

  html += `</div>`;
  el.innerHTML = html;
}

// ---------- Başlangıç ----------
window.addEventListener("DOMContentLoaded", () => {
  renderYatirimlar();
  renderGorevler();
  startPolling();
  refreshPrices();
  scheduleAllReminders();
  ensureNotificationPermission();

  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("service-worker.js").catch(() => {});
  }
});
