export interface NavItem {
  label: string;
  href: string;
  subItems?: { label: string; href: string }[];
}

// The header offers the collection's categories directly. Orders are reached
// from the profile page rather than the header.
export const primaryNavigation: NavItem[] = [
  { label: "Necklace Sets", href: "/products?category=jewellery&subcategory=necklaces" },
  { label: "Earrings", href: "/products?category=jewellery&subcategory=earrings" },
  { label: "Bangles", href: "/products?category=jewellery&subcategory=bangles" },
  { label: "Bracelets", href: "/products?category=jewellery&subcategory=bracelets" },
  { label: "Chokers", href: "/products?category=jewellery&subcategory=choker-set" },
  { label: "Combo Sets", href: "/products?collection=sets" },
  { label: "Combo Offers", href: "/combos" }
];
