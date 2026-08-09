"use client";

import { FormEvent, useMemo, useState, useEffect } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { Check, ChefHat, Clock3, Coffee, PackageCheck, Plus, ReceiptText, X, Trash2, Edit, Save, Phone, Minus, Activity, CheckCircle2, XCircle, Hourglass, Wallet, CreditCard, TrendingUp, BarChart3, Download, Calendar, RotateCcw, MoreHorizontal, ChevronRight, ChevronDown, ArrowLeft, Tag } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";
import { CartItem, MenuItem, Order, OrderStatus, Addon, SelectedAddon, MenuItemIngredient, Coupon, CouponDiscountType } from "@/lib/types";
import { getCouponStatus } from "@/lib/coupons";
import { StaffLogout } from "@/components/staff-logout";
import { exportOrderReportToExcel } from "@/lib/excel-export";

const columns: { id: OrderStatus; label: string; icon: typeof Check }[] = [
  { id: "new", label: "New", icon: ReceiptText },
  { id: "confirmed", label: "Confirmed", icon: Check },
  { id: "preparing", label: "Preparing", icon: ChefHat },
  { id: "ready", label: "Ready", icon: PackageCheck },
];

// Forward progression only
const next: Partial<Record<OrderStatus, OrderStatus>> = {
  new: "confirmed",
  confirmed: "preparing",
  preparing: "ready",
  ready: "completed",
};

const action: Partial<Record<OrderStatus, string>> = {
  new: "Confirm order",
  confirmed: "Start preparing",
  preparing: "Mark as ready",
  ready: "Complete order",
};

// One-step backward corrections allowed
const prev: Partial<Record<OrderStatus, OrderStatus>> = {
  preparing: "confirmed",
  ready: "preparing",
  // "confirmed → new" and "ready → confirmed" are NOT allowed
};

const prevLabel: Partial<Record<OrderStatus, string>> = {
  preparing: "← Back to Confirmed",
  ready: "← Back to Preparing",
};

const paymentStatusLabels: Record<string, string> = {
  cash_pending: "Cash Pending",
  cash_collected: "Cash Collected",
  cash_refunded: "Cash Refunded",
  online_paid: "Online Paid",
  online_refunded: "Online Refunded",
};

export default function AdminPage() {
  const {
    customer,
    ready,
    orders,
    updateStatus,
    cancelOrderByCafe,
    markCashCollected,
    placeOrder,
    menu,
    addMenuItem,
    updateMenuItem,
    deleteMenuItem,
    restrictedWords,
    addRestrictedWord,
    updateRestrictedWord,
    deleteRestrictedWord,
    isCafeOnline,
    setCafeOnline,
    inventory,
    addInventoryItem,
    updateInventoryItem,
    deleteInventoryItem,
    adjustStock,
    cafeProfile,
    updateCafeProfile
  } = useStore();
  const router = useRouter();
  const [counter, setCounter] = useState(false);
  const [activeTab, setActiveTab] = useState<"orders" | "menu" | "restricted" | "addons" | "inventory" | "reports" | "billing" | "coupons">("orders");
  const [isMenuFormOpen, setIsMenuFormOpen] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [mobileOrderStatusTab, setMobileOrderStatusTab] = useState<OrderStatus>("new");
  const [isMoreNavOpen, setIsMoreNavOpen] = useState(false);
  const [selectedCompletedOrder, setSelectedCompletedOrder] = useState<Order | null>(null);

  const getAvailabilityStatus = (item: MenuItem) => {
    if (!item.available) {
      return { status: "manual_oos", label: "Out of Stock (Manual)" };
    }
    const oosIngredients = (item.ingredients || [])
      .map(link => {
        const ing = inventory.find(i => i.id === link.ingredientId);
        return { name: ing?.name || "Unknown", stock: ing?.quantity ?? 0, required: link.quantityRequired };
      })
      .filter(ing => ing.stock < ing.required);
      
    if (oosIngredients.length > 0) {
      return { 
        status: "inventory_oos", 
        label: `Out of Stock (${oosIngredients.map(i => i.name).join(", ")})` 
      };
    }
    return { status: "available", label: "Available" };
  };

  const active = useMemo(() => orders.filter(order => !["completed", "cancelled"].includes(order.status)), [orders]);
  const today = useMemo(() => orders.filter(order => new Date(order.createdAt).toDateString() === new Date().toDateString()), [orders]);
  const revenue = useMemo(() => today.filter(o => ["cash_collected", "online_paid"].includes(o.paymentStatus)).reduce((s, o) => s + o.total, 0), [today]);

  const summaryStats = useMemo(() => {
    const totalOrders = today.length;
    const completedOrders = today.filter(o => o.status === "completed").length;
    const cancelledByCustomer = today.filter(o => o.status === "cancelled" && o.cancelledBy === "customer").length;
    const cancelledByCafe = today.filter(o => o.status === "cancelled" && o.cancelledBy === "cafe").length;
    const totalCancelled = today.filter(o => o.status === "cancelled").length;
    const ordersInProgress = today.filter(o => !["completed", "cancelled"].includes(o.status)).length;
    
    const cashPaymentTotal = today.filter(o => o.paymentStatus === "cash_collected").reduce((sum, o) => sum + o.total, 0);
    const onlinePaymentTotal = today.filter(o => o.paymentStatus === "online_paid").reduce((sum, o) => sum + o.total, 0);
    const totalRevenue = cashPaymentTotal + onlinePaymentTotal;
    
    const paidOrders = today.filter(o => ["cash_collected", "online_paid"].includes(o.paymentStatus));
    const averageOrderValue = paidOrders.length > 0 ? totalRevenue / paidOrders.length : 0;

    const totalReturnCash = today.filter(o => o.paymentStatus === "cash_refunded").reduce((sum, o) => sum + o.total, 0);
    const totalReturnOnline = today.filter(o => o.paymentStatus === "online_refunded").reduce((sum, o) => sum + o.total, 0);
    const totalReturn = totalReturnCash + totalReturnOnline;

    return {
      totalOrders,
      completedOrders,
      cancelledByCustomer,
      cancelledByCafe,
      totalCancelled,
      ordersInProgress,
      totalRevenue,
      cashPaymentTotal,
      onlinePaymentTotal,
      averageOrderValue,
      totalReturn,
      totalReturnCash,
      totalReturnOnline,
    };
  }, [today]);

  // Redirect customer to staff login page if they try to access admin
  useEffect(() => {
    if (ready && customer) {
      router.replace("/staff/login");
    }
  }, [ready, customer, router]);

  if (!ready || customer) {
    return (
      <main className="admin-shell" style={{ display: "grid", placeItems: "center", minHeight: "100vh" }}>
        <h2>Loading…</h2>
      </main>
    );
  }

  function handleDeleteMenuItem(id: string, name: string) {
    const ok = window.confirm(`Are you sure you want to delete "${name}"? This will remove it from all menus.`);
    if (ok) {
      deleteMenuItem(id);
    }
  }


  function handleAdvance(order: Order) {
    const nextStatus = next[order.status];
    if (!nextStatus) return;
    if (nextStatus === "completed") {
      const ok = window.confirm(`Mark order ${order.orderNumber} as Completed? This cannot be undone.`);
      if (!ok) return;
    }
    const res = updateStatus(order.id, nextStatus);
    if (res && !res.success && res.error) {
      window.alert(res.error);
    }
  }

  function handleStepBack(order: Order) {
    const prevStatus = prev[order.status];
    if (!prevStatus) return;
    const ok = window.confirm(
      `Roll back order ${order.orderNumber} from "${order.status}" to "${prevStatus}"? Only use this to correct a mistake.`
    );
    if (!ok) return;
    const res = updateStatus(order.id, prevStatus);
    if (res && !res.success && res.error) {
      window.alert(res.error);
    }
  }

  function handleCafeCancel(order: Order) {
    const cafeName = cafeProfile?.name || "Eleven Bites";
    const ok = window.confirm(`Cancel order ${order.orderNumber} on behalf of ${cafeName}? The customer will be notified.`);
    if (!ok) return;
    cancelOrderByCafe(order.id);
  }

  function handleMarkCashCollected(order: Order) {
    const ok = window.confirm(`Mark order ${order.orderNumber} cash as collected?`);
    if (!ok) return;
    markCashCollected(order.id);
  }

  return (
    <main className="admin-shell">
      <header className="admin-top">
        <div className="admin-greeting-block">
          <span className="kicker">CAFÉ CONTROL · STAFF ONLY</span>
          <h1>{(() => { const h = new Date().getHours(); return h < 12 ? "Good morning." : h < 17 ? "Good afternoon." : "Good evening."; })()}</h1>
          <p>Here's what's happening at {cafeProfile?.name || "Eleven Bites"}.</p>
        </div>
        <div className="admin-actions">
          <div className="admin-controls-secondary">
            <div className="cafe-online-pill">
              <span className={`cafe-online-label ${isCafeOnline ? "online" : "offline"}`} style={{ fontSize: "13px", fontWeight: 600, color: isCafeOnline ? "#277b48" : "#c0392b" }}>
                Cafe {isCafeOnline ? "Online" : "Offline"}
              </span>
              <button
                type="button"
                onClick={() => setCafeOnline(!isCafeOnline)}
                aria-label={`Switch cafe ${isCafeOnline ? "offline" : "online"}`}
                style={{
                  width: "44px",
                  height: "24px",
                  borderRadius: "12px",
                  background: isCafeOnline ? "#277b48" : "#ccc",
                  border: "none",
                  position: "relative",
                  cursor: "pointer",
                  padding: 0,
                  display: "flex",
                  alignItems: "center",
                  transition: "background 0.2s"
                }}
              >
                <span
                  style={{
                    width: "18px",
                    height: "18px",
                    borderRadius: "50%",
                    background: "#fff",
                    position: "absolute",
                    left: isCafeOnline ? "22px" : "4px",
                    transition: "left 0.2s"
                  }}
                />
              </button>
            </div>
            <StaffLogout />
          </div>
          <button className="primary-button admin-counter-btn" onClick={() => setCounter(true)}>
            <Plus size={18} /> New counter order
          </button>
        </div>
      </header>

      {/* 2x2 Grid for Mobile, 4 columns for Desktop */}
      <section className="stats admin-stats-2x2">
        <div className="stat-card-item"><span><ReceiptText /></span><p>Today's orders<b>{today.length}</b></p></div>
        <div className="stat-card-item"><span><Clock3 /></span><p>Active now<b>{active.length}</b></p></div>
        <div className="stat-card-item"><span><Coffee /></span><p>Today's sales<b>{money(revenue)}</b></p></div>
        <div 
          className="stat-card-item summary-stat-card"
          onClick={() => setIsSummaryOpen(true)}
          style={{ 
            cursor: "pointer", 
            border: "1px solid var(--orange, #e86535)", 
            background: "#fffdf8",
            display: "flex",
            gap: "15px",
            padding: "20px",
            transition: "all 0.2s ease"
          }}
        >
          <span style={{ display: "grid", placeItems: "center", width: "42px", height: "42px", color: "white", background: "var(--orange, #e86535)" }}>
            <BarChart3 size={20} />
          </span>
          <p style={{ margin: 0, display: "grid", fontSize: "12px", color: "var(--orange, #e86535)", fontWeight: "600" }}>
            Today's Business Summary
            <b style={{ color: "var(--ink)", display: "flex", alignItems: "center", gap: "4px", fontSize: "14px", marginTop: "4px" }}>
              View Report &rarr;
            </b>
          </p>
        </div>
      </section>

      {/* Desktop Navigation Tabs */}
      <div className="admin-tabs">
        <button 
          className={`admin-tab-btn ${activeTab === "orders" ? "active" : ""}`} 
          onClick={() => setActiveTab("orders")}
        >
          Live Orders
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "menu" ? "active" : ""}`} 
          onClick={() => setActiveTab("menu")}
        >
          Manage Menu
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "restricted" ? "active" : ""}`} 
          onClick={() => setActiveTab("restricted")}
        >
          Restricted Names
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "addons" ? "active" : ""}`} 
          onClick={() => setActiveTab("addons")}
        >
          Manage Add-ons
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "inventory" ? "active" : ""}`} 
          onClick={() => setActiveTab("inventory")}
        >
          Manage Inventory
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "reports" ? "active" : ""}`} 
          onClick={() => setActiveTab("reports")}
        >
          Reports & Analytics
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "billing" ? "active" : ""}`} 
          onClick={() => setActiveTab("billing")}
        >
          Receipt & Billing
        </button>
        <button 
          className={`admin-tab-btn ${activeTab === "coupons" ? "active" : ""}`} 
          onClick={() => setActiveTab("coupons")}
        >
          Coupons
        </button>
      </div>

      <div key={activeTab} className="admin-tab-content">
        {activeTab === "orders" ? (
          <>
            <div className="board-heading"><h2>Live orders</h2><span className="live-dot">Live</span></div>

            {/* Mobile Order Status Tabs */}
            <div className="mobile-status-selector">
              {columns.map(column => {
                const count = active.filter(o => o.status === column.id).length;
                const Icon = column.icon;
                return (
                  <button
                    key={column.id}
                    type="button"
                    className={`mobile-status-tab ${mobileOrderStatusTab === column.id ? "active" : ""}`}
                    onClick={() => setMobileOrderStatusTab(column.id)}
                  >
                    <Icon size={14} />
                    <span>{column.label}</span>
                    <b className="status-badge">{count}</b>
                  </button>
                );
              })}
            </div>

            {/* Mobile Single-Column Order Container */}
            <div className="mobile-orders-container" key={mobileOrderStatusTab}>
              {(() => {
                const items = active.filter(o => o.status === mobileOrderStatusTab);
                if (!items.length) {
                  return (
                    <div className="column-empty">
                      No {columns.find(c => c.id === mobileOrderStatusTab)?.label.toLowerCase()} orders right now
                    </div>
                  );
                }
                return items.map(order => (
                  <OrderCard
                    key={order.id}
                    order={order}
                    onAdvance={() => handleAdvance(order)}
                    onStepBack={prev[order.status] ? () => handleStepBack(order) : undefined}
                    onCancel={() => handleCafeCancel(order)}
                    onMarkCashCollected={() => handleMarkCashCollected(order)}
                  />
                ));
              })()}
            </div>

            {/* Desktop 4-Column Order Board */}
            <section className="order-board desktop-order-board">
              {columns.map(column => {
                const Icon = column.icon;
                const items = active.filter(o => o.status === column.id);
                return (
                  <div className="order-column" key={column.id}>
                    <div className="column-title">
                      <span><Icon size={17} />{column.label}</span>
                      <b>{items.length}</b>
                    </div>
                    {items.length
                      ? items.map(order => (
                        <OrderCard
                          key={order.id}
                          order={order}
                          onAdvance={() => handleAdvance(order)}
                          onStepBack={prev[order.status] ? () => handleStepBack(order) : undefined}
                          onCancel={() => handleCafeCancel(order)}
                          onMarkCashCollected={() => handleMarkCashCollected(order)}
                        />
                      ))
                      : <div className="column-empty">No orders here</div>
                    }
                  </div>
                );
              })}
            </section>

            <div className="board-heading" style={{ marginTop: "40px" }}>
              <h2>Completed orders</h2>
            </div>
            {/* Desktop / Tablet Completed Orders Board */}
            <div className="desktop-completed-orders" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "20px", marginTop: "20px", marginBottom: "40px" }}>
              {orders.filter(o => o.status === "completed").length ? (
                orders
                  .filter(o => o.status === "completed")
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                  .map(order => (
                    <OrderCard
                      key={order.id}
                      order={order}
                      onAdvance={() => {}}
                      onCancel={() => handleCafeCancel(order)}
                    />
                  ))
              ) : (
                <div className="panel" style={{ padding: "20px", textAlign: "center", color: "var(--muted)", gridColumn: "1 / -1" }}>
                  No completed orders yet.
                </div>
              )}
            </div>

            {/* Mobile Collapsed Completed Orders List (2-Column Grid) */}
            <div className="mobile-completed-orders">
              {orders.filter(o => o.status === "completed").length ? (
                orders
                  .filter(o => o.status === "completed")
                  .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
                  .map(order => (
                    <article
                      key={order.id}
                      className="completed-order-card-mobile"
                      onClick={() => setSelectedCompletedOrder(order)}
                    >
                      <div className="completed-order-mobile-head">
                        <span className="completed-order-mobile-num">{order.orderNumber}</span>
                        <span className={`pay-tag ${order.paymentStatus}`}>
                          {order.paymentMethod.toUpperCase()}
                        </span>
                      </div>
                      <strong className="completed-order-mobile-name">{order.customerName}</strong>
                      <div className="completed-order-mobile-phone">
                        {order.phone === "no-phone" ? (
                          <span style={{ fontStyle: "italic", color: "#c0392b" }}>No Phone</span>
                        ) : (
                          <span>Phone: {order.phone}</span>
                        )}
                      </div>
                      <div className="completed-order-mobile-footer">
                        <span className="completed-order-mobile-status-text">
                          {paymentStatusLabels[order.paymentStatus] || order.paymentStatus}
                        </span>
                        <span className="completed-order-mobile-action">
                          Details <ChevronRight size={12} />
                        </span>
                      </div>
                    </article>
                  ))
              ) : (
                <div className="panel" style={{ padding: "20px", textAlign: "center", color: "var(--muted)", gridColumn: "1 / -1" }}>
                  No completed orders yet.
                </div>
              )}
            </div>
          </>
        ) : activeTab === "menu" ? (
          <section className="admin-menu-section">
            <div className="admin-menu-header">
              <div>
                <h2>Menu directory</h2>
                <p style={{ margin: 0, color: "var(--muted)", fontSize: "14px" }}>
                  {menu.length} items in the database
                </p>
              </div>
              <button 
                className="primary-button" 
                onClick={() => {
                  setEditingMenuItem(null);
                  setIsMenuFormOpen(true);
                }}
              >
                <Plus size={18} /> Add menu item
              </button>
            </div>

            {menu.length === 0 ? (
              <div className="empty-menu" style={{ gridColumn: "1 / -1", width: "100%" }}>
                <h3>No items in menu</h3>
                <p>Click "Add menu item" above to add your first item.</p>
              </div>
            ) : (
              <div className="admin-menu-grid">
                {menu.map(item => {
                  const isVeg = item.vegetarian === true;
                  return (
                    <article className="admin-menu-card" key={item.id}>
                      <div className="admin-menu-photo" style={{ backgroundImage: `url(${item.image})` }}>
                        <span className="category-badge">{item.category}</span>
                        <span 
                          className={`food-marker ${isVeg ? "food-marker--veg" : "food-marker--nonveg"}`} 
                          title={isVeg ? "Vegetarian" : "Non-vegetarian"} 
                        />
                      </div>
                      <div className="admin-menu-details">
                        <div>
                          <h3>{item.name}</h3>
                          <p>{item.description}</p>
                          {(() => {
                            const avStatus = getAvailabilityStatus(item);
                            return (
                              <div style={{ display: "flex", gap: "6px", flexWrap: "wrap", marginTop: "6px" }}>
                                {avStatus.status === "available" && (
                                  <span style={{ fontSize: "11px", fontWeight: "600", color: "#27ae60", background: "#e8f8f0", padding: "2px 6px", borderRadius: "4px" }}>
                                    {avStatus.label}
                                  </span>
                                )}
                                {avStatus.status === "manual_oos" && (
                                  <span style={{ fontSize: "11px", fontWeight: "600", color: "#c0392b", background: "#fdf2f2", padding: "2px 6px", borderRadius: "4px" }}>
                                    {avStatus.label}
                                  </span>
                                )}
                                {avStatus.status === "inventory_oos" && (
                                  <span style={{ fontSize: "11px", fontWeight: "600", color: "#d35400", background: "#fef5e7", padding: "2px 6px", borderRadius: "4px" }}>
                                    {avStatus.label}
                                  </span>
                                )}
                              </div>
                            );
                          })()}
                        </div>
                        <div className="admin-menu-footer">
                          <strong className="admin-menu-price">{money(item.price)}</strong>
                          <div className="admin-menu-actions">
                            <button 
                              className="admin-menu-btn"
                              onClick={() => {
                                setEditingMenuItem(item);
                                setIsMenuFormOpen(true);
                              }}
                            >
                              Edit
                            </button>
                            <button 
                              className="admin-menu-btn admin-menu-btn--delete"
                              onClick={() => handleDeleteMenuItem(item.id, item.name)}
                            >
                              Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        ) : activeTab === "restricted" ? (
          <RestrictedNamesManager />
        ) : activeTab === "addons" ? (
          <AddonsManager />
        ) : activeTab === "inventory" ? (
          <InventoryManager />
        ) : activeTab === "reports" ? (
          <ReportsDashboard />
        ) : activeTab === "billing" ? (
          <ReceiptBillingManager />
        ) : (
          <CouponManager />
        )}
      </div>

      {counter && <CounterModal close={() => setCounter(false)} placeOrder={placeOrder} />}

      {isMenuFormOpen && (
        <MenuItemModal 
          item={editingMenuItem} 
          close={() => {
            setIsMenuFormOpen(false);
            setEditingMenuItem(null);
          }}
          onSave={(data) => {
            if (editingMenuItem) {
              updateMenuItem(editingMenuItem.id, data);
            } else {
              addMenuItem(data);
            }
          }}
        />
      )}

      {isSummaryOpen && (
        <BusinessSummaryModal
          close={() => setIsSummaryOpen(false)}
          stats={summaryStats}
        />
      )}

      {selectedCompletedOrder && (
        <CompletedOrderModal
          order={selectedCompletedOrder}
          close={() => setSelectedCompletedOrder(null)}
          onCancel={() => handleCafeCancel(selectedCompletedOrder)}
        />
      )}

      {/* Mobile Fixed Bottom Navigation */}
      <nav className="mobile-admin-bottom-nav">
        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === "orders" ? "active" : ""}`}
          onClick={() => { setActiveTab("orders"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        >
          <Coffee size={20} />
          <span>Home</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === "menu" ? "active" : ""}`}
          onClick={() => { setActiveTab("menu"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        >
          <ChefHat size={20} />
          <span>Menu</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === "addons" ? "active" : ""}`}
          onClick={() => { setActiveTab("addons"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        >
          <Plus size={20} />
          <span>Add-ons</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-nav-item ${activeTab === "inventory" ? "active" : ""}`}
          onClick={() => { setActiveTab("inventory"); window.scrollTo({ top: 0, behavior: "smooth" }); }}
        >
          <PackageCheck size={20} />
          <span>Inventory</span>
        </button>
        <button
          type="button"
          className={`mobile-bottom-nav-item ${["reports", "restricted", "billing", "coupons"].includes(activeTab) || isMoreNavOpen ? "active" : ""}`}
          onClick={() => setIsMoreNavOpen(true)}
        >
          <MoreHorizontal size={20} />
          <span>More</span>
        </button>
      </nav>

      {/* Mobile More Navigation Drawer */}
      {isMoreNavOpen && (
        <div className="modal-backdrop" style={{ zIndex: 1000 }} onClick={() => setIsMoreNavOpen(false)}>
          <div className="admin-more-drawer" onClick={e => e.stopPropagation()}>
            <div className="more-drawer-header">
              <h3>Admin Management & Settings</h3>
              <button type="button" onClick={() => setIsMoreNavOpen(false)} aria-label="Close menu" style={{ background: "transparent", border: 0, cursor: "pointer" }}>
                <X size={20} />
              </button>
            </div>
            <div className="more-drawer-nav">
              <button 
                type="button"
                className={`more-nav-btn ${activeTab === "reports" ? "active" : ""}`}
                onClick={() => { setActiveTab("reports"); setIsMoreNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                <BarChart3 size={18} />
                <span>Reports & Analytics</span>
              </button>
              <button 
                type="button"
                className={`more-nav-btn ${activeTab === "restricted" ? "active" : ""}`}
                onClick={() => { setActiveTab("restricted"); setIsMoreNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                <XCircle size={18} />
                <span>Restricted Names</span>
              </button>
              <button 
                type="button"
                className={`more-nav-btn ${activeTab === "billing" ? "active" : ""}`}
                onClick={() => { setActiveTab("billing"); setIsMoreNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                <ReceiptText size={18} />
                <span>Receipt & Billing</span>
              </button>
              <button 
                type="button"
                className={`more-nav-btn ${activeTab === "coupons" ? "active" : ""}`}
                onClick={() => { setActiveTab("coupons"); setIsMoreNavOpen(false); window.scrollTo({ top: 0, behavior: "smooth" }); }}
              >
                <Tag size={18} />
                <span>Coupon Management</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

function MenuItemModal({
  close,
  item,
  onSave,
}: {
  close: () => void;
  item: MenuItem | null;
  onSave: (data: Omit<MenuItem, "id">) => void;
}) {
  const { addons, inventory } = useStore();
  const [name, setName] = useState(item?.name || "");
  const [description, setDescription] = useState(item?.description || "");
  const [price, setPrice] = useState(item ? String(item.price) : "");
  const [category, setCategory] = useState(item?.category || "Coffee");
  const [image, setImage] = useState(item?.image || "");
  const [vegetarian, setVegetarian] = useState(item ? item.vegetarian === true : true);
  const [available, setAvailable] = useState(item ? item.available : true);
  const [itemAddons, setItemAddons] = useState<{ addonId: string; maxQuantity: number }[]>(item?.addons || []);
  
  const [menuIngredients, setMenuIngredients] = useState<MenuItemIngredient[]>(item?.ingredients || []);
  const [selectedIngId, setSelectedIngId] = useState("");
  const [ingQty, setIngQty] = useState("");

  const handleToggleAddon = (addonId: string) => {
    setItemAddons(current => {
      const found = current.find(a => a.addonId === addonId);
      if (found) {
        return current.filter(a => a.addonId !== addonId);
      } else {
        return [...current, { addonId, maxQuantity: 1 }];
      }
    });
  };

  const handleMaxQtyChange = (addonId: string, val: number) => {
    setItemAddons(current => current.map(a => a.addonId === addonId ? { ...a, maxQuantity: val } : a));
  };

  const handleAddIngredient = () => {
    if (!selectedIngId || !ingQty) return;
    const found = menuIngredients.find(mi => mi.ingredientId === selectedIngId);
    if (found) {
      alert("This ingredient is already linked to this menu item. Please remove it first to update quantity.");
      return;
    }
    const newLink: MenuItemIngredient = {
      ingredientId: selectedIngId,
      quantityRequired: Number(ingQty)
    };
    setMenuIngredients(current => [...current, newLink]);
    setSelectedIngId("");
    setIngQty("");
  };

  const handleRemoveIngredient = (ingId: string) => {
    setMenuIngredients(current => current.filter(mi => mi.ingredientId !== ingId));
  };

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!name || !price || !category || !image) return;
    onSave({
      name,
      description,
      price: Number(price),
      category,
      image,
      vegetarian,
      available,
      addons: itemAddons,
      ingredients: menuIngredients,
    });
    close();
  }

  return (
    <div className="modal-backdrop" onClick={close}>
      <form className="admin-menu-modal" onSubmit={handleSubmit} onClick={e => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <span className="kicker">MENU ITEM</span>
            <h2 style={{ margin: "2px 0 0", fontFamily: "Playfair Display, serif", fontSize: "24px" }}>{item ? "Edit menu item" : "Add menu item"}</h2>
          </div>
          <button type="button" className="modal-close-btn" onClick={close} aria-label="Close modal">
            <X size={20} />
          </button>
        </header>

        <div className="admin-menu-modal-body">
          <label className="field">
          Item name *
          <input 
            value={name} 
            onChange={e => setName(e.target.value)} 
            required 
            placeholder="e.g. Filter Coffee" 
          />
        </label>

        <label className="field">
          Description
          <textarea 
            value={description} 
            onChange={e => setDescription(e.target.value)} 
            placeholder="e.g. Pure South Indian decoction blend..." 
            rows={3}
          />
        </label>

        <div className="field-grid">
          <label className="field">
            Price (₹) *
            <input 
              type="number" 
              value={price} 
              onChange={e => setPrice(e.target.value)} 
              required 
              min="0"
              placeholder="e.g. 120" 
            />
          </label>
          <label className="field">
            Category *
            <select 
              value={["Coffee", "Breakfast", "Bites", "Dessert"].includes(category) ? category : "Other"} 
              onChange={e => {
                const val = e.target.value;
                if (val !== "Other") {
                  setCategory(val);
                } else {
                  setCategory("");
                }
              }}
              required
            >
              <option value="Coffee">Coffee</option>
              <option value="Breakfast">Breakfast</option>
              <option value="Bites">Bites</option>
              <option value="Dessert">Dessert</option>
              <option value="Other">Other...</option>
            </select>
          </label>
        </div>

        {!["Coffee", "Breakfast", "Bites", "Dessert"].includes(category) && (
          <label className="field">
            Custom Category *
            <input 
              value={category} 
              onChange={e => setCategory(e.target.value)} 
              required 
              placeholder="e.g. Coolers" 
            />
          </label>
        )}

        <label className="field">
          Image URL *
          <input 
            type="url"
            value={image} 
            onChange={e => setImage(e.target.value)} 
            required 
            placeholder="e.g. https://images.unsplash.com/..." 
          />
        </label>

        {image && (
          <div style={{ marginBottom: 18 }}>
            <span className="kicker" style={{ display: "block", marginBottom: 8 }}>IMAGE PREVIEW</span>
            <div 
              style={{ 
                height: 140, 
                backgroundImage: `url(${image})`, 
                backgroundSize: "cover", 
                backgroundPosition: "center",
                border: "1px solid var(--line)"
              }} 
            />
          </div>
        )}

        <div className="field-grid" style={{ marginBottom: "18px" }}>
          <div className="field">
            <span>Dietary type</span>
            <div className="veg-nonveg-group">
              <label className="veg-nonveg-option">
                <input 
                  type="radio" 
                  name="vegetarian" 
                  checked={vegetarian} 
                  onChange={() => setVegetarian(true)} 
                />
                Veg
              </label>
              <label className="veg-nonveg-option">
                <input 
                  type="radio" 
                  name="vegetarian" 
                  checked={!vegetarian} 
                  onChange={() => setVegetarian(false)} 
                />
                Non-Veg
              </label>
            </div>
          </div>
          
          <div className="field">
            <span>Availability Status</span>
            <label className="veg-nonveg-option" style={{ height: "40px", border: "1px solid var(--line)", borderRadius: "6px", display: "flex", alignItems: "center", padding: "0 12px", cursor: "pointer", background: "white" }}>
              <input
                type="checkbox"
                checked={available}
                onChange={e => setAvailable(e.target.checked)}
                style={{ width: "16px", height: "16px", marginRight: "8px", cursor: "pointer" }}
              />
              <span>Manually Available</span>
            </label>
          </div>
        </div>

        <div style={{ marginTop: "18px", borderTop: "1px solid var(--line)", paddingTop: "18px", marginBottom: "18px" }}>
          <span className="kicker" style={{ display: "block", marginBottom: "8px" }}>CONFIGURE ADD-ONS</span>
          {addons.length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
              No add-ons available. Create add-ons in the "Manage Add-ons" tab.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "10px", maxHeight: "150px", overflowY: "auto", padding: "4px" }}>
              {addons.map(addon => {
                const config = itemAddons.find(a => a.addonId === addon.id);
                const isEnabled = !!config;
                return (
                  <div key={addon.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px" }}>
                    <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", userSelect: "none" }}>
                      <input
                        type="checkbox"
                        checked={isEnabled}
                        onChange={() => handleToggleAddon(addon.id)}
                        style={{ width: "16px", height: "16px", cursor: "pointer" }}
                      />
                      <span>{addon.name} (+ {money(addon.price)})</span>
                    </label>
                    {isEnabled && (
                      <label style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                        <span>Max Qty:</span>
                        <input
                          type="number"
                          min="1"
                          required
                          value={config.maxQuantity}
                          onChange={e => handleMaxQtyChange(addon.id, Number(e.target.value))}
                          style={{ width: "60px", padding: "4px 8px", border: "1px solid var(--line)", borderRadius: "4px" }}
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div style={{ marginTop: "18px", borderTop: "1px solid var(--line)", paddingTop: "18px", marginBottom: "18px" }}>
          <span className="kicker" style={{ display: "block", marginBottom: "8px" }}>LINK INVENTORY INGREDIENTS</span>
          <p style={{ fontSize: "12px", color: "var(--muted)", marginBottom: "12px" }}>
            Link ingredients to automatically control this item's availability based on current stock levels.
          </p>
          
          <div style={{ display: "flex", gap: "10px", alignItems: "flex-end", marginBottom: "14px" }}>
            <div style={{ flex: 2, display: "grid", gap: "4px" }}>
              <span style={{ fontSize: "12px", fontWeight: "600" }}>Select Ingredient</span>
              <select 
                value={selectedIngId} 
                onChange={e => setSelectedIngId(e.target.value)}
                style={{ width: "100%", height: "38px", border: "1px solid var(--line)", borderRadius: "4px", padding: "0 8px" }}
              >
                <option value="">-- Choose Ingredient --</option>
                {inventory.map(ing => (
                  <option key={ing.id} value={ing.id}>
                    {ing.name} ({ing.unit})
                  </option>
                ))}
              </select>
            </div>
            <div style={{ flex: 1, display: "grid", gap: "4px" }}>
              <span style={{ fontSize: "12px", fontWeight: "600" }}>Qty Required</span>
              <input
                type="number"
                step="any"
                min="0.0001"
                placeholder="e.g. 0.2"
                value={ingQty}
                onChange={e => setIngQty(e.target.value)}
                style={{ width: "100%", height: "38px", border: "1px solid var(--line)", borderRadius: "4px", padding: "0 8px" }}
              />
            </div>
            <button 
              type="button" 
              onClick={handleAddIngredient}
              className="primary-button"
              style={{ padding: "0 16px", height: "38px", minHeight: "38px", justifyContent: "center" }}
            >
              Link
            </button>
          </div>

          {menuIngredients.length === 0 ? (
            <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
              No ingredients linked yet. This item will not be automatically marked out of stock.
            </p>
          ) : (
            <div style={{ display: "grid", gap: "8px", maxHeight: "150px", overflowY: "auto", padding: "4px" }}>
              {menuIngredients.map(mi => {
                const ing = inventory.find(i => i.id === mi.ingredientId);
                return (
                  <div key={mi.ingredientId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "13px", background: "var(--cream)", padding: "6px 12px", borderRadius: "4px", border: "1px solid var(--line)" }}>
                    <span>
                      <strong>{ing?.name || "Unknown"}</strong>: {mi.quantityRequired} {ing?.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleRemoveIngredient(mi.ingredientId)}
                      style={{ background: "transparent", border: 0, color: "#c0392b", cursor: "pointer", display: "inline-flex", alignItems: "center", padding: "2px" }}
                      title="Remove link"
                    >
                      <X size={15} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
          </div>
        </div>

        <div className="admin-menu-modal-footer">
          <button type="button" className="admin-menu-modal-btn" onClick={close}>Cancel</button>
          <button type="submit" className="admin-menu-modal-btn primary">
            {item ? "Save Changes" : "Add Item"}
          </button>
        </div>
      </form>
    </div>
  );
}

function OrderCard({
  order,
  onAdvance,
  onStepBack,
  onCancel,
  onMarkCashCollected,
}: {
  order: Order;
  onAdvance: () => void;
  onStepBack?: () => void;
  onCancel: () => void;
  onMarkCashCollected?: () => void;
}) {
  return (
    <article className="order-card">
      <div className="order-card-head">
        <div>
          <b>{order.orderNumber}</b>
          <small>
            {new Date(order.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })} ·{' '}
            {order.source === "counter" && order.phone === "no-phone" ? (
              <span style={{ color: "var(--orange)", fontWeight: 600 }}>Counter Order – No Phone</span>
            ) : (
              order.source
            )}
          </small>
        </div>
        <span className={`pay-tag ${order.paymentStatus}`}>{order.paymentMethod.toUpperCase()}</span>
      </div>
      <strong>{order.customerName}</strong>
      {["new", "confirmed", "preparing", "ready", "completed"].includes(order.status) && (
        <div style={{ marginTop: "8px", fontSize: "13px", borderBottom: "1px dashed var(--line)", paddingBottom: "8px", color: "var(--muted)", display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          {order.phone === "no-phone" ? (
            <span style={{ fontStyle: "italic", color: "#c0392b", fontWeight: 600 }}>No Phone Number Provided</span>
          ) : (
            <>
              <span>Phone: </span>
              <a 
                href={`tel:${order.phone}`} 
                style={{ 
                  color: "var(--orange, #d35400)", 
                  fontWeight: "bold", 
                  textDecoration: "underline",
                  display: "inline-flex",
                  alignItems: "center"
                }}
              >
                {order.phone}
              </a>
              <a 
                href={`tel:${order.phone}`}
                className="call-btn"
                title={`Call ${order.customerName}`}
                style={{ 
                  display: "inline-flex", 
                  alignItems: "center", 
                  justifyContent: "center", 
                  background: "var(--cream, #fffdf8)", 
                  border: "1px solid var(--line, #e2e8f0)", 
                  color: "var(--orange, #d35400)", 
                  padding: "4px", 
                  borderRadius: "4px",
                  cursor: "pointer"
                }}
              >
                <Phone size={14} />
              </a>
            </>
          )}
        </div>
      )}
      <div className="order-items">
        {order.items.map(item => (
          <div key={item.cartItemId || item.id} style={{ margin: "4px 0" }}>
            <p style={{ margin: 0 }}><b>{item.quantity}×</b><span>{item.name}</span></p>
            {item.selectedAddons && item.selectedAddons.length > 0 && (
              <small style={{ color: "var(--muted)", paddingLeft: "24px", display: "block" }}>
                {item.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
              </small>
            )}
          </div>
        ))}
      </div>
      {order.note && <p className="order-note">"{order.note}"</p>}
      <div className="order-total">
        <span>{money(order.total)}</span>
        <small>{paymentStatusLabels[order.paymentStatus] || order.paymentStatus}</small>
      </div>
      {/* Primary advance button */}
      {action[order.status] && (
        <button className="advance-button" onClick={onAdvance}>
          {action[order.status]} <span>→</span>
        </button>
      )}
      {order.paymentMethod === "cash" && order.paymentStatus === "cash_pending" && onMarkCashCollected && !["completed", "cancelled"].includes(order.status) && (
        <button
          type="button"
          onClick={onMarkCashCollected}
          style={{
            width: "100%",
            padding: "10px",
            background: "#277b48",
            color: "white",
            border: "none",
            fontWeight: "bold",
            marginTop: "8px",
            cursor: "pointer",
            fontSize: "12px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: "6px"
          }}
        >
          💵 Mark Cash Collected
        </button>
      )}
      {/* One-step rollback (only Preparing→Confirmed and Ready→Preparing) */}
      {onStepBack && (
        <button className="rollback-button" onClick={onStepBack}>
          {prevLabel[order.status]}
        </button>
      )}
      {/* Café cancel */}
      {order.status !== "completed" && (
        <button className="cancel-button" onClick={onCancel}>Cancel by café</button>
      )}
    </article>
  );
}

function CompletedOrderModal({
  order,
  close,
  onCancel,
}: {
  order: Order;
  close: () => void;
  onCancel: () => void;
}) {
  return (
    <div className="modal-backdrop" onClick={close} style={{ zIndex: 2000 }}>
      <div 
        className="counter-modal" 
        onClick={e => e.stopPropagation()}
        style={{ 
          maxWidth: "500px", 
          width: "92vw", 
          height: "auto", 
          maxHeight: "88vh", 
          padding: "20px", 
          borderRadius: "14px",
          overflowY: "auto",
          background: "var(--paper)"
        }}
      >
        <header style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "12px" }}>
          <div>
            <h2 style={{ margin: 0, fontFamily: "Playfair Display", fontSize: "22px" }}>
              Order Details
            </h2>
          </div>
          <button 
            type="button" 
            onClick={close}
            aria-label="Close modal"
            style={{ 
              background: "transparent", 
              border: 0, 
              cursor: "pointer",
              padding: "4px",
              color: "var(--ink)",
              display: "flex",
              alignItems: "center"
            }}
          >
            <X size={22} />
          </button>
        </header>

        <OrderCard
          order={order}
          onAdvance={() => {}}
          onCancel={onCancel}
        />

        <div style={{ marginTop: "16px" }}>
          <button
            type="button"
            className="primary-button"
            style={{ width: "100%", justifyContent: "center", height: "44px", fontSize: "14px" }}
            onClick={close}
          >
            Close Details
          </button>
        </div>
      </div>
    </div>
  );
}

function CounterModal({ close, placeOrder }: { close: () => void; placeOrder: ReturnType<typeof useStore>["placeOrder"] }) {
  const { menu, customers, addons, inventory } = useStore();
  const [items, setItems] = useState<CartItem[]>([]);
  const [noPhone, setNoPhone] = useState(false);
  const [phone, setPhone] = useState("");
  const [name, setName] = useState("");
  const [customizingItem, setCustomizingItem] = useState<MenuItem | null>(null);
  const [isPaidImmediately, setIsPaidImmediately] = useState(true);

  const getItemPrice = (item: CartItem) => {
    const addonsTotal = (item.selectedAddons || []).reduce((sum, sa) => sum + sa.price * sa.quantity, 0);
    return item.price + addonsTotal;
  };

  const total = useMemo(() => items.reduce((s, i) => s + getItemPrice(i) * i.quantity, 0), [items]);

  const matchedCustomer = useMemo(() => {
    if (noPhone) return null;
    const trimmed = phone.trim();
    if (trimmed.length !== 10) return null;
    return customers.find(c => c.phone === trimmed) || null;
  }, [phone, noPhone, customers]);

  useEffect(() => {
    if (matchedCustomer) {
      setName(matchedCustomer.name);
    }
  }, [matchedCustomer]);

  const checkCanAddQuantity = (item: MenuItem, increment = 1): boolean => {
    if (!item.available) return false;
    if (!item.ingredients || item.ingredients.length === 0) return true;

    // Calculate current ingredients usage in the counter order cart
    const ingredientUsage: Record<string, number> = {};
    for (const cartItem of items) {
      if (cartItem.ingredients) {
        for (const link of cartItem.ingredients) {
          ingredientUsage[link.ingredientId] = (ingredientUsage[link.ingredientId] || 0) + (link.quantityRequired * cartItem.quantity);
        }
      }
    }

    // Add ingredients for the new item increment
    for (const link of item.ingredients) {
      const neededTotal = (ingredientUsage[link.ingredientId] || 0) + (link.quantityRequired * increment);
      const ing = inventory.find(i => i.id === link.ingredientId);
      if (!ing || ing.quantity < neededTotal) {
        return false;
      }
    }
    return true;
  };

  const addDirect = (item: MenuItem, selectedAddons: SelectedAddon[] = []) => {
    setItems(current => {
      const sorted = [...selectedAddons].sort((a, b) => a.addonId.localeCompare(b.addonId));
      const addonsKey = sorted.map(sa => `${sa.addonId}:${sa.quantity}`).join(",");
      const cartItemId = addonsKey ? `${item.id}-${addonsKey}` : item.id;

      const found = current.find(entry => entry.cartItemId === cartItemId);
      if (found) {
        return current.map(entry => entry.cartItemId === cartItemId ? { ...entry, quantity: entry.quantity + 1 } : entry);
      } else {
        return [...current, { ...item, quantity: 1, selectedAddons: sorted, cartItemId } as CartItem];
      }
    });
  };

  const changeItemQty = (cartItem: CartItem, delta: number) => {
    if (delta > 0) {
      if (!checkCanAddQuantity(cartItem, 1)) {
        alert(`Cannot increase quantity. Insufficient stock for ingredients.`);
        return;
      }
    }
    setItems(current => current
      .map(item => item.cartItemId === cartItem.cartItemId ? { ...item, quantity: item.quantity + delta } : item)
      .filter(item => item.quantity > 0));
  };

  const handleItemClick = (item: MenuItem) => {
    if (!checkCanAddQuantity(item, 1)) {
      alert(`${item.name} is currently out of stock.`);
      return;
    }
    if (item.addons && item.addons.length > 0) {
      setCustomizingItem(item);
    } else {
      addDirect(item);
    }
  };

  const getItemCartQty = (menuItemId: string) => {
    return items.filter(i => i.id === menuItemId).reduce((sum, i) => sum + i.quantity, 0);
  };

  const handleMenuDecrement = (item: MenuItem) => {
    const matching = items.filter(i => i.id === item.id);
    if (matching.length === 0) return;
    const lastItem = matching[matching.length - 1];
    changeItemQty(lastItem, -1);
  };

  const handleCustomizationAdd = (selected: SelectedAddon[]) => {
    if (customizingItem) {
      addDirect(customizingItem, selected);
    }
  };

  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!items.length) return;

    // Final inventory stock validation before creating order
    const ingredientUsage: Record<string, number> = {};
    for (const cartItem of items) {
      if (cartItem.ingredients) {
        for (const link of cartItem.ingredients) {
          ingredientUsage[link.ingredientId] = (ingredientUsage[link.ingredientId] || 0) + (link.quantityRequired * cartItem.quantity);
        }
      }
    }
    for (const [ingId, reqAmount] of Object.entries(ingredientUsage)) {
      const ing = inventory.find(i => i.id === ingId);
      if (!ing || ing.quantity < reqAmount) {
        alert(`Cannot create order. Insufficient stock for ${ing?.name || "ingredients"}.`);
        return;
      }
    }

    const phoneValue = noPhone ? "no-phone" : (phone.trim() || "no-phone");
    const payStatus = isPaidImmediately ? "cash_collected" : "cash_pending";
    const payTimestamp = isPaidImmediately ? new Date().toISOString() : undefined;

    placeOrder({
      customerName: name,
      phone: phoneValue,
      items,
      total,
      paymentMethod: "cash",
      paymentStatus: payStatus,
      paymentCollectedAt: payTimestamp,
      source: "counter",
      note: ""
    });
    close();
  }

  const totalItemCount = useMemo(() => items.reduce((s, i) => s + i.quantity, 0), [items]);

  return (
    <div className="modal-backdrop">
      <form className="counter-modal" onSubmit={submit}>
        <header className="counter-modal-header">
          <div>
            <span className="kicker">WALK-IN</span>
            <h2>New counter order</h2>
          </div>
          <button type="button" className="counter-close-btn" onClick={close} aria-label="Close modal">
            <X size={20} />
          </button>
        </header>

        <div className="counter-customer-section">
          <div className="counter-customer-grid">
            <label className="field">
              Customer name
              <input
                name="name"
                required
                placeholder="Name or table number"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label className="field" style={{ opacity: noPhone ? 0.6 : 1 }}>
              Phone number
              <input
                name="phone"
                type="tel"
                required={!noPhone}
                disabled={noPhone}
                value={noPhone ? "" : phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder={noPhone ? "Optional" : "e.g. 9876543210"}
                pattern={!noPhone ? "[6-9][0-9]{9}" : undefined}
                title="Please enter a valid 10-digit Indian phone number starting with 6, 7, 8 or 9."
              />
            </label>
          </div>

          {matchedCustomer && (
            <div className="counter-customer-match">
              ✓ Existing customer account found: "{matchedCustomer.name}". Order will link to their profile.
            </div>
          )}

          <div className="counter-checkboxes-row">
            <label className="counter-checkbox-label">
              <input
                type="checkbox"
                checked={noPhone}
                onChange={(e) => setNoPhone(e.target.checked)}
              />
              <span>Customer doesn't want to provide a phone number</span>
            </label>
            <label className="counter-checkbox-label highlight">
              <input
                type="checkbox"
                checked={isPaidImmediately}
                onChange={(e) => setIsPaidImmediately(e.target.checked)}
              />
              <span>Mark cash collected immediately (Paid)</span>
            </label>
          </div>
        </div>

        <div className="counter-body">
          <div className="counter-menu-area">
            <div className="counter-section-title">
              <h3>Available Menu</h3>
              <span className="counter-badge">{menu.length} items</span>
            </div>
            <div className="counter-menu-grid">
              {menu.map((item) => {
                const isAvailable = checkCanAddQuantity(item, 1);
                const itemQty = getItemCartQty(item.id);
                const hasAddons = Boolean(item.addons && item.addons.length > 0);

                return (
                  <div
                    key={item.id}
                    className={`counter-menu-card ${itemQty > 0 ? "selected" : ""} ${!isAvailable ? "disabled" : ""}`}
                  >
                    <div className="counter-menu-card-header">
                      <span className="counter-menu-card-name">{item.name}</span>
                      {hasAddons && <span className="counter-addon-badge">Add-ons</span>}
                    </div>
                    <div className="counter-menu-card-meta">
                      <span className="counter-menu-card-price">{money(item.price)}</span>
                      {!isAvailable && <span className="counter-outofstock">Out of Stock</span>}
                    </div>

                    <div className="counter-menu-card-actions">
                      {itemQty === 0 ? (
                        <button
                          type="button"
                          className="counter-add-btn"
                          onClick={() => handleItemClick(item)}
                          disabled={!isAvailable}
                        >
                          <Plus size={15} />
                          <span>Add</span>
                        </button>
                      ) : (
                        <div className="counter-item-qty-control">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleMenuDecrement(item);
                            }}
                            aria-label="Decrease quantity"
                          >
                            <Minus size={14} />
                          </button>
                          <span className="counter-item-qty">{itemQty}</span>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleItemClick(item);
                            }}
                            disabled={!isAvailable}
                            aria-label="Increase quantity"
                          >
                            <Plus size={14} />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="counter-cart-area">
            <div className="counter-section-title">
              <h3>Current Order</h3>
              <span className={`counter-badge ${totalItemCount > 0 ? "accent" : ""}`}>
                {totalItemCount} {totalItemCount === 1 ? "item" : "items"}
              </span>
            </div>

            {items.length === 0 ? (
              <div className="counter-cart-empty">
                <div className="counter-empty-icon">☕</div>
                <p className="counter-empty-title">No items selected</p>
                <p className="counter-empty-sub">Choose items from the menu to build the order.</p>
              </div>
            ) : (
              <div className="counter-cart-items-list">
                {items.map((i) => (
                  <div key={i.cartItemId} className="counter-cart-item">
                    <div className="counter-cart-item-header">
                      <span className="counter-cart-item-name">{i.name}</span>
                      <span className="counter-cart-item-price">{money(getItemPrice(i) * i.quantity)}</span>
                    </div>

                    {i.selectedAddons && i.selectedAddons.length > 0 && (
                      <div className="counter-cart-item-addons">
                        {i.selectedAddons.map((sa) => (
                          <span key={sa.addonId} className="counter-cart-addon-chip">
                            + {sa.name} {sa.quantity > 1 ? `(${sa.quantity}x)` : ""} · {money(sa.price * sa.quantity)}
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="counter-cart-item-footer">
                      <span className="counter-cart-item-unitprice">
                        {money(getItemPrice(i))} each
                      </span>
                      <div className="counter-cart-item-actions">
                        <div className="counter-item-qty-control">
                          <button type="button" onClick={() => changeItemQty(i, -1)}>
                            <Minus size={13} />
                          </button>
                          <span className="counter-item-qty">{i.quantity}</span>
                          <button type="button" onClick={() => changeItemQty(i, 1)}>
                            <Plus size={13} />
                          </button>
                        </div>
                        <button
                          type="button"
                          className="counter-remove-item-btn"
                          onClick={() => changeItemQty(i, -i.quantity)}
                          title="Remove item"
                          aria-label="Remove item"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="counter-footer">
          <div className="counter-total-box">
            <span className="counter-total-label">Total Amount</span>
            <span className="counter-total-value">{money(total)}</span>
          </div>
          <button
            type="submit"
            className="primary-button counter-submit-btn"
            disabled={items.length === 0}
          >
            Create order {totalItemCount > 0 ? `(${totalItemCount})` : ""}
          </button>
        </div>
      </form>

      {customizingItem && (
        <CustomizeModal
          item={customizingItem}
          close={() => setCustomizingItem(null)}
          onAdd={handleCustomizationAdd}
          addonsList={addons}
        />
      )}
    </div>
  );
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
    <div className="modal-backdrop" style={{ zIndex: 2000 }}>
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
            Add to Order
          </button>
        </div>
      </form>
    </div>
  );
}

function RestrictedNamesManager() {
  const { restrictedWords, addRestrictedWord, updateRestrictedWord, deleteRestrictedWord } = useStore();
  const [newWord, setNewWord] = useState("");
  const [editingWord, setEditingWord] = useState<string | null>(null);
  const [editText, setEditText] = useState("");

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!newWord.trim()) return;
    addRestrictedWord(newWord.trim());
    setNewWord("");
  }

  function handleSaveEdit(oldWord: string) {
    if (!editText.trim()) return;
    updateRestrictedWord(oldWord, editText.trim());
    setEditingWord(null);
    setEditText("");
  }

  function handleDelete(word: string) {
    const ok = window.confirm(`Are you sure you want to unblock the word/phrase "${word}"?`);
    if (ok) {
      deleteRestrictedWord(word);
    }
  }

  return (
    <section className="admin-menu-section" style={{ display: "grid", gap: "24px" }}>
      <div className="admin-menu-header" style={{ borderBottom: "1px solid var(--line)", paddingBottom: "16px", marginBottom: "10px" }}>
        <div>
          <h2>Restricted Names</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "14px" }}>
            {restrictedWords.length} blocked words/phrases in the database
          </p>
        </div>
      </div>

      <div className="two-column" style={{ gap: "30px", alignItems: "start" }}>
        {/* Form to add new restricted word */}
        <form onSubmit={handleAdd} className="panel" style={{ display: "grid", gap: "14px", padding: "20px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "18px", margin: 0 }}>Add Blocked Word</h3>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
            Enter a word or phrase that customers should not be allowed to use in their names. Comparisons are case-insensitive.
          </p>
          <label className="field" style={{ margin: 0 }}>
            Word or phrase
            <input
              type="text"
              required
              placeholder="e.g. spam"
              value={newWord}
              onChange={e => setNewWord(e.target.value)}
            />
          </label>
          <button className="primary-button" type="submit" style={{ justifyContent: "center" }}>
            <Plus size={16} /> Block Word
          </button>
        </form>

        {/* List of blocked words */}
        <div className="panel" style={{ padding: "20px", display: "grid", gap: "14px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "18px", margin: 0 }}>Current Blocklist</h3>
          
          {restrictedWords.length === 0 ? (
            <div style={{ padding: "30px", textAlign: "center", border: "1px dashed var(--line)", borderRadius: "6px" }}>
              <p style={{ margin: 0, color: "var(--muted)" }}>No restricted words configured.</p>
            </div>
          ) : (
            <div style={{ maxHeight: "400px", overflowY: "auto", border: "1px solid var(--line)", borderRadius: "6px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                <thead>
                  <tr style={{ background: "var(--cream)", borderBottom: "1px solid var(--line)" }}>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Blocked Word / Phrase</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)", width: "120px", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {restrictedWords.map(word => {
                    const isEditing = editingWord === word;
                    return (
                      <tr key={word} style={{ borderBottom: "1px solid var(--line)", transition: "background 0.2s" }}>
                        <td style={{ padding: "12px 16px" }}>
                          {isEditing ? (
                            <input
                              type="text"
                              value={editText}
                              onChange={e => setEditText(e.target.value)}
                              className="field"
                              style={{ width: "100%", margin: 0, padding: "6px 10px" }}
                              required
                            />
                          ) : (
                            <span style={{ fontFamily: "monospace", background: "#f8f9fa", padding: "3px 6px", borderRadius: "4px", color: "#c0392b", fontWeight: "bold" }}>
                              {word}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          {isEditing ? (
                            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                              <button
                                type="button"
                                title="Save"
                                onClick={() => handleSaveEdit(word)}
                                style={{ background: "#277b48", border: 0, color: "white", padding: "6px 10px", borderRadius: "4px", cursor: "pointer", display: "inline-flex", alignItems: "center" }}
                              >
                                <Save size={14} />
                              </button>
                              <button
                                type="button"
                                title="Cancel"
                                onClick={() => {
                                  setEditingWord(null);
                                  setEditText("");
                                }}
                                style={{ background: "#7f8c8d", border: 0, color: "white", padding: "6px 10px", borderRadius: "4px", cursor: "pointer", display: "inline-flex", alignItems: "center" }}
                              >
                                <X size={14} />
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                              <button
                                type="button"
                                title="Edit"
                                onClick={() => {
                                  setEditingWord(word);
                                  setEditText(word);
                                }}
                                style={{ background: "transparent", border: "1px solid var(--line)", padding: "6px 10px", borderRadius: "4px", cursor: "pointer", display: "inline-flex", alignItems: "center", color: "var(--ink)" }}
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                title="Delete"
                                onClick={() => handleDelete(word)}
                                style={{ background: "transparent", border: "1px solid #f1deda", padding: "6px 10px", borderRadius: "4px", cursor: "pointer", display: "inline-flex", alignItems: "center", color: "#c0392b" }}
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
function AddonsManager() {
  const { addons, addAddon, updateAddon, deleteAddon } = useStore();
  const [newName, setNewName] = useState("");
  const [newPrice, setNewPrice] = useState("");
  
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editPrice, setEditPrice] = useState("");

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newPrice) return;
    addAddon(newName.trim(), Number(newPrice));
    setNewName("");
    setNewPrice("");
  }

  function handleSaveEdit(id: string) {
    if (!editName.trim() || !editPrice) return;
    updateAddon(id, editName.trim(), Number(editPrice));
    setEditingId(null);
    setEditName("");
    setEditPrice("");
  }

  function handleDelete(id: string, name: string) {
    const ok = window.confirm(`Are you sure you want to delete the add-on "${name}"? This will remove it from all menu configurations.`);
    if (ok) {
      deleteAddon(id);
    }
  }

  return (
    <section className="admin-menu-section" style={{ display: "grid", gap: "24px" }}>
      <div className="admin-menu-header" style={{ borderBottom: "1px solid var(--line)", paddingBottom: "16px", marginBottom: "10px" }}>
        <div>
          <h2>Menu Add-ons</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "14px" }}>
            {addons.length} customizable add-ons in the database
          </p>
        </div>
      </div>

      <div className="two-column" style={{ gap: "30px", alignItems: "start" }}>
        {/* Form to add new add-on */}
        <form onSubmit={handleAdd} className="panel" style={{ display: "grid", gap: "14px", padding: "20px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "18px", margin: 0 }}>Create Add-on</h3>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
            Create a custom ingredient or service that customers can add to their orders in varying quantities.
          </p>
          <label className="field" style={{ margin: 0 }}>
            Add-on name
            <input
              type="text"
              required
              placeholder="e.g. Extra Whipped Cream"
              value={newName}
              onChange={e => setNewName(e.target.value)}
            />
          </label>
          <label className="field" style={{ margin: 0 }}>
            Price (₹)
            <input
              type="number"
              required
              min="0"
              placeholder="e.g. 35"
              value={newPrice}
              onChange={e => setNewPrice(e.target.value)}
            />
          </label>
          <button className="primary-button" type="submit" style={{ justifyContent: "center" }}>
            <Plus size={16} /> Create Add-on
          </button>
        </form>

        {/* List of add-ons */}
        <div className="panel" style={{ padding: "20px", display: "grid", gap: "14px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "18px", margin: 0 }}>Current Add-ons</h3>
          
          {addons.length === 0 ? (
            <div style={{ padding: "30px", textAlign: "center", border: "1px dashed var(--line)", borderRadius: "6px" }}>
              <p style={{ margin: 0, color: "var(--muted)" }}>No add-ons configured.</p>
            </div>
          ) : (
            <div style={{ maxHeight: "400px", overflowY: "auto", border: "1px solid var(--line)", borderRadius: "6px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                <thead>
                  <tr style={{ background: "var(--cream)", borderBottom: "1px solid var(--line)" }}>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Add-on Name</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)", width: "100px" }}>Price</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)", width: "160px", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {addons.map(addon => {
                    const isEditing = editingId === addon.id;
                    return (
                      <tr key={addon.id} style={{ borderBottom: "1px solid var(--line)", transition: "background 0.2s" }}>
                        <td style={{ padding: "12px 16px" }}>
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={e => setEditName(e.target.value)}
                              className="field"
                              style={{ width: "100%", padding: "4px 8px" }}
                            />
                          ) : (
                            addon.name
                          )}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          {isEditing ? (
                            <input
                              type="number"
                              value={editPrice}
                              onChange={e => setEditPrice(e.target.value)}
                              className="field"
                              style={{ width: "80px", padding: "4px 8px" }}
                            />
                          ) : (
                            money(addon.price)
                          )}
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          {isEditing ? (
                            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                              <button
                                onClick={() => handleSaveEdit(addon.id)}
                                style={{ background: "transparent", border: 0, color: "#277b48", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                              >
                                <Save size={15} /> Save
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                style={{ background: "transparent", border: 0, color: "var(--muted)", cursor: "pointer" }}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: "12px", justifyContent: "flex-end" }}>
                              <button
                                onClick={() => {
                                  setEditingId(addon.id);
                                  setEditName(addon.name);
                                  setEditPrice(String(addon.price));
                                }}
                                style={{ background: "transparent", border: 0, color: "var(--orange)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                              >
                                <Edit size={14} /> Edit
                              </button>
                              <button
                                onClick={() => handleDelete(addon.id, addon.name)}
                                style={{ background: "transparent", border: 0, color: "#c0392b", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function InventoryManager() {
  const { inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem, adjustStock } = useStore();
  
  const [newName, setNewName] = useState("");
  const [newQty, setNewQty] = useState("");
  const [newUnit, setNewUnit] = useState("pcs");

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editQty, setEditQty] = useState("");
  const [editUnit, setEditUnit] = useState("");

  function handleAdd(e: FormEvent) {
    e.preventDefault();
    if (!newName.trim() || !newQty || !newUnit.trim()) return;
    addInventoryItem({
      name: newName.trim(),
      quantity: Number(newQty),
      unit: newUnit.trim(),
    });
    setNewName("");
    setNewQty("");
    setNewUnit("pcs");
  }

  function handleSaveEdit(id: string) {
    if (!editName.trim() || !editQty || !editUnit.trim()) return;
    updateInventoryItem(id, {
      name: editName.trim(),
      quantity: Number(editQty),
      unit: editUnit.trim()
    });
    setEditingId(null);
    setEditName("");
    setEditQty("");
    setEditUnit("");
  }

  function handleDelete(id: string, name: string) {
    const ok = window.confirm(`Are you sure you want to delete the inventory item "${name}"? This will unlink it from any menu items.`);
    if (ok) {
      deleteInventoryItem(id);
    }
  }

  return (
    <section className="admin-menu-section" style={{ display: "grid", gap: "24px" }}>
      <div className="admin-menu-header" style={{ borderBottom: "1px solid var(--line)", paddingBottom: "16px", marginBottom: "10px" }}>
        <div>
          <h2>Cafe Inventory</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "14px" }}>
            {inventory.length} ingredients/items in the database
          </p>
        </div>
      </div>

      <div className="two-column" style={{ gap: "30px", alignItems: "start" }}>
        {/* Form to add new inventory item */}
        <form onSubmit={handleAdd} className="panel" style={{ display: "grid", gap: "14px", padding: "20px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "18px", margin: 0 }}>Create Inventory Item</h3>
          <p style={{ fontSize: "13px", color: "var(--muted)", margin: 0 }}>
            Add ingredients or supplies. Linked menu items will automatically become out of stock if these reach zero.
          </p>
          <label className="field" style={{ margin: 0 }}>
            Item/Ingredient name
            <input
              type="text"
              required
              placeholder="e.g. Oat Milk"
              value={newName}
              onChange={e => setNewName(e.target.value)}
            />
          </label>
          <div className="field-grid" style={{ gap: "12px", margin: 0 }}>
            <label className="field" style={{ margin: 0 }}>
              Initial Quantity
              <input
                type="number"
                step="any"
                required
                min="0"
                placeholder="e.g. 10"
                value={newQty}
                onChange={e => setNewQty(e.target.value)}
              />
            </label>
            <label className="field" style={{ margin: 0 }}>
              Unit
              <input
                type="text"
                required
                placeholder="e.g. kg, L, pcs, bottle"
                value={newUnit}
                onChange={e => setNewUnit(e.target.value)}
              />
            </label>
          </div>
          <button className="primary-button" type="submit" style={{ justifyContent: "center" }}>
            <Plus size={16} /> Create Item
          </button>
        </form>

        {/* List of inventory items */}
        <div className="panel" style={{ padding: "20px", display: "grid", gap: "14px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "18px", margin: 0 }}>Current Stock</h3>
          
          {inventory.length === 0 ? (
            <div style={{ padding: "30px", textAlign: "center", border: "1px dashed var(--line)", borderRadius: "6px" }}>
              <p style={{ margin: 0, color: "var(--muted)" }}>No inventory items configured.</p>
            </div>
          ) : (
            <div style={{ maxHeight: "500px", overflowY: "auto", border: "1px solid var(--line)", borderRadius: "6px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
                <thead>
                  <tr style={{ background: "var(--cream)", borderBottom: "1px solid var(--line)" }}>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Ingredient Name</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)", width: "120px" }}>Stock Level</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)", width: "260px", textAlign: "right" }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {inventory.map(item => {
                    const isEditing = editingId === item.id;
                    const isOutOfStock = item.quantity === 0;
                    return (
                      <tr key={item.id} style={{ borderBottom: "1px solid var(--line)", transition: "background 0.2s", background: isOutOfStock ? "#fdf2f2" : "transparent" }}>
                        <td style={{ padding: "12px 16px" }}>
                          {isEditing ? (
                            <input
                              type="text"
                              value={editName}
                              onChange={e => setEditName(e.target.value)}
                              className="field"
                              style={{ width: "100%", padding: "4px 8px" }}
                            />
                          ) : (
                            <span style={{ fontWeight: isOutOfStock ? "600" : "normal" }}>
                              {item.name} {isOutOfStock && <span style={{ color: "#c0392b", fontSize: "11px", fontWeight: "bold", background: "#fdf2f2", padding: "2px 6px", borderRadius: "4px", marginLeft: "8px", border: "1px solid #f8b4b4" }}>OUT OF STOCK</span>}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          {isEditing ? (
                            <div style={{ display: "flex", gap: "6px" }}>
                              <input
                                type="number"
                                step="any"
                                value={editQty}
                                onChange={e => setEditQty(e.target.value)}
                                className="field"
                                style={{ width: "65px", padding: "4px 8px" }}
                              />
                              <input
                                type="text"
                                value={editUnit}
                                onChange={e => setEditUnit(e.target.value)}
                                className="field"
                                style={{ width: "55px", padding: "4px 8px" }}
                              />
                            </div>
                          ) : (
                            <span>{item.quantity} {item.unit}</span>
                          )}
                        </td>
                        <td style={{ padding: "12px 16px", textAlign: "right" }}>
                          {isEditing ? (
                            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end" }}>
                              <button
                                onClick={() => handleSaveEdit(item.id)}
                                style={{ background: "transparent", border: 0, color: "#277b48", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                              >
                                <Save size={15} /> Save
                              </button>
                              <button
                                onClick={() => setEditingId(null)}
                                style={{ background: "transparent", border: 0, color: "var(--muted)", cursor: "pointer" }}
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <div style={{ display: "flex", gap: "8px", justifyContent: "flex-end", alignItems: "center" }}>
                              {/* Stock adjustment +/- buttons */}
                              <div style={{ display: "flex", gap: "2px", border: "1px solid var(--line)", borderRadius: "4px", overflow: "hidden", marginRight: "8px" }}>
                                <button
                                  onClick={() => adjustStock(item.id, -1)}
                                  style={{ padding: "4px 8px", background: "var(--cream)", border: 0, cursor: "pointer", borderRight: "1px solid var(--line)", fontWeight: "bold" }}
                                  title="Decrease stock by 1"
                                >
                                  -1
                                </button>
                                <button
                                  onClick={() => adjustStock(item.id, 1)}
                                  style={{ padding: "4px 8px", background: "var(--cream)", border: 0, cursor: "pointer", fontWeight: "bold" }}
                                  title="Increase stock by 1"
                                >
                                  +1
                                </button>
                              </div>

                              <button
                                onClick={() => {
                                  setEditingId(item.id);
                                  setEditName(item.name);
                                  setEditQty(String(item.quantity));
                                  setEditUnit(item.unit);
                                }}
                                style={{ background: "transparent", border: 0, color: "var(--orange)", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                              >
                                <Edit size={14} /> Edit
                              </button>
                              <button
                                onClick={() => handleDelete(item.id, item.name)}
                                style={{ background: "transparent", border: 0, color: "#c0392b", cursor: "pointer", display: "inline-flex", alignItems: "center", gap: "4px" }}
                              >
                                <Trash2 size={14} /> Delete
                              </button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}

function BusinessSummaryModal({
  close,
  stats,
}: {
  close: () => void;
  stats: {
    totalOrders: number;
    completedOrders: number;
    cancelledByCustomer: number;
    cancelledByCafe: number;
    totalCancelled: number;
    ordersInProgress: number;
    totalRevenue: number;
    cashPaymentTotal: number;
    onlinePaymentTotal: number;
    averageOrderValue: number;
    totalReturn: number;
    totalReturnCash: number;
    totalReturnOnline: number;
  };
}) {
  return (
    <div className="modal-backdrop" onClick={close}>
      <div className="business-summary-modal" onClick={e => e.stopPropagation()}>
        <header className="modal-header">
          <div>
            <span className="kicker">REAL-TIME PERFORMANCE</span>
            <h2 style={{ margin: "4px 0 0", fontFamily: "Playfair Display, serif", fontSize: "24px" }}>Today's Business Summary</h2>
          </div>
          <button type="button" className="modal-close-btn" onClick={close} aria-label="Close modal">
            <X size={20} />
          </button>
        </header>

        <div className="business-summary-modal-body">
          <div className="business-summary-grid">
          {/* Column 1: Order volume metrics */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ fontFamily: "Playfair Display", fontSize: "20px", margin: "0 0 4px", color: "var(--ink)", display: "flex", alignItems: "center", gap: "8px" }}>
              <Activity size={20} style={{ color: "var(--orange)" }} /> Order Volume
            </h3>
            
            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Orders</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--ink)", marginTop: "4px" }}>{stats.totalOrders}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "var(--cream)", display: "grid", placeItems: "center", color: "var(--ink)" }}>
                <Activity size={18} />
              </div>
            </div>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Completed Orders</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "#277b48", marginTop: "4px" }}>{stats.completedOrders}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#dcefe3", display: "grid", placeItems: "center", color: "#277b48" }}>
                <CheckCircle2 size={18} />
              </div>
            </div>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Orders in Progress</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "#d35400", marginTop: "4px" }}>{stats.ordersInProgress}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#fef5e7", display: "grid", placeItems: "center", color: "#d35400" }}>
                <Hourglass size={18} />
              </div>
            </div>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Cancelled Orders</span>
                  <div style={{ fontSize: "24px", fontWeight: 700, color: "#c0392b", marginTop: "4px" }}>{stats.totalCancelled}</div>
                </div>
                <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#fdf2f2", display: "grid", placeItems: "center", color: "#c0392b" }}>
                  <XCircle size={18} />
                </div>
              </div>
              
              <div style={{ borderTop: "1px dashed var(--line)", paddingTop: "8px", marginTop: "4px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", fontSize: "12px" }}>
                <div>
                  <span style={{ color: "var(--muted)" }}>By Customer:</span>
                  <strong style={{ marginLeft: "4px", color: "var(--ink)" }}>{stats.cancelledByCustomer}</strong>
                </div>
                <div>
                  <span style={{ color: "var(--muted)" }}>By Cafe:</span>
                  <strong style={{ marginLeft: "4px", color: "var(--ink)" }}>{stats.cancelledByCafe}</strong>
                </div>
              </div>
            </div>
          </div>

          {/* Column 2: Financial metrics */}
          <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
            <h3 style={{ fontFamily: "Playfair Display", fontSize: "20px", margin: "0 0 4px", color: "var(--ink)", display: "flex", alignItems: "center", gap: "8px" }}>
              <TrendingUp size={20} style={{ color: "var(--orange)" }} /> Financial Summary
            </h3>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Revenue</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--ink)", marginTop: "4px" }}>{money(stats.totalRevenue)}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "var(--cream)", display: "grid", placeItems: "center", color: "var(--ink)" }}>
                <TrendingUp size={18} />
              </div>
            </div>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Cash Payments</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--ink)", marginTop: "4px" }}>{money(stats.cashPaymentTotal)}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "var(--cream)", display: "grid", placeItems: "center", color: "var(--ink)" }}>
                <Wallet size={18} />
              </div>
            </div>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Online Payments (UPI)</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--ink)", marginTop: "4px" }}>{money(stats.onlinePaymentTotal)}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "var(--cream)", display: "grid", placeItems: "center", color: "var(--ink)" }}>
                <CreditCard size={18} />
              </div>
            </div>

            <div style={{ background: "var(--paper)", border: "1px solid var(--line)", padding: "16px", borderRadius: "8px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <div>
                <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Average Order Value</span>
                <div style={{ fontSize: "24px", fontWeight: 700, color: "var(--ink)", marginTop: "4px" }}>{money(Number(stats.averageOrderValue.toFixed(2)))}</div>
              </div>
              <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "var(--cream)", display: "grid", placeItems: "center", color: "var(--ink)" }}>
                <BarChart3 size={18} />
              </div>
            </div>

            <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "16px", borderRadius: "8px", display: "flex", flexDirection: "column", gap: "8px" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <div>
                  <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Return (Refund)</span>
                  <div style={{ fontSize: "24px", fontWeight: 700, color: "#c0392b", marginTop: "4px" }}>{money(stats.totalReturn)}</div>
                </div>
                <div style={{ width: "40px", height: "40px", borderRadius: "50%", background: "#fdf2f2", display: "grid", placeItems: "center", color: "#c0392b" }}>
                  <XCircle size={18} />
                </div>
              </div>
              
              <div style={{ borderTop: "1px dashed #f8b4b4", paddingTop: "8px", marginTop: "4px", display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", fontSize: "12px" }}>
                <div>
                  <span style={{ color: "#7b241c" }}>Return Cash:</span>
                  <strong style={{ marginLeft: "4px", color: "var(--ink)" }}>{money(stats.totalReturnCash)}</strong>
                </div>
                <div>
                  <span style={{ color: "#7b241c" }}>Return Online:</span>
                  <strong style={{ marginLeft: "4px", color: "var(--ink)" }}>{money(stats.totalReturnOnline)}</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="business-summary-modal-footer">
        <button 
          type="button" 
          className="admin-menu-modal-btn primary" 
          onClick={close}
          style={{ minWidth: "140px" }}
        >
          Close Report
        </button>
      </div>
    </div>
  </div>
  );
}

function ReportsDashboard() {
  const { orders } = useStore();
  const [filterType, setFilterType] = useState<"today" | "week" | "month" | "custom">("today");
  const [startDate, setStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [endDate, setEndDate] = useState(new Date().toISOString().split("T")[0]);

  const rangeLabel = useMemo(() => {
    if (filterType === "today") return "Today";
    if (filterType === "week") return "This Week";
    if (filterType === "month") return "This Month";
    return `Custom (${startDate} to ${endDate})`;
  }, [filterType, startDate, endDate]);

  const filteredOrders = useMemo(() => {
    const now = new Date();
    let start = new Date();
    let end = new Date();

    if (filterType === "today") {
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (filterType === "week") {
      const day = start.getDay();
      const diff = start.getDate() - day + (day === 0 ? -6 : 1);
      start.setDate(diff);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (filterType === "month") {
      start.setDate(1);
      start.setHours(0, 0, 0, 0);
      end.setHours(23, 59, 59, 999);
    } else if (filterType === "custom") {
      if (startDate) {
        start = new Date(startDate);
        start.setHours(0, 0, 0, 0);
      } else {
        start = new Date(0);
      }
      if (endDate) {
        end = new Date(endDate);
        end.setHours(23, 59, 59, 999);
      } else {
        end = new Date();
      }
    }

    return orders.filter(order => {
      const d = new Date(order.createdAt);
      return d >= start && d <= end;
    }).sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [orders, filterType, startDate, endDate]);

  const stats = useMemo(() => {
    const totalOrders = filteredOrders.length;
    const completedOrders = filteredOrders.filter(o => o.status === "completed").length;
    const cancelledOrders = filteredOrders.filter(o => o.status === "cancelled").length;
    const ordersInProgress = filteredOrders.filter(o => !["completed", "cancelled"].includes(o.status)).length;

    const activeOrders = filteredOrders.filter(o => o.status !== "cancelled");
    const grossRevenue = filteredOrders.reduce((sum, o) => sum + o.total, 0);
    const refundedAmount = filteredOrders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus)).reduce((sum, o) => sum + o.total, 0);
    
    const cashOrders = filteredOrders.filter(o => o.paymentStatus === "cash_collected").length;
    const cashRevenue = filteredOrders.filter(o => o.paymentStatus === "cash_collected").reduce((sum, o) => sum + o.total, 0);

    const onlineOrders = filteredOrders.filter(o => o.paymentStatus === "online_paid").length;
    const onlineRevenue = filteredOrders.filter(o => o.paymentStatus === "online_paid").reduce((sum, o) => sum + o.total, 0);

    const netRevenue = cashRevenue + onlineRevenue;

    const paidOrders = filteredOrders.filter(o => ["cash_collected", "online_paid"].includes(o.paymentStatus));
    const averageOrderValue = paidOrders.length > 0 ? netRevenue / paidOrders.length : 0;

    const activeTotals = activeOrders.map(o => o.total);
    const highestOrderValue = activeTotals.length > 0 ? Math.max(...activeTotals) : 0;
    const lowestOrderValue = activeTotals.length > 0 ? Math.min(...activeTotals) : 0;

    const totalRefundedOrders = filteredOrders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus)).length;
    const refundCustomer = filteredOrders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus) && o.cancelledBy === "customer").reduce((sum, o) => sum + o.total, 0);
    const refundCafe = filteredOrders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus) && o.cancelledBy === "cafe").reduce((sum, o) => sum + o.total, 0);

    const totalReturnCash = filteredOrders.filter(o => o.paymentStatus === "cash_refunded").reduce((sum, o) => sum + o.total, 0);
    const totalReturnOnline = filteredOrders.filter(o => o.paymentStatus === "online_refunded").reduce((sum, o) => sum + o.total, 0);
    const totalReturn = totalReturnCash + totalReturnOnline;

    return {
      totalOrders,
      completedOrders,
      cancelledOrders,
      ordersInProgress,
      grossRevenue,
      netRevenue,
      cashOrders,
      cashRevenue,
      onlineOrders,
      onlineRevenue,
      averageOrderValue,
      highestOrderValue,
      lowestOrderValue,
      totalRefundedOrders,
      refundedAmount,
      refundCustomer,
      refundCafe,
      totalReturn,
      totalReturnCash,
      totalReturnOnline
    };
  }, [filteredOrders]);

  const handleExport = async () => {
    await exportOrderReportToExcel(filteredOrders, rangeLabel);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "32px", animation: "menuCardFadeIn 0.3s ease" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <h2 style={{ fontFamily: "Playfair Display", fontSize: "32px", margin: 0, color: "var(--ink)" }}>Business Reports & Analytics</h2>
          <p style={{ margin: "4px 0 0", color: "var(--muted)", fontSize: "14px" }}>Analyze sales performance, payment channels, and cancellations.</p>
        </div>
        <button 
          onClick={handleExport}
          className="primary-button"
          style={{ display: "flex", alignItems: "center", gap: "10px", padding: "12px 20px" }}
        >
          <Download size={18} /> Export Excel (.xlsx)
        </button>
      </div>

      <div className="panel" style={{ padding: "20px", display: "flex", flexDirection: "column", gap: "16px", borderRadius: "8px" }}>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
          <span style={{ fontSize: "13px", fontWeight: "600", marginRight: "12px" }}>Timeframe:</span>
          {(["today", "week", "month", "custom"] as const).map(type => (
            <button
              key={type}
              onClick={() => setFilterType(type)}
              style={{
                border: "1px solid var(--line)",
                padding: "8px 16px",
                borderRadius: "20px",
                fontSize: "13px",
                fontWeight: "600",
                background: filterType === type ? "var(--ink)" : "white",
                color: filterType === type ? "white" : "var(--muted)",
                transition: "all 0.15s ease",
                cursor: "pointer"
              }}
            >
              {type === "today" && "Today"}
              {type === "week" && "This Week"}
              {type === "month" && "This Month"}
              {type === "custom" && "Custom Range"}
            </button>
          ))}
        </div>

        {filterType === "custom" && (
          <div style={{ display: "flex", gap: "16px", flexWrap: "wrap", alignItems: "center", borderTop: "1px dashed var(--line)", paddingTop: "16px", marginTop: "4px" }}>
            <label className="field" style={{ margin: 0, display: "inline-grid", gap: "6px" }}>
              Start Date
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                style={{ padding: "8px 12px", border: "1px solid var(--line)", borderRadius: "4px", fontSize: "13px", width: "160px" }}
              />
            </label>
            <label className="field" style={{ margin: 0, display: "inline-grid", gap: "6px" }}>
              End Date
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                style={{ padding: "8px 12px", border: "1px solid var(--line)", borderRadius: "4px", fontSize: "13px", width: "160px" }}
              />
            </label>
          </div>
        )}
      </div>

      <div>
        <h3 style={{ fontFamily: "Playfair Display", fontSize: "22px", margin: "0 0 16px", color: "var(--ink)" }}>Core Sales & Volumes</h3>
        <div className="reports-metrics-grid">
          
          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Orders</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{stats.totalOrders}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Placed in period</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Completed Orders</span>
            <b style={{ display: "block", fontSize: "28px", color: "#277b48", marginTop: "6px" }}>{stats.completedOrders}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Fulfilled sales</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Orders in Progress</span>
            <b style={{ display: "block", fontSize: "28px", color: "#d35400", marginTop: "6px" }}>{stats.ordersInProgress}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Active on board</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Cancelled Orders</span>
            <b style={{ display: "block", fontSize: "28px", color: "#c0392b", marginTop: "6px" }}>{stats.cancelledOrders}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Customer + Cafe</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Gross Revenue</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.grossRevenue)}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>All placed value</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px", borderLeft: "4px solid #277b48" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Net Revenue</span>
            <b style={{ display: "block", fontSize: "28px", color: "#277b48", marginTop: "6px" }}>{money(stats.netRevenue)}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Excluding cancellations</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Cash Sales</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.cashRevenue)}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>{stats.cashOrders} cash orders</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Online UPI Sales</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.onlineRevenue)}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>{stats.onlineOrders} online orders</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Average Order Value</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(Number(stats.averageOrderValue.toFixed(2)))}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Per active order</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Highest Order Value</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.highestOrderValue)}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Max active single order</span>
          </div>

          <div style={{ background: "white", border: "1px solid var(--line)", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "var(--muted)", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Lowest Order Value</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.lowestOrderValue)}</b>
            <span style={{ fontSize: "11px", color: "var(--muted)", marginTop: "4px", display: "block" }}>Min active single order</span>
          </div>

        </div>
      </div>

      <div>
        <h3 style={{ fontFamily: "Playfair Display", fontSize: "22px", margin: "0 0 16px", color: "#c0392b" }}>Refund & Return Analytics</h3>
        <div className="reports-metrics-grid">

          <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Refunded Orders</span>
            <b style={{ display: "block", fontSize: "28px", color: "#c0392b", marginTop: "6px" }}>{stats.totalRefundedOrders}</b>
            <span style={{ fontSize: "11px", color: "#7b241c", marginTop: "4px", display: "block" }}>Cancelled transactions</span>
          </div>

          <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Return (Refund)</span>
            <b style={{ display: "block", fontSize: "28px", color: "#c0392b", marginTop: "6px" }}>{money(stats.totalReturn)}</b>
            <span style={{ fontSize: "11px", color: "#7b241c", marginTop: "4px", display: "block" }}>Value of all cancellations</span>
          </div>

          <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Return Cash</span>
            <b style={{ display: "block", fontSize: "28px", color: "#c0392b", marginTop: "6px" }}>{money(stats.totalReturnCash)}</b>
            <span style={{ fontSize: "11px", color: "#7b241c", marginTop: "4px", display: "block" }}>Cancelled cash orders</span>
          </div>

          <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Total Return Online</span>
            <b style={{ display: "block", fontSize: "28px", color: "#c0392b", marginTop: "6px" }}>{money(stats.totalReturnOnline)}</b>
            <span style={{ fontSize: "11px", color: "#7b241c", marginTop: "4px", display: "block" }}>Cancelled online/UPI orders</span>
          </div>

          <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Cancelled by Customer</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.refundCustomer)}</b>
            <span style={{ fontSize: "11px", color: "#7b241c", marginTop: "4px", display: "block" }}>Customer self-cancellations</span>
          </div>

          <div style={{ background: "#fdf2f2", border: "1px solid #f8b4b4", padding: "20px", borderRadius: "8px" }}>
            <span style={{ fontSize: "12px", color: "#7b241c", fontWeight: "600", textTransform: "uppercase", letterSpacing: "0.05em" }}>Cancelled by Cafe</span>
            <b style={{ display: "block", fontSize: "28px", color: "var(--ink)", marginTop: "6px" }}>{money(stats.refundCafe)}</b>
            <span style={{ fontSize: "11px", color: "#7b241c", marginTop: "4px", display: "block" }}>Cafe staff-cancellations</span>
          </div>

        </div>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
          <h3 style={{ fontFamily: "Playfair Display", fontSize: "22px", margin: 0, color: "var(--ink)" }}>Order History ({filteredOrders.length})</h3>
          <span style={{ fontSize: "13px", color: "var(--muted)" }}>Filtered by {rangeLabel}</span>
        </div>

        <div className="panel" style={{ padding: 0, border: "1px solid var(--line)", borderRadius: "8px", overflow: "hidden" }}>
          {filteredOrders.length === 0 ? (
            <div style={{ padding: "40px", textAlign: "center", color: "var(--muted)" }}>
              No orders found for the selected date range.
            </div>
          ) : (
            <div style={{ overflowX: "auto" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "13px" }}>
                <thead>
                  <tr style={{ background: "var(--cream)", borderBottom: "1px solid var(--line)" }}>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Order Number</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Customer</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Date & Time</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Status</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Payment</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Total</th>
                    <th style={{ padding: "12px 16px", fontWeight: "600", color: "var(--ink)" }}>Details</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredOrders.map(order => {
                    const isCancelled = order.status === "cancelled";
                    return (
                      <tr key={order.id} style={{ borderBottom: "1px solid var(--line)", background: isCancelled ? "#fdf2f2" : "transparent" }}>
                        <td style={{ padding: "12px 16px", fontWeight: "700" }}>{order.orderNumber}</td>
                        <td style={{ padding: "12px 16px" }}>
                          <div>{order.customerName}</div>
                          <small style={{ color: "var(--muted)" }}>{order.phone}</small>
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          {new Date(order.createdAt).toLocaleString([], { dateStyle: "short", timeStyle: "short" })}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span style={{
                            padding: "4px 8px",
                            borderRadius: "12px",
                            fontSize: "11px",
                            fontWeight: "700",
                            textTransform: "uppercase",
                            background: order.status === "completed" ? "#dcefe3" : order.status === "cancelled" ? "#fdf2f2" : "#fef5e7",
                            color: order.status === "completed" ? "#277b48" : order.status === "cancelled" ? "#c0392b" : "#d35400",
                          }}>
                            {order.status}
                          </span>
                          {order.cancelledBy && (
                            <small style={{ display: "block", color: "#c0392b", fontSize: "10px", marginTop: "2px", fontWeight: "600" }}>
                              By {order.cancelledBy === "customer" ? "Customer" : "Cafe"}
                            </small>
                          )}
                        </td>
                        <td style={{ padding: "12px 16px" }}>
                          <span style={{ textTransform: "uppercase", fontWeight: "600", fontSize: "11px" }}>
                            {order.paymentMethod}
                          </span>
                          <small style={{ display: "block", color: ["cash_collected", "online_paid"].includes(order.paymentStatus) ? "#277b48" : "var(--muted)" }}>
                            {paymentStatusLabels[order.paymentStatus] || order.paymentStatus}
                          </small>
                        </td>
                        <td style={{ padding: "12px 16px", fontWeight: "700" }}>{money(order.total)}</td>
                        <td style={{ padding: "12px 16px" }}>
                          <small style={{ color: "var(--muted)", display: "block", maxWidth: "200px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {order.items.map(item => `${item.quantity}x ${item.name}`).join(", ")}
                          </small>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ReceiptBillingManager() {
  const { cafeProfile, updateCafeProfile } = useStore();
  const [name, setName] = useState(cafeProfile?.name || "");
  const [logo, setLogo] = useState(cafeProfile?.logo || "");
  const [gst, setGst] = useState(cafeProfile?.gst || "");
  const [address, setAddress] = useState(cafeProfile?.address || "");
  const [phone, setPhone] = useState(cafeProfile?.phone || "");
  const [footer, setFooter] = useState(cafeProfile?.footer || "");
  const [saved, setSaved] = useState(false);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setLogo(reader.result as string);
      };
      reader.readAsDataURL(file);
    }
  };

  const handleRemoveLogo = () => {
    setLogo("");
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !address.trim() || !phone.trim()) {
      alert("Please fill out all required fields.");
      return;
    }
    updateCafeProfile({
      name: name.trim(),
      logo,
      gst: gst.trim(),
      address: address.trim(),
      phone: phone.trim(),
      footer: footer.trim(),
    });
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  return (
    <section className="admin-menu-section" style={{ display: "grid", gap: "24px" }}>
      <div className="admin-menu-header" style={{ borderBottom: "1px solid var(--line)", paddingBottom: "16px", marginBottom: "10px" }}>
        <div>
          <h2>Receipt & Billing Settings</h2>
          <p style={{ margin: 0, color: "var(--muted)", fontSize: "14px" }}>
            Customize the header details and footer notes displayed on customer invoices, bills, and order receipts.
          </p>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(320px, 1fr))", gap: "30px", alignItems: "start" }}>
        {/* Form Column */}
        <form onSubmit={handleSubmit} className="panel" style={{ display: "grid", gap: "20px", padding: "28px" }}>
          {saved && (
            <div style={{ background: "#dcefe3", border: "1px solid #277b48", color: "#277b48", padding: "12px 16px", borderRadius: "6px", fontSize: "14px", fontWeight: "600", display: "flex", alignItems: "center", gap: "8px" }}>
              <CheckCircle2 size={18} /> Settings saved successfully!
            </div>
          )}

          <div className="field-grid" style={{ gridTemplateColumns: "1fr", gap: "20px" }}>
            {/* Logo upload component */}
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              <span className="kicker" style={{ display: "block" }}>RECEIPT LOGO</span>
              <div style={{ display: "flex", alignItems: "center", gap: "20px" }}>
                <div style={{ 
                  width: "90px", 
                  height: "90px", 
                  borderRadius: "50%", 
                  border: "2px dashed var(--line)", 
                  display: "grid", 
                  placeItems: "center", 
                  overflow: "hidden", 
                  background: "var(--cream, #fffdf8)",
                  position: "relative"
                }}>
                  {logo ? (
                    <img src={logo} alt="Receipt Logo Preview" style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                  ) : (
                    <Coffee size={32} style={{ color: "var(--muted)" }} />
                  )}
                </div>
                
                <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
                  <div style={{ display: "flex", gap: "10px" }}>
                    <label className="primary-button" style={{ 
                      padding: "8px 16px", 
                      fontSize: "13px", 
                      borderRadius: "6px", 
                      cursor: "pointer", 
                      display: "inline-flex", 
                      alignItems: "center", 
                      gap: "8px",
                      height: "36px"
                    }}>
                      <Plus size={16} /> {logo ? "Replace Logo" : "Upload Logo"}
                      <input 
                        type="file" 
                        accept="image/*" 
                        onChange={handleLogoUpload} 
                        style={{ display: "none" }} 
                      />
                    </label>
                    
                    {logo && (
                      <button 
                        type="button" 
                        onClick={handleRemoveLogo} 
                        style={{ 
                          background: "transparent", 
                          border: "1px solid #f1deda", 
                          color: "#c0392b", 
                          padding: "8px 16px", 
                          borderRadius: "6px", 
                          fontSize: "13px", 
                          fontWeight: "600", 
                          cursor: "pointer",
                          height: "36px",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "8px"
                        }}
                      >
                        <Trash2 size={16} /> Remove
                      </button>
                    )}
                  </div>
                  <span style={{ fontSize: "11px", color: "var(--muted)" }}>PNG, JPG or SVG. Preferred size 1:1 ratio.</span>
                </div>
              </div>
            </div>

            <label className="field" style={{ margin: 0 }}>
              Cafe Name *
              <input
                type="text"
                required
                placeholder="e.g. Eleven Bites"
                value={name}
                onChange={e => setName(e.target.value)}
              />
            </label>

            <div className="field-grid" style={{ gridTemplateColumns: "1fr 1fr", gap: "20px", margin: 0 }}>
              <label className="field" style={{ margin: 0 }}>
                Contact Number *
                <input
                  type="text"
                  required
                  placeholder="e.g. +91 98765 43210"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                />
              </label>

              <label className="field" style={{ margin: 0 }}>
                GST Number <span className="optional" style={{ fontWeight: "normal", color: "var(--muted)", marginLeft: "4px" }}>(Optional)</span>
                <input
                  type="text"
                  placeholder="e.g. 29GGGGG1314R9Z6"
                  value={gst}
                  onChange={e => setGst(e.target.value)}
                />
              </label>
            </div>

            <label className="field" style={{ margin: 0 }}>
              Cafe Address *
              <textarea
                required
                rows={2}
                placeholder="e.g. 11, Gourmet Street, Foodie Haven, FH 560001"
                value={address}
                onChange={e => setAddress(e.target.value)}
              />
            </label>

            <label className="field" style={{ margin: 0 }}>
              Receipt Footer text
              <textarea
                rows={3}
                placeholder="e.g. Thank you for dining with us! Come back soon."
                value={footer}
                onChange={e => setFooter(e.target.value)}
              />
            </label>
          </div>

          <button className="primary-button" type="submit" style={{ justifyContent: "center", padding: "14px 20px", marginTop: "10px" }}>
            <Save size={18} /> Save Settings
          </button>
        </form>

        {/* Live Preview Column */}
        <div style={{ display: "flex", flexDirection: "column", gap: "10px", position: "sticky", top: "100px" }}>
          <span className="kicker">LIVE RECEIPT PREVIEW</span>
          <aside className="panel order-receipt" style={{ margin: 0, width: "100%", boxShadow: "0 4px 12px rgba(0,0,0,0.05)" }}>
            <div style={{ textAlign: "center", marginBottom: "20px", borderBottom: "1px dashed var(--line)", paddingBottom: "15px" }}>
              {logo ? (
                <img 
                  src={logo} 
                  alt={name || "Cafe Logo"} 
                  style={{ height: "50px", width: "50px", objectFit: "cover", borderRadius: "50%", marginBottom: "8px", marginLeft: "auto", marginRight: "auto", display: "block" }} 
                />
              ) : null}
              <h3 style={{ margin: "0 0 4px 0", fontFamily: "Playfair Display", fontSize: "22px" }}>{name || "Eleven Bites"}</h3>
              <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>{address || "11, Gourmet Street, Foodie Haven, FH 560001"}</p>
              <p style={{ margin: "2px 0", fontSize: "12px", color: "var(--muted)" }}>Phone: {phone || "+91 98765 43210"}</p>
              {gst ? (
                <p style={{ margin: "2px 0", fontSize: "11px", color: "var(--muted)", letterSpacing: "0.05em" }}>GSTIN: {gst}</p>
              ) : null}
            </div>
            
            <h2>Order details</h2>
            <p className="receipt-name" style={{ paddingBottom: "12px" }}>For <b>Alice Smith</b> (Order CC-88888)</p>
            
            <div style={{ margin: "14px 0", padding: "10px 0", borderTop: "1px solid var(--line)", borderBottom: "1px solid var(--line)" }}>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", margin: "7px 0" }}>
                <span><b style={{ color: "var(--orange)", marginRight: "8px" }}>2×</b>Filter Coffee</span>
                <b>₹240.00</b>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", margin: "7px 0" }}>
                <span><b style={{ color: "var(--orange)", marginRight: "8px" }}>1×</b>Sourdough Avocado Toast</span>
                <b>₹220.00</b>
              </div>
            </div>
            
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "13px 0" }}>
              <span>Total</span>
              <strong style={{ fontSize: "18px" }}>₹460.00</strong>
            </div>
            
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", marginTop: "22px" }}>
              <span style={{ color: "var(--muted)" }}>Payment</span>
              <b>UPI · paid</b>
            </div>

            {footer ? (
              <div style={{ textAlign: "center", marginTop: "24px", paddingTop: "15px", borderTop: "1px dashed var(--line)", fontSize: "12px", color: "var(--muted)", fontStyle: "italic", whiteSpace: "pre-line" }}>
                {footer}
              </div>
            ) : null}
          </aside>
        </div>
      </div>
    </section>
  );
}

function CouponManager() {
  const { coupons, couponRedemptions, addCoupon, updateCoupon, deleteCoupon, toggleCouponActive } = useStore();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingCoupon, setEditingCoupon] = useState<Coupon | null>(null);
  const [searchTerm, setSearchTerm] = useState("");

  const filteredCoupons = coupons.filter(c => 
    c.code.toLowerCase().includes(searchTerm.toLowerCase()) || 
    c.name.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const getRedemptionsCount = (couponId: string) => {
    return couponRedemptions.filter(r => r.couponId === couponId).length;
  };

  const getStatusBadge = (coupon: Coupon) => {
    const redemptions = getRedemptionsCount(coupon.id);
    const status = getCouponStatus(coupon, redemptions);

    switch (status) {
      case "active":
        return <span style={{ background: "#dcfce7", color: "#15803d", padding: "4px 10px", borderRadius: "12px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Active</span>;
      case "scheduled":
        return <span style={{ background: "#e0f2fe", color: "#0369a1", padding: "4px 10px", borderRadius: "12px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Scheduled</span>;
      case "expired":
        return <span style={{ background: "#fee2e2", color: "#b91c1c", padding: "4px 10px", borderRadius: "12px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Expired</span>;
      case "disabled":
        return <span style={{ background: "#f3f4f6", color: "#4b5563", padding: "4px 10px", borderRadius: "12px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Disabled</span>;
      case "limit_reached":
        return <span style={{ background: "#fef3c7", color: "#b45309", padding: "4px 10px", borderRadius: "12px", fontSize: "11px", fontWeight: "700", textTransform: "uppercase" }}>Limit Reached</span>;
    }
  };

  const handleDelete = (id: string, code: string) => {
    if (window.confirm(`Are you sure you want to delete coupon "${code}"?`)) {
      deleteCoupon(id);
    }
  };

  return (
    <section className="admin-menu-section" style={{ display: "grid", gap: "24px" }}>
      <div className="admin-menu-header" style={{ borderBottom: "1px solid var(--line)", paddingBottom: "16px", marginBottom: "10px", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "16px" }}>
        <div>
          <h2>Coupon Management</h2>
        </div>
        <button
          className="primary-button"
          onClick={() => { setEditingCoupon(null); setIsModalOpen(true); }}
          style={{ padding: "10px 18px" }}
        >
          <Plus size={18} /> Create Coupon
        </button>
      </div>

      <div style={{ display: "flex", gap: "12px", marginBottom: "4px" }}>
        <input
          type="text"
          placeholder="Search coupons by code or offer title..."
          value={searchTerm}
          onChange={e => setSearchTerm(e.target.value)}
          style={{ flex: 1, padding: "10px 14px", borderRadius: "6px", border: "1px solid var(--line)", fontSize: "14px" }}
        />
      </div>

      {/* Desktop Table View */}
      <div className="desktop-coupons-table" style={{ overflowX: "auto" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", textAlign: "left", fontSize: "14px" }}>
          <thead>
            <tr style={{ borderBottom: "2px solid var(--line)", background: "#fafafa" }}>
              <th style={{ padding: "12px 16px" }}>Code</th>
              <th style={{ padding: "12px 16px" }}>Offer Details</th>
              <th style={{ padding: "12px 16px" }}>Usage</th>
              <th style={{ padding: "12px 16px" }}>Status</th>
              <th style={{ padding: "12px 16px" }}>Expiry</th>
              <th style={{ padding: "12px 16px", textAlign: "right" }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredCoupons.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: "24px", textAlign: "center", color: "var(--muted)" }}>
                  No coupons found. Click "+ Create Coupon" to add one.
                </td>
              </tr>
            ) : (
              filteredCoupons.map(coupon => {
                const redemptionsCount = getRedemptionsCount(coupon.id);
                const limit = coupon.firstNUsersLimit || coupon.totalUsageLimit;
                return (
                  <tr key={coupon.id} style={{ borderBottom: "1px solid var(--line)" }}>
                    <td style={{ padding: "12px 16px" }}>
                      <b style={{ letterSpacing: "0.05em", color: "var(--ink)", background: "#f3f4f6", padding: "4px 8px", borderRadius: "4px" }}>
                        {coupon.code}
                      </b>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <div style={{ fontWeight: "600" }}>{coupon.name}</div>
                      <small style={{ color: "var(--muted)" }}>
                        {coupon.discountType === "percentage"
                          ? `${coupon.discountValue}% OFF${coupon.maxDiscount ? ` up to ₹${coupon.maxDiscount}` : ""}`
                          : `₹${coupon.discountValue} OFF`}
                        {coupon.minOrderValue ? ` · Min order ₹${coupon.minOrderValue}` : ""}
                      </small>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      <span style={{ fontWeight: "600" }}>
                        {redemptionsCount} {limit ? `/ ${limit}` : ""} used
                      </span>
                    </td>
                    <td style={{ padding: "12px 16px" }}>
                      {getStatusBadge(coupon)}
                    </td>
                    <td style={{ padding: "12px 16px", color: "var(--muted)", fontSize: "13px" }}>
                      {coupon.expiryDate
                        ? new Date(coupon.expiryDate).toLocaleDateString([], { month: "short", day: "numeric", year: "numeric" })
                        : "No expiry"}
                    </td>
                    <td style={{ padding: "12px 16px", textAlign: "right" }}>
                      <div style={{ display: "inline-flex", gap: "8px" }}>
                        <button
                          type="button"
                          onClick={() => toggleCouponActive(coupon.id)}
                          style={{
                            background: "transparent",
                            border: "1px solid var(--line)",
                            padding: "6px 12px",
                            borderRadius: "4px",
                            fontSize: "12px",
                            fontWeight: "600",
                            cursor: "pointer",
                            color: coupon.active ? "#dc2626" : "#16a34a"
                          }}
                        >
                          {coupon.active ? "Disable" : "Enable"}
                        </button>
                        <button
                          type="button"
                          onClick={() => { setEditingCoupon(coupon); setIsModalOpen(true); }}
                          style={{
                            background: "transparent",
                            border: "1px solid var(--line)",
                            padding: "6px 10px",
                            borderRadius: "4px",
                            cursor: "pointer"
                          }}
                        >
                          <Edit size={14} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(coupon.id, coupon.code)}
                          style={{
                            background: "transparent",
                            border: "1px solid #fee2e2",
                            color: "#dc2626",
                            padding: "6px 10px",
                            borderRadius: "4px",
                            cursor: "pointer"
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Mobile Compact Cards View */}
      <div className="mobile-coupons-cards" style={{ display: "none", flexDirection: "column", gap: "12px" }}>
        {filteredCoupons.length === 0 ? (
          <p style={{ padding: "20px", textAlign: "center", color: "var(--muted)" }}>No coupons found.</p>
        ) : (
          filteredCoupons.map(coupon => {
            const redemptionsCount = getRedemptionsCount(coupon.id);
            const limit = coupon.firstNUsersLimit || coupon.totalUsageLimit;
            return (
              <div key={coupon.id} className="panel" style={{ padding: "16px", display: "grid", gap: "10px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <b style={{ letterSpacing: "0.05em", fontSize: "15px", color: "var(--ink)", background: "#f3f4f6", padding: "4px 10px", borderRadius: "4px" }}>
                    {coupon.code}
                  </b>
                  {getStatusBadge(coupon)}
                </div>

                <div>
                  <div style={{ fontWeight: "700", fontSize: "15px" }}>{coupon.name}</div>
                  <div style={{ fontSize: "13px", color: "var(--muted)", marginTop: "2px" }}>
                    {coupon.discountType === "percentage"
                      ? `${coupon.discountValue}% OFF${coupon.maxDiscount ? ` up to ₹${coupon.maxDiscount}` : ""}`
                      : `₹${coupon.discountValue} OFF`}
                    {coupon.minOrderValue ? ` · Min order ₹${coupon.minOrderValue}` : ""}
                  </div>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--muted)", borderTop: "1px dashed var(--line)", paddingTop: "8px" }}>
                  <span>Usage: <b>{redemptionsCount} {limit ? `/ ${limit}` : ""} used</b></span>
                  <span>Expiry: <b>{coupon.expiryDate ? new Date(coupon.expiryDate).toLocaleDateString() : "None"}</b></span>
                </div>

                <div style={{ display: "flex", gap: "8px", marginTop: "4px" }}>
                  <button
                    type="button"
                    onClick={() => toggleCouponActive(coupon.id)}
                    style={{
                      flex: 1,
                      background: "transparent",
                      border: "1px solid var(--line)",
                      padding: "8px",
                      borderRadius: "6px",
                      fontSize: "12px",
                      fontWeight: "600",
                      cursor: "pointer",
                      color: coupon.active ? "#dc2626" : "#16a34a"
                    }}
                  >
                    {coupon.active ? "Disable" : "Enable"}
                  </button>
                  <button
                    type="button"
                    onClick={() => { setEditingCoupon(coupon); setIsModalOpen(true); }}
                    style={{
                      background: "transparent",
                      border: "1px solid var(--line)",
                      padding: "8px 14px",
                      borderRadius: "6px",
                      cursor: "pointer"
                    }}
                  >
                    <Edit size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(coupon.id, coupon.code)}
                    style={{
                      background: "transparent",
                      border: "1px solid #fee2e2",
                      color: "#dc2626",
                      padding: "8px 14px",
                      borderRadius: "6px",
                      cursor: "pointer"
                    }}
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {isModalOpen && (
        <CouponFormModal
          coupon={editingCoupon}
          close={() => { setIsModalOpen(false); setEditingCoupon(null); }}
          onSave={(data) => {
            if (editingCoupon) {
              updateCoupon(editingCoupon.id, data);
            } else {
              addCoupon(data);
            }
            setIsModalOpen(false);
            setEditingCoupon(null);
          }}
        />
      )}
    </section>
  );
}

function CouponFormModal({
  coupon,
  close,
  onSave
}: {
  coupon: Coupon | null;
  close: () => void;
  onSave: (data: Omit<Coupon, "id" | "createdAt">) => void;
}) {
  const [mounted, setMounted] = useState(false);
  const [code, setCode] = useState(coupon?.code || "");
  const [name, setName] = useState(coupon?.name || "");
  const [discountType, setDiscountType] = useState<CouponDiscountType>(coupon?.discountType || "percentage");
  const [discountValue, setDiscountValue] = useState<number>(coupon?.discountValue || 10);
  const [maxDiscount, setMaxDiscount] = useState<number | undefined>(coupon?.maxDiscount);
  const [minOrderValue, setMinOrderValue] = useState<number>(coupon?.minOrderValue || 0);
  const [totalUsageLimit, setTotalUsageLimit] = useState<number | undefined>(coupon?.totalUsageLimit);
  const [firstNUsersLimit, setFirstNUsersLimit] = useState<number | undefined>(coupon?.firstNUsersLimit);
  const [perCustomerLimit, setPerCustomerLimit] = useState<number | undefined>(coupon?.perCustomerLimit || 1);
  const [startDate, setStartDate] = useState(coupon?.startDate ? coupon.startDate.slice(0, 10) : "");
  const [expiryDate, setExpiryDate] = useState(coupon?.expiryDate ? coupon.expiryDate.slice(0, 10) : "");
  const [active, setActive] = useState(coupon ? coupon.active : true);
  const [successMessage, setSuccessMessage] = useState(coupon?.successMessage || "");
  const [failureMessage, setFailureMessage] = useState(coupon?.failureMessage || "");

  // Section collapse state (Initial: Offer & Discount open, others collapsed)
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({
    offer: true,
    discount: true,
    eligibility: false,
    availability: false,
    messages: false
  });

  // Lock body scroll, mount portal, and add class to hide mobile navigation when editor is active
  useEffect(() => {
    setMounted(true);
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    document.body.classList.add("coupon-editor-open");
    return () => {
      document.body.style.overflow = originalOverflow;
      document.body.classList.remove("coupon-editor-open");
    };
  }, []);

  const toggleSection = (key: string) => {
    setOpenSections(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) {
      alert("Please provide both Coupon Code and Coupon Name.");
      return;
    }

    onSave({
      code: code.trim().toUpperCase(),
      name: name.trim(),
      discountType,
      discountValue: Number(discountValue),
      maxDiscount: discountType === "percentage" && maxDiscount ? Number(maxDiscount) : undefined,
      minOrderValue: Number(minOrderValue) || 0,
      totalUsageLimit: totalUsageLimit ? Number(totalUsageLimit) : undefined,
      firstNUsersLimit: firstNUsersLimit ? Number(firstNUsersLimit) : undefined,
      perCustomerLimit: perCustomerLimit ? Number(perCustomerLimit) : undefined,
      startDate: startDate ? new Date(startDate).toISOString() : undefined,
      expiryDate: expiryDate ? new Date(expiryDate).toISOString() : undefined,
      active,
      successMessage: successMessage.trim() || undefined,
      failureMessage: failureMessage.trim() || undefined
    });
  };

  if (!mounted) return null;

  return createPortal(
    <div className="coupon-modal-backdrop" onClick={close}>
      <div className="coupon-modal-container" onClick={e => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          padding: "16px 20px",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          flexDirection: "column",
          gap: "4px",
          background: "#ffffff"
        }}>
          <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
            <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
              <button
                type="button"
                onClick={close}
                className="mobile-only-back-btn"
                style={{
                  background: "transparent",
                  border: 0,
                  cursor: "pointer",
                  padding: "4px",
                  color: "var(--ink)",
                  marginLeft: "-4px"
                }}
              >
                <ArrowLeft size={22} />
              </button>
              <h2 style={{ margin: 0, fontSize: "20px", fontWeight: "800", color: "var(--ink)", fontFamily: "'Playfair Display', Georgia, serif" }}>
                {coupon ? "Edit Coupon" : "Create New Coupon"}
              </h2>
            </div>
            <button
              type="button"
              onClick={close}
              style={{
                background: "transparent",
                border: 0,
                cursor: "pointer",
                padding: "6px",
                borderRadius: "50%",
                color: "var(--ink)",
                display: "grid",
                placeItems: "center"
              }}
            >
              <X size={22} />
            </button>
          </div>

          {coupon && (
            <div style={{ marginTop: "4px", paddingLeft: "2px" }}>
              <div style={{ fontSize: "14px", fontWeight: "800", color: "var(--ink)", letterSpacing: "0.02em" }}>
                {coupon.code}
              </div>
              <div style={{ fontSize: "13px", fontWeight: "600", color: "var(--muted)" }}>
                {coupon.name}
              </div>
            </div>
          )}
        </div>

        {/* Scrollable Form Body */}
        <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", flex: 1, overflow: "hidden" }}>
          <div className="coupon-modal-form-body" style={{ padding: "20px 20px 100px 20px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "18px", flex: 1 }}>
            
            {/* Section 1: OFFER */}
            <div className="coupon-section-wrapper">
              <div
                className="coupon-section-header"
                onClick={() => toggleSection("offer")}
              >
                <span className="coupon-section-title">OFFER</span>
                <span className="section-toggle-icon">
                  {openSections.offer ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </span>
              </div>
              {openSections.offer && (
                <div className="coupon-field-grid">
                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Coupon Code *</span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. BEST10"
                      value={code}
                      onChange={e => setCode(e.target.value.toUpperCase())}
                      style={{ textTransform: "uppercase", fontWeight: "700", fontSize: "15px", letterSpacing: "0.05em", height: "44px" }}
                    />
                  </label>

                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Offer Title *</span>
                    <input
                      type="text"
                      required
                      placeholder="e.g. 10% OFF up to ₹50"
                      value={name}
                      onChange={e => setName(e.target.value)}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Section 2: DISCOUNT */}
            <div className="coupon-section-wrapper">
              <div
                className="coupon-section-header"
                onClick={() => toggleSection("discount")}
              >
                <span className="coupon-section-title">DISCOUNT</span>
                <span className="section-toggle-icon">
                  {openSections.discount ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </span>
              </div>
              {openSections.discount && (
                <div className="coupon-field-grid">
                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Discount Type *</span>
                    <select value={discountType} onChange={e => setDiscountType(e.target.value as CouponDiscountType)} style={{ fontSize: "14px", height: "44px" }}>
                      <option value="percentage">Percentage (%)</option>
                      <option value="fixed">Fixed Amount (₹)</option>
                    </select>
                  </label>

                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Discount Value *</span>
                    <input
                      type="number"
                      required
                      min={1}
                      placeholder={discountType === "percentage" ? "e.g. 10" : "e.g. 50"}
                      value={discountValue || ""}
                      onChange={e => setDiscountValue(Number(e.target.value))}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>

                  {discountType === "percentage" && (
                    <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>
                        <span>Maximum Discount (₹)</span>
                        <span style={{ fontSize: "11px", fontWeight: "400", color: "var(--muted)" }}>(Cap)</span>
                      </span>
                      <input
                        type="number"
                        min={0}
                        placeholder="e.g. 50"
                        value={maxDiscount ?? ""}
                        onChange={e => setMaxDiscount(e.target.value ? Number(e.target.value) : undefined)}
                        style={{ fontSize: "14px", height: "44px" }}
                      />
                    </label>
                  )}
                </div>
              )}
            </div>

            {/* Section 3: ELIGIBILITY */}
            <div className="coupon-section-wrapper">
              <div
                className="coupon-section-header"
                onClick={() => toggleSection("eligibility")}
              >
                <span className="coupon-section-title">ELIGIBILITY</span>
                <span className="section-toggle-icon">
                  {openSections.eligibility ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </span>
              </div>
              {openSections.eligibility && (
                <div className="coupon-field-grid">
                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Minimum Order Value (₹)</span>
                    <input
                      type="number"
                      min={0}
                      placeholder="0 (No minimum)"
                      value={minOrderValue || ""}
                      onChange={e => setMinOrderValue(Number(e.target.value))}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>

                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Per-Customer Limit</span>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 1"
                      value={perCustomerLimit ?? ""}
                      onChange={e => setPerCustomerLimit(e.target.value ? Number(e.target.value) : undefined)}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>

                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Total Usage Limit</span>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 100"
                      value={totalUsageLimit ?? ""}
                      onChange={e => setTotalUsageLimit(e.target.value ? Number(e.target.value) : undefined)}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>

                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>First N Customers</span>
                    <input
                      type="number"
                      min={1}
                      placeholder="e.g. 15"
                      value={firstNUsersLimit ?? ""}
                      onChange={e => setFirstNUsersLimit(e.target.value ? Number(e.target.value) : undefined)}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>
                </div>
              )}
            </div>

            {/* Section 4: AVAILABILITY */}
            <div className="coupon-section-wrapper">
              <div
                className="coupon-section-header"
                onClick={() => toggleSection("availability")}
              >
                <span className="coupon-section-title">AVAILABILITY</span>
                <span className="section-toggle-icon">
                  {openSections.availability ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </span>
              </div>
              {openSections.availability && (
                <div style={{ display: "grid", gap: "14px", marginTop: "12px" }}>
                  <div className="coupon-field-grid" style={{ marginTop: 0 }}>
                    <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Start Date</span>
                      <input
                        type="date"
                        value={startDate}
                        onChange={e => setStartDate(e.target.value)}
                        style={{ fontSize: "14px", height: "44px" }}
                      />
                    </label>

                    <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                      <span style={{ fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>Expiry Date</span>
                      <input
                        type="date"
                        value={expiryDate}
                        onChange={e => setExpiryDate(e.target.value)}
                        style={{ fontSize: "14px", height: "44px" }}
                      />
                    </label>
                  </div>

                  <div style={{ paddingTop: "6px" }}>
                    <label style={{ display: "inline-flex", alignItems: "center", gap: "10px", fontWeight: "600", fontSize: "14px", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={e => setActive(e.target.checked)}
                        style={{ width: "20px", height: "20px", accentColor: "var(--orange)" }}
                      />
                      <span>Active / Enabled</span>
                    </label>
                  </div>
                </div>
              )}
            </div>

            {/* Section 5: CUSTOMER MESSAGES */}
            <div className="coupon-section-wrapper" style={{ borderBottom: "none" }}>
              <div
                className="coupon-section-header"
                onClick={() => toggleSection("messages")}
              >
                <span className="coupon-section-title">CUSTOMER MESSAGES</span>
                <span className="section-toggle-icon">
                  {openSections.messages ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                </span>
              </div>
              {openSections.messages && (
                <div style={{ display: "grid", gap: "12px", marginTop: "12px" }}>
                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>
                      <span>Success Message</span>
                      <span style={{ fontSize: "11px", fontWeight: "400", color: "var(--muted)" }}>(Shown on Cart apply)</span>
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. Coupon applied successfully!"
                      value={successMessage}
                      onChange={e => setSuccessMessage(e.target.value)}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>

                  <label className="field" style={{ margin: 0, display: "flex", flexDirection: "column", gap: "6px" }}>
                    <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: "13px", fontWeight: "600", color: "var(--ink)", lineHeight: "1.2" }}>
                      <span>Limit / Expiry Message</span>
                      <span style={{ fontSize: "11px", fontWeight: "400", color: "var(--muted)" }}>(Shown when invalid)</span>
                    </span>
                    <input
                      type="text"
                      placeholder="e.g. Coupon limit reached. Offer ended."
                      value={failureMessage}
                      onChange={e => setFailureMessage(e.target.value)}
                      style={{ fontSize: "14px", height: "44px" }}
                    />
                  </label>
                </div>
              )}
            </div>

          </div>

          {/* Footer */}
          <div className="coupon-modal-footer">
            <button
              type="button"
              onClick={close}
              style={{
                padding: "12px 20px",
                borderRadius: "8px",
                border: "1px solid var(--line)",
                background: "#ffffff",
                fontSize: "14px",
                fontWeight: "600",
                color: "var(--ink)",
                cursor: "pointer"
              }}
            >
              Cancel
            </button>
            <button
              className="primary-button"
              type="submit"
              style={{ padding: "12px 26px", fontSize: "14px", borderRadius: "8px", background: "var(--ink)" }}
            >
              {coupon ? "Save Coupon" : "Create Coupon"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
