"use client";

import Link from "next/link";
import { useState } from "react";
import { useCart } from "@/features/cart/cart-context";

export function StoreHeader() {
  const { itemCount } = useCart();
  const [menuOpen, setMenuOpen] = useState(false);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="store-header">
      <Link className="store-wordmark" href="/" aria-label="Beautify by Mansi home" onClick={closeMenu}>
        BEAUTIFY <span>by Mansi</span>
      </Link>
      <button
        className="store-menu-toggle"
        type="button"
        aria-controls="store-navigation"
        aria-expanded={menuOpen}
        aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden="true">{menuOpen ? "×" : "☰"}</span>
        <span className="store-menu-label">{menuOpen ? "Close" : "Menu"}</span>
      </button>
      <nav
        id="store-navigation"
        className={menuOpen ? "store-navigation is-open" : "store-navigation"}
        aria-label="Main navigation"
      >
        <Link href="/services" onClick={closeMenu}>Services</Link>
        <Link href="/academy" onClick={closeMenu}>Academy</Link>
        <Link href="/book" onClick={closeMenu}>Appointments</Link>
        <Link href="/shop" onClick={closeMenu}>Shop nails</Link>
        <Link href="/virtual-store" onClick={closeMenu}>Virtual store</Link>
        <Link href="/account" onClick={closeMenu}>My account</Link>
        <Link
          className="store-bag"
          href="/cart"
          aria-label={"Shopping bag with " + itemCount + " items"}
          onClick={closeMenu}
        >
          Bag <span>{itemCount}</span>
        </Link>
      </nav>
    </header>
  );
}
