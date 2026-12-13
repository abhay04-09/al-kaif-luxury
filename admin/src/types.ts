// Categories are dynamic (managed from the admin panel); these are the seeded defaults.
export type CategoryType = string;

export interface Category {
  id: string;          // slug, e.g. 'jewellery' or 'rings'
  name: string;
  parentId?: string | null;
  sort?: number;
  children?: Category[];
  description?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
}

export interface Collection {
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  comboId: string | null;
  active: boolean;
  sort: number;
  productIds: string[];
}

export const ORDER_STATUSES = [
  'Unfulfilled', 'Fulfilled', 'Pickup Pending', 'In Transit', 'Delivered', 'Cancelled', 'RTO',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Channel = 'website' | 'amazon' | 'flipkart' | 'meesho';

export interface Coupon {
  id: string;
  code: string;
  kind: 'percent' | 'flat';
  value: number;
  maxDiscountINR: number | null;
  minCartINR: number;
  startsAt: string | null;
  expiresAt: string | null;
  totalLimit: number | null;
  perCustomerLimit: number | null;
  usedCount: number;
  combineOffers: boolean;
  combineCombos: boolean;
  active: boolean;
}

export interface StoreReview {
  id: string;
  authorName: string;
  rating: number;
  title: string | null;
  body: string;
  photos: { url: string }[];
  status: 'pending' | 'approved' | 'rejected';
  pinned: boolean;
  createdAt: string;
  userId?: string;
}

export interface Product {
  id: string;
  name: string;
  subtitle: string;
  category: CategoryType;
  subcategory?: string | null;
  priceINR: number;
  /**
   * Which price band the piece falls in — Classic, Standard or Premium.
   * Worked out from the price on the way out, never stored, so it cannot
   * disagree with the price beside it. Read-only.
   */
  priceTier?: 'Classic' | 'Standard' | 'Premium';
  /** Listed price, struck through on the storefront. Null when there is no discount. */
  mrpINR?: number | null;
  /** Optional — the shop prices in INR; kept for legacy rows. */
  priceUSD?: number;
  image: string;
  secondaryImages?: string[];
  description: string;
  featured?: boolean;
  isNewArrival?: boolean;
  inStock: boolean;
  /** null when the piece is not counted; it is then governed by inStock alone. */
  stockQuantity?: number | null;
  lowStockThreshold?: number;
  /** What is in the box — "1 pair", "Set of 4", "50 ml". Required on listings by Legal Metrology. */
  netQuantity?: string | null;
  specifications: {
    material?: string; // e.g. 18K Yellow Gold, Platinum 950
    karat?: string; // e.g. 24K Gold, 18K Rose Gold
    gemstones?: string; // e.g. VVS1 Diamonds, Ceylon Sapphire
    fragranceNotes?: {
      top: string;
      heart: string;
      base: string;
    };
    volume?: string; // e.g. 100ml / 3.4 fl. oz
    concentration?: string; // e.g. Pure Extrait de Parfum (30%)
    caseSize?: string; // e.g. 41mm Swiss Automatic
    /** How big the piece is. Numbers are kept as typed ("2.5"); every part is optional. */
    dimensions?: {
      length?: string;
      height?: string;
      width?: string;
      unit?: 'cm' | 'mm' | 'in';
    };
  };
  artisanStory?: string;
  sku: string;
  /** Selectable size options shown as buttons on the storefront. */
  sizes?: string[];
  /** What this colour is called, when the design comes in more than one. */
  colourName?: string | null;
  /** The word shared by every colour of one design. */
  colourGroup?: string | null;
  /** The exact shade of the colour swatch, "#RRGGBB"; empty to work it out from the name. */
  colourHex?: string | null;
  seoTitle?: string | null;
  seoDescription?: string | null;
  seoKeywords?: string | null;
  /** The web address: alkaif.in/products/<slug>. */
  slug?: string | null;
  collectionIds?: string[];
  /** Set by the database on insert; read-only. */
  createdAt?: string | null;
}

export interface CartItem {
  product: Product;
  quantity: number;
  selectedSize?: string;
  selectedMetal?: string;
  customEngraving?: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  role: 'customer' | 'admin';
  avatar?: string;
  addresses?: ShippingAddress[];
}

export interface ShippingAddress {
  id: string;
  fullName: string;
  phone: string;
  addressLine1: string;
  addressLine2?: string;
  city: string;
  state: string;
  pincode: string;
  country: string;
  isDefault?: boolean;
}

export interface Order {
  id: string;
  orderNumber: string;
  createdAt: string;
  userId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  shippingAddress: ShippingAddress;
  items: CartItem[];
  subtotalINR: number;
  taxINR: number;
  discountINR: number;
  /** Delivery, as quoted when the order was placed. */
  shippingINR?: number;
  /** Charged on cash-on-delivery orders only. */
  codFeeINR?: number;
  totalINR: number;
  totalUSD: number;
  paymentMethod: string;
  paymentStatus: 'Pending' | 'Paid' | 'Failed';
  orderStatus: OrderStatus;
  channel?: Channel;
  externalOrderId?: string | null;
  rtoReceivedAt?: string | null;
  couponCode?: string | null;
  razorpayOrderId?: string;
  razorpayPaymentId?: string;
  giftWrapped?: boolean;
  notes?: string;
  /** Set the moment an order enters Cancelled; null for every other order. */
  cancelledAt?: string | null;
  cancellationReason?: string | null;
  /** 'customer' or 'admin' — who asked for it. */
  cancelledBy?: string | null;
  /** null when nothing is owed, 'Due' once a paid order is cancelled, 'Refunded' after. */
  refundStatus?: string | null;
  /** A piece was sold with not enough stock on the shelf; the shop must act. */
  oversold?: boolean;
  shipmozoOrderId?: string | null;
  awbNumber?: string | null;
  courierName?: string | null;
  trackingStatus?: string | null;
  trackingUpdatedAt?: string | null;
  shippedAt?: string | null;
}

export interface PriceTierSettings {
  classicUnder: number;
  premiumAbove: number;
}

export interface ShippingSettings {
  liveRates: boolean;
  flatINR: number;
  codFeeINR: number;
  freeAboveINR: number;
  markupINR: number;
}

export type ThemeMode = 'emerald' | 'obsidian' | 'pearl';

export type PageView = 
  | 'home' 
  | 'products' 
  | 'product-detail' 
  | 'cart' 
  | 'checkout' 
  | 'orders' 
  | 'admin' 
  | 'brand-story' 
  | 'craftsmanship';

export interface DatabaseSchemaTable {
  tableName: string;
  columns: {
    columnName: string;
    dataType: string;
    isNullable: boolean;
    isPrimaryKey: boolean;
    description: string;
  }[];
  rowCount: number;
}

/** A registered account as the admin panel sees it, with their order history rolled up. */
export interface Customer {
  id: string;
  name: string;
  email: string;
  phone?: string | null;
  role: 'customer' | 'admin';
  avatar?: string | null;
  /** The delivery address they saved to their account, if any. */
  address?: string | null;
  createdAt: string | null;
  /** 'Email' for a password account, 'Google' for Google sign-in, 'Mobile' for OTP. */
  signUpMethod: 'Email' | 'Google' | 'Mobile';
  /** Cash on delivery switched off for this customer (repeated refused parcels). */
  codDisabled?: boolean;
  orderCount: number;
  totalSpentINR: number;
  lastOrderAt: string | null;
}

/** "Any 4 earrings for ₹899", as the panel sees it. */
export interface Combo {
  id: string;
  name: string;
  description: string;
  image: string | null;
  pieces: number;
  priceINR: number;
  /** Category or sub-category ids the client may pick from. */
  categories: string[];
  /** Individual pieces on offer in addition to those categories. */
  productIds: string[];
  active: boolean;
  sort: number;
  /** Pieces in stock that currently qualify. */
  available?: number;
  /** What the cheapest / dearest N qualifying pieces would cost one by one. */
  cheapestWorthINR?: number | null;
  dearestWorthINR?: number | null;
}

export interface Review {
  id: string;
  productId: string;
  productName: string;
  productImage: string | null;
  authorName: string;
  rating: number;
  body: string;
  hidden: boolean;
  pinned: boolean;
  verifiedPurchase: boolean;
  createdAt: string;
}
