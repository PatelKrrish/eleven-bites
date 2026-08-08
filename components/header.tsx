"use client";

import { useState } from "react";
import Link from "next/link";
import { Coffee, ShoppingBag, Menu, X } from "lucide-react";
import { useStore } from "./store";

export function Header() {
  const { cart, customer, logoutCustomer, cafeProfile } = useStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const count = cart.reduce((sum, item) => sum + item.quantity, 0);

  const closeMenu = () => setMenuOpen(false);

  return (
    <header className="site-header">
      <Link href="/" className="brand" onClick={closeMenu}>
        {cafeProfile?.logo ? (
          <img 
            src={cafeProfile.logo} 
            alt={cafeProfile.name} 
            style={{ height: "39px", width: "39px", borderRadius: "50%", objectFit: "cover" }} 
          />
        ) : (
          <span className="brand-mark"><Coffee size={20} /></span>
        )}
        <span>{cafeProfile?.name.toUpperCase() || "ELEVEN BITES"}<small>CAFÉ & KITCHEN</small></span>
      </Link>
      
      {/* Desktop Navigation */}
      <nav className="desktop-nav">
        <Link href="/#menu">Menu</Link>
        <Link href="/track">Track order</Link>
        <Link href="/my-orders">My Orders</Link>
        {customer ? (
          <div className="customer-greeting" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
            <span style={{ color: "var(--muted)" }}>Hi, {customer.name}</span>
            <Link href="/profile" style={{ fontWeight: 600 }}>Profile</Link>
            <button 
              onClick={logoutCustomer} 
              style={{ background: "transparent", border: 0, padding: 0, color: "var(--orange)", fontWeight: 600 }}
            >
              Sign out
            </button>
          </div>
        ) : (
          <Link href="/login">Sign in</Link>
        )}
      </nav>

      <div className="header-actions" style={{ display: "flex", alignItems: "center", gap: "12px" }}>
        <Link href="/cart" className="cart-button" onClick={closeMenu}>
          <ShoppingBag size={18} />
          <span>Cart</span>
          {count > 0 && <b>{count}</b>}
        </Link>
        
        {/* Hamburger Menu Toggle Button */}
        <button 
          className="menu-toggle-btn" 
          onClick={() => setMenuOpen(!menuOpen)}
          aria-label={menuOpen ? "Close menu" : "Open menu"}
          aria-expanded={menuOpen}
          style={{ background: "transparent", border: 0, padding: "8px", display: "none", cursor: "pointer", color: "var(--ink)" }}
        >
          {menuOpen ? <X size={24} /> : <Menu size={24} />}
        </button>
      </div>

      {/* Mobile/Tablet Dropdown Navigation */}
      {menuOpen && (
        <div className="mobile-nav-overlay">
          <nav className="mobile-nav">
            <Link href="/#menu" onClick={closeMenu}>Menu</Link>
            <Link href="/track" onClick={closeMenu}>Track order</Link>
            <Link href="/my-orders" onClick={closeMenu}>My Orders</Link>
            {customer ? (
              <>
                <Link href="/profile" onClick={closeMenu}>Profile</Link>
                <div className="mobile-customer-info">
                  <span>Signed in as <b>{customer.name}</b></span>
                  <button 
                    onClick={() => {
                      logoutCustomer();
                      closeMenu();
                    }}
                    className="mobile-signout-btn"
                  >
                    Sign out
                  </button>
                </div>
              </>
            ) : (
              <Link href="/login" className="mobile-signin-btn" onClick={closeMenu}>Sign in</Link>
            )}
          </nav>
        </div>
      )}
    </header>
  );
}

