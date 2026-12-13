import Link from "next/link";
import { LegalPage, List, Section, Table } from "@/components/legal/legal-page";
import { addressOneLine, legal } from "@/lib/legal";

export const metadata = {
  alternates: { canonical: "/refund-policy" },
  title: "Return & Refund Policy | AL-KAIF Artificial Jewellery & Perfumes",
  description:
    "All AL-KAIF sales are final. Damaged, wrong or missing items are replaced free if reported within 24 hours of delivery with an unboxing video."
};

const link = "text-gold-light underline-offset-4 hover:underline";
const within = `${legal.claimWindowHours} hours of delivery`;

export default function RefundPolicyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Return & Refund Policy"
      summary={`Every AL-KAIF piece is checked and packed by hand before it leaves us, so all sales are final: we do not accept returns or exchanges. If your piece arrives damaged, wrong or incomplete, tell us within ${within} with an unboxing video, and we will make it right at no cost to you.`}
    >
      <Section title="1. What you can return or exchange">
        <Table
          head={["Situation", "Report within", "You get"]}
          rows={[
            ["Damaged, broken or defective item", within, "Free replacement, or full refund if out of stock"],
            ["Wrong item or wrong colour sent", within, "Free replacement, or full refund"],
            ["Item missing from the parcel", within, "The missing item, or a refund for it"]
          ]}
        />
      </Section>

      <Section title="2. Unboxing video is required">
        <p>
          For damaged, wrong or missing-item claims, please send one continuous video
          that starts with the sealed parcel and the shipping label visible, and shows
          the full opening without cuts. Claims without this video may not be
          accepted.
        </p>
      </Section>

      <Section title="3. Conditions">
        <p>
          Because jewellery is a personal, hygiene-sensitive product, we are unable to
          take back pieces for a change of mind, size or style. We kindly ask you to
          check the product details, size and photos before ordering. Replacement
          claims are also not possible for items that are:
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
            ],
            ["Store credit (if you choose it)", "Your AL-KAIF account", "Within 24 hours"]
          ]}
        />
        <p>
          A refund is given only when a damaged, defective or wrong item cannot be
          replaced. In that case, the shipping and COD fees are refunded too.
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
            `Grievance Officer: ${legal.grievanceOfficer}`,
            `Address: ${addressOneLine}`
          ]}
        />
      </Section>
    </LegalPage>
  );
}
