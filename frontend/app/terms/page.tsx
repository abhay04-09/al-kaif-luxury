import Link from "next/link";
import { LegalPage, List, Section } from "@/components/legal/legal-page";
import { addressOneLine, legal } from "@/lib/legal";

export const metadata = {
  alternates: { canonical: "/terms" },
  title: "Terms & Conditions | AL-KAIF Artificial Jewellery & Perfumes",
  description:
    "The terms for using alkaif.in and buying from AL-KAIF: products, prices, payment, orders, offers, liability and how to raise a complaint."
};

const link = "text-gold-light underline-offset-4 hover:underline";

export default function TermsPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Terms & Conditions"
      summary={`These Terms apply to every visit to and purchase from alkaif.in (the "Website"). The Website is run by ${legal.entity}, trading as ${legal.tradingName} ("AL-KAIF", "we", "us"), ${addressOneLine}. By using the Website or placing an order, you agree to these Terms.`}
    >
      <Section title="1. Eligibility">
        <p>
          You must be 18 or older to place an order, or order with the consent of a
          parent or guardian.
        </p>
      </Section>

      <Section title="2. Our products">
        <List
          items={[
            "AL-KAIF sells artificial (imitation) jewellery and perfumes. Our jewellery is made from materials such as brass, alloy, stainless steel and plated metals, set with American diamonds (AD/CZ), stones or beads. It is not made of real gold, real silver or real diamonds, unless a product page clearly says otherwise.",
            "Product photos are taken with care. Small differences in colour, shine or size can come from screen settings, lighting and handcrafting.",
            "Plating can fade over time with contact with water, perfume, sweat or chemicals. Please follow the care instructions shared with your order."
          ]}
        />
      </Section>

      <Section title="3. Prices and payment">
        <List
          items={[
            "All prices are in Indian Rupees (₹) and include GST unless stated otherwise. Shipping and Cash on Delivery charges, if any, are shown at checkout before you pay.",
            `We accept UPI, debit and credit cards, net banking and wallets through ${legal.paymentGateway}. Cash on Delivery is also available.`,
            "If a product is listed at a clearly wrong price because of a typing or technical error, we may cancel the order and refund you in full."
          ]}
        />
      </Section>

      <Section title="4. Orders and cancellation">
        <List
          items={[
            "An order is confirmed when you receive our confirmation by SMS, email or WhatsApp.",
            "Each order is prepared for you as soon as it is placed, so orders cannot be cancelled once confirmed. Please check your cart, size and address before paying.",
            <>
              We do not take back pieces for a change of mind. A piece is replaced or
              exchanged only if it arrives damaged or wrong, or has a size issue, reported
              within 7 days of delivery with proper proof; refunds are made only after the
              product is received and verified, as set out in our{" "}
              <Link className={link} href="/refund-policy">
                Return &amp; Refund Policy
              </Link>
              .
            </>,
            "We may cancel an order if a product is out of stock, the address cannot be served, or we suspect fraud. Any amount paid is refunded in full."
          ]}
        />
      </Section>

      <Section title="5. Offers and coupons">
        <p>
          Offers such as &ldquo;Any 3 for ₹499&rdquo; apply only to the products and
          dates shown. Coupons cannot be combined unless stated, and have no cash
          value.
        </p>
      </Section>

      <Section title="6. Shipping, returns and refunds">
        <p>
          Delivery is covered by our{" "}
          <Link className={link} href="/delivery-policy">
            Delivery Policy
          </Link>
          . Returns, exchanges and refunds are covered by our{" "}
          <Link className={link} href="/refund-policy">
            Return &amp; Refund Policy
          </Link>
          . Both form part of these Terms.
        </p>
      </Section>

      <Section title="7. Your account">
        <p>
          Keep your login details private. You are responsible for activity on your
          account. Tell us at once if you notice misuse.
        </p>
      </Section>

      <Section title="8. Acceptable use">
        <p>
          Do not misuse the Website: no fake orders, false reviews, scraping, attempts
          to hack, or reselling our product photos.
        </p>
      </Section>

      <Section title="9. Intellectual property">
        <p>
          The AL-KAIF name, logo, photos, designs and text on the Website belong to
          AL-KAIF. You may not copy or use them without our written permission.
        </p>
      </Section>

      <Section title="10. Limitation of liability">
        <p>
          To the extent the law allows, our total liability for any order is limited
          to the amount you paid for it. We are not liable for indirect losses, or for
          allergies or reactions to metals or fragrances. Please check the materials
          listed on each product page before buying. Nothing in these Terms limits
          your rights under the Consumer Protection Act, 2019.
        </p>
      </Section>

      <Section title="11. Grievance Officer">
        <p>In line with the Consumer Protection (E-Commerce) Rules, 2020:</p>
        <List
          items={[
            `Name: ${legal.grievanceOfficer} (${legal.grievanceOfficerRole})`,
            <>
              Email:{" "}
              <a className={link} href={`mailto:${legal.email}`}>
                {legal.email}
              </a>
            </>,
            <>
              Phone:{" "}
              <a className={link} href={`tel:${legal.phoneHref}`}>
                {legal.phone}
              </a>{" "}
              ({legal.hours})
            </>,
            `Address: ${addressOneLine}`
          ]}
        />
        <p>We acknowledge complaints within 48 hours and resolve them within one month.</p>
      </Section>

      <Section title="12. Governing law">
        <p>
          These Terms are governed by the laws of India. Disputes are subject to the
          courts at {legal.jurisdiction}, without affecting your right to approach a
          Consumer Commission.
        </p>
      </Section>

      <Section title="13. Changes">
        <p>
          We may update these Terms. The date at the top shows the latest version.
          Orders are governed by the Terms in force when the order was placed.
        </p>
      </Section>
    </LegalPage>
  );
}
