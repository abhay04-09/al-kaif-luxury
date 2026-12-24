import Link from "next/link";
import { LegalPage, List, Section, Table } from "@/components/legal/legal-page";
import { addressOneLine, legal } from "@/lib/legal";

export const metadata = {
  alternates: { canonical: "/refund-policy" },
  title: "Return & Refund Policy | AL-KAIF Artificial Jewellery & Perfumes",
  description:
    "Damaged or wrong items, and size issues, can be replaced or exchanged within 7 days of delivery with proper proof. Refunds are made only after the item is received and verified."
};

const link = "text-gold-light underline-offset-4 hover:underline";
const within = `${legal.claimWindowDays} days of delivery`;

export default function RefundPolicyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Return & Refund Policy"
      summary={`Every AL-KAIF piece is checked and packed by hand before it leaves us. We replace or exchange a piece only if it arrives damaged, you receive the wrong product, or there is a size issue, and you tell us within ${within} with proper proof. We do not take pieces back for a change of mind. A refund is made only after we have received the product back and verified it.`}
    >
      <Section title="1. When we replace or exchange">
        <Table
          head={["Situation", "Report within", "You get"]}
          rows={[
            ["Damaged, broken or defective item", within, "Free replacement or exchange; a refund if neither is possible"],
            ["Wrong item or wrong colour sent", within, "Free replacement or exchange; a refund if neither is possible"],
            ["Size issue (the piece does not fit)", within, "Exchange for another size, subject to stock"],
            ["Item missing from the parcel", within, "The missing item, or a refund for it"]
          ]}
        />
      </Section>

      <Section title="2. Proper proof is required">
        <p>
          For damaged, wrong or missing-item claims, please send one continuous video
          that starts with the sealed parcel and the shipping label visible, and shows
          the full opening without cuts. Claims without this video may not be
          accepted.
        </p>
        <p>
          For a size issue, send photos of the piece showing it is unused and in its
          original packaging with tags.
        </p>
      </Section>

      <Section title="3. Conditions">
        <p>
          Because jewellery is a personal, hygiene-sensitive product, we are unable to
          take back pieces for a change of mind or style. We kindly ask you to check
          the product details, size and photos before ordering. Replacement and
          exchange claims are also not possible for items that are:
        </p>
        <List
          items={[
            "Worn, scratched, bent or altered after delivery",
            "Damaged by water, perfume, sweat or chemicals",
            "Missing their tags, box or original packaging",
            "Perfumes that are opened, tested or unsealed. Perfumes are replaced only if the bottle arrived broken, leaking or defective."
          ]}
        />
      </Section>

      <Section title="4. How to raise a request">
        <ol className="list-decimal space-y-3 pl-5">
          <li>
            WhatsApp{" "}
            <a className={link} href={`tel:${legal.phoneHref}`}>
              {legal.phone}
            </a>{" "}
            or email{" "}
            <a className={link} href={`mailto:${legal.email}`}>
              {legal.email}
            </a>{" "}
            with your order ID, photos and the unboxing video. You can also use{" "}
            <Link className={link} href="/query">
              Raise a Query
            </Link>{" "}
            on the Website.
          </li>
          <li>We reply within 48 hours.</li>
          <li>
            If approved, we arrange a reverse pickup. If pickup is not available at your
            pincode, we will ask you to ship it to us and refund the courier cost for
            damaged or wrong items.
          </li>
          <li>Our team checks the returned item within 2 business days of receiving it.</li>
        </ol>
      </Section>

      <Section title="5. Refunds">
        <Table
          head={["Payment method", "Refund goes to", "Time after approval"]}
          rows={[
            ["UPI, card, net banking, wallet", "The original payment method", `${legal.refundDays} business days`],
            [
              "Cash on Delivery",
              "Your bank account or UPI ID (we will ask for it)",
              `${legal.refundDays} business days`
            ]
          ]}
        />
        <p>
          A refund is made only after we have received the product back and our team
          has verified it, and only when a damaged, defective or wrong item cannot be
          replaced or exchanged. In that case, the shipping and COD fees are refunded
          too.
        </p>
      </Section>

      <Section title="6. Cancellations">
        <p>
          Each order goes into preparation as soon as it is placed, so orders cannot be
          cancelled once confirmed. If you spot a mistake in your address, message us on
          WhatsApp before dispatch and we will update it.
        </p>
      </Section>

      <Section title="7. Combo and offer orders">
        <p>
          For bundle offers (e.g. &ldquo;Any 3 for ₹499&rdquo;), a damaged or wrong
          piece is replaced individually.
        </p>
      </Section>

      <Section title="8. Contact and grievances">
        <List
          items={[
            <>
              WhatsApp / phone:{" "}
              <a className={link} href={`tel:${legal.phoneHref}`}>
                {legal.phone}
              </a>
            </>,
            <>
              Email:{" "}
              <a className={link} href={`mailto:${legal.email}`}>
                {legal.email}
              </a>
            </>,
            `Grievance Officer: ${legal.grievanceOfficer} (${legal.grievanceOfficerRole})`,
            `Address: ${addressOneLine}`
          ]}
        />
      </Section>
    </LegalPage>
  );
}
