// Cover art is shared by theme. Symbol IDs map one-to-one to tiles within a slot.
const themes = [
  /clover/,
  /crown|queen|king|royal/,
  /jewel|diamond|gem|brilliant|crystal/,
  /dice/,
  /treasure|gold|cash|rich|money/,
  /ship|pirate|columbus|sail/,
  /mountain|valley|island|forest/,
  /lion|africa|safari|simba/,
  /disco|party|dance/,
  /feast|cake|candy|sugar/,
  /seven|7/,
  /cherr|berr/,
  /fruit|melon|banana/,
  /bell/,
  /grape|wine|champagne/,
  /book|magi|spell|wizard/,
  /china|japan|panda|asia|geisha/,
  /inca|aztec|maya|temple/,
  /thunder|storm|lightning/,
  /dragon/,
  /fish|ocean|mermaid|sea|dolphin|reef/,
  /star|galaxy|space|rocket|moon/,
  /egypt|pharaoh|ra deluxe|pyramid/,
  /horse|lucky|luck/,
  /keno|poker|ace|joker/,
];
const featured = [
  "Lucky Clover x3",
  "Crown and Orb",
  "Magic Jewels",
  "Satyr and Nymph Dice",
  "Goblin's Gold",
  "Columbus Treasure",
  "Mountain Song Quechua",
  "Fire King",
  "Disco Babylon",
  "Win Feast",
  "American Keno",
  "Aztec Gold",
];
function tileFor(g) {
  if (g.title === "Fire King") return 7;
  if (g.title === "Columbus Treasure") return 5;
  if (g.title === "Aztec Gold") return 17;
  if (g.keno)
    return (
      {
        "Fire Keno": 3,
        "Keno Centurion": 1,
        "Keno Fast": 18,
        "Keno Luxury": 2,
        "Keno Sports": 23,
      }[g.title] ?? 24
    );
  const i = themes.findIndex((re) => re.test(g.title.toLowerCase()));
  if (i >= 0) return i;
  return Array.from(g.alias).reduce(
    (n, c) => (31 * n + c.charCodeAt(0)) % 25,
    0,
  );
}
export function tile(n) {
  return `<span class="cover atlas" style="background-position:${(n % 5) * 25}% ${Math.floor(n / 5) * 25}%"></span>`;
}
export async function catalog() {
  const r = await fetch("/api/catalog");
  if (!r.ok) throw Error("Game catalog unavailable. Reload to try again.");
  const entries = await r.json();
  for (const g of entries) g.tile = tileFor(g);
  const rank = (g) => {
    const i = featured.indexOf(g.title);
    return i === -1 ? featured.length : i;
  };
  return entries.sort((a, b) => rank(a) - rank(b));
}
