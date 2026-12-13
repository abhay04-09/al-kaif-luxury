import { LegalPage, List, Section, Table } from "@/components/legal/legal-page";
import { addressOneLine, legal } from "@/lib/legal";

export const metadata = {
  alternates: { canonical: "/privacy-policy" },
  title: "Privacy Policy | AL-KAIF Artificial Jewellery & Perfumes",
  description:
    "What personal data AL-KAIF collects, why, who it is shared with, how long it is kept, and your rights under the DPDP Act, 2023."
};

const link = "text-gold-light underline-offset-4 hover:underline";

export default function PrivacyPolicyPage() {
  return (
    <LegalPage
      eyebrow="Legal"
      title="Privacy Policy"
      summary={`AL-KAIF (${legal.tradingName}), run by ${legal.entity} ("we", "us"), collects only the personal data needed to sell and deliver your order. This policy explains what we collect, why, who we share it with, and your rights under the Digital Personal Data Protection Act, 2023 and the Information Technology Act, 2000.`}
    >
      <Section title="1. What we collect">
        <Table
          head={["Data", "When", "Why"]}
          rows={[
            ["Name, phone number, email", "Sign-up, checkout, WhatsApp chat", "To confirm orders and send updates"],
            ["Delivery address and pincode", "Checkout", "To deliver your order"],
            [
              "Device location (optional)",
              "Only if you tap “Use my current location”",
              "To help the courier find you; you can type your address instead"
            ],
            ["Order history, wishlist, cart", "While you shop", "To show your orders and handle returns"],
            ["Unboxing videos and photos", "Only when you raise a return claim", "To verify damage or a wrong item"],
            [
              "Browser and device data, cookies",
              "When you visit",
              "To keep your cart working and understand site usage"
            ]
          ]}
        />
        <p>
          We do not store your card number, CVV, UPI PIN or net banking password.
          Payments are handled by {legal.paymentGateway}, which is PCI-DSS compliant.
        </p>
      </Section>

      <Section title="2. How we use your data">
        <List
          items={[
            "To process, ship and support your orders, returns and refunds",
            "To send order updates by SMS, email or WhatsApp",
            "To send offers and new arrivals, only if you opt in. You can unsubscribe any time.",
            "To prevent fraud and meet tax and legal duties"
          ]}
        />
        <p>We do not sell your personal data.</p>
      </Section>

      <Section title="3. Who we share it with">
        <p>Only what each partner needs to do its job:</p>
        <List
          items={[
            "Courier and shipping partners (e.g. Shipmozo, Delhivery): name, phone, address",
            `Payment gateway (${legal.paymentGateway}): order amount and contact details`,
            "WhatsApp messaging service (e.g. WANotifier / Meta WhatsApp Business): phone number and order updates",
            "Hosting and cloud providers that run the Website",
            "Error-monitoring service (Sentry): technical details of an error on the Website, such as the page and the browser; never your name, email, phone, address or IP address",
            "Government authorities, when the law requires it"
          ]}
        />
      </Section>

      <Section title="4. Cookies">
        <p>
          We use one essential cookie to keep you signed in, and your browser&rsquo;s
          storage to remember your cart. To see which pages are used and how fast they
          load, we use Vercel Web Analytics and Speed Insights, which do not use
          cookies and do not identify you. You can block cookies in your browser; you
          will then not be able to stay signed in.
        </p>
      </Section>

      <Section title="5. How long we keep it">
        <List
          items={[
            "Account data: while your account is active, then deleted within 12 months of a deletion request or of inactivity",
            "Order and invoice records: 8 years, as required by GST and tax laws",
            "Return videos and photos: 90 days after the claim is closed"
          ]}
        />
      </Section>

      <Section title="6. Your rights">
        <p>You can ask us to:</p>
        <List
          items={[
            "Tell you what personal data we hold about you",
            "Correct or update it",
            "Delete it (except records the law requires us to keep)",
            "Withdraw consent for marketing messages",
            "Name another person to exercise these rights if you die or cannot act"
          ]}
        />
        <p>
          Email{" "}
          <a className={link} href={`mailto:${legal.email}?subject=Privacy%20request`}>
            {legal.email}
          </a>{" "}
          with the subject &ldquo;Privacy request&rdquo;. We reply within 30 days. If
          you are not satisfied, you can complain to the Data Protection Board of
          India.
        </p>
      </Section>

      <Section title="7. Security">
        <p>
          We use HTTPS encryption, limited staff access and trusted service providers.
          No system is fully secure. If a breach affects your data, we will inform you
          and the authorities as the law requires.
        </p>
      </Section>

      <Section title="8. Children">
        <p>
          The Website is not meant for anyone under 18. We do not knowingly collect
          children&rsquo;s data.
        </p>
      </Section>

      <Section title="9. Grievance Officer">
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
              </a>
            </>,
            `Address: ${addressOneLine}`
          ]}
        />
        <p>We acknowledge complaints within 48 hours and resolve them within one month.</p>
      </Section>

      <Section title="10. Changes">
        <p>We may update this policy. The date at the top shows the latest version.</p>
      </Section>
    </LegalPage>
  );
}
