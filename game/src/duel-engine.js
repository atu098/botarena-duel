// BotArena duel engine — sealed-bid delivery orders, fully deterministic.
// Rules: 30 orders (size 1-5, ceiling 8-28), each bot starts each leg with
// 24 capacity, cost is 3 points per unit, a valid bid is an integer above
// cost and at or below the ceiling with enough capacity left. Lowest valid
// bid wins; equal bids go to Seat 1 (fixed seat priority, shown in the UI).
// The same order sequence is played twice with seats swapped; higher total
// score wins the duel, equal totals draw. No valid bid -> order to nobody.

export const ORDERS_PER_DUEL = 30;
export const START_CAPACITY = 24;
export const COST_PER_UNIT = 3;
export const SEAT_PRIORITY = "Seat 1 wins equal bids (fixed)";

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRandom() {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashString(text) {
  // cyrb53 — short, stable log fingerprint (not cryptographic).
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const ch = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (h2 >>> 0).toString(16).padStart(8, "0") + (h1 >>> 0).toString(16).padStart(8, "0");
}

export function ordersFromSeed(seed) {
  const rng = mulberry32(seed);
  const orders = [];
  for (let i = 0; i < ORDERS_PER_DUEL; i++) {
    orders.push({ index: i + 1, size: 1 + Math.floor(rng() * 5), ceiling: 8 + Math.floor(rng() * 21) });
  }
  return orders;
}

function judgeBid(rawBid, order, capacityLeft) {
  const cost = COST_PER_UNIT * order.size;
  if (rawBid === null || rawBid === undefined) return { bid: null, valid: false, why: "passed" };
  if (!Number.isInteger(rawBid)) return { bid: rawBid, valid: false, why: "not an integer" };
  if (capacityLeft < order.size) return { bid: rawBid, valid: false, why: "not enough capacity" };
  if (rawBid <= cost) return { bid: rawBid, valid: false, why: `bid must beat cost ${cost}` };
  if (rawBid > order.ceiling) return { bid: rawBid, valid: false, why: `above ceiling ${order.ceiling}` };
  return { bid: rawBid, valid: true, why: "valid" };
}

function playLeg(botSeat1, botSeat2, orders, seed, leg) {
  const seats = [botSeat1, botSeat2];
  const capacity = [START_CAPACITY, START_CAPACITY];
  const score = [0, 0];
  const wins = [0, 0];
  const rngs = seats.map((bot, seat) =>
    mulberry32((seed ^ Math.imul(leg + 1, 0x9e3779b9) ^ Math.imul(seat + 1, 0x85ebca6b) ^ hashCode(bot.id)) >>> 0));
  const entries = [];
  for (const order of orders) {
    const cost = COST_PER_UNIT * order.size;
    const judged = seats.map((bot, seat) => {
      const state = {
        orderIndex: order.index, ordersLeft: ORDERS_PER_DUEL - order.index,
        size: order.size, ceiling: order.ceiling, cost,
        capacityLeft: capacity[seat], myScore: score[seat], seat: seat + 1,
        rng: rngs[seat],
      };
      let raw = null;
      try { raw = bot.bid(state); } catch { raw = null; }
      return judgeBid(raw, order, capacity[seat]);
    });
    let winnerSeat = -1, reason;
    const [a, b] = judged;
    if (a.valid && b.valid) {
      if (a.bid < b.bid) { winnerSeat = 0; reason = `${seats[0].name} bid lower (${a.bid} < ${b.bid})`; }
      else if (b.bid < a.bid) { winnerSeat = 1; reason = `${seats[1].name} bid lower (${b.bid} < ${a.bid})`; }
      else { winnerSeat = 0; reason = `equal bids ${a.bid} — Seat 1 priority decides`; }
    } else if (a.valid || b.valid) {
      winnerSeat = a.valid ? 0 : 1;
      const loser = judged[1 - winnerSeat];
      reason = `${seats[winnerSeat].name} only valid bid (${loser.why === "passed" ? "opponent passed" : "opponent: " + loser.why})`;
    } else {
      reason = `no valid bid (${a.why} / ${b.why}) — order to nobody`;
    }
    let profit = 0;
    if (winnerSeat >= 0) {
      profit = judged[winnerSeat].bid - cost;
      capacity[winnerSeat] -= order.size;
      score[winnerSeat] += profit;
      wins[winnerSeat] += 1;
    }
    entries.push({
      leg, index: order.index, size: order.size, ceiling: order.ceiling, cost,
      seat1: { bot: seats[0].id, bid: a.bid, valid: a.valid, why: a.why },
      seat2: { bot: seats[1].id, bid: b.bid, valid: b.valid, why: b.why },
      winner: winnerSeat >= 0 ? seats[winnerSeat].id : null,
      winnerSeat: winnerSeat + 1, profit, reason,
      capacityAfter: [...capacity], scoreAfter: [...score],
    });
  }
  return { entries, score, wins, capacityLeft: capacity };
}

function hashCode(text) {
  let h = 0;
  for (let i = 0; i < text.length; i++) h = (Math.imul(h, 31) + text.charCodeAt(i)) | 0;
  return h >>> 0;
}

// botA / botB: objects from bot-interface.js ({ id, name, bid(state) }).
export function runDuel(botA, botB, seed) {
  const orders = ordersFromSeed(seed);
  const leg1 = playLeg(botA, botB, orders, seed, 1); // A in Seat 1
  const leg2 = playLeg(botB, botA, orders, seed, 2); // seats swapped
  const totalA = leg1.score[0] + leg2.score[1];
  const totalB = leg1.score[1] + leg2.score[0];
  const log = {
    format: "botarena-duel/1", seed, botA: botA.id, botB: botB.id,
    seatPriority: SEAT_PRIORITY, orders,
    legs: [
      { leg: 1, seat1: botA.id, seat2: botB.id, entries: leg1.entries, score: leg1.score },
      { leg: 2, seat1: botB.id, seat2: botA.id, entries: leg2.entries, score: leg2.score },
    ],
    totals: { [botA.id]: totalA, [botB.id]: totalB },
    winner: totalA === totalB ? null : totalA > totalB ? botA.id : botB.id,
  };
  log.hash = hashString(JSON.stringify({ ...log, hash: undefined }));
  return log;
}

export function flatEntries(log) {
  return log.legs.flatMap((leg) => leg.entries);
}
