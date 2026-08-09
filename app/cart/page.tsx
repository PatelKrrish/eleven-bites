"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowLeft, Clock3, Minus, Plus, ShoppingBag, Tag, CheckCircle, X, Sparkles } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";
import { CartItem } from "@/lib/types";
import { calculateCouponDiscount, validateCoupon } from "@/lib/coupons";

export default function CartPage() {
  const {
    cart,
    ready,
    changeQuantity,
    isCafeOnline,
    getCartIssues,
    coupons,
    couponRedemptions,
    appliedCoupon,
    applyCoupon,
    removeCoupon,
    customer
  } = useStore();

  const [couponCodeInput, setCouponCodeInput] = useState("");
  const [couponFeedback, setCouponFeedback] = useState<{ type: "success" | "error"; message: string } | null>(null);
  const [isOffersModalOpen, setIsOffersModalOpen] = useState(false);

  const getItemPrice = (item: CartItem) => {
    const addonsTotal = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
    return item.price + addonsTotal;
  };

  const subtotal = cart.reduce((sum, item) => sum + getItemPrice(item) * item.quantity, 0);
  const cartIssues = getCartIssues(cart);
  const hasStockIssues = cartIssues.length > 0;

  // Calculate current effective discount
  const activeCouponObj = appliedCoupon
    ? coupons.find(c => c.code.trim().toUpperCase() === appliedCoupon.code.trim().toUpperCase())
    : null;

  const currentDiscountAmount = activeCouponObj
    ? calculateCouponDiscount(activeCouponObj, subtotal)
    : appliedCoupon
    ? Math.min(appliedCoupon.discountAmount, subtotal)
    : 0;

  const totalPayable = Math.max(0, subtotal - currentDiscountAmount);

  const handleApplyCoupon = (codeToApply?: string) => {
    const code = codeToApply || couponCodeInput;
    setCouponFeedback(null);
    const result = applyCoupon(code);
    if (result.success) {
      setCouponFeedback({ type: "success", message: result.message });
      setCouponCodeInput("");
      setIsOffersModalOpen(false);
    } else {
      setCouponFeedback({ type: "error", message: result.message });
    }
  };

  const handleRemoveCoupon = () => {
    removeCoupon();
    setCouponFeedback(null);
    setCouponCodeInput("");
  };

  if (!ready) return <main className="page-shell"><div className="empty"><Clock3 size={42} style={{ margin: "0 auto 20px", display: "block" }} /><h2>Loading your cart…</h2></div></main>;
  if (!cart.length) return <main className="page-shell"><div className="empty"><span><ShoppingBag size={32} /></span><h2>Your cart is waiting</h2><p>Add something delicious from the menu.</p><Link href="/#menu" className="primary-button">Browse menu</Link></div></main>;

  return (
    <main className="page-shell">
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

          {/* Coupon Section on Cart Page */}
          <div style={{
            marginTop: "24px",
            paddingTop: "20px",
            borderTop: "1px solid var(--line)",
          }}>
            <h3 style={{ fontSize: "15px", fontWeight: "700", display: "flex", alignItems: "center", gap: "8px", margin: "0 0 12px 0" }}>
              <Tag size={18} style={{ color: "var(--orange)" }} /> Apply Coupon
            </h3>

            {appliedCoupon ? (
              <div style={{
                background: "#f0fdf4",
                border: "1px solid #bbf7d0",
                borderRadius: "8px",
                padding: "14px 16px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "12px"
              }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    <CheckCircle size={16} style={{ color: "#16a34a" }} />
                    <span style={{ fontSize: "11px", fontWeight: "700", letterSpacing: "0.05em", color: "#15803d", textTransform: "uppercase" }}>Coupon Applied</span>
                  </div>
                  <div style={{ fontSize: "16px", fontWeight: "800", color: "#166534", marginTop: "2px" }}>
                    {appliedCoupon.code}
                  </div>
                  <div style={{ fontSize: "13px", color: "#15803d" }}>
                    {appliedCoupon.name || (appliedCoupon.discountType === "percentage" ? `${appliedCoupon.discountValue}% OFF` : `₹${appliedCoupon.discountValue} OFF`)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  style={{
                    background: "transparent",
                    border: "1px solid #fca5a5",
                    color: "#dc2626",
                    padding: "6px 12px",
                    borderRadius: "6px",
                    fontSize: "12px",
                    fontWeight: "600",
                    cursor: "pointer"
                  }}
                >
                  Remove
                </button>
              </div>
            ) : (
              <div>
                <form
                  onSubmit={(e) => { e.preventDefault(); handleApplyCoupon(); }}
                  style={{ display: "flex", gap: "8px", marginBottom: "10px" }}
                >
                  <input
                    type="text"
                    placeholder="Enter coupon code"
                    value={couponCodeInput}
                    onChange={(e) => setCouponCodeInput(e.target.value.toUpperCase())}
                    style={{
                      flex: 1,
                      padding: "10px 14px",
                      borderRadius: "6px",
                      border: "1px solid var(--line)",
                      fontSize: "14px",
                      textTransform: "uppercase",
                      fontWeight: "600"
                    }}
                  />
                  <button
                    type="submit"
                    className="primary-button"
                    style={{ padding: "10px 18px", fontSize: "14px" }}
                  >
                    Apply
                  </button>
                </form>

                <button
                  type="button"
                  onClick={() => setIsOffersModalOpen(true)}
                  style={{
                    background: "transparent",
                    border: "none",
                    color: "var(--orange)",
                    fontSize: "13px",
                    fontWeight: "600",
                    cursor: "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "4px 0"
                  }}
                >
                  <Sparkles size={14} /> View available coupons
                </button>
              </div>
            )}

            {couponFeedback && (
              <div style={{
                marginTop: "10px",
                fontSize: "13px",
                fontWeight: "600",
                color: couponFeedback.type === "success" ? "#166534" : "#c0392b"
              }}>
                {couponFeedback.message}
              </div>
            )}
          </div>

          <Link href="/#menu" className="text-button back-link" style={{ marginTop: "24px" }}><ArrowLeft size={15}/> Add more items</Link>
        </section>

        <aside className="panel order-summary">
          <h2>Order summary</h2>
          <div className="summary-line"><span>Subtotal</span><b>{money(subtotal)}</b></div>

          {appliedCoupon && currentDiscountAmount > 0 && (
            <div className="summary-line" style={{ color: "#166534" }}>
              <span>
                {appliedCoupon.code} — {money(currentDiscountAmount)} OFF
              </span>
              <b>-{money(currentDiscountAmount)}</b>
            </div>
          )}

          <div className="summary-line"><span>Taxes</span><b>Included</b></div>
          <div className="summary-line total"><span>Total</span><span>{money(totalPayable)}</span></div>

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

      {/* Available Coupons Modal */}
      {isOffersModalOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1000 }} onClick={() => setIsOffersModalOpen(false)}>
          <div className="panel" style={{ maxWidth: "480px", width: "90%", maxHeight: "80vh", overflowY: "auto", margin: "auto" }} onClick={e => e.stopPropagation()}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px", paddingBottom: "12px", borderBottom: "1px solid var(--line)" }}>
              <h3 style={{ margin: 0, fontSize: "18px", display: "flex", alignItems: "center", gap: "8px" }}>
                <Tag size={18} style={{ color: "var(--orange)" }} /> Available Offers
              </h3>
              <button
                type="button"
                onClick={() => setIsOffersModalOpen(false)}
                style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--muted)" }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ display: "grid", gap: "12px" }}>
              {coupons.filter(c => c.active).length === 0 ? (
                <p style={{ color: "var(--muted)", textAlign: "center", padding: "20px 0" }}>No coupons currently available.</p>
              ) : (
                coupons
                  .filter(c => c.active)
                  .map(coupon => {
                    const validation = validateCoupon(coupon, subtotal, customer?.phone, couponRedemptions);
                    const isEligible = validation.valid;
                    const potentialDiscount = isEligible ? validation.discountAmount : 0;

                    return (
                      <div
                        key={coupon.id}
                        style={{
                          border: appliedCoupon?.code === coupon.code ? "2px solid #16a34a" : "1px solid var(--line)",
                          borderRadius: "8px",
                          padding: "14px 16px",
                          background: appliedCoupon?.code === coupon.code ? "#f0fdf4" : "#fafafa",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          gap: "12px"
                        }}
                      >
                        <div>
                          <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                            <span style={{
                              fontWeight: "800",
                              fontSize: "14px",
                              letterSpacing: "0.05em",
                              color: "var(--ink)",
                              background: "#fff",
                              padding: "2px 8px",
                              borderRadius: "4px",
                              border: "1px dashed var(--line)"
                            }}>
                              {coupon.code}
                            </span>
                            {isEligible && (
                              <span style={{ fontSize: "11px", fontWeight: "700", color: "#166534", background: "#dcfce7", padding: "2px 6px", borderRadius: "4px" }}>
                                Save {money(potentialDiscount)}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", marginTop: "6px" }}>
                            {coupon.name}
                          </div>
                          {coupon.minOrderValue && coupon.minOrderValue > 0 ? (
                            <div style={{ fontSize: "12px", color: "var(--muted)", marginTop: "2px" }}>
                              Minimum order {money(coupon.minOrderValue)}
                            </div>
                          ) : null}
                          {!isEligible && (
                            <div style={{ fontSize: "11px", color: "#c0392b", marginTop: "4px", fontWeight: "500" }}>
                              {validation.message}
                            </div>
                          )}
                        </div>

                        <div>
                          {appliedCoupon?.code === coupon.code ? (
                            <button
                              type="button"
                              onClick={handleRemoveCoupon}
                              style={{
                                background: "transparent",
                                border: "1px solid #fca5a5",
                                color: "#dc2626",
                                padding: "6px 12px",
                                borderRadius: "6px",
                                fontSize: "12px",
                                fontWeight: "600",
                                cursor: "pointer"
                              }}
                            >
                              Applied
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => handleApplyCoupon(coupon.code)}
                              disabled={!isEligible}
                              style={{
                                background: isEligible ? "var(--orange)" : "#e5e7eb",
                                color: isEligible ? "#fff" : "#9ca3af",
                                border: 0,
                                padding: "6px 14px",
                                borderRadius: "6px",
                                fontSize: "12px",
                                fontWeight: "700",
                                cursor: isEligible ? "pointer" : "not-allowed"
                              }}
                            >
                              Apply
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
              )}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
