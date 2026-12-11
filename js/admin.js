/* ============================================================
   F1 INTERNATIONAL CHAMPIONSHIP — admin.js
   Panel de administración.
   ============================================================ */

function isAdminLogged() { return sessionStorage.getItem(AUTH_KEY) === "1"; }

function initAdmin() {
  const loginBox = document.getElementById("admin-login");
  const panel = document.getElementById("admin-panel");
  if (!loginBox || !panel) return;

  function showPanel() {
    loginBox.classList.add("hidden");
    panel.classList.remove("hidden");
    renderAdminAll();
  }

  if (isAdminLogged()) showPanel();

  document.getElementById("admin-login-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const val = document.getElementById("admin-password").value;
    const errorEl = document.getElementById("admin-login-error");
    if (val === ADMIN_PASSWORD) {
      sessionStorage.setItem(AUTH_KEY, "1");
      showPanel();
    } else {
      errorEl.textContent = "Contraseña incorrecta.";
    }
  });

  document.getElementById("admin-logout")?.addEventListener("click", () => {
    sessionStorage.removeItem(AUTH_KEY);
    panel.classList.add("hidden");
    loginBox.classList.remove("hidden");
  });

  document.querySelectorAll(".admin-tab-btn").forEach(btn => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".admin-tab-btn").forEach(b => b.classList.remove("active"));
      document.querySelectorAll(".admin-tab").forEach(t => t.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + btn.dataset.tab).classList.add("active");
    });
  });
}

function renderAdminAll() {
  /* Corrige rankings viejos una sola vez y guarda; después respeta
     lo que el admin haya cargado a mano. */
  if (recalcPower()) saveDB(DB);
  renderAdminDriversList();
  renderAdminDriverForm();
  renderAdminTeamsList();
  renderAdminNewsList();
  renderAdminCalendar();
  renderAdminOddsPower();
  renderAdminSeason();
}

/* ---------------- PILOTOS ---------------- */
function renderAdminDriverForm() {
  const teamSelect = document.getElementById("driver-team-select");
  if (teamSelect) {
    teamSelect.innerHTML = `<option value="">Sin equipo (libre)</option>` +
      DB.teams.map(t => `<option value="${t.id}">${t.name}</option>`).join("");
  }
  const editSelect = document.getElementById("driver-edit-select");
  if (editSelect) {
    editSelect.innerHTML = `<option value="">— Nuevo piloto —</option>` +
      DB.drivers.map(d => `<option value="${d.id}">${d.name}</option>`).join("");
  }
}

function renderAdminDriversList() {
  const list = document.getElementById("admin-drivers-list");
  if (!list) return;
  list.innerHTML = DB.drivers.map(d => `
    <div class="admin-row">
      <span class="team-dot" style="background:${teamColor(d.teamId)}"></span>
      <strong>${d.name}</strong> #${d.number ?? "-"} — ${teamName(d.teamId)}
      <span class="badge">${d.status}</span>
      <button class="btn-mini" onclick="editDriverForm('${d.id}')">Editar</button>
      <button class="btn-mini danger" onclick="deleteDriver('${d.id}')">Eliminar</button>
    </div>`).join("");
}

document.addEventListener("submit", (e) => {
  if (e.target.id === "driver-form") { e.preventDefault(); saveDriverFromForm(); }
  if (e.target.id === "news-form") { e.preventDefault(); saveNewsFromForm(); }
  if (e.target.id === "result-form") { e.preventDefault(); saveResultFromForm(); }
  if (e.target.id === "season-form") { e.preventDefault(); closeSeasonFromForm(); }
  if (e.target.id === "circuit-form") { e.preventDefault(); addCircuitFromForm(); }
});

function editDriverForm(id) {
  const d = getDriver(id);
  if (!d) return;
  document.getElementById("driver-edit-select").value = id;
  document.getElementById("driver-name").value = d.name;
  document.getElementById("driver-number").value = d.number ?? "";
  document.getElementById("driver-country").value = d.country ?? "";
  document.getElementById("driver-flag").value = d.flag ?? "";
  document.getElementById("driver-team-select").value = d.teamId ?? "";
  document.getElementById("driver-status").value = d.status;
  document.getElementById("driver-bio").value = d.bio ?? "";
  window.scrollTo({ top: document.getElementById("driver-form").offsetTop - 100, behavior: "smooth" });
}

function saveDriverFromForm() {
  const id = document.getElementById("driver-edit-select").value;
  const name = document.getElementById("driver-name").value.trim();
  if (!name) return;
  const number = parseInt(document.getElementById("driver-number").value) || null;
  const country = document.getElementById("driver-country").value.trim();
  const flag = document.getElementById("driver-flag").value.trim();
  const teamId = document.getElementById("driver-team-select").value || null;
  const status = document.getElementById("driver-status").value;
  const bio = document.getElementById("driver-bio").value.trim();

  let transferred = false;
  if (id) {
    const d = getDriver(id);
    const prevTeamId = d.teamId || null;
    Object.assign(d, { name, number, country, flag, teamId, status, bio });
    /* Si cambia de equipo, los puntos que ya sumó quedan en la
       escudería anterior (no se los lleva a la nueva). */
    if (prevTeamId && prevTeamId !== teamId) {
      stampPastResultsWithTeam(id, prevTeamId);
      transferred = true;
    }
  } else {
    DB.drivers.push({
      id: "d" + Date.now(), name, number, country, flag, teamId, status, rumorTeams: [],
      age: null, seasons: 0, bestResult: "—", bio,
      career: { wins:0, podiums:0, poles:0, fastLaps:0, dnf:0, points:0 },
      season: { wins:0, podiums:0, poles:0, fastLaps:0, dnf:0, points:0 },
      odds: null, oddsPrev: null, probability: null, oddsHistory: [], powerRank: DB.drivers.length+1, powerRankPrev: DB.drivers.length+1,
      recentPositions: [],
    });
  }
  recalcAll();
  document.getElementById("driver-form").reset();
  renderAdminAll();
  toast(transferred
    ? "Piloto guardado ✔ — sus puntos quedan en el equipo anterior"
    : "Piloto guardado ✔");
}

function deleteDriver(id) {
  if (!confirm("¿Eliminar este piloto?")) return;
  DB.drivers = DB.drivers.filter(d => d.id !== id);
  recalcAll();
  renderAdminAll();
  toast("Piloto eliminado");
}

/* ---------------- EQUIPOS ---------------- */
function renderAdminTeamsList() {
  const list = document.getElementById("admin-teams-list");
  if (!list) return;
  list.innerHTML = DB.teams.map(t => `
    <div class="admin-row">
      <span class="team-dot" style="background:${t.color}"></span>
      <strong>${t.name}</strong> — ${t.points} pts
      <label class="inline-label">Cuota
        <input type="number" step="0.1" value="${t.odds}" onchange="updateTeamOdds('${t.id}', this.value)">
      </label>
    </div>`).join("");
}
function updateTeamOdds(id, value) {
  const t = getTeam(id);
  if (t) t.odds = parseFloat(value) || t.odds;
  saveDB(DB);
  toast("Cuota de equipo actualizada");
}

/* ---------------- NOTICIAS ---------------- */
function renderAdminNewsList() {
  const list = document.getElementById("admin-news-list");
  if (!list) return;
  list.innerHTML = DB.news.map(n => `
    <div class="admin-row">
      <strong>${n.title}</strong> <span class="badge">${n.category}</span> ${fmtDate(n.date)}
      <button class="btn-mini danger" onclick="deleteNews(${n.id})">Eliminar</button>
    </div>`).join("");
}
function saveNewsFromForm() {
  const title = document.getElementById("news-title").value.trim();
  const category = document.getElementById("news-category").value.trim() || "General";
  const image = document.getElementById("news-image").value.trim() || "https://images.unsplash.com/photo-1568605117036-5fe5e7bab0b7?q=80&w=1200&auto=format&fit=crop";
  const text = document.getElementById("news-text").value.trim();
  if (!title || !text) return;
  DB.news.unshift({ id: Date.now(), title, category, image, text, date: new Date().toISOString().slice(0,10) });
  saveDB(DB);
  document.getElementById("news-form").reset();
  renderAdminAll();
  toast("Noticia publicada ✔");
}
function deleteNews(id) {
  DB.news = DB.news.filter(n => n.id !== id);
  saveDB(DB);
  renderAdminAll();
}

/* ---------------- CALENDARIO / RESULTADOS ---------------- */
function renderAdminCalendar() {
  const roundSelect = document.getElementById("result-round-select");
  if (roundSelect) {
    roundSelect.innerHTML = DB.calendar.map(r => `<option value="${r.round}">R${r.round} — ${r.circuit}</option>`).join("");
  }
  const orderWrap = document.getElementById("result-order-wrap");
  if (orderWrap) {
    orderWrap.innerHTML = DB.drivers.map((d,i) => `
      <div class="order-row">
        <span>${i+1}°</span>
        <select data-order-idx="${i}">
          <option value="">—</option>
          ${DB.drivers.map(x => `<option value="${x.id}">${x.name}</option>`).join("")}
        </select>
        <div class="time-inputs">
          <input type="number" data-time-m="${i}" min="0" placeholder="min" title="Minutos">
          <span class="time-sep">:</span>
          <input type="number" data-time-s="${i}" min="0" max="59" placeholder="seg" title="Segundos">
          <span class="time-sep">.</span>
          <input type="number" data-time-ms="${i}" min="0" max="999" placeholder="milési" title="Milésimas de segundo (0-999)">
        </div>
        <label><input type="checkbox" data-dnf="${i}"> DNF</label>
      </div>`).join("");
  }
  const list = document.getElementById("admin-calendar-list");
  if (list) {
    list.innerHTML = DB.calendar.map(r => `
      <div class="admin-row">
        <span>R${r.round} — ${r.flag} ${r.circuit} (${fmtDateShort(r.r1)} / ${fmtDateShort(r.r2)})</span>
        ${r.results?.r1?.orderIds?.length ? `<span class="badge badge-ok">R1 cargado</span> <button class="btn-mini danger" onclick="clearRaceResult(${r.round}, 'r1')">Borrar R1</button>` : `<span class="badge">R1 pendiente</span>`}
        ${r.results?.r2?.orderIds?.length ? `<span class="badge badge-ok">R2 cargado</span> <button class="btn-mini danger" onclick="clearRaceResult(${r.round}, 'r2')">Borrar R2</button>` : `<span class="badge">R2 pendiente</span>`}
        ${(r.results?.r1?.orderIds?.length || r.results?.r2?.orderIds?.length) ? `<button class="btn-mini danger" onclick="clearRaceResult(${r.round}, 'all')">Borrar GP completo</button>` : ""}
      </div>`).join("");
  }
}
function getRowTime(i) {
  const mEl = document.querySelector(`[data-time-m="${i}"]`);
  const sEl = document.querySelector(`[data-time-s="${i}"]`);
  const msEl = document.querySelector(`[data-time-ms="${i}"]`);
  if (!mEl && !sEl && !msEl) return null;
  let m = parseInt(mEl?.value, 10); if (isNaN(m)) m = 0;
  let s = parseInt(sEl?.value, 10); if (isNaN(s)) s = 0;
  let ms = parseInt(msEl?.value, 10); if (isNaN(ms)) ms = 0;
  if (!mEl.value && !sEl.value && !msEl.value) return null;
  s += Math.floor(ms / 1000); ms = ms % 1000;
  m += Math.floor(s / 60); s = s % 60;
  return Math.round((m * 60 + s + ms / 1000) * 1000) / 1000;
}

function saveResultFromForm() {
  const round = parseInt(document.getElementById("result-round-select").value);
  const raceKey = document.getElementById("result-race-key").value;
  const orderIds = [];
  const dnfIds = [];
  const times = {};
  document.querySelectorAll("[data-order-idx]").forEach((sel, i) => {
    const dnfChecked = document.querySelector(`[data-dnf="${i}"]`)?.checked;
    if (!sel.value) return;
    if (dnfChecked) { dnfIds.push(sel.value); return; }
    orderIds.push(sel.value);
    const t = getRowTime(i);
    if (t != null) times[sel.value] = t;
  });
  if (!orderIds.length) { alert("Cargá al menos un puesto."); return; }
  const missingTimes = orderIds.filter(id => times[id] == null);
  if (missingTimes.length &&
      !confirm(`Faltan tiempos de: ${missingTimes.map(id => { const d = getDriver(id); return d ? d.name : id; }).join(", ")}.\nEsos días se contarán como +2:00. ¿Guardar igual?`)) return;
  submitRaceResult(round, raceKey, orderIds, dnfIds, times);
  renderAdminAll();
  toast("Resultado cargado y clasificaciones recalculadas ✔");
}

/* Borra el resultado de un día (r1/r2) o de todo el GP y recalcula
   todo, para poder volver a cargarlo desde cero. */
function clearRaceResult(round, raceKey) {
  const race = DB.calendar.find(r => r.round === round);
  if (!race) return;
  const label = raceKey === "r1" ? "sábado (R1)" : raceKey === "r2" ? "domingo (R2)" : "todo el GP";
  if (!confirm(`¿Borrar el resultado de ${label} de R${race.round} — ${race.circuit}?`)) return;

  if (!race.results) race.results = { r1: null, r2: null };
  if (race.results) {
    /* Guardamos la foto de equipos para que, si se vuelve a cargar
       el resultado, los puntos sigan yendo al equipo correcto. */
    race.teamArchive = race.teamArchive || {};
    if (raceKey === "r1" || raceKey === "r2") {
      race.teamArchive[raceKey] = race.results[raceKey]?.teamIds || race.teamArchive[raceKey] || {};
      race.results[raceKey] = null;
    } else {
      race.teamArchive.r1 = race.results.r1?.teamIds || race.teamArchive.r1 || {};
      race.teamArchive.r2 = race.results.r2?.teamIds || race.teamArchive.r2 || {};
      race.results = { r1: null, r2: null };
    }
  }

  recalcSeasonPoints();
  recalcTeams();
  recalcOdds();
  recalcConstructorOdds();
  recalcPower();
  const mathematicalChampion = checkMathematicalChampion();
  DB.mathematicalChampion = mathematicalChampion ? mathematicalChampion.id : null;

  saveDB(DB);
  renderAdminAll();
  toast("Resultado borrado. Ya podés cargarlo de nuevo.");
}

function addCircuitFromForm() {
  const circuit = document.getElementById("circuit-name").value.trim();
  const flag = document.getElementById("circuit-flag").value.trim();
  const r1 = document.getElementById("circuit-r1").value;
  const r2 = document.getElementById("circuit-r2").value;
  if (!circuit || !r1 || !r2) return;
  DB.calendar.push({ round: DB.calendar.length + 1, circuit, flag, r1, r2, results: { r1: null, r2: null } });
  saveDB(DB);
  document.getElementById("circuit-form").reset();
  renderAdminAll();
  toast("Circuito agregado ✔");
}

/* ---------------- CUOTAS / POWER RANKING MANUAL ---------------- */
function renderAdminOddsPower() {
  const list = document.getElementById("admin-odds-power-list");
  if (!list) return;
  list.innerHTML = DB.drivers.map(d => `
    <div class="admin-row">
      <strong>${d.name}</strong>
      <label class="inline-label">Cuota <input type="number" step="0.01" value="${d.odds ?? ''}" onchange="updateDriverOdds('${d.id}', this.value)"></label>
      <label class="inline-label">Power Rank <input type="number" value="${d.powerRank}" onchange="updateDriverPower('${d.id}', this.value)"></label>
    </div>`).join("");
}
function updateDriverOdds(id, value) {
  const d = getDriver(id);
  if (d) { d.oddsPrev = d.odds; d.odds = parseFloat(value) || d.odds; }
  saveDB(DB);
  toast("Cuota manual actualizada");
}
function updateDriverPower(id, value) {
  const d = getDriver(id);
  if (d) {
    const n = parseInt(value, 10);
    d.powerRankPrev = d.powerRank;
    d.powerManual = true;
    if (Number.isFinite(n) && n >= 1 && n <= DB.drivers.length) d.powerRank = n;
  }
  saveDB(DB);
  toast("Power ranking manual actualizado");
}

/* ---------------- TEMPORADAS ---------------- */
function renderAdminSeason() {
  const label = document.getElementById("current-season-label");
  if (label) label.textContent = DB.season;
  const cont = document.getElementById("current-season-label")?.parentElement;
  if (cont && !document.getElementById("sync-data-btn")) {
    cont.insertAdjacentHTML("beforeend", `
      <button id="sync-data-btn" class="btn" onclick="syncFromDataJS()">
        Actualizar Firebase desde data.js
      </button>
    `);
  }
}
function closeSeasonFromForm() {
  if (!confirm("Esto archiva la temporada actual en el historial y reinicia los puntos para la próxima. ¿Continuar?")) return;
  const ds = driverStandings();
  const cs = constructorStandings();
  DB.history.unshift({
    season: DB.season,
    driverChampion: ds[0]?.name ?? "—",
    driverSecond: ds[1]?.name ?? "—",
    driverThird: ds[2]?.name ?? "—",
    teamChampion: cs[0]?.name ?? "—",
  });
  const newLabel = document.getElementById("new-season-label").value.trim();
  if (newLabel) DB.season = newLabel;
  DB.drivers.forEach(d => {
    d.career.wins += d.season.wins; d.career.podiums += d.season.podiums;
    d.career.poles += d.season.poles; d.career.fastLaps += d.season.fastLaps;
    d.career.dnf += d.season.dnf; d.career.points += d.season.points;
    d.season = { wins:0, podiums:0, poles:0, fastLaps:0, dnf:0, points:0 };
    d.recentPositions = [];
  });
  DB.calendar.forEach(r => { r.results = { r1: null, r2: null }; delete r.teamArchive; });
  recalcAll();
  renderAdminAll();
  toast("Temporada archivada. ¡Arrancó la nueva!");
}

/* ---------------- Mensaje flotante ---------------- */
function toast(msg) {
  let t = document.getElementById("toast");
  if (!t) {
    t = document.createElement("div");
    t.id = "toast";
    document.body.appendChild(t);
  }
  t.textContent = msg;
  t.classList.add("show");
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove("show"), 2500);
}
