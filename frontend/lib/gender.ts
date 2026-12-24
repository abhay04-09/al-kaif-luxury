/**
 * Who a piece is for. Products carry no such field, so it is read from the
 * name: a name that says MEN / GENTS is men's, KIDS / BOYS / GIRLS is kids',
 * and everything else is women's. "Baby" is left out on purpose: "Baby Pink"
 * is a colour. A new men's or kids' piece needs the word in its name.
 */
export type Gender = "women" | "men" | "kids";

export const GENDERS: { id: Gender; label: string }[] = [
  { id: "women", label: "Women" },
  { id: "men", label: "Men" },
  { id: "kids", label: "Kids" }
];

export function isGender(value: string | undefined | null): value is Gender {
  return value === "women" || value === "men" || value === "kids";
}

/** Who a set of pieces is for, women first; empty for no pieces. */
export function gendersOf(products: { name: string }[]): Gender[] {
  const found = new Set(products.map((product) => genderOf(product.name)));
  return GENDERS.map((item) => item.id).filter((id) => found.has(id));
}

export function genderOf(name: string): Gender {
  const upper = name.toUpperCase();
  if (/\b(KIDS?|CHILD|CHILDREN|BOYS?|GIRLS?)\b/.test(upper)) return "kids";
  if (/\b(MEN|MENS|MEN'S|GENTS|GENT'S|MALE)\b/.test(upper)) return "men";
  return "women";
}
