(function () {
  let bridgeUrl = localStorage.getItem("ecrp_bridge_url") || "";
  let token = sessionStorage.getItem("ecrp_token") || "";
  let players = [];
  let resources = [];
  let bans = [];
  let selectedPlayer = null;
  let specTarget = null;
  let specPaused = false;
  let dashTimer = null;
  let specTimer = null;

  if (bridgeUrl) {
    document.getElementById("login-bridge").value = bridgeUrl;
  }

  async function apiGet(path) {
    const res = await fetch(bridgeUrl + path, {
      headers: { Authorization: "Bearer " + token },
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || "Request failed");
    return data;
  }

  async function apiAction(action, payload = {}) {
    const res = await fetch(bridgeUrl + "/api/action", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: "Bearer " + token,
      },
      body: JSON.stringify({ action, payload }),
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || "Action failed");
    return data;
  }

  function toast(msg) {
    const el = document.getElementById("toast");
    el.textContent = msg;
    el.classList.remove("hidden");
    setTimeout(() => el.classList.add("hidden"), 2800);
  }

  function escapeHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  // Login
  document.getElementById("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    bridgeUrl = document.getElementById("login-bridge").value.trim().replace(/\/+$/, "");
    const username = document.getElementById("login-user").value.trim();
    const password = document.getElementById("login-pass").value;
    const errEl = document.getElementById("login-error");
    errEl.classList.add("hidden");

    try {
      const res = await fetch(bridgeUrl + "/api/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok || !data.ok) throw new Error(data.error || "Login failed");

      token = data.token;
      localStorage.setItem("ecrp_bridge_url", bridgeUrl);
      sessionStorage.setItem("ecrp_token", token);
      enterDashboard(data);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });

  document.getElementById("btn-logout").addEventListener("click", () => {
    sessionStorage.removeItem("ecrp_token");
    clearInterval(dashTimer);
    clearInterval(specTimer);
    location.reload();
  });

  function enterDashboard(info) {
    document.getElementById("login-screen").classList.add("hidden");
    document.getElementById("dashboard").classList.remove("hidden");
    const srvName = (info.server && info.server.name) || "Eclipse Roleplay";
    document.getElementById("srv-title").textContent = `${srvName} • Staff: ${info.username || "Admin"}`;
    refreshDashboard();
    dashTimer = setInterval(refreshDashboard, 2000);
  }

  // Tabs
  document.querySelectorAll(".tab-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const tab = btn.dataset.tab;
      document.querySelectorAll(".tab-btn").forEach((b) => b.classList.remove("active"));
      document.querySelectorAll(".pane").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      document.getElementById("tab-" + tab).classList.add("active");
    });
  });

  async function refreshDashboard() {
    try {
      const d = await apiGet("/api/dashboard");
      players = d.players || [];
      resources = d.resources || [];
      bans = d.bans || [];
      document.getElementById("online-count").textContent = players.length;
      renderPlayers();
      renderResources();
      renderBans();
      renderServerInfo(d.server);
      renderChat(d.chat || []);
      if (selectedPlayer) {
        const fresh = players.find((p) => p.name === selectedPlayer.name);
        if (fresh) {
          selectedPlayer = fresh;
          renderPlayerDetails();
        }
      }
    } catch (_) {}
  }

  function renderPlayers() {
    const q = document.getElementById("player-search").value.toLowerCase();
    const list = document.getElementById("players-list");
    list.innerHTML = "";
    players
      .filter((p) => p.name.toLowerCase().includes(q))
      .forEach((p) => {
        const row = document.createElement("div");
        row.className = "list-row" + (selectedPlayer && selectedPlayer.name === p.name ? " active" : "");
        row.innerHTML = `<span>${p.admin ? "👑 " : ""}${escapeHtml(p.name)}</span><span class="muted">${p.ping}ms • ${p.health}% HP</span>`;
        row.addEventListener("click", () => {
          selectedPlayer = p;
          renderPlayers();
          renderPlayerDetails();
        });
        list.appendChild(row);
      });
  }
  document.getElementById("player-search").addEventListener("input", renderPlayers);

  function renderPlayerDetails() {
    const p = selectedPlayer;
    if (!p) return;
    document.getElementById("sel-p-name").textContent = p.name;
    document.getElementById("btn-go-spec").classList.remove("hidden");
    const box = document.getElementById("player-details");
    box.className = "";
    box.innerHTML = `
      <div class="tele-grid">
        <div class="tele-box"><span>Account</span><strong>${escapeHtml(p.account)}</strong></div>
        <div class="tele-box"><span>Health / Armour</span><strong>${p.health}% / ${p.armour}%</strong></div>
        <div class="tele-box"><span>Money</span><strong>$${p.money}</strong></div>
        <div class="tele-box"><span>Weapon</span><strong>${escapeHtml(p.weapon)}</strong></div>
        <div class="tele-box"><span>Area</span><strong>${escapeHtml(p.area)}</strong></div>
        <div class="tele-box"><span>Vehicle</span><strong>${escapeHtml(p.vehicle)}</strong></div>
        <div class="tele-box"><span>IP</span><strong>${escapeHtml(p.ip)}</strong></div>
        <div class="tele-box"><span>Country</span><strong>${escapeHtml(p.country)}</strong></div>
      </div>
      <div class="actions-wrap">
        <button class="btn danger sm" onclick="window._pAct('kick')">Kick</button>
        <button class="btn danger sm" onclick="window._pAct('ban')">Ban</button>
        <button class="btn warn sm" onclick="window._pAct('mute')">${p.mute ? "Unmute" : "Mute"}</button>
        <button class="btn warn sm" onclick="window._pAct('freeze')">${p.freeze ? "Unfreeze" : "Freeze"}</button>
        <button class="btn info sm" onclick="window._pAct('slap')">Slap</button>
        <button class="btn info sm" onclick="window._pAct('shout')">Shout</button>
        <button class="btn success sm" onclick="window._pAct('sethealth')">Heal 100%</button>
        <button class="btn success sm" onclick="window._pAct('setarmour')">Armour 100%</button>
        <button class="btn ghost sm" onclick="window._pAct('setmoney')">Set Money</button>
        <button class="btn success sm" onclick="window._pAct('repair')">Fix Vehicle</button>
      </div>
    `;
  }

  window._pAct = async function (act, targetName) {
    const plrName = targetName || (selectedPlayer && selectedPlayer.name);
    if (!plrName) return;
    let value;
    if (act === "kick" || act === "ban" || act === "shout") {
      value = prompt(`Enter ${act === "shout" ? "message" : "reason"} for ${plrName}:`);
      if (value === null) return;
    } else if (act === "setmoney") {
      value = prompt(`Enter new money amount for ${plrName}:`, "10000");
      if (value === null) return;
    } else if (act === "sethealth" || act === "setarmour") {
      value = 100;
    } else if (act === "slap") {
      value = 20;
    }
    try {
      const res = await apiAction("playerAction", { player: plrName, act, value });
      toast(res.message || "Done!");
      refreshDashboard();
    } catch (err) {
      toast("Error: " + err.message);
    }
  };

  // Web Spectate
  function startSpectate(playerName) {
    specTarget = playerName;
    specPaused = false;
    document.getElementById("btn-spec-toggle").textContent = "Pause";
    document.getElementById("spec-target-name").textContent = playerName;
    document.querySelector('.tab-btn[data-tab="spectate"]').click();
    if (specTimer) clearInterval(specTimer);
    pollSpectate();
    specTimer = setInterval(() => {
      if (!specPaused && specTarget) pollSpectate();
    }, 1800);
  }

  document.getElementById("btn-go-spec").addEventListener("click", () => {
    if (selectedPlayer) startSpectate(selectedPlayer.name);
  });

  document.getElementById("btn-spec-capture").addEventListener("click", async () => {
    if (!specTarget) return;
    try {
      document.getElementById("spec-status").textContent = "Capturing...";
      await apiAction("captureFrame", { player: specTarget });
      setTimeout(pollSpectate, 1500);
    } catch (err) {
      toast("Error: " + err.message);
    }
  });

  document.getElementById("btn-spec-toggle").addEventListener("click", () => {
    specPaused = !specPaused;
    document.getElementById("btn-spec-toggle").textContent = specPaused ? "Resume" : "Pause";
  });

  document.querySelectorAll("[data-sact]").forEach((btn) => {
    btn.addEventListener("click", () => {
      if (specTarget) window._pAct(btn.dataset.sact, specTarget);
    });
  });

  async function pollSpectate() {
    if (!specTarget) return;
    try {
      const d = await apiAction("spectate", { player: specTarget });
      if (d.image) {
        const img = document.getElementById("spec-img");
        img.src = d.image;
        img.classList.remove("hidden");
        document.getElementById("spec-placeholder").classList.add("hidden");
        document.getElementById("spec-status").textContent = `Last capture (${Math.round((d.frameAgeMs || 0) / 1000)}s ago)`;
      } else {
        document.getElementById("spec-status").textContent = "Live Telemetry Active";
      }
      const t = d.telemetry;
      if (t) {
        document.getElementById("spec-area").textContent = t.area;
        const pctX = Math.max(0, Math.min(100, ((t.x + 3000) / 6000) * 100));
        const pctY = Math.max(0, Math.min(100, ((3000 - t.y) / 6000) * 100));
        const marker = document.getElementById("map-marker");
        marker.style.left = pctX + "%";
        marker.style.top = pctY + "%";
        marker.classList.remove("hidden");

        document.getElementById("spec-telemetry").innerHTML = `
          <div class="tele-box"><span>Health</span><strong>${t.health}%</strong></div>
          <div class="tele-box"><span>Armour</span><strong>${t.armour}%</strong></div>
          <div class="tele-box"><span>Money</span><strong>$${t.money}</strong></div>
          <div class="tele-box"><span>Weapon</span><strong>${escapeHtml(t.weapon)}</strong></div>
          <div class="tele-box"><span>Vehicle</span><strong>${escapeHtml(t.vehicle)}</strong></div>
          <div class="tele-box"><span>Ping</span><strong>${t.ping} ms</strong></div>
        `;
      }
    } catch (err) {
      document.getElementById("spec-status").textContent = err.message;
    }
  }

  // Heal All
  document.getElementById("btn-heal-all").addEventListener("click", async () => {
    try {
      const res = await apiAction("massAction", { act: "healall" });
      toast(res.message);
    } catch (err) {
      toast("Error: " + err.message);
    }
  });

  // Resources
  function renderResources() {
    const q = document.getElementById("res-search").value.toLowerCase();
    const list = document.getElementById("resources-list");
    list.innerHTML = "";
    resources
      .filter((r) => r.name.toLowerCase().includes(q))
      .forEach((r) => {
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <span><strong>${escapeHtml(r.name)}</strong> <span class="muted">(${escapeHtml(r.state)})</span></span>
          <div class="row">
            <button class="btn success sm" onclick="window._resAct('${escapeHtml(r.name)}','start')">Start</button>
            <button class="btn warn sm" onclick="window._resAct('${escapeHtml(r.name)}','restart')">Restart</button>
            <button class="btn danger sm" onclick="window._resAct('${escapeHtml(r.name)}','stop')">Stop</button>
          </div>
        `;
        list.appendChild(row);
      });
  }
  document.getElementById("res-search").addEventListener("input", renderResources);
  window._resAct = async function (resource, act) {
    try {
      const res = await apiAction("resourceAction", { resource, act });
      toast(res.message);
      refreshDashboard();
    } catch (err) {
      toast("Error: " + err.message);
    }
  };

  // Bans
  function renderBans() {
    const q = document.getElementById("ban-search").value.toLowerCase();
    const list = document.getElementById("bans-list");
    list.innerHTML = "";
    bans
      .filter((b) => (b.nick + " " + b.ip + " " + b.serial + " " + b.reason).toLowerCase().includes(q))
      .forEach((b) => {
        const row = document.createElement("div");
        row.className = "list-row";
        row.innerHTML = `
          <span><strong>${escapeHtml(b.nick)}</strong> • ${escapeHtml(b.ip || b.serial)} <span class="muted">(${escapeHtml(b.reason)})</span></span>
          <button class="btn success sm" onclick="window._unban('${escapeHtml(b.ip)}','${escapeHtml(b.serial)}')">Unban</button>
        `;
        list.appendChild(row);
      });
  }
  document.getElementById("ban-search").addEventListener("input", renderBans);
  document.getElementById("btn-ban-ip").addEventListener("click", async () => {
    const v = prompt("Enter IP to ban:");
    if (v) { await apiAction("banAction", { act: "banip", value: v }); toast("IP banned."); refreshDashboard(); }
  });
  document.getElementById("btn-ban-serial").addEventListener("click", async () => {
    const v = prompt("Enter Serial to ban:");
    if (v) { await apiAction("banAction", { act: "banserial", value: v }); toast("Serial banned."); refreshDashboard(); }
  });
  window._unban = async function (ip, serial) {
    try {
      const res = await apiAction("banAction", { act: "unban", ip, serial });
      toast(res.message);
      refreshDashboard();
    } catch (err) {
      toast("Error: " + err.message);
    }
  };

  // Server Controls
  function renderServerInfo(s) {
    if (!s) return;
    document.getElementById("srv-info").innerHTML = `
      <div class="tele-box"><span>Server Name</span><strong>${escapeHtml(s.name)}</strong></div>
      <div class="tele-box"><span>Players</span><strong>${s.online}/${s.maxPlayers}</strong></div>
      <div class="tele-box"><span>Game Type</span><strong>${escapeHtml(s.game)}</strong></div>
      <div class="tele-box"><span>Map Name</span><strong>${escapeHtml(s.map)}</strong></div>
    `;
  }
  document.getElementById("btn-srv-clearchat").addEventListener("click", async () => {
    await apiAction("serverAction", { act: "clearchat" }); toast("Chat cleared.");
  });
  document.getElementById("btn-srv-gametype").addEventListener("click", async () => {
    const v = prompt("Enter new Game Type:");
    if (v !== null) { await apiAction("serverAction", { act: "setgame", value: v }); toast("Updated."); }
  });
  document.getElementById("btn-srv-map").addEventListener("click", async () => {
    const v = prompt("Enter new Map Name:");
    if (v !== null) { await apiAction("serverAction", { act: "setmap", value: v }); toast("Updated."); }
  });
  document.getElementById("btn-srv-pass").addEventListener("click", async () => {
    const v = prompt("Enter new Server Password (leave empty to remove):");
    if (v !== null) { await apiAction("serverAction", { act: "setpassword", value: v }); toast("Updated."); }
  });

  // Admin Chat
  function renderChat(msgs) {
    const log = document.getElementById("chat-log");
    log.innerHTML = "";
    msgs.forEach((m) => {
      const div = document.createElement("div");
      div.innerHTML = `<span class="muted">[${escapeHtml(m.time)}]</span> <strong>${escapeHtml(m.sender)}:</strong> ${escapeHtml(m.message)}`;
      log.appendChild(div);
    });
    log.scrollTop = log.scrollHeight;
  }
  document.getElementById("chat-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const inp = document.getElementById("chat-input");
    const msg = inp.value.trim();
    if (!msg) return;
    inp.value = "";
    await apiAction("adminChat", { message: msg });
    refreshDashboard();
  });

  // Auto-login if token exists
  if (token && bridgeUrl) {
    apiGet("/api/dashboard")
      .then((d) => enterDashboard({ username: "Staff", server: d.server }))
      .catch(() => sessionStorage.removeItem("ecrp_token"));
  }
})();
