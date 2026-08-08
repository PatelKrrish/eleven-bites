"use client";

import Link from "next/link";
import { ArrowLeft, Clock3, Minus, Plus, ShoppingBag } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";
import { CartItem } from "@/lib/types";

export default function CartPage() {
  const { cart, ready, changeQuantity, isCafeOnline, getCartIssues } = useStore();

  const getItemPrice = (item: CartItem) => {
    const addonsTotal = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
    return item.price + addonsTotal;
  };

  const subtotal = cart.reduce((sum, item) => sum + getItemPrice(item) * item.quantity, 0);
  const cartIssues = getCartIssues(cart);
  const hasStockIssues = cartIssues.length > 0;
  
  if (!ready) return <main className="page-shell"><div className="empty"><Clock3 size={42} style={{ margin: "0 auto 20px", display: "block" }} /><h2>Loading your cart…</h2></div></main>;
  if (!cart.length) return <main className="page-shell"><div className="empty"><span><ShoppingBag size={32} /></span><h2>Your cart is waiting</h2><p>Add something delicious from the menu.</p><Link href="/#menu" className="primary-button">Browse menu</Link></div></main>;
  
  return <main className="page-shell">
    {!isCafeOnline && (
      <div style={{
        background: "#fdf2f2",
        border: "1px solid #f8b4b4",
        color: "#9b1c1c",
        padding: "12px 24px",
        borderRadius: "8px",
        textAlign: "center",
        fontWeight: 600,
        fontSize: "14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        marginBottom: "24px"
      }}>
        <Clock3 size={16} />
        <span>Cafe is currently offline. Ordering is temporarily unavailable.</span>
      </div>
    )}
    {hasStockIssues && (
      <div style={{
        background: "#fff9e6",
        border: "1px solid #ffe28c",
        color: "#856404",
        padding: "12px 24px",
        borderRadius: "8px",
        textAlign: "center",
        fontWeight: 600,
        fontSize: "14px",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        gap: "8px",
        marginBottom: "24px"
      }}>
        <Clock3 size={16} />
        <span>Some items in your cart are no longer available due to stock changes. Please adjust quantities.</span>
      </div>
    )}
    <div className="page-title"><span className="kicker">YOUR ORDER</span><h1>Cart</h1><p>Review your picks before checking out.</p></div>
    <div className="two-column">
      <section className="panel">
        {cart.map(item => {
          const issue = cartIssues.find(iss => iss.itemId === item.cartItemId);
          return (
            <div className="cart-row" key={item.cartItemId}>
              <img src={item.image} alt="" />
              <div>
                <h3>{item.name}</h3>
                {issue && (
                  <div style={{ color: "#c0392b", fontSize: "12px", fontWeight: "bold", margin: "4px 0" }}>
                    ⚠️ {issue.error}
                  </div>
                )}
                {item.selectedAddons && item.selectedAddons.length > 0 && (
                  <div style={{ fontSize: "12px", color: "var(--muted)", margin: "4px 0" }}>
                    {item.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
                  </div>
                )}
                <p>{money(getItemPrice(item))} each</p>
                <div className="quantity">
                  <button onClick={() => changeQuantity(item.cartItemId, -1)} disabled={!isCafeOnline} style={{ opacity: !isCafeOnline ? 0.5 : 1 }}><Minus size={14}/></button>
                  <b>{item.quantity}</b>
                  <button onClick={() => changeQuantity(item.cartItemId, 1)} disabled={!isCafeOnline || (issue && issue.error.includes("Insufficient"))} style={{ opacity: (!isCafeOnline || (issue && issue.error.includes("Insufficient"))) ? 0.5 : 1 }}><Plus size={14}/></button>
                </div>
              </div>
              <strong style={issue ? { color: "#c0392b" } : {}}>{money(getItemPrice(item) * item.quantity)}</strong>
            </div>
          );
        })}
        <Link href="/#menu" className="text-button back-link"><ArrowLeft size={15}/> Add more items</Link>
      </section>
      <aside className="panel order-summary">
        <h2>Order summary</h2>
        <div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div>
        <div className="summary-line"><span>Taxes</span><b>Included</b></div>
        <div className="summary-line total"><span>Total</span><span>{money(subtotal)}</span></div>
        {!isCafeOnline ? (
          <div style={{ marginTop: "16px" }}>
            <button className="primary-button full-button" disabled style={{ opacity: 0.5, cursor: "not-allowed" }}>
              Cafe closed
            </button>
          </div>
        ) : hasStockIssues ? (
          <div style={{ marginTop: "16px" }}>
            <button className="primary-button full-button" disabled style={{ opacity: 0.5, cursor: "not-allowed", backgroundColor: "#cccccc", border: "1px solid #bbbbbb", color: "#666666" }}>
              Resolve cart conflicts
            </button>
          </div>
        ) : (
          <Link href="/checkout" className="primary-button full-button">Continue to checkout</Link>
        )}
      </aside>
    </div>
  </main>;
}
