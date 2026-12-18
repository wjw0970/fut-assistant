// FC 27. No manager in the SBC model. Thresholds are community corroborated.
export const positions =
  "GK CB LB RB LWB RWB CDM CM CAM LM RM RW LW CF ST".split(" ");
export const specialTypes = ["standard", "icon", "hero", "hall"];
export const formations = {
  "4-4-2": "GK LB CB CB RB LM CM CM RM ST ST",
  "4-3-3": "GK LB CB CB RB CM CM CM LW ST RW",
  "4-2-3-1": "GK LB CB CB RB CDM CDM CAM CAM CAM ST",
  "4-3-1-2": "GK LB CB CB RB CM CM CM CAM ST ST",
  "3-5-2": "GK CB CB CB LM CDM CDM RM CAM ST ST",
};
export function eligible(card, slot) {
  return card.position === slot || Boolean(card.alternates?.includes(slot));
}
export function typeOf(card) {
  if (card.chemType) return card.chemType;
  const known = { icon: "icon", hero: "hero", "hall of fut": "hall" };
  const key = card.rarity?.toLowerCase();
  return Object.hasOwn(known, key) ? known[key] : "standard";
}
export function chemistry(players, slots) {
  const counts = { club: new Map(), nation: new Map(), league: new Map() };
  let icons = 0;
  const add = (field, key) => {
    if (key) counts[field].set(key, (counts[field].get(key) || 0) + 1);
  };
  const active = players.map((c, i) => eligible(c, slots[i]));
  players.forEach((c, i) => {
    if (!active[i]) return;
    const kind = typeOf(c);
    add("nation", c.nation);
    if (kind === "icon") icons++;
    else add("league", c.league);
    if (kind === "standard") add("club", c.club);
  });
  const points = (n, thresholds) => thresholds.filter((t) => n >= t).length;
  const individual = players.map((c, i) => {
    if (!active[i]) return 0;
    if (typeOf(c) !== "standard") return 3;
    return Math.min(
      3,
      points(counts.club.get(c.club) || 0, [2, 4, 7]) +
        points(counts.nation.get(c.nation) || 0, [2, 5, 8]) +
        points(
          c.league ? (counts.league.get(c.league) || 0) + icons : 0,
          [3, 5, 8],
        ),
    );
  });
  return { individual, total: individual.reduce((a, b) => a + b, 0) };
}
