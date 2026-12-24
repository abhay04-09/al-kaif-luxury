export interface NavItem {
  label: string;
  href: string;
  subItems?: { label: string; href: string }[];
}

// The header offers the collection's categories directly. Orders are reached
// from the profile page rather than the header.
export const primaryNavigation: NavItem[] = [
  { label: "Necklace Sets", href: "/category/necklaces" },
  { label: "Earrings", href: "/category/earrings" },
  { label: "Bangles", href: "/category/bangles" },
  { label: "Bracelets", href: "/category/bracelets" },
  { label: "Chokers", href: "/category/choker-set" },
  { label: "Combo Sets", href: "/products?collection=sets" },
  { label: "Combo Offers", href: "/combos" }
];

/** Shop by who it is for, beside the categories. Kids returns once kids' pieces are listed. */
export const genderNavigation = [
  { gender: "women", label: "Women", href: "/products?for=women" },
  { gender: "men", label: "Men", href: "/products?for=men" }
] as const;
