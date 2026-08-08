"use client";

import { FormEvent, useMemo, useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { Check, ChefHat, Clock3, Coffee, PackageCheck, Plus, ReceiptText, X, Trash2, Edit, Save, Phone, Minus, Activity, CheckCircle2, XCircle, Hourglass, Wallet, CreditCard, TrendingUp, BarChart3, Download, Calendar, RotateCcw, MoreHorizontal } from "lucide-react";
import { useStore } from "@/components/store";
import { money } from "@/lib/data";
import { CartItem, MenuItem, Order, OrderStatus, Addon, SelectedAddon, MenuItemIngredient } from "@/lib/types";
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
  const [activeTab, setActiveTab] = useState<"orders" | "menu" | "restricted" | "addons" | "inventory" | "reports" | "billing">("orders");
  const [isMenuFormOpen, setIsMenuFormOpen] = useState(false);
  const [editingMenuItem, setEditingMenuItem] = useState<MenuItem | null>(null);
  const [isSummaryOpen, setIsSummaryOpen] = useState(false);
  const [mobileOrderStatusTab, setMobileOrderStatusTab] = useState<OrderStatus>("new");
  const [isMoreNavOpen, setIsMoreNavOpen] = useState(false);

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
      </div>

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
          <div className="mobile-orders-container">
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
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))", gap: "20px", marginTop: "20px", marginBottom: "40px" }}>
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
      ) : (
        <ReceiptBillingManager />
      )}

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
          className={`mobile-bottom-nav-item ${["reports", "restricted", "billing"].includes(activeTab) || isMoreNavOpen ? "active" : ""}`}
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
    <div className="modal-backdrop">
      <form className="counter-modal admin-menu-modal" onSubmit={handleSubmit}>
        <header>
          <div>
            <span className="kicker">MENU ITEM</span>
            <h2>{item ? "Edit menu item" : "Add menu item"}</h2>
          </div>
          <button type="button" onClick={close}><X /></button>
        </header>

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

  return (
    <div className="modal-backdrop">
      <form className="counter-modal" onSubmit={submit}>
        <header>
          <div><span className="kicker">WALK-IN</span><h2>New counter order</h2></div>
          <button type="button" onClick={close}><X /></button>
        </header>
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
        {matchedCustomer && (
          <span style={{ color: "#277b48", fontSize: "13px", marginTop: "-12px", marginBottom: "12px", display: "block", fontWeight: 600 }}>
            ✓ Existing customer account found: "{matchedCustomer.name}". Order will link to their profile.
          </span>
        )}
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
        <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "12px", fontSize: "13px", fontWeight: "600", cursor: "pointer", userSelect: "none" }}>
          <input
            type="checkbox"
            checked={noPhone}
            onChange={(e) => setNoPhone(e.target.checked)}
            style={{ width: "16px", height: "16px", accentColor: "var(--ink)", cursor: "pointer" }}
          />
          Customer doesn't want to provide a phone number.
        </label>
        <label style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "18px", fontSize: "13px", fontWeight: "600", cursor: "pointer", userSelect: "none" }}>
          <input
            type="checkbox"
            checked={isPaidImmediately}
            onChange={(e) => setIsPaidImmediately(e.target.checked)}
            style={{ width: "16px", height: "16px", accentColor: "#277b48", cursor: "pointer" }}
          />
          Mark cash collected immediately (Paid)
        </label>
        <div className="counter-menu">
          {menu.map(item => {
            const isAvailable = checkCanAddQuantity(item, 1);
            return (
              <button 
                type="button" 
                key={item.id} 
                onClick={() => handleItemClick(item)}
                disabled={!isAvailable}
                style={{ opacity: isAvailable ? 1 : 0.5, cursor: isAvailable ? "pointer" : "not-allowed" }}
              >
                <span>
                  {item.name}
                  <small>{money(item.price)}</small>
                  {!isAvailable && <small style={{ color: "#c0392b", fontWeight: "bold" }}>Out of Stock</small>}
                </span>
                <Plus size={16} />
              </button>
            );
          })}
        </div>
        <div className="counter-summary" style={{ display: "flex", flexDirection: "column", gap: "10px", alignItems: "stretch" }}>
          <div style={{ maxHeight: "150px", overflowY: "auto", display: "flex", flexDirection: "column", gap: "8px" }}>
            {items.map(i => (
              <div key={i.cartItemId} style={{ display: "flex", flexDirection: "column", fontSize: "13px", borderBottom: "1px dashed var(--line)", paddingBottom: "6px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span>{i.name} ({money(getItemPrice(i))})</span>
                  <strong>{money(getItemPrice(i) * i.quantity)}</strong>
                </div>
                {i.selectedAddons && i.selectedAddons.length > 0 && (
                  <small style={{ color: "var(--muted)", paddingLeft: "4px", marginBottom: "4px" }}>
                    {i.selectedAddons.map(sa => `+ ${sa.name} (${sa.quantity})`).join(" · ")}
                  </small>
                )}
                <div className="quantity" style={{ width: "fit-content", marginTop: "4px" }}>
                  <button type="button" onClick={() => changeItemQty(i, -1)}><Minus size={12} /></button>
                  <b>{i.quantity}</b>
                  <button type="button" onClick={() => changeItemQty(i, 1)}><Plus size={12} /></button>
                </div>
              </div>
            ))}
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", borderTop: "1px solid var(--line)", paddingTop: "8px" }}>
            <span>Total:</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
        <button className="primary-button full-button" disabled={!items.length}>Create order</button>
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
    <div className="modal-backdrop">
      <div className="counter-modal" style={{ width: "min(680px, 100%)", borderRadius: "12px", border: "1px solid var(--line)" }}>
        <header style={{ borderBottom: "1px solid var(--line)", paddingBottom: "16px", marginBottom: "24px" }}>
          <div>
            <span className="kicker">REAL-TIME PERFORMANCE</span>
            <h2 style={{ margin: "4px 0 0" }}>Today's Business Summary</h2>
          </div>
          <button type="button" onClick={close} style={{ background: "transparent", border: 0, cursor: "pointer", color: "var(--muted)" }}><X size={24} /></button>
        </header>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "24px" }} className="field-grid">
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

        <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "32px", borderTop: "1px solid var(--line)", paddingTop: "20px" }}>
          <button 
            type="button" 
            className="admin-menu-modal-btn primary" 
            onClick={close}
            style={{ width: "100%" }}
          >
            Close Summary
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

  const handleExport = () => {
    exportOrderReportToExcel(filteredOrders, rangeLabel);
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
                  style={{ height: "50px", width: "auto", objectFit: "contain", marginBottom: "8px", marginLeft: "auto", marginRight: "auto", display: "block" }} 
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
