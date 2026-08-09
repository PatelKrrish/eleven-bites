"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ArrowRight, Check, Clock3, Leaf, Minus, Plus, Sparkles, X } from "lucide-react";
import { money } from "@/lib/data";
import { useStore } from "@/components/store";
import { MenuItem, SelectedAddon, Addon } from "@/lib/types";

export default function Home() {
  const [category, setCategory] = useState("All");
  const [vegOnly, setVegOnly] = useState(false);
  const { cart, menu, add, changeQuantity, isCafeOnline, addons, inventory, checkItemAvailability, canAddMoreOfItem, getCartIssues, ready, cafeProfile } = useStore();
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(menu.map(item => item.category)));
    return ["All", ...unique];
  }, [menu]);

  const isItemAvailable = (item: MenuItem) => checkItemAvailability(item);

  // Smooth scrolling across the website (on load and on link click)
  useEffect(() => {
    if (window.location.hash) {
      const id = window.location.hash.substring(1);
      const element = document.getElementById(id);
      if (element) {
        setTimeout(() => {
          element.scrollIntoView({ behavior: "smooth" });
        }, 150);
      }
    }

    const handleAnchorClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      const anchor = target.closest("a");
      if (anchor && anchor.hash) {
        const isCurrentPage = anchor.pathname === window.location.pathname || anchor.pathname === "/";
        if (isCurrentPage) {
          const id = anchor.hash.substring(1);
          const element = document.getElementById(id);
          if (element) {
            e.preventDefault();
            element.scrollIntoView({ behavior: "smooth" });
            window.history.pushState(null, "", anchor.hash);
          }
        }
      }
    };

    document.addEventListener("click", handleAnchorClick);
    return () => document.removeEventListener("click", handleAnchorClick);
  }, []);

  // Revalidate cart whenever user returns/loads the home page
  useEffect(() => {
    if (ready && cart.length > 0) {
      const issues = getCartIssues(cart);
      if (issues.length > 0) {
        const storedAlerted = sessionStorage.getItem("cart-stock-alerted");
        if (!storedAlerted) {
          alert("Some items in your cart are no longer available due to stock changes. Please review your cart.");
          sessionStorage.setItem("cart-stock-alerted", "true");
        }
      }
    }
  }, [ready, cart, getCartIssues]);

  const filtered = useMemo(
    () => menu.filter(item =>
      (category === "All" || item.category === category) &&
      (!vegOnly || item.vegetarian === true)
    ),
    [category, vegOnly, menu]
  );

  const quantity = (id: string) => cart.filter(item => item.id === id).reduce((sum, item) => sum + item.quantity, 0);

  return <main>
    {!isCafeOnline && (
      <div style={{
        background: "#fdf2f2",
        borderBottom: "1px solid #f8b4b4",
        color: "#9b1c1c",
        padding: "16px 24px",
        textAlign: "center",
        fontWeight: 600,
        fontSize: "14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        zIndex: 1000,
        position: "relative"
      }}>
        <Clock3 size={16} />
        <span>Cafe is currently offline. Ordering is temporarily unavailable.</span>
      </div>
    )}
    <section className="hero">
      <div className="hero-copy">
        <div className="eyebrow"><Sparkles size={14} /> YOUR NEIGHBOURHOOD CAFÉ</div>
        <h1>Good coffee.<br /><em>Better company.</em></h1>
        <p>Thoughtfully brewed coffee and honest food, made fresh every day. Order ahead and we'll have it waiting.</p>
        <div className="hero-actions"><a href="#menu" className="primary-button">Explore the menu <ArrowRight size={18} /></a><Link href="/track" className="text-button">Track an order</Link></div>
        <div className="hero-meta"><span><Clock3 size={17} /> Open today · 8 AM–10 PM</span><span><Check size={17} /> Ready in 15–20 min</span></div>
      </div>
      <div className="hero-image"><div className="hero-sticker">BREWED<br />WITH CARE</div><div className="rating-card"><b>4.9</b><span>★★★★★</span><small>from 320+ regulars</small></div></div>
    </section>

    <section className="menu-section" id="menu">
      <div className="section-heading"><div><span className="kicker">OUR MENU</span><h2>A little something<br />for every mood.</h2></div><p>Fresh ingredients, familiar flavours and coffee made exactly how you like it.</p></div>
      <div className="menu-toolbar">
        <div className="category-tabs">
          {categories.map(item => (
            <button key={item} onClick={() => setCategory(item)} className={category === item ? "active" : ""}>
              {item}
            </button>
          ))}
        </div>
        <button
          className={`veg-toggle${vegOnly ? " veg-toggle--on" : ""}`}
          onClick={() => setVegOnly(v => !v)}
          aria-pressed={vegOnly}
        >
          <Leaf size={14} />
          Veg Only
        </button>
      </div>
      {filtered.length === 0 ? (
        <div className="empty-menu">
          <h3>No items found</h3>
          <p>We couldn't find any vegetarian options in this category.</p>
        </div>
      ) : (
        <div className="menu-grid" key={`${category}-${vegOnly}`}>
          {filtered.map((item, index) => {
            const qty = quantity(item.id);
            const isVeg = item.vegetarian === true;
            return <article 
              className="menu-card" 
              key={item.id}
              style={{ animationDelay: `${index * 40}ms` }}
            >
              <div className="menu-photo" style={{ backgroundImage: `url(${item.image})` }}>
                <span className="category-badge">{item.category}</span>
                <span 
                  className={`food-marker ${isVeg ? "food-marker--veg" : "food-marker--nonveg"}`} 
                  title={isVeg ? "Vegetarian" : "Non-vegetarian"} 
                />
              </div>
              <div className="menu-card-body">
                <div>
                  <h3>{item.name}</h3>
                  <p>{item.description}</p>
                </div>
                <div className="item-bottom">
                  <strong>{money(item.price)}</strong>
                  {!isCafeOnline ? (
                    <button 
                      className="add-button" 
                      disabled 
                      style={{ opacity: 0.5, cursor: "not-allowed" }}
                    >
                      Cafe closed
                    </button>
                  ) : !isItemAvailable(item) ? (
                    <button 
                      className="add-button" 
                      disabled 
                      style={{ opacity: 0.6, cursor: "not-allowed", backgroundColor: "#f1deda", color: "#c0392b", borderColor: "#f8b4b4" }}
                    >
                      Out of Stock
                    </button>
                  ) : item.addons && item.addons.length > 0 ? (
                    <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                      {qty > 0 && (
                        <span style={{ fontSize: "13px", fontWeight: 600, color: "var(--orange)", background: "var(--cream)", padding: "4px 8px", borderRadius: "4px", border: "1px solid var(--line)" }}>
                          {qty} added
                        </span>
                      )}
                      <button className="add-button" onClick={() => setCustomizingItem(item)}>Add <Plus size={16} /></button>
                    </div>
                  ) : qty ? (
                    <div className="quantity">
                      <button onClick={() => changeQuantity(item.id, -1)}><Minus size={15} /></button>
                      <b>{qty}</b>
                      <button onClick={() => {
                        if (canAddMoreOfItem(item, 1)) {
                          add(item);
                        } else {
                          alert(`Cannot add more of ${item.name} due to insufficient stock.`);
                        }
                      }}><Plus size={15} /></button>
                    </div>
                  ) : (
                    <button className="add-button" onClick={() => {
                      if (canAddMoreOfItem(item, 1)) {
                        add(item);
                      } else {
                        alert(`Cannot add ${item.name} to cart. Insufficient stock.`);
                      }
                    }}>Add <Plus size={16} /></button>
                  )}
                </div>
              </div>
            </article>;
          })}
        </div>
      )}
    </section>

    <section className="promise">
      <span className="kicker">THE {(cafeProfile?.name || "Eleven Bites").toUpperCase()} PROMISE</span>
      <h2>Simple food. Serious coffee.<br /><em>No shortcuts.</em></h2>
      <div>
        <p><b>01</b><strong>Fresh, always</strong><span>Made to order with ingredients we're proud of.</span></p>
        <p><b>02</b><strong>Care in every cup</strong><span>Beans selected and brewed by people who care.</span></p>
        <p><b>03</b><strong>Your time matters</strong><span>Order ahead and skip the wait at the counter.</span></p>
      </div>
    </section>
    <footer>
      <div className="brand light">
        {cafeProfile?.logo ? (
          <img 
            src={cafeProfile.logo} 
            alt={cafeProfile.name} 
            style={{ height: "39px", width: "39px", borderRadius: "50%", objectFit: "cover" }} 
          />
        ) : (
          <span className="brand-mark">
            <span>
              {cafeProfile?.name 
                ? cafeProfile.name.split(" ").map(w => w[0]).join("").slice(0, 2).toUpperCase() 
                : "EB"}
            </span>
          </span>
        )}
        <span>{cafeProfile?.name.toUpperCase() || "ELEVEN BITES"}<small>CAFÉ & KITCHEN</small></span>
      </div>
      <p>Good things happen over coffee.</p>
      <small>© 2026 {cafeProfile?.name || "Eleven Bites"}</small>
    </footer>
    {customizingItem && (
      <CustomizeModal
        item={customizingItem}
        close={() => setCustomizingItem(null)}
        onAdd={(selected) => add(customizingItem, selected)}
        addonsList={addons}
      />
    )}
  </main>;
}

function CustomizeModal({
  item,
  close,
  onAdd,
  addonsList,
}: {
  item: MenuItem;
  close: () => void;
  onAdd: (selected: SelectedAddon[]) => void;
  addonsList: Addon[];
}) {
  const configuredAddons = useMemo(() => {
    return (item.addons || []).map(config => {
      const addon = addonsList.find(a => a.id === config.addonId);
      return addon ? { ...addon, maxQuantity: config.maxQuantity } : null;
    }).filter(Boolean) as (Addon & { maxQuantity: number })[];
  }, [item.addons, addonsList]);

  const [selections, setSelections] = useState<Record<string, number>>({});

  const handleQtyChange = (addonId: string, delta: number, max: number) => {
    setSelections(current => {
      const currentVal = current[addonId] || 0;
      const nextVal = currentVal + delta;
      if (nextVal < 0 || nextVal > max) return current;
      return { ...current, [addonId]: nextVal };
    });
  };

  const currentTotal = useMemo(() => {
    const addonsTotal = configuredAddons.reduce((sum, addon) => {
      const qty = selections[addon.id] || 0;
      return sum + addon.price * qty;
    }, 0);
    return item.price + addonsTotal;
  }, [selections, configuredAddons, item.price]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const selected: SelectedAddon[] = configuredAddons
      .map(addon => ({
        addonId: addon.id,
        name: addon.name,
        price: addon.price,
        quantity: selections[addon.id] || 0,
      }))
      .filter(sa => sa.quantity > 0);
    onAdd(selected);
    close();
  };

  return (
    <div className="modal-backdrop">
      <form className="counter-modal customize-modal-form" onSubmit={handleSubmit}>
        <header className="modal-header">
          <div>
            <span className="kicker">CUSTOMIZE</span>
            <h2>{item.name}</h2>
          </div>
          <button type="button" className="modal-close-btn" onClick={close} aria-label="Close modal">
            <X size={18} />
          </button>
        </header>

        <div className="modal-product-info">
          <img src={item.image} alt={item.name} className="modal-product-img" />
          <div className="modal-product-details">
            <p>{item.description}</p>
            <span className="modal-base-price">
              Base: <strong>{money(item.price)}</strong>
            </span>
          </div>
        </div>

        <div className="modal-addons-section">
          <h3 className="modal-addons-heading">AVAILABLE ADD-ONS</h3>
          <div className="modal-addons-list">
            {configuredAddons.length === 0 ? (
              <span className="modal-no-addons">No add-ons available for this item.</span>
            ) : (
              configuredAddons.map(addon => {
                const qty = selections[addon.id] || 0;
                const isAtMin = qty <= 0;
                const isAtMax = qty >= addon.maxQuantity;
                return (
                  <div key={addon.id} className="modal-addon-row">
                    <div className="modal-addon-info">
                      <span className="modal-addon-name">{addon.name}</span>
                      <small className="modal-addon-meta">
                        + {money(addon.price)} <span className="meta-dot">•</span> Max {addon.maxQuantity}
                      </small>
                    </div>
                    <div className="quantity modal-addon-quantity">
                      <button
                        type="button"
                        disabled={isAtMin}
                        onClick={() => handleQtyChange(addon.id, -1, addon.maxQuantity)}
                        aria-label="Decrease quantity"
                      >
                        <Minus size={14} />
                      </button>
                      <b>{qty}</b>
                      <button
                        type="button"
                        disabled={isAtMax}
                        onClick={() => handleQtyChange(addon.id, 1, addon.maxQuantity)}
                        aria-label="Increase quantity"
                      >
                        <Plus size={14} />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        <div className="modal-footer">
          <div className="modal-footer-info">
            <span className="modal-footer-label">TOTAL PRICE</span>
            <div className="modal-footer-price">{money(currentTotal)}</div>
          </div>
          <button type="submit" className="primary-button modal-submit-btn">
            Add to Cart
          </button>
        </div>
      </form>
    </div>
  );
}
