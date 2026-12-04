import React, { useEffect, useState } from 'react';
import { AlertTriangle, BookOpen, X } from 'lucide-react';
import { Guide } from '../guides';

/**
 * The Guide button and the side panel it opens.
 *
 * It floats above the page and its forms, and only lays a panel over them, so
 * nothing half-typed is lost by reading it.
 */
export const GuidePanel: React.FC<{ guide: Guide }> = ({ guide }) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        title="How to use this page"
        className="fixed top-1.5 right-3 z-[60] flex items-center gap-1.5 px-3 py-1.5 bg-white border border-[#B8860B] rounded-full shadow text-[11px] uppercase tracking-wider text-[#996515] hover:bg-[#B8860B] hover:text-black"
      >
        <BookOpen className="w-3.5 h-3.5" />
        Guide
      </button>

      {open && (
        <div className="fixed inset-0 z-[70] flex justify-end bg-black/30" onClick={() => setOpen(false)}>
          <div
            role="dialog"
            aria-modal="true"
            aria-label={`${guide.title} guide`}
            onClick={event => event.stopPropagation()}
            className="w-full max-w-md h-full flex flex-col bg-white border-l border-[#B8860B] shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4 p-5 border-b border-[#EAE5D9]">
              <div>
                <h2 className="font-serif text-xl text-gold-gradient uppercase">{guide.title} guide</h2>
                <p className="mt-1 text-xs text-[#6B7280]">{guide.about}</p>
              </div>
              <button
                type="button"
                autoFocus
                onClick={() => setOpen(false)}
                aria-label="Close guide"
                className="text-[#6B7280] hover:text-[#18181B]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-6 text-[13px] leading-relaxed text-[#18181B]">
              {guide.careful && (
                <section className="border border-amber-500/40 bg-amber-50 rounded-xs p-3">
                  <h3 className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-amber-700">
                    <AlertTriangle className="w-4 h-4" /> Be careful
                  </h3>
                  <ul className="mt-2 list-disc pl-5 space-y-1.5">
                    {guide.careful.map(line => <li key={line}>{line}</li>)}
                  </ul>
                </section>
              )}

              {guide.sections.map(section => {
                const List = section.steps ? 'ol' : 'ul';
                return (
                  <section key={section.title}>
                    <h3 className="text-xs font-semibold uppercase tracking-wider text-[#996515]">{section.title}</h3>
                    <List className={`mt-2 pl-5 space-y-1.5 ${section.steps ? 'list-decimal' : 'list-disc'}`}>
                      {section.items.map(item => <li key={item}>{item}</li>)}
                    </List>
                  </section>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
