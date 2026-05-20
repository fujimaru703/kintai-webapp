const DEFAULT_SETTINGS = {
  rateBasic: 1374,
  rateA: 1599,
  rateNight: 1717.5,
  rateHoliday: 50,
  holidays: [
    "2026-05-03", "2026-05-04", "2026-05-05", "2026-05-06",
    "2026-05-07", "2026-07-20", "2026-08-11", "2026-09-21",
    "2026-09-22", "2026-09-23", "2026-10-12", "2026-11-03", "2026-11-23"
  ]
};

const els = {
  workDate: document.getElementById("workDate"),
  startTime: document.getElementById("startTime"),
  endTime: document.getElementById("endTime"),
  addBtn: document.getElementById("addBtn"),
  clearInputBtn: document.getElementById("clearInputBtn"),
  rows: document.getElementById("rows"),
  rateBasic: document.getElementById("rateBasic"),
  rateA: document.getElementById("rateA"),
  rateNight: document.getElementById("rateNight"),
  rateHoliday: document.getElementById("rateHoliday"),
  holidays: document.getElementById("holidays"),
  saveSettingsBtn: document.getElementById("saveSettingsBtn"),
  resetSettingsBtn: document.getElementById("resetSettingsBtn"),
  exportBtn: document.getElementById("exportBtn"),
  clearAllBtn: document.getElementById("clearAllBtn"),
  sumHours: document.getElementById("sumHours"),
  sumPay: document.getElementById("sumPay"),
  installBtn: document.getElementById("installBtn")
};

let settings = loadSettings();
let records = loadRecords();
let editingId = null;
let deferredPrompt = null;

function minutesFromTime(value) {
  if (!value) return null;
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
}

function fmtMinutes(mins) {
  if (!mins || mins <= 0) return "";
  const h = Math.floor(mins / 60);
  const m = Math.round(mins % 60);
  return `${h}:${String(m).padStart(2, "0")}`;
}

function money(value) {
  return new Intl.NumberFormat("ja-JP", { style: "currency", currency: "JPY", maximumFractionDigits: 0 }).format(value || 0);
}

function isHoliday(dateText) {
  if (!dateText) return false;
  const d = new Date(dateText + "T00:00:00");
  const isSunday = d.getDay() === 0;
  return isSunday || settings.holidays.includes(dateText);
}

function calc(record) {
  const start = minutesFromTime(record.start);
  let end = minutesFromTime(record.end);
  if (start === null || end === null) return null;
  if (end < start) end += 24 * 60;

  const t1945 = 19 * 60 + 45;
  const t2200 = 22 * 60;
  const t2245 = 22 * 60 + 45;
  const workMins = end - start;

  const g = Math.max(0, Math.min(end, t1945) - start);
  const h = Math.max(0, Math.min(end, t2200) - Math.max(start, t1945));
  const nightRaw = Math.max(0, end - Math.max(start, t2200));
  const breakMins = workMins >= 360 ? Math.max(0, Math.min(end, t2245) - Math.max(start, t2200)) : 0;
  const i = Math.max(0, nightRaw - breakMins);
  const total = g + h + i;
  const holidayAdd = isHoliday(record.date) ? total / 60 * Number(settings.rateHoliday) : 0;
  const pay = (g / 60 * Number(settings.rateBasic)) +
              (h / 60 * Number(settings.rateA)) +
              (i / 60 * Number(settings.rateNight)) +
              holidayAdd;

  return { g, h, i, total, pay, holiday: isHoliday(record.date), breakMins };
}

function loadSettings() {
  try {
    return { ...DEFAULT_SETTINGS, ...JSON.parse(localStorage.getItem("kintaiSettings") || "{}") };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

function saveSettings() {
  localStorage.setItem("kintaiSettings", JSON.stringify(settings));
}

function loadRecords() {
  try {
    return JSON.parse(localStorage.getItem("kintaiRecords") || "[]");
  } catch {
    return [];
  }
}

function saveRecords() {
  localStorage.setItem("kintaiRecords", JSON.stringify(records));
}

function fillSettingsForm() {
  els.rateBasic.value = settings.rateBasic;
  els.rateA.value = settings.rateA;
  els.rateNight.value = settings.rateNight;
  els.rateHoliday.value = settings.rateHoliday;
  els.holidays.value = settings.holidays.join("\n");
}

function readSettingsForm() {
  settings = {
    rateBasic: Number(els.rateBasic.value || 0),
    rateA: Number(els.rateA.value || 0),
    rateNight: Number(els.rateNight.value || 0),
    rateHoliday: Number(els.rateHoliday.value || 0),
    holidays: els.holidays.value.split(/\n|,/).map(v => v.trim()).filter(Boolean)
  };
  saveSettings();
  render();
}

function clearInput() {
  editingId = null;
  els.workDate.value = "";
  els.startTime.value = "";
  els.endTime.value = "";
  els.addBtn.textContent = "追加・更新";
}

function addOrUpdate() {
  const record = {
    id: editingId || crypto.randomUUID(),
    date: els.workDate.value,
    start: els.startTime.value,
    end: els.endTime.value
  };
  if (!record.date || !record.start || !record.end) {
    alert("日付・出勤・退勤を入力してください。");
    return;
  }
  const index = records.findIndex(r => r.id === record.id);
  if (index >= 0) records[index] = record;
  else records.push(record);
  records.sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  saveRecords();
  clearInput();
  render();
}

function editRecord(id) {
  const r = records.find(x => x.id === id);
  if (!r) return;
  editingId = id;
  els.workDate.value = r.date;
  els.startTime.value = r.start;
  els.endTime.value = r.end;
  els.addBtn.textContent = "この行を更新";
  window.scrollTo({ top: 0, behavior: "smooth" });
}

function deleteRecord(id) {
  records = records.filter(r => r.id !== id);
  saveRecords();
  render();
}

function render() {
  let sumMins = 0;
  let sumPay = 0;
  els.rows.innerHTML = records.map(r => {
    const c = calc(r);
    if (c) {
      sumMins += c.total;
      sumPay += c.pay;
    }
    const dateClass = c?.holiday ? "holiday" : "";
    const breakNote = c?.breakMins ? ` title="22:00～22:45休憩 ${fmtMinutes(c.breakMins)} 控除"` : "";
    return `<tr${breakNote}>
      <td class="${dateClass}">${r.date}</td>
      <td>${r.start}</td>
      <td>${r.end}</td>
      <td>${fmtMinutes(c?.g)}</td>
      <td>${fmtMinutes(c?.h)}</td>
      <td>${fmtMinutes(c?.i)}</td>
      <td>${fmtMinutes(c?.total)}</td>
      <td>${money(c?.pay)}</td>
      <td><div class="row-actions"><button class="secondary" onclick="editRecord('${r.id}')">編集</button><button class="danger" onclick="deleteRecord('${r.id}')">削除</button></div></td>
    </tr>`;
  }).join("");
  els.sumHours.textContent = fmtMinutes(sumMins) || "0:00";
  els.sumPay.textContent = money(sumPay);
}

function exportCsv() {
  const header = ["日付", "出勤", "退勤", "基本G", "A H", "深夜I", "総労働J", "日給K"];
  const lines = [header];
  records.forEach(r => {
    const c = calc(r);
    lines.push([r.date, r.start, r.end, fmtMinutes(c?.g), fmtMinutes(c?.h), fmtMinutes(c?.i), fmtMinutes(c?.total), Math.round(c?.pay || 0)]);
  });
  const csv = lines.map(row => row.map(v => `"${String(v ?? "").replaceAll('"', '""')}"`).join(",")).join("\r\n");
  const blob = new Blob(["\ufeff" + csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "勤務実績.csv";
  a.click();
  URL.revokeObjectURL(url);
}

els.addBtn.addEventListener("click", addOrUpdate);
els.clearInputBtn.addEventListener("click", clearInput);
els.saveSettingsBtn.addEventListener("click", readSettingsForm);
els.resetSettingsBtn.addEventListener("click", () => {
  if (!confirm("時給区分・祝日設定を初期値に戻しますか？")) return;
  settings = { ...DEFAULT_SETTINGS };
  saveSettings();
  fillSettingsForm();
  render();
});
els.exportBtn.addEventListener("click", exportCsv);
els.clearAllBtn.addEventListener("click", () => {
  if (!confirm("勤務実績をすべて削除しますか？")) return;
  records = [];
  saveRecords();
  render();
});

window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  deferredPrompt = e;
  els.installBtn.classList.remove("hidden");
});
els.installBtn.addEventListener("click", async () => {
  if (!deferredPrompt) return;
  deferredPrompt.prompt();
  await deferredPrompt.userChoice;
  deferredPrompt = null;
  els.installBtn.classList.add("hidden");
});

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => navigator.serviceWorker.register("service-worker.js"));
}

fillSettingsForm();
render();
