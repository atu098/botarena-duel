// Bot interface: a bot is { id, name, blurb, bid(state) }.
// bid(state) receives only what a bot may see — orderIndex, ordersLeft,
// size, ceiling, cost (3/unit), capacityLeft, myScore, seat, rng (seeded) —
// and returns an integer bid above cost and at/below ceiling, or null to pass.
// To add a bot: write one object like these and push it into BOTS below.

export function defineBot(id, name, blurb, bid) {
  return { id, name, blurb, bid };
}

function clampBid(state, wanted) {
  if (state.capacityLeft < state.size) return null;
  const bid = Math.min(state.ceiling, Math.max(state.cost + 1, Math.round(wanted)));
  return bid > state.cost ? bid : null;
}

export const BOTS = [
  defineBot("sprint", "Sprint", "Bids cost+1 — wins volume, thin profit, burns capacity fast.",
    (s) => clampBid(s, s.cost + 1)),
  defineBot("marge", "Marge", "Bids for margin: ceiling minus a fifth, skips poor orders.",
    (s) => (s.ceiling - s.cost < 4 ? null : clampBid(s, s.ceiling - Math.max(1, Math.floor(s.ceiling / 5))))),
  defineBot("taktik-v1", "Taktik v1", "Adapts margin to capacity left vs orders left (v1).",
    (s) => taktik(s, 0.45)),
  defineBot("taktik-v2", "Taktik v2", "Taktik tuned by version comparison: margin pays, capacity is precious (v2).",
    (s) => taktik(s, 0.75)),
  defineBot("zufall-fix", "Zufall-fix", "Seeded pseudo-random bid in the valid range.",
    (s) => {
      if (s.capacityLeft < s.size || s.ceiling <= s.cost) return null;
      return s.cost + 1 + Math.floor(s.rng() * (s.ceiling - s.cost));
    }),
  defineBot("falke", "Falke", "Hawk: undercuts the ceiling hard on big orders, passes small ones late.",
    (s) => {
      if (s.ordersLeft < 6 && s.size <= 2) return null;
      return clampBid(s, s.cost + Math.max(1, Math.floor((s.ceiling - s.cost) * (s.size >= 4 ? 0.25 : 0.5))));
    }),
];

function taktik(s, baseShare) {
  if (s.capacityLeft < s.size || s.ceiling <= s.cost) return null;
  const pressure = s.capacityLeft / Math.max(1, s.ordersLeft + 1); // capacity per remaining order
  const share = pressure > 1.4 ? baseShare * 0.6 : pressure < 0.7 ? Math.min(0.85, baseShare + 0.35) : baseShare;
  if (s.ceiling - s.cost <= 2 && pressure < 1) return null; // save capacity for better orders
  return clampBid(s, s.cost + Math.max(1, Math.floor((s.ceiling - s.cost) * share)));
}

export function botById(id) {
  return BOTS.find((bot) => bot.id === id) ?? BOTS[0];
}
