// Leaderboard (round-robin, both seat orders) and version comparison
// (two versions vs the same three opponents on the same seeds).
import { runDuel, flatEntries } from "./duel-engine.js";

export function roundRobinLeaderboard(bots, baseSeed) {
  const table = new Map(bots.map((b) => [b.id,
    { bot: b, played: 0, wins: 0, draws: 0, losses: 0, points: 0, scoreSum: 0 }]));
  const duels = [];
  let n = 0;
  for (let i = 0; i < bots.length; i++) {
    for (let j = i + 1; j < bots.length; j++) {
      // Each pair twice: A-vs-B and B-vs-A (a duel itself swaps seats per leg).
      for (const [x, y] of [[bots[i], bots[j]], [bots[j], bots[i]]]) {
        const log = runDuel(x, y, baseSeed + n++);
        duels.push(log);
        const rx = table.get(x.id), ry = table.get(y.id);
        rx.played++; ry.played++;
        rx.scoreSum += log.totals[x.id]; ry.scoreSum += log.totals[y.id];
        if (log.winner === null) { rx.draws++; ry.draws++; rx.points++; ry.points++; }
        else if (log.winner === x.id) { rx.wins++; ry.losses++; rx.points += 3; }
        else { ry.wins++; rx.losses++; ry.points += 3; }
      }
    }
  }
  const rows = [...table.values()]
    .map((r) => ({ ...r, avgScore: r.scoreSum / Math.max(1, r.played) }))
    .sort((a, b) => b.points - a.points || b.avgScore - a.avgScore);
  return { rows, duels };
}

export function compareBotVersions(versionX, versionY, opponents, seeds) {
  const matches = [];
  const changedOrders = [];
  let totalX = 0, totalY = 0, winsX = 0, winsY = 0;
  for (const opponent of opponents) {
    for (const seed of seeds) {
      const logX = runDuel(versionX, opponent, seed);
      const logY = runDuel(versionY, opponent, seed);
      const sx = logX.totals[versionX.id], sy = logY.totals[versionY.id];
      totalX += sx; totalY += sy;
      if (logX.winner === versionX.id) winsX++;
      if (logY.winner === versionY.id) winsY++;
      matches.push({ opponent, seed, scoreX: sx, scoreY: sy, oppVsX: logX.totals[opponent.id], oppVsY: logY.totals[opponent.id], logX, logY });
      const ex = flatEntries(logX), ey = flatEntries(logY);
      for (let k = 0; k < ex.length; k++) {
        const mineX = ex[k].winner === versionX.id, mineY = ey[k].winner === versionY.id;
        if (mineX !== mineY || (mineX && ex[k].profit !== ey[k].profit)) {
          changedOrders.push({ opponent: opponent.name, seed, leg: ex[k].leg, index: ex[k].index,
            size: ex[k].size, ceiling: ex[k].ceiling,
            x: mineX ? `won +${ex[k].profit}` : "lost/passed",
            y: mineY ? `won +${ey[k].profit}` : "lost/passed" });
        }
      }
    }
  }
  return { matches, changedOrders, totalX, totalY, winsX, winsY };
}
