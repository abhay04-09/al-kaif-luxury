/**
 * The details every policy page quotes.
 *
 * Gathered in one file because a policy is only as good as its facts: a wrong
 * address or an out-of-date returns window is the sort of thing a customer
 * quotes back at you in a dispute. Correct it here and every page follows.
 *
 * Values come from the shop's policy document of December 2026. The entries
 * marked TO CONFIRM are the ones only the proprietor can settle; they render
 * visibly on the page so they cannot ship unnoticed.
 */

const PENDING = (what: string) => `[${what} — to be confirmed]`;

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

  /** Hours from delivery within which damage, a wrong item or a missing item must be reported. */
  claimWindowHours: 24,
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

  // TO CONFIRM: the Consumer Protection (E-Commerce) Rules 2020 and the DPDP
  // Act 2023 require a named person for complaints.
  grievanceOfficer: PENDING("Grievance Officer name"),

  lastUpdated: "December 2026"
} as const;

export const addressOneLine = legal.address.lines.join(", ");
