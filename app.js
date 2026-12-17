"use strict";
const STORAGE_KEY = "daytrace.entries.v1";
const MOODS = [
  { id: "great", label: "最高", emoji: "✦", color: "var(--great)" },
  { id: "good", label: "いい感じ", emoji: "●", color: "var(--good)" },
  { id: "calm", label: "ふつう", emoji: "◒", color: "var(--calm)" },
  { id: "low", label: "いまいち", emoji: "◕", color: "var(--low)" },
  { id: "hard", label: "しんどい", emoji: "▼", color: "var(--hard)" }
];
const $ = (s, root = document) => root.querySelector(s);
const entriesElement = $("#entries");
const form = $("#entryForm");
const editor = $("#editor");
const moodColors = { great: "var(--great)", good: "var(--good)", calm: "var(--calm)", low: "var(--low)", hard: "var(--hard)" };
let entries = loadEntries();
let editingId = null;
let toastTimer;

function loadEntries() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const data = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(x => x && typeof x.id === "string" && isValidDate(x.date) && MOODS.some(m => m.id === x.mood) && typeof x.title === "string").map(x => ({ id: x.id, date: x.date, mood: x.mood, title: x.title.slice(0,70), body: typeof x.body === "string" ? x.body.slice(0,1200) : "", created: Number(x.created) || Date.now() })) : [];
  } catch { return []; }
}
function persist() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(entries)); return true; }
  catch { showToast("保存できませんでした。ブラウザーの空き容量を確認してください。"); return false; }
}
function mood(id) { return MOODS.find(item => item.id === id) || MOODS[2]; }
function localDate(date = new Date()) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 10);
}
function dateObj(value) { return new Date(`${value}T12:00:00`); }
function formatDate(value, options) { return dateObj(value).toLocaleDateString("ja-JP", options); }
function isValidDate(value) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00`);
  return !Number.isNaN(date.getTime()) && localDate(date) === value;
}
function createId() {
  return globalThis.crypto?.randomUUID?.() || `day-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, ch => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]); }
function setup() {
  const now = new Date();
  $("#todayLabel").textContent = now.toLocaleDateString("ja-JP", { year: "numeric", month: "long", day: "numeric", weekday: "long" });
  $("#entryDate").value = localDate(now);
  $("#moodOptions").innerHTML = MOODS.map((item, i) => `<label class="mood-choice"><input type="radio" name="mood" value="${item.id}" ${i === 1 ? "checked" : ""} required><span><i style="--mood:${item.color}"></i>${item.label}</span></label>`).join("");
  render();
  renderRhythm();
  ["#searchInput", "#sortOrder"].forEach(selector => $(selector).addEventListener("input", render));
  $("#moodFilter").addEventListener("input", () => { render(); renderRhythm(); });
  $("#jumpToForm").addEventListener("click", () => openEditor());
  $("#heroWrite").addEventListener("click", () => openEditor());
  $("#addEntry").addEventListener("click", () => openEditor());
  $("#emptyWrite").addEventListener("click", () => openEditor());
  $("#closeEditor").addEventListener("click", closeEditor);
  $("#cancelEntry").addEventListener("click", closeEditor);
  $("#clearMoodFilter").addEventListener("click", () => { $("#moodFilter").value = "all"; $("#searchInput").value = ""; render(); });
  form.addEventListener("submit", saveEntry);
  $("#exportData").addEventListener("click", exportEntries);
  $("#importData").addEventListener("change", importEntries);
  entriesElement.addEventListener("click", handleEntryAction);
  $("#rhythmGrid").addEventListener("click", handleRhythmClick);
}
function openEditor(entry) {
  editingId = entry?.id || null;
  $("#editorTitle").textContent = editingId ? "日記を書き直す" : "今日のことを書こう";
  $("#saveEntry").textContent = editingId ? "変更を保存する" : "日記を保存する";
  $("#entryDate").value = entry?.date || localDate();
  $("#entryTitle").value = entry?.title || "";
  $("#entryBody").value = entry?.body || "";
  const moodId = entry?.mood || "good";
  const radio = $(`input[name="mood"][value="${moodId}"]`);
  if (radio) radio.checked = true;
  $("#formFeedback").textContent = "";
  editor.hidden = false;
  editor.scrollIntoView({ behavior: "smooth", block: "start" });
  window.setTimeout(() => $("#entryTitle").focus({ preventScroll: true }), 160);
}
function closeEditor() { editor.hidden = true; editingId = null; form.reset(); $("#entryDate").value = localDate(); $("#formFeedback").textContent = ""; }
function saveEntry(event) {
  event.preventDefault();
  const title = $("#entryTitle").value.trim();
  const date = $("#entryDate").value;
  const moodId = $("input[name=\"mood\"]:checked")?.value;
  if (!title || !date || !MOODS.some(m => m.id === moodId)) { $("#formFeedback").textContent = "日付、気分、タイトルを確認してください。"; return; }
  const existing = entries.find(x => x.id === editingId);
  if (!isValidDate(date)) { $("#formFeedback").textContent = "正しい日付を入力してください。"; return; }
  const record = { id: editingId || createId(), date, mood: moodId, title, body: $("#entryBody").value.trim(), created: existing?.created || Date.now() };
  entries = [record, ...entries.filter(x => x.id !== editingId)].sort((a,b) => b.date.localeCompare(a.date) || b.created - a.created);
  if (!persist()) return;
  closeEditor(); render(); renderRhythm(); showToast(existing ? "日記を書き直しました" : "今日のページを保存しました");
}
function getFilteredEntries() {
  const query = $("#searchInput").value.trim().toLocaleLowerCase();
  const moodFilter = $("#moodFilter").value;
  return entries.filter(item => (moodFilter === "all" || item.mood === moodFilter) && (!query || `${item.title} ${item.body} ${mood(item.mood).label}`.toLocaleLowerCase().includes(query))).sort((a,b) => $("#sortOrder").value === "newest" ? b.date.localeCompare(a.date) || b.created - a.created : a.date.localeCompare(b.date) || a.created - b.created);
}
function render() {
  const filtered = getFilteredEntries();
  entriesElement.innerHTML = filtered.map(entry => {
    const d = dateObj(entry.date), itemMood = mood(entry.mood);
    return `<article class="entry" data-id="${escapeHtml(entry.id)}"><time class="entry-date" datetime="${entry.date}"><strong>${d.toLocaleDateString("ja-JP", { month: "short", day: "numeric" })}</strong><span>${d.toLocaleDateString("ja-JP", { year: "numeric", weekday: "short" })}</span></time><div class="entry-content"><div class="entry-title-row"><h3 class="entry-title">${escapeHtml(entry.title)}</h3><span class="entry-mood"><i style="background:${moodColors[entry.mood]}"></i>${itemMood.label}</span></div>${entry.body ? `<p class="entry-body">${escapeHtml(entry.body)}</p>` : ""}</div><div class="entry-actions"><button class="entry-action" data-action="edit" type="button" aria-label="${escapeHtml(entry.title)}を編集">編集</button><button class="entry-action delete" data-action="delete" type="button" aria-label="${escapeHtml(entry.title)}を削除">削除</button></div></article>`;
  }).join("");
  $("#entryCount").textContent = entries.length.toLocaleString("ja-JP");
  $("#streakCount").textContent = calculateStreak().toLocaleString("ja-JP");
  $("#resultCount").textContent = `${filtered.length}件`;
  const isEmpty = filtered.length === 0;
  $("#emptyState").hidden = !isEmpty;
  entriesElement.hidden = isEmpty;
  if (isEmpty && entries.length) { $("#emptyTitle").textContent = "見つかる日記がありません。"; $("#emptyCopy").textContent = "検索や気分の条件を変えてみてください。"; $("#emptyWrite").hidden = true; }
  else { $("#emptyTitle").textContent = "まだ今日のページはまっさら。"; $("#emptyCopy").textContent = "ひとことから始めてみよう。うまく書かなくても大丈夫。"; $("#emptyWrite").hidden = false; }
}
function calculateStreak() {
  const days = new Set(entries.map(x => x.date));
  if (!days.size) return 0;
  let d = new Date(`${localDate()}T12:00:00`);
  if (!days.has(localDate(d))) d.setDate(d.getDate() - 1);
  let streak = 0;
  while (days.has(localDate(d)) && streak < 10000) { streak++; d.setDate(d.getDate() - 1); }
  return streak;
}
function renderRhythm() {
  const today = dateObj(localDate());
  const start = new Date(today); start.setDate(today.getDate() - today.getDay() - 35);
  const byDate = new Map();
  entries.forEach(x => { if (!byDate.has(x.date)) byDate.set(x.date, x); });
  const months = [];
  for (let week = 0; week < 6; week++) {
    const date = new Date(start); date.setDate(start.getDate() + week * 7);
    const label = date.toLocaleDateString("ja-JP", { month: "short" });
    if (!months.length || months[months.length - 1] !== label) months.push(label);
  }
  $("#rhythmMonths").innerHTML = months.map(x => `<span>${x}</span>`).join("");
  const cells = [];
  for (let i = 0; i < 42; i++) {
    const date = new Date(start); date.setDate(start.getDate() + i);
    const value = localDate(date), entry = byDate.get(value);
    const future = value > localDate();
    cells.push(`<button type="button" class="rhythm-cell${$("#moodFilter").value !== "all" && entry?.mood === $("#moodFilter").value ? " selected" : ""}" data-date="${value}" ${entry ? `data-mood="${entry.mood}"` : ""} ${future ? "disabled" : ""} aria-label="${formatDate(value,{year:"numeric",month:"long",day:"numeric"})}${entry ? `、気分 ${mood(entry.mood).label}` : "、日記なし"}" title="${formatDate(value,{month:"long",day:"numeric"})}${entry ? ` · ${mood(entry.mood).label}` : " · 日記なし"}"></button>`);
  }
  $("#rhythmGrid").innerHTML = cells.join("");
  $("#rhythmRange").textContent = `${formatDate(localDate(start),{month:"short",day:"numeric"})} 〜 ${formatDate(localDate(today),{month:"short",day:"numeric"})}`;
}
function handleRhythmClick(event) {
  const cell = event.target.closest(".rhythm-cell");
  if (!cell) return;
  const entry = entries.find(x => x.date === cell.dataset.date);
  if (entry) { $("#moodFilter").value = entry.mood; $("#searchInput").value = ""; render(); $("#diary").scrollIntoView({behavior:"smooth"}); }
  else if (cell.dataset.date <= localDate()) { openEditor({ date: cell.dataset.date }); }
}
function handleEntryAction(event) {
  const button = event.target.closest("[data-action]");
  if (!button) return;
  const entry = entries.find(x => x.id === button.closest(".entry")?.dataset.id);
  if (!entry) return;
  if (button.dataset.action === "edit") openEditor(entry);
  if (button.dataset.action === "delete" && window.confirm(`「${entry.title}」の日記を削除しますか？`)) {
    entries = entries.filter(x => x.id !== entry.id);
    if (persist()) { render(); renderRhythm(); showToast("日記を削除しました"); }
  }
}
function exportEntries() {
  const blob = new Blob([JSON.stringify({ app:"DAYTRACE", version:1, exportedAt:new Date().toISOString(), entries }, null, 2)], {type:"application/json"});
  const url = URL.createObjectURL(blob), link = document.createElement("a");
  link.href = url; link.download = `daytrace-${localDate()}.json`; link.click(); URL.revokeObjectURL(url); showToast("バックアップを書き出しました");
}
async function importEntries(event) {
  const file = event.target.files?.[0]; if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    const incoming = Array.isArray(parsed) ? parsed : parsed.entries;
    if (!Array.isArray(incoming) || incoming.some(x => !x || typeof x.title !== "string" || !isValidDate(x.date) || !MOODS.some(m => m.id === x.mood))) throw new Error("format");
    const existingIds = new Set(entries.map(x => x.id));
    const normalized = incoming.map(x => ({id: typeof x.id === "string" && !existingIds.has(x.id) ? x.id : crypto.randomUUID(), date:x.date, mood:x.mood, title:x.title.slice(0,70), body:typeof x.body === "string" ? x.body.slice(0,1200) : "", created:Number(x.created)||Date.now()}));
    const merged = [...entries, ...normalized].sort((a,b) => b.date.localeCompare(a.date) || b.created - a.created);
    const oldEntries = entries; entries = merged;
    if (persist()) { render(); renderRhythm(); showToast(`${normalized.length}件の日記を読み込みました`); }
    else entries = oldEntries;
  } catch { showToast("このバックアップは読み込めません。JSONファイルを確認してください。"); }
  finally { event.target.value = ""; }
}
function showToast(message) {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toastTimer); toastTimer = window.setTimeout(() => el.classList.remove("show"), 2600);
}
setup();
