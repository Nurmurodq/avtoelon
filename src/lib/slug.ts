const TRANSLIT: Record<string, string> = {
  а: "a",
  б: "b",
  в: "v",
  г: "g",
  д: "d",
  е: "e",
  ё: "yo",
  ж: "j",
  з: "z",
  и: "i",
  й: "y",
  к: "k",
  л: "l",
  м: "m",
  н: "n",
  о: "o",
  п: "p",
  р: "r",
  с: "s",
  т: "t",
  у: "u",
  ф: "f",
  х: "x",
  ц: "ts",
  ч: "ch",
  ш: "sh",
  щ: "sh",
  ъ: "",
  ы: "i",
  ь: "",
  э: "e",
  ю: "yu",
  я: "ya",
  ў: "o",
  қ: "q",
  ғ: "g",
  ҳ: "h",
};

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .split("")
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join("")
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[‘’ʻʼ'`]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

/** chevrolet-cobalt-2022-100245 */
export function vehicleSlug(v: { brandName: string; modelName: string; year: number; number: number }): string {
  return `${slugify(`${v.brandName} ${v.modelName}`)}-${v.year}-${v.number}`;
}

export function vehiclePath(v: { brandName: string; modelName: string; year: number; number: number }): string {
  return `/avtomobillar/${vehicleSlug(v)}`;
}

/** Extracts the listing number from a vehicle slug (last numeric segment). */
export function parseVehicleNumber(slug: string): number | null {
  const match = /(?:^|-)(\d{6,12})$/.exec(slug);
  if (!match) return null;
  const n = Number(match[1]);
  return Number.isSafeInteger(n) ? n : null;
}
