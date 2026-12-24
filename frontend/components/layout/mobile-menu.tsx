"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MapPin, X } from "lucide-react";
import { AlKaifMark } from "@/components/brand/al-kaif-mark";
import { genderNavigation } from "@/lib/navigation";
import { GenderIcon } from "@/components/brand/gender-icon";

type MenuGroup = {
  id: string;
  name: string;
  count: number;
  children: { id: string; name: string; count: number }[];
};

type MobileMenuProps = {
  open: boolean;
  onClose: () => void;
  isAdmin: boolean;
  isLoggedIn: boolean;
};

const rowClass =
  "flex min-h-14 items-center justify-between gap-4 border-b border-brand-border text-xs font-medium uppercase tracking-luxury text-brand-text transition hover:text-brand-gold";

/** The phone menu: a full page that slides in from the left. */
export function MobileMenu({ open, onClose, isAdmin, isLoggedIn }: MobileMenuProps) {
  const [mounted, setMounted] = useState(false);
  const [groups, setGroups] = useState<MenuGroup[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [badges, setBadges] = useState<Record<string, string>>({});

  useEffect(() => setMounted(true), []);

  // Fetched as the page loads on a narrow screen, so the list is already there
  // when the menu is first opened, and asked for again on each opening so a
  // category added in the admin panel appears without a reload.
  useEffect(() => {
    if (!open && !window.matchMedia("(max-width: 1279px)").matches) return;
    setFailed(false);
    fetch("/api/menu")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error(String(res.status)))))
      .then((data: { groups: MenuGroup[]; badges?: Record<string, string> }) => {
        setGroups(data.groups);
        setBadges(data.badges ?? {});
      })
      .catch(() => setFailed(true));
  }, [open]);

  // The page behind stays still while the menu is over it.
  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  if (!mounted) return null;

  // Drawn on the body: the header's blur would otherwise trap a full-screen
  // panel inside the height of the header.
  return createPortal(
    <nav
      aria-label="Mobile navigation"
      className={`fixed inset-0 z-[70] flex flex-col bg-brand-surface transition-[transform,visibility] duration-300 ease-out xl:hidden ${
        open ? "visible translate-x-0" : "invisible -translate-x-full"
      }`}
      id="mobile-navigation"
    >
      <div className="flex h-16 shrink-0 items-center justify-between border-b border-brand-border px-4 sm:h-20">
        <AlKaifMark className="h-11 w-auto sm:h-14" />
        <button
          aria-label="Close navigation menu"
          className="grid h-10 w-10 place-items-center rounded-full text-brand-text hover:bg-brand-bg"
          onClick={onClose}
          type="button"
        >
          <X aria-hidden="true" className="h-5 w-5" strokeWidth={1.8} />
        </button>
      </div>

      <div className="flex-1 overflow-y-auto overscroll-contain px-5 pb-10">
        {/* Shop by who it is for. */}
        <div className="flex gap-3 border-b border-brand-border py-4">
          {genderNavigation.map((item) => (
            <Link
              className="inline-flex flex-1 items-center justify-center gap-2 rounded-full border border-brand-border px-4 py-2.5 text-sm font-semibold uppercase tracking-wider text-brand-text transition hover:border-brand-gold hover:text-brand-gold"
              href={item.href}
              key={item.gender}
              onClick={onClose}
            >
              <GenderIcon className="h-4 w-4 text-brand-gold" gender={item.gender} />
              {item.label}
            </Link>
          ))}
        </div>

        {groups?.flatMap((group) =>
          group.children.map((child) => (
            <Link
              className={rowClass}
              href={`/category/${child.id}`}
              key={`${group.id}/${child.id}`}
              onClick={onClose}
            >
              <span className="flex flex-wrap items-center gap-3">
                {child.name}
                {badges[child.id] ? <span className="offer-badge">{badges[child.id]}</span> : null}
              </span>
              <span className="text-brand-muted">{child.count}</span>
            </Link>
          ))
        )}

        {!groups && (
          <p className="border-b border-brand-border py-4 text-xs text-brand-muted" role="status">
            {failed ? "Categories could not be loaded." : "Loading categories…"}
          </p>
        )}

        <Link className={rowClass} href="/products?collection=sets" onClick={onClose}>
          Combo Sets
        </Link>
        <Link className={rowClass} href="/combos" onClick={onClose}>
          Combo Offers
        </Link>
        <Link className={rowClass} href={isLoggedIn ? "/profile" : "/login"} onClick={onClose}>
          {isLoggedIn ? "My Account" : "Log in"}
        </Link>
        {isAdmin && (
          <a className={rowClass} href="https://al-kaiff-admin.pages.dev">
            Admin
          </a>
        )}

        <Link
          className="flex items-center gap-2 pt-6 text-xs text-brand-muted hover:text-brand-gold"
          href="/query"
          onClick={onClose}
        >
          <MapPin className="h-4 w-4" /> Vapi Atelier Hub
        </Link>
      </div>
    </nav>,
    document.body
  );
}
