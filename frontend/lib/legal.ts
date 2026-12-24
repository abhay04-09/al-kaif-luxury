/**
 * The details every policy page quotes.
 *
 * Gathered in one file because a policy is only as good as its facts: a wrong
 * address or an out-of-date returns window is the sort of thing a customer
 * quotes back at you in a dispute. Correct it here and every page follows.
 *
 * Values come from the shop's policy document of December 2026.
 */

export const legal = {
  brand: "AL-KAIF",

  /**
   * The legal entity. AL-KAIF Jewellery is a brand of EBAZAAR4U, and all of
   * AL-KAIF's legal work (GST, Razorpay, invoices) runs under EBAZAAR4U —
   * which is also the name on customers' bank statements.
   */
  entity: "EBAZAAR4U",
  /** The trading name customers know. */
  tradingName: "AL-KAIF Jewellery",

  // The GSTIN is deliberately not shown on the website (the shop's decision);
  // it appears on invoices instead.

  address: {
    lines: [
      "Shop No. 08, 1st Floor, Darbar Hotel",
      "Char Rasta, above Jay Swadisht Hotel",
      "Near HP Petrol Pump, Phase 2, GIDC",
      "Vapi, Gujarat 396191",
      "India"
    ],
    city: "Vapi",
    state: "Gujarat"
  },

  email: "info@alkaif.in",
  phone: "+91 70960 22333",
  phoneHref: "+917096022333",
  instagram: "https://www.instagram.com/alkaif.jewellery?igsh=OG5jYnNxdGI0dGlm",
  instagramHandle: "@alkaif.jewellery",
  site: "https://www.alkaif.in",

  hours: "Monday to Saturday, 10 am – 7 pm",

  paymentGateway: "Razorpay",

  /**
   * Days from delivery within which a damaged or wrong piece, a missing piece or
   * a size issue must be reported for a replacement or exchange. Set by the shop,
   * December 2026, to match the "7 Days Replacement and Exchange" on product pages.
   */
  claimWindowDays: 7,
  /** Business days to dispatch an order. */
  dispatchDays: "1–2",
  /** Business days in transit after dispatch, across India. */
  deliveryDays: "3–7",
  /** Business days for an approved refund to reach the customer. */
  refundDays: "5–7",

  /** Orders at or above this value ship free. */
  freeShippingAboveINR: 499,

  /** Courts named for any dispute. */
  jurisdiction: "Vapi / Valsad, Gujarat",

  // The Consumer Protection (E-Commerce) Rules 2020 and the DPDP Act 2023
  // require a named person for complaints. Named by the shop, December 2026;
  // reached on the shop's own email and phone above.
  grievanceOfficer: "Mohammad Kabir Kaif Khan",
  grievanceOfficerRole: "Owner",

  lastUpdated: "December 2026"
} as const;

export const addressOneLine = legal.address.lines.join(", ");
