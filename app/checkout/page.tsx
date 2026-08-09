"use client";

import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Banknote, Clock3, Info, QrCode } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";
import { PaymentMethod, CartItem } from "@/lib/types";
import { calculateCouponDiscount } from "@/lib/coupons";

export default function CheckoutPage() {
  const { cart, ready, clearCart, placeOrder, customer, isCafeOnline, getCartIssues, cafeProfile, appliedCoupon, coupons } = useStore();
  const [payment, setPayment] = useState<PaymentMethod>("upi");
  const [qr, setQr] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const router = useRouter();

  const getItemPrice = (item: CartItem) => {
    const addonsTotal = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
    return item.price + addonsTotal;
  };

  const subtotal = cart.reduce((sum, item) => sum + getItemPrice(item) * item.quantity, 0);

  const activeCouponObj = appliedCoupon
    ? coupons.find(c => c.code.trim().toUpperCase() === appliedCoupon.code.trim().toUpperCase())
    : null;

  const discountAmount = activeCouponObj
    ? calculateCouponDiscount(activeCouponObj, subtotal)
    : appliedCoupon
    ? Math.min(appliedCoupon.discountAmount, subtotal)
    : 0;

  const total = Math.max(0, subtotal - discountAmount);

  useEffect(() => {
    if (ready && !submitting) {
      if (!customer) {
        router.replace("/login?redirect=/checkout");
      } else if (!isCafeOnline || !cart.length) {
        router.replace("/cart");
      } else {
        const issues = getCartIssues(cart);
        if (issues.length > 0) {
          router.replace("/cart");
        }
      }
    }
  }, [ready, customer, isCafeOnline, cart, router, getCartIssues, submitting]);

  useEffect(() => {
    const upiId = process.env.NEXT_PUBLIC_UPI_ID || "elevenbites@upi";
    const name = cafeProfile?.name || "Eleven Bites";
    QRCode.toDataURL(`upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(name)}&am=${total}&cu=INR`, { width: 380, margin: 1, color: { dark: "#17332b", light: "#ffffff" } }).then(setQr);
  }, [total, cafeProfile]);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!isCafeOnline) return;
    if (!cart.length) {
      alert("Your cart is empty.");
      router.push("/cart");
      return;
    }
    const issues = getCartIssues(cart);
    if (issues.length > 0) {
      alert("Some items in your cart are no longer available. Redirecting to cart.");
      router.push("/cart");
      return;
    }
    setSubmitting(true);
    const data = new FormData(event.currentTarget);
    const order = placeOrder({
      customerName: String(data.get("name")),
      phone: String(data.get("phone")),
      note: String(data.get("note") || ""),
      items: cart,
      subtotal,
      discountTotal: discountAmount,
      total,
      paymentMethod: payment,
      paymentStatus: payment === "cash" ? "cash_pending" : "online_paid",
      source: "online"
    });
    clearCart();
    router.push(`/order/${order.id}`);
  }

  if (!ready || !customer) return <main className="page-shell"><div className="empty"><Clock3 size={42} style={{ margin: "0 auto 20px", display: "block" }} /><h2>Loading checkout…</h2></div></main>;
  if (!cart.length) return <main className="page-shell"><div className="empty"><h2>No items to checkout</h2><p>Your cart is currently empty.</p></div></main>;

  return <main className="page-shell"><div className="page-title"><span className="kicker">ALMOST THERE</span><h1>Checkout</h1><p>Tell us who the order is for and how you’d like to pay.</p></div><form className="two-column" onSubmit={submit}>
    <section className="panel form-section"><h2>Your details</h2><div className="field-grid"><label className="field">Name<input name="name" required placeholder="Your name" defaultValue={customer.name} readOnly /></label><label className="field">Phone number<input name="phone" required inputMode="tel" defaultValue={customer.phone} readOnly /></label></div><label className="field">Order note <span className="optional">Optional</span><textarea name="note" rows={3} placeholder="Less spicy, no onions…" /></label><h2 className="payment-title">Payment</h2><div className="payment-options"><button type="button" className={`payment-option ${payment === "upi" ? "active":""}`} onClick={() => setPayment("upi")}><QrCode/><span><b>Pay by UPI</b><small>Scan the café QR</small></span></button><button type="button" className={`payment-option ${payment === "cash" ? "active":""}`} onClick={() => setPayment("cash")}><Banknote/><span><b>Pay at counter</b><small>Cash when collecting</small></span></button></div>{payment === "upi" && <div className="qr-box">{qr && <img src={qr} alt="UPI payment QR code" />}<h3>Scan to pay {money(total)}</h3><p>Use any UPI app. Then place your order below.</p><div className="notice"><Info size={18}/><span>This prototype records payment when you confirm below. Café staff should manually verify the payment in their UPI app.</span></div></div>}</section>
    <aside className="panel order-summary">
      <h2>Order summary</h2>
      {cart.map(item => (
        <div className="summary-line" key={item.cartItemId} style={{ flexDirection: "column", alignItems: "flex-start", gap: "2px" }}>
          <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
            <span>{item.quantity} × {item.name}</span>
            <b>{money(getItemPrice(item) * item.quantity)}</b>
          </div>
          {item.selectedAddons && item.selectedAddons.length > 0 && (
            <div style={{ fontSize: "11px", color: "var(--muted)", paddingLeft: "16px" }}>
              {item.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
            </div>
          )}
        </div>
      ))}

      <div className="summary-line" style={{ marginTop: "12px", paddingTop: "12px", borderTop: "1px solid var(--line)" }}>
        <span>Item Total</span>
        <b>{money(subtotal)}</b>
      </div>

      {appliedCoupon && discountAmount > 0 && (
        <div className="summary-line" style={{ color: "#166534" }}>
          <span>Coupon ({appliedCoupon.code})</span>
          <b>-{money(discountAmount)}</b>
        </div>
      )}

      <div className="summary-line total"><span>Total</span><span>{money(total)}</span></div>
      <button className="primary-button full-button" disabled={submitting}>{submitting ? "Placing order…" : payment === "upi" ? "I’ve paid · Place order" : "Place cash order"}</button>
    </aside>
  </form></main>;
}
