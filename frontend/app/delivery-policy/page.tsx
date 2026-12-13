import Link from "next/link";
import { LegalPage, List, Section, Table } from "@/components/legal/legal-page";
import { legal } from "@/lib/legal";

export const metadata = {
  alternates: { canonical: "/delivery-policy" },
  title: "Delivery Policy | AL-KAIF Artificial Jewellery & Perfumes",
  description:
    "How AL-KAIF ships across India: dispatch and delivery times, shipping charges, Cash on Delivery, tracking, delivery attempts and damaged parcels."
};

const link = "text-gold-light underline-offset-4 hover:underline";

export default function DeliveryPolicyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Delivery Policy"
      summary={`AL-KAIF ships across India. Orders are dispatched within ${legal.dispatchDays} business days and usually arrive within ${legal.deliveryDays} business days.`}
    >
      <Section title="1. Timelines">
        <Table
          head={["Step", "Time"]}
          rows={[
            [
              "Order processing and dispatch",
              `${legal.dispatchDays} business days (not Sundays or national holidays)`
            ],
            ["Metro cities", "3–4 business days after dispatch"],
            ["Rest of India", "4–7 business days after dispatch"],
            ["Remote areas, North-East, J&K, islands", "Up to 10 business days"],
            ["Perfume orders", "May take 1–2 extra days, as liquids travel by surface courier"]
          ]}
        />
        <p>
          These are estimates. Festivals, weather, strikes or courier delays can add
          time.
        </p>
      </Section>

      <Section title="2. Shipping charges">
        <List
          items={[
            `Orders above ₹${legal.freeShippingAboveINR}: free shipping`,
            `Orders below ₹${legal.freeShippingAboveINR}: a shipping fee based on your delivery address`,
            "Cash on Delivery: available. Any Cash on Delivery charge is shown at checkout."
          ]}
        />
        <p>The final charge is always shown at checkout before you pay.</p>
      </Section>

      <Section title="3. Tracking">
        <p>
          When the courier picks up your parcel, we send the tracking number (AWB) and
          link by SMS, email or WhatsApp. You can also check it in{" "}
          <Link className={link} href="/orders">
            My Orders
          </Link>
          .
        </p>
      </Section>

      <Section title="4. Delivery attempts">
        <List
          items={[
            "The courier makes up to 3 attempts. Please keep your phone reachable.",
            "If delivery fails because of a wrong address, an unreachable phone or a refused parcel, the order returns to us. For prepaid orders, we refund the product value minus the two-way shipping cost. Repeated COD refusals may lead to COD being disabled for that number."
          ]}
        />
      </Section>

      <Section title="5. Address changes">
        <p>
          You can change the address only before dispatch. Message us on WhatsApp or
          email{" "}
          <a className={link} href={`mailto:${legal.email}`}>
            {legal.email}
          </a>{" "}
          with your order ID.
        </p>
      </Section>

      <Section title="6. Damaged or tampered parcels">
        <p>
          Do not accept a parcel that is visibly torn, wet or tampered with. If you
          accept it, record a continuous unboxing video from the sealed parcel onwards.
          This video is needed for any damage or missing-item claim (see our{" "}
          <Link className={link} href="/refund-policy">
            Return &amp; Refund Policy
          </Link>
          ).
        </p>
      </Section>

      <Section title="7. International orders">
        <p>We currently ship only within India.</p>
      </Section>

      <Section title="8. Contact">
        <p>
          WhatsApp / phone:{" "}
          <a className={link} href={`tel:${legal.phoneHref}`}>
            {legal.phone}
          </a>{" "}
          · Email:{" "}
          <a className={link} href={`mailto:${legal.email}`}>
            {legal.email}
          </a>
        </p>
      </Section>
    </LegalPage>
  );
}
