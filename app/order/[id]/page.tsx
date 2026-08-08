"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { AlertCircle, Check, ChefHat, CircleCheck, Clock3, PackageCheck, XCircle } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";
import { OrderStatus } from "@/lib/types";

const CANCEL_WINDOW = 10; // seconds

const steps: { id: OrderStatus; label: string; icon: typeof Check }[] = [
  { id: "new", label: "Order placed", icon: CircleCheck },
  { id: "confirmed", label: "Confirmed", icon: Check },
  { id: "preparing", label: "Preparing", icon: ChefHat },
  { id: "ready", label: "Ready to collect", icon: PackageCheck },
];

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { orders, ready, cancelOrderByCustomer, cafeProfile } = useStore();
  const [now, setNow] = useState(() => Date.now());

  // Tick every second to update countdown — stops automatically once window passes
  useEffect(() => {
    const order = orders.find(o => o.id === id);
    if (!order) return;
    const elapsed = (Date.now() - new Date(order.createdAt).getTime()) / 1000;
    if (elapsed >= CANCEL_WINDOW) return; // window already expired, no need to tick
    const interval = setInterval(() => {
      const currentElapsed = (Date.now() - new Date(order.createdAt).getTime()) / 1000;
      setNow(Date.now());
      if (currentElapsed >= CANCEL_WINDOW) {
        clearInterval(interval);
      }
    }, 500);
    return () => clearInterval(interval);
  }, [orders, id]);

  if (!ready) return (
    <main className="page-shell">
      <div className="empty">
        <Clock3 size={42} style={{ margin: "0 auto 20px", display: "block" }} />
        <h2>Finding your order…</h2>
      </div>
    </main>
  );

  const order = orders.find(item => item.id === id);

  if (!order) return (
    <main className="page-shell">
      <div className="empty">
        <Clock3 size={42} />
        <h2>Order not found</h2>
        <p>We couldn't find that order. Please check the ID or track using your order number and phone details.</p>
        <Link href="/track" className="primary-button">Track an order</Link>
      </div>
    </main>
  );

  // Cancellation states
  if (order.status === "cancelled") {
    const byCafe = order.cancelledBy === "cafe";
    const cafeName = cafeProfile?.name || "Eleven Bites";
    return (
      <main className="tracking-page">
        <section className="tracking-hero tracking-hero--cancelled">
          <span className="kicker">ORDER {order.orderNumber}</span>
          <h1>Order cancelled</h1>
          <p>{byCafe ? `Your order has been cancelled by ${cafeName}.` : "You cancelled this order."}</p>
          <div className="eta" style={{ marginTop: 28 }}>
            <XCircle />
            <span>
              <small>STATUS</small>
              <b>{byCafe ? `Cancelled by ${cafeName}` : "Cancelled by Customer"}</b>
            </span>
          </div>
        </section>
        <section className="tracking-content">
          <aside className="panel order-receipt" style={{ gridColumn: "1 / -1", maxWidth: 480 }}>
            {cafeProfile && (
              <div style={{ textAlign: "center", marginBottom: "20px", borderBottom: "1px dashed var(--line)", paddingBottom: "15px" }}>
                {cafeProfile.logo ? (
                  <img 
                    src={cafeProfile.logo} 
                    alt={cafeProfile.name} 
                    style={{ height: "50px", width: "auto", objectFit: "contain", marginBottom: "8px", marginLeft: "auto", marginRight: "auto", display: "block" }} 
                  />
                ) : null}
                <h3 style={{ margin: "0 0 4px 0", fontFamily: "Playfair Display", fontSize: "22px" }}>{cafeProfile.name}</h3>
                <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>{cafeProfile.address}</p>
                <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>Phone: {cafeProfile.phone}</p>
                {cafeProfile.gst ? (
                  <p style={{ margin: "2px 0", fontSize: "11px", color: "var(--muted)", letterSpacing: "0.05em" }}>GSTIN: {cafeProfile.gst}</p>
                ) : null}
              </div>
            )}
            <h2>Order details</h2>
            <p className="receipt-name">For <b>{order.customerName}</b></p>
            {order.items.map(item => {
              const addonsPrice = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
              const itemTotal = (item.price + addonsPrice) * item.quantity;
              return (
                <div className="summary-line" key={item.cartItemId || item.id} style={{ flexDirection: "column", alignItems: "flex-start", gap: "2px" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                    <span>{item.quantity} × {item.name}</span>
                    <b>{money(itemTotal)}</b>
                  </div>
                  {item.selectedAddons && item.selectedAddons.length > 0 && (
                    <div style={{ fontSize: "11px", color: "var(--muted)", paddingLeft: "16px" }}>
                      {item.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
                    </div>
                  )}
                </div>
              );
            })}
            <div className="summary-line total"><span>Total</span><span>{money(order.total)}</span></div>
            <div className="receipt-meta"><span>Payment</span><b>{order.paymentMethod === "upi" ? "UPI · marked paid" : "Cash at counter"}</b></div>
            {cafeProfile?.footer ? (
              <div style={{ textAlign: "center", marginTop: "24px", paddingTop: "15px", borderTop: "1px dashed var(--line)", fontSize: "12px", color: "var(--muted)", fontStyle: "italic", whiteSpace: "pre-line" }}>
                {cafeProfile.footer}
              </div>
            ) : null}
            <Link href="/" className="primary-button full-button" style={{ marginTop: 24, display: "inline-flex" }}>Back to menu</Link>
          </aside>
        </section>
      </main>
    );
  }

  // 10-second cancellation window (computed from createdAt, not mount time)
  const elapsedMs = now - new Date(order.createdAt).getTime();
  const elapsedSec = elapsedMs / 1000;
  const windowOpen = order.status !== "completed" && elapsedSec < CANCEL_WINDOW;
  const countdown = windowOpen ? Math.ceil(CANCEL_WINDOW - elapsedSec) : 0;

  const current = order.status === "completed" ? 4 : steps.findIndex(step => step.id === order.status);

  return (
    <main className="tracking-page">
      {/* Cancellation banner — shown only within the 10-second window */}
      {windowOpen && (
        <div className="cancel-banner">
          <div className="cancel-banner__content">
            <AlertCircle size={20} />
            <span>
              <b>Order placed!</b> Changed your mind? You have{" "}
              <span className="cancel-countdown">{countdown}s</span> to cancel.
            </span>
          </div>
          <button
            className="cancel-banner__btn"
            onClick={() => cancelOrderByCustomer(order.id)}
          >
            <XCircle size={16} /> Cancel Order
          </button>
        </div>
      )}

      <section className="tracking-hero">
        <span className="kicker">ORDER {order.orderNumber}</span>
        <h1>{order.status === "ready" ? "Your order is ready!" : order.status === "completed" ? "Order completed" : "We're on it."}</h1>
        <p>{order.status === "ready" ? "Head to the counter and share your order number." : "We'll update this page as your order moves through the kitchen."}</p>
        <div className="eta">
          <Clock3 />
          <span>
            <small>ESTIMATED TIME</small>
            <b>{order.status === "ready" ? "Ready now" : "15–20 minutes"}</b>
          </span>
        </div>
      </section>

      <section className="tracking-content">
        <div className="status-steps">
          {steps.map((step, index) => {
            const Icon = step.icon;
            return (
              <div key={step.id} className={index <= current ? "done" : ""}>
                <i><Icon size={20} /></i>
                <span>
                  <b>{step.label}</b>
                  <small>{index === current ? "Current status" : index < current ? "Completed" : "Waiting"}</small>
                </span>
              </div>
            );
          })}
        </div>
        <aside className="panel order-receipt">
          {cafeProfile && (
            <div style={{ textAlign: "center", marginBottom: "20px", borderBottom: "1px dashed var(--line)", paddingBottom: "15px" }}>
              {cafeProfile.logo ? (
                <img 
                  src={cafeProfile.logo} 
                  alt={cafeProfile.name} 
                  style={{ height: "50px", width: "auto", objectFit: "contain", marginBottom: "8px", marginLeft: "auto", marginRight: "auto", display: "block" }} 
                />
              ) : null}
              <h3 style={{ margin: "0 0 4px 0", fontFamily: "Playfair Display", fontSize: "22px" }}>{cafeProfile.name}</h3>
              <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>{cafeProfile.address}</p>
              <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>Phone: {cafeProfile.phone}</p>
              {cafeProfile.gst ? (
                <p style={{ margin: "2px 0", fontSize: "11px", color: "var(--muted)", letterSpacing: "0.05em" }}>GSTIN: {cafeProfile.gst}</p>
              ) : null}
            </div>
          )}
          <h2>Order details</h2>
          <p className="receipt-name">For <b>{order.customerName}</b></p>
          {order.items.map(item => {
            const addonsPrice = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
            const itemTotal = (item.price + addonsPrice) * item.quantity;
            return (
              <div className="summary-line" key={item.cartItemId || item.id} style={{ flexDirection: "column", alignItems: "flex-start", gap: "2px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", width: "100%" }}>
                  <span>{item.quantity} × {item.name}</span>
                  <b>{money(itemTotal)}</b>
                </div>
                {item.selectedAddons && item.selectedAddons.length > 0 && (
                  <div style={{ fontSize: "11px", color: "var(--muted)", paddingLeft: "16px" }}>
                    {item.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
                  </div>
                )}
              </div>
            );
          })}
          <div className="summary-line total"><span>Total</span><span>{money(order.total)}</span></div>
          <div className="receipt-meta"><span>Payment</span><b>{order.paymentMethod === "upi" ? "UPI · marked paid" : "Cash at counter"}</b></div>
          {cafeProfile?.footer ? (
            <div style={{ textAlign: "center", marginTop: "24px", paddingTop: "15px", borderTop: "1px dashed var(--line)", fontSize: "12px", color: "var(--muted)", fontStyle: "italic", whiteSpace: "pre-line" }}>
              {cafeProfile.footer}
            </div>
          ) : null}
        </aside>
      </section>
    </main>
  );
}
