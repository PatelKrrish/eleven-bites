"use client";

import { useEffect, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Clock3, Download, ReceiptText, ExternalLink } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";

const statusLabels: Record<string, string> = {
  new: "Placed",
  confirmed: "Confirmed",
  preparing: "Preparing",
  ready: "Ready to collect",
  completed: "Completed",
  cancelled: "Cancelled",
};

const paymentStatusLabels: Record<string, string> = {
  cash_pending: "Cash Pending",
  cash_collected: "Cash Collected",
  cash_refunded: "Cash Refunded",
  online_paid: "Online Paid",
  online_refunded: "Online Refunded",
};

export default function MyOrdersPage() {
  const { orders, customer, ready, cafeProfile } = useStore();
  const router = useRouter();

  useEffect(() => {
    if (ready && !customer) {
      router.replace("/login?redirect=/my-orders");
    }
  }, [ready, customer, router]);

  const downloadBill = useCallback(async (order: typeof orders[0]) => {
    const html2pdf = (await import("html2pdf.js")).default;
    const cafeName = cafeProfile?.name || "Eleven Bites";

    // Build a temporary receipt element
    const el = document.createElement("div");
    el.style.cssText = "width:440px;padding:28px;font-family:system-ui,-apple-system,sans-serif;background:white;color:#1a1a1a;font-size:14px;";

    const logoHtml = cafeProfile?.logo
      ? `<img src="${cafeProfile.logo}" style="width:56px;height:56px;border-radius:50%;object-fit:cover;margin:0 auto 8px;display:block;border:2px solid #e0ddd5;" />`
      : "";
    const addressHtml = cafeProfile?.address ? `<p style="margin:2px 0;font-size:12px;color:#888;">${cafeProfile.address}</p>` : "";
    const phoneHtml = cafeProfile?.phone ? `<p style="margin:2px 0;font-size:12px;color:#888;">Phone: ${cafeProfile.phone}</p>` : "";
    const gstHtml = cafeProfile?.gst ? `<p style="margin:2px 0;font-size:11px;color:#888;letter-spacing:0.05em;">GSTIN: ${cafeProfile.gst}</p>` : "";
    const footerHtml = cafeProfile?.footer
      ? `<div style="text-align:center;margin-top:20px;padding-top:14px;border-top:1px dashed #e0ddd5;font-size:12px;color:#888;font-style:italic;white-space:pre-line;">${cafeProfile.footer}</div>`
      : "";

    const itemsHtml = order.items.map(item => {
      const addonsPrice = (item.selectedAddons || []).reduce((sum: number, sa: { price: number; quantity: number }) => sum + sa.price * sa.quantity, 0);
      const itemTotal = (item.price + addonsPrice) * item.quantity;
      const addonsStr = item.selectedAddons && item.selectedAddons.length > 0
        ? `<div style="font-size:11px;color:#888;padding-left:16px;margin-top:2px;">${item.selectedAddons.map((sa: { name: string; quantity: number }) => `+ ${sa.name} (${sa.quantity})`).join(" · ")}</div>`
        : "";
      return `<div style="padding:10px 0;border-bottom:1px solid #e0ddd5;">
        <div style="display:flex;justify-content:space-between;">${item.quantity} × ${item.name}<b>${money(itemTotal)}</b></div>
        ${addonsStr}
      </div>`;
    }).join("");

    el.innerHTML = `
      <div style="text-align:center;margin-bottom:18px;padding-bottom:14px;border-bottom:1px dashed #e0ddd5;">
        ${logoHtml}
        <h3 style="margin:0 0 4px;font-family:Georgia,serif;font-size:22px;">${cafeName}</h3>
        ${addressHtml}${phoneHtml}${gstHtml}
      </div>
      <h2 style="font-family:Georgia,serif;margin:0 0 4px;font-size:20px;">Order details</h2>
      <p style="border-bottom:1px solid #e0ddd5;padding-bottom:16px;">For <b>${order.customerName}</b></p>
      ${itemsHtml}
      <div style="display:flex;justify-content:space-between;padding:14px 0;font-weight:700;font-size:16px;border-bottom:1px solid #e0ddd5;">
        <span>Total</span><span>${money(order.total)}</span>
      </div>
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-top:18px;">
        <span style="color:#888;">Payment</span><b>${order.paymentMethod === "upi" ? "UPI · marked paid" : "Cash at counter"}</b>
      </div>
      ${footerHtml}
    `;

    document.body.appendChild(el);

    try {
      await html2pdf().set({
        margin: 10,
        filename: `bill-${order.orderNumber || order.id}.pdf`,
        image: { type: "jpeg" as const, quality: 0.98 },
        html2canvas: { scale: 2, useCORS: true },
        jsPDF: { unit: "mm" as const, format: "a4", orientation: "portrait" as const },
      }).from(el).save();
    } finally {
      document.body.removeChild(el);
    }
  }, [cafeProfile]);

  if (!ready || !customer) {
    return (
      <main className="page-shell">
        <div className="empty">
          <Clock3 size={42} style={{ margin: "0 auto 20px", display: "block" }} />
          <h2>Loading orders…</h2>
        </div>
      </main>
    );
  }

  const customerOrders = orders.filter(
    (order) => order.phone === customer.phone
  );

  return (
    <main className="page-shell">
      <div className="page-title">
        <span className="kicker">ORDER HISTORY</span>
        <h1>My Orders</h1>
        <p>View your past orders and their real-time kitchen status.</p>
      </div>

      {customerOrders.length === 0 ? (
        <div className="empty">
          <span>
            <ReceiptText size={32} />
          </span>
          <h2>No orders yet</h2>
          <p>Your order history is empty. Time to order something delicious!</p>
          <Link href="/#menu" className="primary-button" style={{ marginTop: "20px", display: "inline-flex" }}>
            Browse Menu
          </Link>
        </div>
      ) : (
        <div style={{ display: "grid", gap: "20px", maxWidth: "800px" }}>
          {customerOrders.map((order) => {
            const isCancelled = order.status === "cancelled";
            const isReady = order.status === "ready";
            const isCompleted = order.status === "completed";
            
            return (
              <div 
                className="panel" 
                key={order.id} 
                style={{ 
                  display: "flex", 
                  flexDirection: "column", 
                  gap: "16px",
                  borderLeft: isCancelled 
                    ? "4px solid #c0392b" 
                    : isReady 
                    ? "4px solid #277b48" 
                    : isCompleted 
                    ? "4px solid var(--line)"
                    : "4px solid var(--orange)" 
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "10px" }}>
                  <div>
                    <h3 style={{ margin: 0, fontFamily: "Playfair Display", fontSize: "20px" }}>
                      Order {order.orderNumber}
                    </h3>
                    <small style={{ color: "var(--muted)" }}>
                      {new Date(order.createdAt).toLocaleDateString([], { month: "short", day: "numeric" })} at{" "}
                      {new Date(order.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </small>
                  </div>
                  
                  <span 
                    className="live-dot" 
                    style={{ 
                      background: isCancelled 
                        ? "#fbeeeecf" 
                        : isReady 
                        ? "#dcefe3" 
                        : isCompleted 
                        ? "#f5f5f5"
                        : "#fff3d9", 
                      color: isCancelled 
                        ? "#c0392b" 
                        : isReady 
                        ? "#277b48" 
                        : isCompleted 
                        ? "var(--muted)"
                        : "#76511d"
                    }}
                  >
                    {!isCompleted && !isCancelled && <span style={{ background: isReady ? "#3b9e60" : "var(--orange)" }} />}
                    {statusLabels[order.status] || order.status}
                  </span>
                </div>

                <div style={{ borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)", padding: "12px 0" }}>
                  {order.items.map((item) => {
                    const addonsPrice = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
                    const itemTotal = (item.price + addonsPrice) * item.quantity;
                    return (
                      <div key={item.cartItemId || item.id} style={{ display: "flex", flexDirection: "column", margin: "8px 0" }}>
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "14px" }}>
                          <span>
                            <b style={{ color: "var(--orange)", marginRight: "8px" }}>{item.quantity}×</b>
                            {item.name}
                          </span>
                          <span>{money(itemTotal)}</span>
                        </div>
                        {item.selectedAddons && item.selectedAddons.length > 0 && (
                          <div style={{ fontSize: "12px", color: "var(--muted)", paddingLeft: "24px", marginTop: "2px" }}>
                            {item.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="my-orders-footer">
                  <div>
                    <span style={{ fontSize: "12px", color: "var(--muted)" }}>
                      Payment via {order.paymentMethod.toUpperCase()} ·{" "}
                      <span style={{ color: ["cash_collected", "online_paid"].includes(order.paymentStatus) ? "#277b48" : "#76511d", fontWeight: 600 }}>
                        {paymentStatusLabels[order.paymentStatus] || order.paymentStatus}
                      </span>
                    </span>
                    <div style={{ fontSize: "18px", fontWeight: "bold", marginTop: "4px" }}>
                      Total: {money(order.total)}
                    </div>
                  </div>
                  
                  <div className="my-orders-actions">
                    <button 
                      className="primary-button bill-download-btn"
                      style={{ padding: "10px 16px", gap: "8px", fontSize: "13px" }}
                      onClick={() => downloadBill(order)}
                    >
                      <Download size={14} /> Download Bill
                    </button>
                    <Link 
                      href={`/order/${order.id}`}
                      className="primary-button" 
                      style={{ padding: "10px 16px", gap: "8px", fontSize: "13px" }}
                    >
                      Track <ExternalLink size={14} />
                    </Link>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
