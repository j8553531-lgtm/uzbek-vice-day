(function () {
  "use strict";

  const debugEl = document.getElementById("debugError");
  function showDebugError(msg) {
    if (!debugEl) return;
    debugEl.classList.remove("hidden");
    debugEl.textContent = "XATO: " + msg;
  }
  window.addEventListener("error", (e) => showDebugError(e.message || "Noma'lum xato"));
  window.addEventListener("unhandledrejection", (e) => showDebugError(String(e.reason || "Promise xato")));

  const STORAGE_KEY = "uzbek_vice_day_v1";
  const DEFAULT_SAVE = {
    money: 50000,
    ownedCars: ["damas"],
    activeCar: "damas",
    settings: { sfx: true, shake: true, radar: true, shadows: true }
  };

  function loadSave() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return JSON.parse(JSON.stringify(DEFAULT_SAVE));
      return Object.assign(JSON.parse(JSON.stringify(DEFAULT_SAVE)), JSON.parse(raw));
    } catch (_) {
      return JSON.parse(JSON.stringify(DEFAULT_SAVE));
    }
  }

  function persistSave() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch (_) {}
  }

  let save = loadSave();

  let audioCtx = null;
  function playTone(freq, dur, type = "sine") {
    if (!save.settings.sfx) return;
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      gain.gain.value = 0.08;
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + dur);
    } catch (_) {}
  }

  const CARS = [
    { id: "damas", name: "Damas", price: 0, speed: 3.6, color: "#e5e5e5" },
    { id: "cobalt", name: "Cobalt", price: 25000, speed: 4.4, color: "#d9e2ec" },
    { id: "gentra", name: "Gentra", price: 45000, speed: 4.9, color: "#2b2d42" },
    { id: "tracker", name: "Tracker", price: 75000, speed: 5.2, color: "#457b9d" },
    { id: "malibu", name: "Malibu", price: 110000, speed: 5.8, color: "#1d3557" },
    { id: "apex", name: "Apex V12", price: 250000, speed: 7.2, color: "#e63946" },
    { id: "phantom", name: "Phantom GTR", price: 400000, speed: 8.0, color: "#ffd166" }
  ];
  const WEAPONS = ["Pistolet", "AK-47", "Mina"];

  const WORLD = { w: 2400, h: 1600 };
  const NIGHT_CLUB = { x: 1150, y: 760, r: 58 };
  const MISSION_PT = { x: 1850, y: 420, r: 42 };

  const player = {
    x: 420, y: 420, angle: 0, hp: 100,
    inCar: false, weaponIdx: 0, speed: 3.1
  };
  const keys = { up: false, down: false, left: false, right: false };
  let wanted = 0;
  let shakeTime = 0;
  let bullets = [];
  let police = { x: 1400, y: 1100, speed: 2.2 };
  let traffic = [
    { x: 300, y: 360, dir: 1, axis: "x", speed: 2.0, color: "#8d99ae" },
    { x: 900, y: 800, dir: -1, axis: "x", speed: 2.3, color: "#a8dadc" },
    { x: 700, y: 200, dir: 1, axis: "y", speed: 2.1, color: "#f4a261" }
  ];
  let lightTimer = 0;
  let lightHorizontalGreen = true;

  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");
  const radarCanvas = document.getElementById("radarCanvas");
  const rctx = radarCanvas.getContext("2d");

  function resize() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
  }
  window.addEventListener("resize", resize);
  resize();

  const progressBar = document.getElementById("progressBar");
  const loadStatus = document.getElementById("loadStatus");
  const enterBtn = document.getElementById("enterBtn");
  const splashScreen = document.getElementById("splashScreen");
  const hud = document.getElementById("hud");

  let progress = 0;
  const loadInt = setInterval(() => {
    progress += 20;
    progressBar.style.width = Math.min(progress, 100) + "%";
    if (progress >= 100) {
      clearInterval(loadInt);
      loadStatus.textContent = "Tayyor!";
      enterBtn.classList.remove("hidden");
    }
  }, 120);

  let started = false;
  enterBtn.addEventListener("click", () => {
    splashScreen.classList.add("hidden");
    hud.classList.remove("hidden");
    started = true;
    playTone(520, 0.12);
    updateHud();
  });

  document.querySelectorAll(".ctrl-btn").forEach((btn) => {
    const k = btn.dataset.key;
    const on = (e) => { e.preventDefault(); keys[k] = true; };
    const off = (e) => { e.preventDefault(); keys[k] = false; };
    btn.addEventListener("touchstart", on, { passive: false });
    btn.addEventListener("touchend", off, { passive: false });
    btn.addEventListener("mousedown", on);
    btn.addEventListener("mouseup", off);
    btn.addEventListener("mouseleave", off);
  });

  document.getElementById("btnCar").addEventListener("click", () => {
    player.inCar = !player.inCar;
    playTone(player.inCar ? 240 : 180, 0.1, "triangle");
  });

  document.getElementById("btnWeapon").addEventListener("click", () => {
    player.weaponIdx = (player.weaponIdx + 1) % WEAPONS.length;
    updateHud();
    playTone(400, 0.08);
  });

  document.getElementById("btnFire").addEventListener("click", () => {
    const w = WEAPONS[player.weaponIdx];
    bullets.push({
      x: player.x, y: player.y,
      vx: Math.cos(player.angle) * 9,
      vy: Math.sin(player.angle) * 9,
      life: w === "Mina" ? 120 : 45,
      isMine: w === "Mina"
    });
    if (save.settings.shake) shakeTime = 6;
    wanted = Math.min(5, wanted + 0.25);
    playTone(w === "Mina" ? 110 : 320, 0.09, "square");
    updateHud();
  });

  document.querySelectorAll("[data-close]").forEach((b) => {
    b.addEventListener("click", () => document.getElementById(b.dataset.close).classList.add("hidden"));
  });
  document.getElementById("btnMap").addEventListener("click", () => {
    document.getElementById("mapModal").classList.remove("hidden");
    drawBigMap();
  });
  document.getElementById("btnGarage").addEventListener("click", () => {
    document.getElementById("garageModal").classList.remove("hidden");
    renderGarage();
  });
  document.getElementById("btnSettings").addEventListener("click", () => {
    document.getElementById("settingsModal").classList.remove("hidden");
  });

  ["Sfx", "Shake", "Radar", "Shadows"].forEach((k) => {
    const el = document.getElementById("opt" + k);
    const key = k.toLowerCase();
    el.checked = !!save.settings[key];
    el.addEventListener("change", () => {
      save.settings[key] = el.checked;
      radarCanvas.style.display = save.settings.radar ? "block" : "none";
      persistSave();
    });
  });
  document.getElementById("btnReset").addEventListener("click", () => {
    save = JSON.parse(JSON.stringify(DEFAULT_SAVE));
    persistSave();
    player.hp = 100;
    wanted = 0;
    updateHud();
    renderGarage();
  });

  function renderGarage() {
    const list = document.getElementById("garageList");
    list.innerHTML = "";
    CARS.forEach((car) => {
      const owned = save.ownedCars.includes(car.id);
      const active = save.activeCar === car.id;
      const div = document.createElement("div");
      div.className = "garage-item";
      div.innerHTML = `<strong>${car.name}</strong><br/><small>${owned ? "Bor" : "$" + car.price}</small>`;
      const btn = document.createElement("button");
      btn.textContent = active ? "Tanlangan" : owned ? "Chaqirish" : "Sotib olish";
      btn.onclick = () => {
        if (owned) {
          save.activeCar = car.id;
          player.inCar = true;
        } else if (save.money >= car.price) {
          save.money -= car.price;
          save.ownedCars.push(car.id);
          save.activeCar = car.id;
          player.inCar = true;
        }
        persistSave();
        updateHud();
        renderGarage();
      };
      div.appendChild(btn);
      list.appendChild(div);
    });
  }

  function updateHud() {
    document.getElementById("hpVal").textContent = Math.max(0, Math.round(player.hp));
    document.getElementById("moneyVal").textContent = save.money;
    document.getElementById("wantedVal").textContent = "★".repeat(Math.floor(wanted));
    document.getElementById("weaponVal").textContent = WEAPONS[player.weaponIdx];
  }

  function step() {
    if (started) {
      let dx = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      let dy = (keys.down ? 1 : 0) - (keys.up ? 1 : 0);
      const activeCar = CARS.find((c) => c.id === save.activeCar) || CARS[0];
      const spd = player.inCar ? activeCar.speed : player.speed;
      if (dx || dy) {
        const len = Math.hypot(dx, dy);
        player.x = Math.max(30, Math.min(WORLD.w - 30, player.x + (dx / len) * spd));
        player.y = Math.max(30, Math.min(WORLD.h - 30, player.y + (dy / len) * spd));
        player.angle = Math.atan2(dy, dx);
      }

      lightTimer++;
      if (lightTimer > 260) {
        lightTimer = 0;
        lightHorizontalGreen = !lightHorizontalGreen;
      }

      traffic.forEach((t) => {
        if (t.axis === "x" && lightHorizontalGreen) {
          t.x += t.dir * t.speed;
          if (t.x > WORLD.w - 60 || t.x < 60) t.dir *= -1;
        }
        if (t.axis === "y" && !lightHorizontalGreen) {
          t.y += t.dir * t.speed;
          if (t.y > WORLD.h - 60 || t.y < 60) t.dir *= -1;
        }
      });

      if (wanted >= 1) {
        const pdx = player.x - police.x;
        const pdy = player.y - police.y;
        const dist = Math.hypot(pdx, pdy) || 1;
        police.x += (pdx / dist) * police.speed;
        police.y += (pdy / dist) * police.speed;
        if (dist < 28) {
          player.hp -= 0.3;
          if (player.hp <= 0) {
            player.hp = 100;
            player.x = 420;
            player.y = 420;
            wanted = 0;
            save.money = Math.max(0, save.money - 2500);
            persistSave();
          }
          updateHud();
        }
      }

      if (Math.hypot(player.x - NIGHT_CLUB.x, player.y - NIGHT_CLUB.y) < NIGHT_CLUB.r) {
        save.money += 2;
        if (Math.random() < 0.05) updateHud();
      }

      bullets = bullets.filter((b) => {
        if (!b.isMine) { b.x += b.vx; b.y += b.vy; }
        b.life--;
        return b.life > 0;
      });
    }

    draw();
    requestAnimationFrame(step);
  }

  function draw() {
    ctx.save();
    let sx = 0, sy = 0;
    if (shakeTime > 0) {
      sx = (Math.random() - 0.5) * 8;
      sy = (Math.random() - 0.5) * 8;
      shakeTime--;
    }

    const camX = player.x - canvas.width / 2 + sx;
    const camY = player.y - canvas.height / 2 + sy;

    ctx.fillStyle = "#3a3f4b";
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.translate(-camX, -camY);

    for (let x = 120; x < WORLD.w; x += 420) {
      for (let y = 120; y < WORLD.h; y += 360) {
        if (save.settings.shadows) {
          ctx.fillStyle = "rgba(0,0,0,0.28)";
          ctx.fillRect(x + 12, y + 12, 220, 160);
        }
        ctx.fillStyle = "#e6dfd3";
        ctx.fillRect(x, y, 220, 160);
        ctx.fillStyle = "#4d5a6d";
        ctx.fillRect(x + 18, y + 18, 184, 124);
      }
    }

    ctx.fillStyle = "#7b2cbf";
    ctx.beginPath();
    ctx.arc(NIGHT_CLUB.x, NIGHT_CLUB.y, NIGHT_CLUB.r, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = "#fff";
    ctx.font = "bold 12px sans-serif";
    ctx.fillText("NIGHT CLUB", NIGHT_CLUB.x - 36, NIGHT_CLUB.y + 4);

    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(MISSION_PT.x, MISSION_PT.y, MISSION_PT.r, 0, Math.PI * 2);
    ctx.stroke();

    traffic.forEach((t) => {
      ctx.fillStyle = t.color;
      ctx.fillRect(t.x - 18, t.y - 10, 36, 20);
    });

    ctx.fillStyle = wanted >= 1 ? "#ff4d4f" : "#1d3557";
    ctx.fillRect(police.x - 16, police.y - 11, 32, 22);

    bullets.forEach((b) => {
      ctx.fillStyle = b.isMine ? "#ff9f1c" : "#fff";
      ctx.beginPath();
      ctx.arc(b.x, b.y, b.isMine ? 6 : 3, 0, Math.PI * 2);
      ctx.fill();
    });

    ctx.save();
    ctx.translate(player.x, player.y);
    ctx.rotate(player.angle);
    if (player.inCar) {
      const car = CARS.find((c) => c.id === save.activeCar) || CARS[0];
      ctx.fillStyle = car.color;
      ctx.fillRect(-22, -13, 44, 26);
    } else {
      ctx.fillStyle = "#2ec4b6";
      ctx.beginPath();
      ctx.arc(0, 0, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    ctx.restore();

    if (save.settings.radar) drawRadar();
  }

  function drawRadar() {
    rctx.clearRect(0, 0, 120, 120);
    const s = 120 / WORLD.w;
    rctx.fillStyle = "#7b2cbf";
    rctx.fillRect(NIGHT_CLUB.x * s - 3, NIGHT_CLUB.y * s - 3, 6, 6);
    rctx.fillStyle = "#ffd166";
    rctx.fillRect(MISSION_PT.x * s - 3, MISSION_PT.y * s - 3, 6, 6);
    rctx.fillStyle = "#ff4d4f";
    rctx.fillRect(police.x * s - 3, police.y * s - 3, 6, 6);
    rctx.fillStyle = "#2ec4b6";
    rctx.beginPath();
    rctx.arc(player.x * s, player.y * s, 4, 0, Math.PI * 2);
    rctx.fill();
  }

  function drawBigMap() {
    const c = document.getElementById("bigMapCanvas");
    const m = c.getContext("2d");
    m.clearRect(0, 0, c.width, c.height);
    const sx = c.width / WORLD.w;
    const sy = c.height / WORLD.h;

    m.strokeStyle = "#ffd166";
    m.setLineDash([6, 4]);
    m.beginPath();
    m.moveTo(player.x * sx, player.y * sy);
    m.lineTo(MISSION_PT.x * sx, MISSION_PT.y * sy);
    m.stroke();
    m.setLineDash([]);

    m.fillStyle = "#7b2cbf";
    m.beginPath(); m.arc(NIGHT_CLUB.x * sx, NIGHT_CLUB.y * sy, 8, 0, Math.PI * 2); m.fill();
    m.fillStyle = "#ffd166";
    m.beginPath(); m.arc(MISSION_PT.x * sx, MISSION_PT.y * sy, 7, 0, Math.PI * 2); m.fill();
    m.fillStyle = "#ff4d4f";
    m.beginPath(); m.arc(police.x * sx, police.y * sy, 6, 0, Math.PI * 2); m.fill();
    m.fillStyle = "#2ec4b6";
    m.beginPath(); m.arc(player.x * sx, player.y * sy, 7, 0, Math.PI * 2); m.fill();
  }

  step();
})();
