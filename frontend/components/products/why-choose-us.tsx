import { WHY_CHOOSE_US } from "@/lib/product-benefits";

/** A small table under the product, laid out like the one on the reference site. */
export function WhyChooseUs() {
  if (WHY_CHOOSE_US.length === 0) return null;
  return (
    <section aria-label="Why choose us" className="mt-16">
      <h2 className="text-center font-serif text-2xl font-bold text-brand-text sm:text-3xl">
        Why choose us
      </h2>
      <div className="mx-auto mt-6 max-w-3xl overflow-hidden border border-brand-border bg-brand-surface">
        <div className="grid grid-cols-2 bg-brand-text text-center text-[11px] font-bold uppercase tracking-luxury text-[#D4AF37]">
          <p className="px-4 py-3">What you get</p>
          <p className="px-4 py-3">AL-KAIF</p>
        </div>
        {WHY_CHOOSE_US.map((row) => (
          <div
            className="grid grid-cols-2 border-t border-brand-border text-center text-sm text-brand-text"
            key={row.label}
          >
            <p className="px-4 py-3 font-medium">{row.label}</p>
            <p className="px-4 py-3 text-brand-muted">{row.us}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
