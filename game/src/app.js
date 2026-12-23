// BotArena UI: Arena (live duel), Replay, Leaderboard, Version compare, Developer.
import { runDuel, flatEntries, SEAT_PRIORITY, START_CAPACITY } from "./duel-engine.js";
import { BOTS, botById } from "./bot-interface.js";
import { roundRobinLeaderboard, compareBotVersions } from "./leaderboard-and-compare.js";
import { exportDuelLogJson, importDuelLogJson, downloadDuelLog } from "./duel-log-export-import.js";

const params = new URLSearchParams(location.search);
const state = {
  tab: params.get("shot") || "arena",
  botA: params.get("a") || "taktik-v2",
  botB: params.get("b") || "marge",
  seed: Number(params.get("seed") || 20261228),
  step: 0, playing: false, speed: 1, timer: null,
  log: null, league: null, compare: null,
  cmpX: "taktik-v1", cmpY: "taktik-v2",
};
const $app = document.getElementById("app");
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

function newDuel(step = 0) {
  state.log = runDuel(botById(state.botA), botById(state.botB), state.seed);
  state.step = step;
  stopPlay();
}
function stopPlay() { state.playing = false; clearInterval(state.timer); }
function botOptions(sel) {
  return BOTS.map((b) => `<option value="${b.id}" ${b.id === sel ? "selected" : ""}>${b.name}</option>`).join("");
}
function hashBar() {
  return `<div class="hashbar"><span class="lbl">Seed</span><span class="seed">${state.log.seed}</span>
    <span class="lbl">Duel-log hash</span><span class="hash">${state.log.hash}</span>
    <span class="lbl">${esc(SEAT_PRIORITY)}</span></div>`;
}
function controls() {
  return `<div class="controls">
    <label>Bot A <select id="botA">${botOptions(state.botA)}</select></label>
    <label>Bot B <select id="botB">${botOptions(state.botB)}</select></label>
    <label>Seed <input id="seed" type="number" value="${state.seed}" style="width:140px"></label>
    <button class="btn primary" id="run">▶ Run duel</button>
    <button class="btn" id="reseed">🎲 New seed</button>
    <label>Speed <select id="speed">${[0.5, 1, 2, 4].map((s) => `<option ${s === state.speed ? "selected" : ""}>${s}</option>`).join("")}</select>×</label>
  </div>`;
}
function bindControls() {
  document.getElementById("run").onclick = () => {
    state.botA = document.getElementById("botA").value;
    state.botB = document.getElementById("botB").value;
    state.seed = Number(document.getElementById("seed").value) || 1;
    newDuel(0); render(); play();
  };
  document.getElementById("reseed").onclick = () => {
    state.seed = Math.floor(Math.random() * 90000000) + 1;
    state.botA = document.getElementById("botA").value;
    state.botB = document.getElementById("botB").value;
    newDuel(0); render(); play();
  };
  document.getElementById("speed").onchange = (e) => { state.speed = Number(e.target.value); if (state.playing) play(); };
}
function play() {
  stopPlay(); state.playing = true;
  state.timer = setInterval(() => {
    if (state.step >= 60) { stopPlay(); render(); return; }
    state.step++; render();
  }, 900 / state.speed);
}
function transport() {
  return `<div class="transport">
    <button class="btn" id="back">⏮ Step back</button>
    <button class="btn primary" id="playpause">${state.playing ? "⏸ Pause" : "▶ Play"}</button>
    <button class="btn" id="fwd">Step forward ⏭</button>
    <button class="btn" id="restart">↺ Restart</button>
    <button class="btn" id="finish">⏩ To result</button>
    <span class="pos">order ${Math.min(state.step, 60)} / 60 · leg ${state.step > 30 ? 2 : 1} of 2 (seats swapped in leg 2)</span>
  </div>`;
}
function bindTransport() {
  document.getElementById("back").onclick = () => { stopPlay(); state.step = Math.max(0, state.step - 1); render(); };
  document.getElementById("fwd").onclick = () => { stopPlay(); state.step = Math.min(60, state.step + 1); render(); };
  document.getElementById("restart").onclick = () => { stopPlay(); state.step = 0; render(); };
  document.getElementById("finish").onclick = () => { stopPlay(); state.step = 60; render(); };
  document.getElementById("playpause").onclick = () => { state.playing ? stopPlay() : play(); render(); };
}

// Score/capacity snapshot after `step` orders, from the real log.
function snapshot(step) {
  const entries = flatEntries(state.log);
  const totals = { [state.log.botA]: 0, [state.log.botB]: 0 };
  let cap = { [state.log.botA]: START_CAPACITY, [state.log.botB]: START_CAPACITY };
  for (let i = 0; i < step; i++) {
    const e = entries[i];
    if (e.winner) totals[e.winner] += e.profit;
    cap = { [e.seat1.bot]: e.capacityAfter[0], [e.seat2.bot]: e.capacityAfter[1] };
    if (i === 29) cap = { [state.log.botA]: START_CAPACITY, [state.log.botB]: START_CAPACITY };
  }
  return { totals, cap, entry: step > 0 ? entries[step - 1] : null, next: entries[step] ?? null };
}
function botCard(botId, seatLabel, snap, entry) {
  const bot = botById(botId);
  const mine = entry ? (entry.seat1.bot === botId ? entry.seat1 : entry.seat2) : null;
  const won = entry && entry.winner === botId;
  return `<div class="botcard ${won ? "winner" : ""}">
    <div class="seat">${seatLabel}</div><div class="name">${bot.name}</div>
    <div class="score">${snap.totals[botId]}<small> pts total</small></div>
    <div class="bar"><i style="width:${(snap.cap[botId] / START_CAPACITY) * 100}%"></i></div>
    <div class="cap">capacity ${snap.cap[botId]} / ${START_CAPACITY} units</div>
    <div class="bid">${mine ? (mine.bid === null ? "passed" : `bid <b>${mine.bid}</b>${mine.valid ? "" : " (invalid)"}`) : "waiting…"}
    ${won ? `<span class="win">★ won +${entry.profit}</span>` : ""}</div>
    <div class="cap">${esc(bot.blurb)}</div></div>`;
}
function arenaView(replay = false) {
  const snap = snapshot(state.step);
  const e = snap.entry, nxt = snap.next;
  const leg = state.step > 30 ? 2 : 1;
  const seat1 = leg === 1 ? state.log.botA : state.log.botB;
  const seat2 = leg === 1 ? state.log.botB : state.log.botA;
  const order = e ?? nxt;
  const done = state.step >= 60;
  const verdict = done
    ? (state.log.winner ? `🏆 ${botById(state.log.winner).name} wins the duel ${state.log.totals[state.log.botA]} : ${state.log.totals[state.log.botB]}` : `Draw ${state.log.totals[state.log.botA]} : ${state.log.totals[state.log.botB]}`)
    : e ? `Leg ${e.leg} · order ${e.index}/30 — ${esc(e.reason)}` : "Press play — both bots bid in secret, lowest valid bid wins.";
  return `${replay ? `<h2>Replay — reopened from seed ${state.log.seed}, step order by order</h2>` : controls()}
  ${hashBar()}
  <div class="versus">${botCard(seat1, "Seat 1 · tie priority", snap, e)}
    <div class="ordercard"><div class="sub">${done ? "DUEL RESULT" : `ORDER ${order.index} / 30 · LEG ${order.leg}`}</div>
      <div class="big">${done ? "🏁" : `📦 ×${order.size}`}</div>
      <div class="sub">${done ? verdict : `needs ${order.size} capacity<br>ceiling ${order.ceiling} pts · cost ${order.cost} pts<br>${order.ceiling > order.cost ? `valid bid: ${order.cost + 1}–${order.ceiling}` : "ceiling ≤ cost: no valid bid possible"}`}</div></div>
    ${botCard(seat2, "Seat 2", snap, e)}</div>
  <div class="reason">${done ? verdict : `Why: ${verdict}`}</div>
  ${transport()}
  <div class="scroll"><table><tr><th>Leg</th><th>#</th><th>Size</th><th>Ceil</th><th>Seat 1 bid</th><th>Seat 2 bid</th><th>Winner</th><th>Profit</th><th>Capacity after</th><th>Why</th></tr>
  ${flatEntries(state.log).map((x, i) => `<tr class="${i === state.step - 1 ? "cur" : i >= state.step ? "dim" : ""}">
    <td>${x.leg}</td><td>${x.index}</td><td>${x.size}</td><td>${x.ceiling}</td>
    <td>${botById(x.seat1.bot).name}: ${x.seat1.bid ?? "pass"}</td><td>${botById(x.seat2.bot).name}: ${x.seat2.bid ?? "pass"}</td>
    <td class="win">${x.winner ? botById(x.winner).name : "nobody"}</td><td>${x.profit ? "+" + x.profit : "—"}</td>
    <td>${x.capacityAfter.join(" / ")}</td><td>${esc(x.reason)}</td></tr>`).join("")}
  </table></div>
  <p class="rules">Rules: 30 delivery orders (size 1–5, ceiling 8–28) · each bot starts each leg with 24 capacity ·
  cost 3 pts/unit · valid bid = integer above cost, at/below ceiling, enough capacity · lowest valid bid wins,
  ${esc(SEAT_PRIORITY.toLowerCase())} · winner spends capacity, earns bid − cost · same orders replayed with seats
  swapped · no valid bid → order to nobody · same seed + same bots = identical log (hash above).</p>`;
}
function leaderboardView() {
  if (!state.league) state.league = roundRobinLeaderboard(BOTS, state.seed);
  const { rows, duels } = state.league;
  return `<h2>Leaderboard — round-robin, every pair in both seat orders</h2>
  <div class="hashbar"><span class="lbl">Base seed</span><span class="seed">${state.seed}</span>
  <span class="lbl">${duels.length} duels · 3 pts win · 1 pt draw</span></div>
  <table><tr><th>#</th><th>Bot</th><th>Played</th><th>W</th><th>D</th><th>L</th><th>League pts</th><th>Avg score</th><th>Style</th></tr>
  ${rows.map((r, i) => `<tr class="${i === 0 ? "cur" : ""}"><td>${i + 1}</td><td><b>${r.bot.name}</b></td><td>${r.played}</td>
    <td class="win">${r.wins}</td><td>${r.draws}</td><td class="lose">${r.losses}</td><td><b>${r.points}</b></td>
    <td>${r.avgScore.toFixed(1)}</td><td>${esc(r.bot.blurb)}</td></tr>`).join("")}</table>
  <h2 style="margin-top:18px">All ${duels.length} duels</h2>
  <div class="cols">${[0, 1].map((half) => `<table><tr><th>Seed</th><th>Duel</th><th>Score</th><th>Winner</th></tr>
  ${duels.slice(half * 15, half * 15 + 15).map((d) => `<tr><td>${d.seed}</td>
    <td>${botById(d.botA).name} vs ${botById(d.botB).name}</td>
    <td>${d.totals[d.botA]} : ${d.totals[d.botB]}</td>
    <td class="win">${d.winner ? botById(d.winner).name : "draw"}</td></tr>`).join("")}</table>`).join("")}</div>
  <p class="rules">Every duel is the full two-leg format (30 orders, seats swapped, 24 capacity per leg).
  Seeds are base seed + duel number, so the whole table reproduces exactly. Developer: bot interface and
  JSON log export/import are on the Developer tab.</p>`;
}
function compareView() {
  if (!state.compare) {
    const opponents = ["sprint", "marge", "falke"].map(botById);
    state.compare = compareBotVersions(botById(state.cmpX), botById(state.cmpY), opponents,
      [state.seed, state.seed + 1, state.seed + 2]);
  }
  const c = state.compare, x = botById(state.cmpX), y = botById(state.cmpY), d = c.totalY - c.totalX;
  return `<h2>Version comparison — same opponents, same seeds</h2>
  <div class="controls"><label>Version X <select id="cmpX">${botOptions(state.cmpX)}</select></label>
  <label>Version Y <select id="cmpY">${botOptions(state.cmpY)}</select></label>
  <button class="btn primary" id="cmpRun">Compare vs Sprint · Marge · Falke</button></div>
  <div class="hashbar"><span class="lbl">${x.name} total</span><span class="seed">${c.totalX}</span>
  <span class="lbl">${y.name} total</span><span class="seed">${c.totalY}</span>
  <span class="lbl">Difference Y−X</span><span class="delta ${d >= 0 ? "pos-d" : "neg-d"}">${d >= 0 ? "+" : ""}${d}</span>
  <span class="lbl">duel wins ${c.winsX} → ${c.winsY}</span></div>
  <div class="cols"><div><h2>Matches (9 duels)</h2><table><tr><th>Opponent</th><th>Seed</th><th>${x.name}</th><th>${y.name}</th></tr>
  ${c.matches.map((m) => `<tr><td>${m.opponent.name}</td><td>${m.seed}</td><td>${m.scoreX} (opp ${m.oppVsX})</td><td>${m.scoreY} (opp ${m.oppVsY})</td></tr>`).join("")}</table></div>
  <div><h2>Orders where the result changed (${c.changedOrders.length})</h2><div class="scroll"><table>
  <tr><th>Vs</th><th>Seed</th><th>Leg/#</th><th>Order</th><th>${x.name}</th><th>${y.name}</th></tr>
  ${c.changedOrders.slice(0, 40).map((o) => `<tr><td>${o.opponent}</td><td>${o.seed}</td><td>${o.leg}/${o.index}</td>
    <td>📦×${o.size} ≤${o.ceiling}</td><td>${o.x}</td><td class="win">${o.y}</td></tr>`).join("")}</table></div></div></div>`;
}
function developerView() {
  return `<h2>Developer — bot interface &amp; duel-log JSON</h2><div class="cols"><div>
  <pre>// A bot is a plain JS object. bid(state) sees only:
// { orderIndex, ordersLeft, size, ceiling, cost,
//   capacityLeft, myScore, seat, rng }  (rng is seeded)
// Return an integer bid &gt; cost and ≤ ceiling,
// or null to pass. Lowest valid bid wins;
// Seat 1 wins equal bids. Add yours in
// game/src/bot-interface.js and push it to BOTS.
import { defineBot } from "./bot-interface.js";
export const myBot = defineBot("my-bot", "MyBot",
  "Bids cost + 2 when capacity allows.",
  (s) =&gt; s.capacityLeft &gt;= s.size
    ? Math.min(s.ceiling, s.cost + 2) : null);</pre>
  <p class="rules">Built-in bots: ${BOTS.map((b) => `<b>${b.name}</b> — ${esc(b.blurb)}`).join("<br>")}</p></div>
  <div><div class="controls"><button class="btn primary" id="exportBtn">⬇ Export current duel log (JSON)</button>
  <button class="btn" id="importBtn">⬆ Import &amp; verify hash</button></div>
  <textarea id="logText" placeholder="Export fills this box; paste a log here and import to replay it."></textarea>
  <p class="rules" id="devMsg">Current duel: seed ${state.log.seed} · hash ${state.log.hash}</p></div></div>`;
}
function render() {
  const tabs = [["arena", "⚔ Arena"], ["replay", "⏪ Replay"], ["leaderboard", "🏆 Leaderboard"],
    ["compare", "🔬 Compare versions"], ["developer", "🛠 Developer"]];
  document.getElementById("tabs").innerHTML = tabs.map(([id, label]) =>
    `<button data-tab="${id}" class="${state.tab === id ? "on" : ""}">${label}</button>`).join("");
  document.querySelectorAll("[data-tab]").forEach((b) => b.onclick = () => { state.tab = b.dataset.tab; stopPlay(); render(); });
  if (state.tab === "arena") { $app.innerHTML = arenaView(false); bindControls(); bindTransport(); }
  else if (state.tab === "replay") { $app.innerHTML = arenaView(true); bindTransport(); }
  else if (state.tab === "leaderboard") $app.innerHTML = leaderboardView();
  else if (state.tab === "compare") {
    $app.innerHTML = compareView();
    document.getElementById("cmpRun").onclick = () => {
      state.cmpX = document.getElementById("cmpX").value;
      state.cmpY = document.getElementById("cmpY").value;
      state.compare = null; render();
    };
  } else {
    $app.innerHTML = developerView();
    document.getElementById("exportBtn").onclick = () => {
      document.getElementById("logText").value = exportDuelLogJson(state.log);
      downloadDuelLog(state.log);
    };
    document.getElementById("importBtn").onclick = () => {
      try {
        state.log = importDuelLogJson(document.getElementById("logText").value);
        state.botA = state.log.botA; state.botB = state.log.botB; state.seed = state.log.seed;
        state.step = 60; state.tab = "replay"; render();
      } catch (err) { document.getElementById("devMsg").textContent = "Import failed: " + err.message; }
    };
  }
  const cur = $app.querySelector(".scroll tr.cur");
  if (cur) cur.closest(".scroll").scrollTop = cur.offsetTop - 90;
}

// Deterministic starting states for screenshots (?shot=arena|replay|leaderboard|compare).
newDuel(state.tab === "replay" ? 44 : state.tab === "arena" ? 14 : 0);
render();
