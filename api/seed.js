import { writeFileSync } from "node:fs";
const players = Array.from({ length: 96 }, (_, i) => {
  const rating = 68 + ((i * 17) % 24);
  return {
    id: i + 1,
    name:
      ["Kai", "Leo", "Ari", "Noa", "Max", "Sol", "Rio", "Luca"][i % 8] +
      " " +
      [
        "Vale",
        "Hart",
        "Stone",
        "Sato",
        "Reed",
        "Lake",
        "Park",
        "Gray",
        "Moon",
        "Cruz",
        "Frost",
        "Rios",
      ][Math.floor(i / 8)],
    rating,
    position: ["GK", "CB", "LB", "RB", "CM", "CDM", "CAM", "LW", "RW", "ST"][
      i % 10
    ],
    league: ["Pacific", "Atlantic", "Alpine", "Nordic", "Coastal"][i % 5],
    price: 300 + 50 * ((rating - 68) ** 2 + ((i * 13) % 41)),
  };
});
writeFileSync(
  new URL("./players.json", import.meta.url),
  JSON.stringify(players, null, 2) + "\n",
);
