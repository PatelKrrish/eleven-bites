"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { CartItem, MenuItem, Order, OrderStatus, Customer, Addon, SelectedAddon, InventoryItem, MenuItemIngredient, CafeProfile, Coupon, CouponRedemption, AppliedCoupon } from "@/lib/types";
import { menu as defaultMenu } from "@/lib/data";
import { validateCoupon, calculateCouponDiscount } from "@/lib/coupons";

type Store = {
  cart: CartItem[];
  orders: Order[];
  menu: MenuItem[];
  ready: boolean;
  add: (item: MenuItem, selectedAddons?: SelectedAddon[]) => void;
  changeQuantity: (cartItemId: string, delta: number) => void;
  clearCart: () => void;
  placeOrder: (order: Omit<Order, "id" | "orderNumber" | "createdAt" | "status" | "cancelledBy">) => Order;
  updateStatus: (id: string, status: OrderStatus) => { success: boolean; error?: string };
  cancelOrderByCustomer: (id: string) => void;
  cancelOrderByCafe: (id: string) => void;
  markCashCollected: (id: string) => void;
  addMenuItem: (item: Omit<MenuItem, "id">) => void;
  updateMenuItem: (id: string, item: Partial<MenuItem>) => void;
  deleteMenuItem: (id: string) => void;
  customer: Customer | null;
  customers: Customer[];
  loginCustomer: (phone: string) => void;
  logoutCustomer: () => void;
  registerCustomer: (phone: string, name: string) => void;
  updateCustomerName: (name: string) => void;
  restrictedWords: string[];
  addRestrictedWord: (word: string) => void;
  updateRestrictedWord: (oldWord: string, newWord: string) => void;
  deleteRestrictedWord: (word: string) => void;
  isCafeOnline: boolean;
  setCafeOnline: (val: boolean) => void;
  addons: Addon[];
  addAddon: (name: string, price: number) => void;
  updateAddon: (id: string, name: string, price: number) => void;
  deleteAddon: (id: string) => void;
  inventory: InventoryItem[];
  addInventoryItem: (item: Omit<InventoryItem, "id">) => void;
  updateInventoryItem: (id: string, updates: Partial<InventoryItem>) => void;
  deleteInventoryItem: (id: string) => void;
  adjustStock: (id: string, delta: number) => void;
  checkItemAvailability: (item: MenuItem) => boolean;
  canAddMoreOfItem: (item: MenuItem, increment?: number) => boolean;
  getCartIssues: (cartList: CartItem[]) => { itemId: string; name: string; error: string }[];
  cafeProfile: CafeProfile;
  updateCafeProfile: (updates: Partial<CafeProfile>) => void;
  coupons: Coupon[];
  couponRedemptions: CouponRedemption[];
  appliedCoupon: AppliedCoupon | null;
  applyCoupon: (code: string) => { success: boolean; message: string; discountAmount?: number };
  removeCoupon: () => void;
  addCoupon: (data: Omit<Coupon, "id" | "createdAt">) => void;
  updateCoupon: (id: string, updates: Partial<Coupon>) => void;
  deleteCoupon: (id: string) => void;
  toggleCouponActive: (id: string) => void;
};

const StoreContext = createContext<Store | null>(null);
const CART_KEY = "cafe-cart-items";
const ORDER_KEY = "cafe-cart-orders";
const MENU_KEY = "cafe-menu-items";
const CUSTOMER_KEY = "cafe-customer";
const CUSTOMERS_LIST_KEY = "cafe-customers-list";
const COUPONS_KEY = "cafe-coupons";
const REDEMPTIONS_KEY = "cafe-coupon-redemptions";
const APPLIED_COUPON_KEY = "cafe-applied-coupon";

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [cart, setCart] = useState<CartItem[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [menu, setMenu] = useState<MenuItem[]>([]);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [restrictedWords, setRestrictedWords] = useState<string[]>([]);
  const [isCafeOnline, setCafeOnline] = useState(true);
  const [addons, setAddons] = useState<Addon[]>([]);
  const [inventory, setInventory] = useState<InventoryItem[]>([]);
  const [cafeProfile, setCafeProfile] = useState<CafeProfile>({
    name: "Eleven Bites",
    logo: "",
    gst: "",
    address: "11, Gourmet Street, Foodie Haven, FH 560001",
    phone: "+91 98765 43210",
    footer: "Thank you for dining with us! Follow us on Instagram @elevenbites"
  });
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [couponRedemptions, setCouponRedemptions] = useState<CouponRedemption[]>([]);
  const [appliedCoupon, setAppliedCoupon] = useState<AppliedCoupon | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      setCart(JSON.parse(localStorage.getItem(CART_KEY) || "[]"));
      setOrders(JSON.parse(localStorage.getItem(ORDER_KEY) || "[]"));
      setCustomer(JSON.parse(localStorage.getItem(CUSTOMER_KEY) || "null"));
      setCustomers(JSON.parse(localStorage.getItem(CUSTOMERS_LIST_KEY) || "[]"));
      setCouponRedemptions(JSON.parse(localStorage.getItem(REDEMPTIONS_KEY) || "[]"));
      setAppliedCoupon(JSON.parse(localStorage.getItem(APPLIED_COUPON_KEY) || "null"));
      
      const storedCoupons = localStorage.getItem(COUPONS_KEY);
      if (storedCoupons) {
        setCoupons(JSON.parse(storedCoupons));
      } else {
        const defaultCoupons: Coupon[] = [
          {
            id: "c1",
            code: "BEST10",
            name: "10% OFF up to ₹50",
            discountType: "percentage",
            discountValue: 10,
            maxDiscount: 50,
            minOrderValue: 0,
            totalUsageLimit: 100,
            perCustomerLimit: 1,
            active: true,
            successMessage: "10% discount applied!",
            createdAt: new Date().toISOString()
          },
          {
            id: "c2",
            code: "WELCOME15",
            name: "20% OFF up to ₹100 (First 15 customers)",
            discountType: "percentage",
            discountValue: 20,
            maxDiscount: 100,
            minOrderValue: 0,
            firstNUsersLimit: 15,
            perCustomerLimit: 1,
            active: true,
            successMessage: "Welcome offer applied!",
            createdAt: new Date().toISOString()
          },
          {
            id: "c3",
            code: "FLAT50",
            name: "₹50 OFF on orders above ₹200",
            discountType: "fixed",
            discountValue: 50,
            minOrderValue: 200,
            totalUsageLimit: 50,
            perCustomerLimit: 2,
            active: true,
            successMessage: "Flat ₹50 discount applied!",
            createdAt: new Date().toISOString()
          }
        ];
        setCoupons(defaultCoupons);
      }

      const storedProfile = localStorage.getItem("cafe-profile");
      if (storedProfile) {
        setCafeProfile(JSON.parse(storedProfile));
      }
      
      const storedRestricted = localStorage.getItem("cafe-restricted-words");
      if (storedRestricted) {
        setRestrictedWords(JSON.parse(storedRestricted));
      } else {
        setRestrictedWords([
          "spam", "admin", "owner", "staff", "moderator", "system", "support",
          "abuse", "offensive", "badword", "fuck", "shit", "ass", "bitch", "crap",
          "bastard", "dick", "pussy", "cunt", "nigger", "faggot", "dummy", "trash",
          "testuser", "test", "demo", "fake", "placeholder", "anonymous"
        ]);
      }
      
      const storedCafeOnline = localStorage.getItem("cafe-online");
      if (storedCafeOnline !== null) {
        setCafeOnline(storedCafeOnline === "true");
      } else {
        setCafeOnline(true);
      }

      const storedAddons = localStorage.getItem("cafe-addons");
      if (storedAddons) {
        setAddons(JSON.parse(storedAddons));
      } else {
        setAddons([
          { id: "1", name: "Extra Cheese", price: 30 },
          { id: "2", name: "Extra Chocolate", price: 25 },
          { id: "3", name: "Extra Sugar", price: 10 },
          { id: "4", name: "Extra Whipped Cream", price: 40 },
        ]);
      }
      
      const storedMenu = localStorage.getItem(MENU_KEY);
      if (storedMenu) {
        setMenu(JSON.parse(storedMenu));
      } else {
        setMenu(defaultMenu);
      }

      const storedInventory = localStorage.getItem("cafe-inventory");
      if (storedInventory) {
        setInventory(JSON.parse(storedInventory));
      } else {
        setInventory([
          { id: "i1", name: "Espresso Beans", quantity: 5, unit: "kg" },
          { id: "i2", name: "Milk", quantity: 10, unit: "L" },
          { id: "i3", name: "Chocolate Syrup", quantity: 3, unit: "bottle" },
          { id: "i4", name: "Sugar", quantity: 8, unit: "kg" },
          { id: "i5", name: "Sourdough Bread", quantity: 15, unit: "pcs" },
          { id: "i6", name: "Mushrooms", quantity: 4, unit: "kg" },
          { id: "i7", name: "Avocado", quantity: 12, unit: "pcs" },
          { id: "i8", name: "Chicken Breast", quantity: 6, unit: "kg" },
          { id: "i9", name: "Mozzarella Cheese", quantity: 7, unit: "kg" }
        ]);
      }
    } catch { /* ignore invalid local demo data */ }
    setReady(true);
  }, []);

  useEffect(() => {
    const syncAcrossTabs = (event: StorageEvent) => {
      try {
        if (event.key === CART_KEY && event.newValue) setCart(JSON.parse(event.newValue));
        if (event.key === ORDER_KEY && event.newValue) setOrders(JSON.parse(event.newValue));
        if (event.key === MENU_KEY && event.newValue) setMenu(JSON.parse(event.newValue));
        if (event.key === CUSTOMER_KEY) {
          setCustomer(event.newValue ? JSON.parse(event.newValue) : null);
        }
        if (event.key === CUSTOMERS_LIST_KEY && event.newValue) setCustomers(JSON.parse(event.newValue));
        if (event.key === COUPONS_KEY && event.newValue) setCoupons(JSON.parse(event.newValue));
        if (event.key === REDEMPTIONS_KEY && event.newValue) setCouponRedemptions(JSON.parse(event.newValue));
        if (event.key === APPLIED_COUPON_KEY) setAppliedCoupon(event.newValue ? JSON.parse(event.newValue) : null);
        if (event.key === "cafe-restricted-words" && event.newValue) setRestrictedWords(JSON.parse(event.newValue));
        if (event.key === "cafe-online" && event.newValue !== null) {
          setCafeOnline(event.newValue === "true");
        }
        if (event.key === "cafe-addons" && event.newValue) setAddons(JSON.parse(event.newValue));
        if (event.key === "cafe-inventory" && event.newValue) setInventory(JSON.parse(event.newValue));
        if (event.key === "cafe-profile" && event.newValue) setCafeProfile(JSON.parse(event.newValue));
      } catch { /* ignore invalid local demo data */ }
    };
    window.addEventListener("storage", syncAcrossTabs);
    return () => window.removeEventListener("storage", syncAcrossTabs);
  }, []);

  useEffect(() => { if (ready) localStorage.setItem(CART_KEY, JSON.stringify(cart)); }, [cart, ready]);
  useEffect(() => { if (ready) localStorage.setItem(ORDER_KEY, JSON.stringify(orders)); }, [orders, ready]);
  useEffect(() => { if (ready) localStorage.setItem(MENU_KEY, JSON.stringify(menu)); }, [menu, ready]);
  useEffect(() => {
    if (ready) {
      if (customer) {
        localStorage.setItem(CUSTOMER_KEY, JSON.stringify(customer));
        document.cookie = "customer_logged_in=true; path=/; max-age=31536000; SameSite=Lax";
      } else {
        localStorage.removeItem(CUSTOMER_KEY);
        document.cookie = "customer_logged_in=; path=/; expires=Thu, 01 Jan 1970 00:00:00 GMT; SameSite=Lax";
      }
    }
  }, [customer, ready]);
  useEffect(() => { if (ready) localStorage.setItem(CUSTOMERS_LIST_KEY, JSON.stringify(customers)); }, [customers, ready]);
  useEffect(() => { if (ready) localStorage.setItem(COUPONS_KEY, JSON.stringify(coupons)); }, [coupons, ready]);
  useEffect(() => { if (ready) localStorage.setItem(REDEMPTIONS_KEY, JSON.stringify(couponRedemptions)); }, [couponRedemptions, ready]);
  useEffect(() => {
    if (ready) {
      if (appliedCoupon) {
        localStorage.setItem(APPLIED_COUPON_KEY, JSON.stringify(appliedCoupon));
      } else {
        localStorage.removeItem(APPLIED_COUPON_KEY);
      }
    }
  }, [appliedCoupon, ready]);
  useEffect(() => { if (ready) localStorage.setItem("cafe-restricted-words", JSON.stringify(restrictedWords)); }, [restrictedWords, ready]);
  useEffect(() => {
    if (ready) {
      localStorage.setItem("cafe-online", String(isCafeOnline));
    }
  }, [isCafeOnline, ready]);
  useEffect(() => { if (ready) localStorage.setItem("cafe-addons", JSON.stringify(addons)); }, [addons, ready]);
  useEffect(() => { if (ready) localStorage.setItem("cafe-inventory", JSON.stringify(inventory)); }, [inventory, ready]);
  useEffect(() => { if (ready) localStorage.setItem("cafe-profile", JSON.stringify(cafeProfile)); }, [cafeProfile, ready]);

  const checkItemAvailability = (item: MenuItem): boolean => {
    if (!item.available) return false;
    if (item.ingredients && item.ingredients.length > 0) {
      for (const link of item.ingredients) {
        const ing = inventory.find(i => i.id === link.ingredientId);
        if (!ing || ing.quantity < link.quantityRequired) {
          return false;
        }
      }
    }
    return true;
  };

  const canAddMoreOfItem = (item: MenuItem, increment = 1): boolean => {
    if (!item.available) return false;
    if (!item.ingredients || item.ingredients.length === 0) return true;

    const ingredientUsage: Record<string, number> = {};
    for (const cartItem of cart) {
      if (cartItem.ingredients) {
        for (const link of cartItem.ingredients) {
          ingredientUsage[link.ingredientId] = (ingredientUsage[link.ingredientId] || 0) + (link.quantityRequired * cartItem.quantity);
        }
      }
    }

    for (const link of item.ingredients) {
      const needed = (ingredientUsage[link.ingredientId] || 0) + (link.quantityRequired * increment);
      const ing = inventory.find(i => i.id === link.ingredientId);
      if (!ing || ing.quantity < needed) {
        return false;
      }
    }
    return true;
  };

  const getCartIssues = (cartList: CartItem[]): { itemId: string; name: string; error: string }[] => {
    const issues: { itemId: string; name: string; error: string }[] = [];
    const ingredientUsage: Record<string, number> = {};

    // 1. Check manual availability first
    for (const item of cartList) {
      if (!item.available) {
        issues.push({
          itemId: item.cartItemId,
          name: item.name,
          error: "Item is manually marked out of stock by the café."
        });
      }
    }

    // 2. Check ingredient quantities sequentially
    for (const item of cartList) {
      if (item.ingredients) {
        for (const link of item.ingredients) {
          const ing = inventory.find(i => i.id === link.ingredientId);
          const currentUsage = ingredientUsage[link.ingredientId] || 0;
          const needed = link.quantityRequired * item.quantity;
          
          if (!ing || ing.quantity < (currentUsage + needed)) {
            const availableQty = ing ? ing.quantity : 0;
            const remainingForThis = Math.max(0, availableQty - currentUsage);
            const maxPossibleCount = Math.floor(remainingForThis / link.quantityRequired);
            
            issues.push({
              itemId: item.cartItemId,
              name: item.name,
              error: `Insufficient stock for ${ing?.name || "ingredients"}. (Cart: ${item.quantity}, Max Available: ${maxPossibleCount})`
            });
            
            ingredientUsage[link.ingredientId] = currentUsage + (maxPossibleCount * link.quantityRequired);
          } else {
            ingredientUsage[link.ingredientId] = currentUsage + needed;
          }
        }
      }
    }

    return issues;
  };

  const restoreInventoryForOrder = (order: Order, currentInventory: InventoryItem[]): InventoryItem[] => {
    if (!order.inventoryDeducted) return currentInventory;
    const refundedIngredients: Record<string, number> = {};
    for (const item of order.items) {
      if (item.ingredients) {
        for (const link of item.ingredients) {
          refundedIngredients[link.ingredientId] = (refundedIngredients[link.ingredientId] || 0) + (link.quantityRequired * item.quantity);
        }
      }
    }
    return currentInventory.map(item => {
      const refundQty = refundedIngredients[item.id];
      if (refundQty) {
        const newQty = item.quantity + refundQty;
        return { ...item, quantity: parseFloat(newQty.toFixed(4)) };
      }
      return item;
    });
  };

  const add = (item: MenuItem, selectedAddons: SelectedAddon[] = []) => {
    if (!canAddMoreOfItem(item, 1)) {
      alert(`Cannot add ${item.name} to cart. Insufficient stock for ingredients.`);
      return;
    }
    setCart(current => {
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

  const changeQuantity = (cartItemId: string, delta: number) => {
    if (delta > 0) {
      const cartItem = cart.find(item => item.cartItemId === cartItemId);
      if (cartItem && !canAddMoreOfItem(cartItem, 1)) {
        alert(`Cannot increase quantity. Insufficient stock for ingredients.`);
        return;
      }
    }
    setCart(current => current
      .map(item => item.cartItemId === cartItemId ? { ...item, quantity: item.quantity + delta } : item)
      .filter(item => item.quantity > 0));
  };

  const applyCoupon = (rawCode: string) => {
    if (!rawCode || !rawCode.trim()) {
      return { success: false, message: "Please enter a coupon code." };
    }
    const cleanCode = rawCode.trim().toUpperCase();
    const coupon = coupons.find(c => c.code.trim().toUpperCase() === cleanCode);
    if (!coupon) {
      return { success: false, message: "Coupon code not found." };
    }

    const subtotal = cart.reduce((sum, item) => {
      const addonsTotal = (item.selectedAddons || []).reduce((s, sa) => s + sa.price * sa.quantity, 0);
      return sum + (item.price + addonsTotal) * item.quantity;
    }, 0);

    const validation = validateCoupon(
      coupon,
      subtotal,
      customer?.phone,
      couponRedemptions
    );

    if (!validation.valid) {
      return { success: false, message: validation.message };
    }

    const applied: AppliedCoupon = {
      code: coupon.code,
      name: coupon.name,
      discountType: coupon.discountType,
      discountValue: coupon.discountValue,
      discountAmount: validation.discountAmount
    };

    setAppliedCoupon(applied);
    return {
      success: true,
      message: validation.message,
      discountAmount: validation.discountAmount
    };
  };

  const removeCoupon = () => {
    setAppliedCoupon(null);
  };

  const addCoupon = (data: Omit<Coupon, "id" | "createdAt">) => {
    const newCoupon: Coupon = {
      ...data,
      id: crypto.randomUUID(),
      code: data.code.trim().toUpperCase(),
      createdAt: new Date().toISOString()
    };
    setCoupons(current => [newCoupon, ...current]);
  };

  const updateCoupon = (id: string, updates: Partial<Coupon>) => {
    setCoupons(current => current.map(item => {
      if (item.id !== id) return item;
      return {
        ...item,
        ...updates,
        code: updates.code ? updates.code.trim().toUpperCase() : item.code
      };
    }));
  };

  const deleteCoupon = (id: string) => {
    setCoupons(current => current.filter(item => item.id !== id));
  };

  const toggleCouponActive = (id: string) => {
    setCoupons(current => current.map(item => item.id === id ? { ...item, active: !item.active } : item));
  };

  const placeOrder: Store["placeOrder"] = draft => {
    const now = new Date();

    const subtotal = draft.items.reduce((sum, item) => {
      const addonsTotal = (item.selectedAddons || []).reduce((s, sa) => s + sa.price * sa.quantity, 0);
      return sum + (item.price + addonsTotal) * item.quantity;
    }, 0);

    let finalDiscount = 0;
    let finalAppliedCoupon: AppliedCoupon | undefined = undefined;

    if (appliedCoupon) {
      const couponObj = coupons.find(c => c.code.trim().toUpperCase() === appliedCoupon.code.trim().toUpperCase());
      if (couponObj) {
        const val = validateCoupon(couponObj, subtotal, customer?.phone || draft.phone, couponRedemptions);
        if (val.valid && val.discountAmount > 0) {
          finalDiscount = val.discountAmount;
          finalAppliedCoupon = {
            ...appliedCoupon,
            discountAmount: val.discountAmount
          };
        }
      }
    }

    const netTotal = Math.max(0, subtotal - finalDiscount);
    const orderId = crypto.randomUUID();

    const order: Order = {
      ...draft,
      id: orderId,
      orderNumber: `CC-${String(now.getTime()).slice(-5)}`,
      subtotal,
      discountTotal: finalDiscount,
      total: netTotal,
      coupon: finalAppliedCoupon,
      status: "new",
      createdAt: now.toISOString(),
      inventoryDeducted: false
    };

    if (finalAppliedCoupon) {
      const couponObj = coupons.find(c => c.code.trim().toUpperCase() === finalAppliedCoupon!.code.trim().toUpperCase());
      if (couponObj) {
        const newRedemption: CouponRedemption = {
          id: crypto.randomUUID(),
          couponId: couponObj.id,
          couponCode: couponObj.code,
          orderId: orderId,
          customerPhone: customer?.phone || draft.phone,
          discountAmount: finalDiscount,
          createdAt: now.toISOString()
        };
        setCouponRedemptions(current => [newRedemption, ...current]);
      }
    }

    setOrders(current => [order, ...current]);
    setAppliedCoupon(null);
    return order;
  };

  // Guard: never touch completed or cancelled orders
  const updateStatus = (id: string, status: OrderStatus): { success: boolean; error?: string } => {
    const order = orders.find(o => o.id === id);
    if (!order) return { success: false, error: "Order not found." };
    if (order.status === "completed" || order.status === "cancelled") {
      return { success: false, error: "Completed or cancelled orders cannot be updated." };
    }

    if (status === "cancelled") {
      if (order.inventoryDeducted) {
        setInventory(current => restoreInventoryForOrder(order, current));
      }
      setOrders(current =>
        current.map(o => {
          if (o.id !== id) return o;
          const nextPayStatus =
            o.paymentStatus === "cash_collected" ? "cash_refunded" :
            o.paymentStatus === "online_paid" ? "online_refunded" :
            o.paymentStatus;
          return { ...o, status, paymentStatus: nextPayStatus, inventoryDeducted: false };
        })
      );
      return { success: true };
    }

    const isEnteringPreparing = status === "preparing" && order.status !== "preparing";
    const isLeavingPreparing = (status === "new" || status === "confirmed") && order.inventoryDeducted;
    let nextInventory = inventory;
    let nextInventoryDeducted = order.inventoryDeducted;

    if (isEnteringPreparing && !order.inventoryDeducted) {
      const requiredIngredients: Record<string, { name: string; amount: number; unit: string }> = {};

      for (const item of order.items) {
        if (item.ingredients) {
          for (const link of item.ingredients) {
            const ing = inventory.find(i => i.id === link.ingredientId);
            if (!ing) {
              return { success: false, error: `Ingredient with ID ${link.ingredientId} not found in inventory for item ${item.name}.` };
            }
            const qtyNeeded = link.quantityRequired * item.quantity;
            if (!requiredIngredients[link.ingredientId]) {
              requiredIngredients[link.ingredientId] = {
                name: ing.name,
                amount: 0,
                unit: ing.unit
              };
            }
            requiredIngredients[link.ingredientId].amount += qtyNeeded;
          }
        }
      }

      const insufficient: string[] = [];
      for (const [ingId, req] of Object.entries(requiredIngredients)) {
        const ing = inventory.find(i => i.id === ingId);
        const currentStock = ing ? ing.quantity : 0;
        if (currentStock < req.amount) {
          insufficient.push(`${req.name} (Required: ${req.amount.toFixed(4).replace(/\.?0+$/, '')} ${req.unit}, Available: ${currentStock} ${req.unit})`);
        }
      }

      if (insufficient.length > 0) {
        return {
          success: false,
          error: `Cannot start preparation. Insufficient stock for:\n- ${insufficient.join("\n- ")}`
        };
      }

      nextInventory = inventory.map(item => {
        const req = requiredIngredients[item.id];
        if (req) {
          const newQty = Math.max(0, item.quantity - req.amount);
          return { ...item, quantity: parseFloat(newQty.toFixed(4)) };
        }
        return item;
      });
      nextInventoryDeducted = true;
    } else if (isLeavingPreparing) {
      nextInventory = restoreInventoryForOrder(order, inventory);
      nextInventoryDeducted = false;
    }

    if (isEnteringPreparing && !order.inventoryDeducted) {
      setInventory(nextInventory);
    } else if (isLeavingPreparing) {
      setInventory(nextInventory);
    }

    setOrders(current =>
      current.map(o => {
        if (o.id !== id) return o;
        return { ...o, status, inventoryDeducted: nextInventoryDeducted };
      })
    );

    return { success: true };
  };

  const cancelOrderByCustomer = (id: string) => {
    const order = orders.find(o => o.id === id);
    if (!order) return;
    if (order.status === "completed" || order.status === "cancelled") return;

    const elapsed = (Date.now() - new Date(order.createdAt).getTime()) / 1000;
    if (elapsed >= 10) {
      alert("The 10-second cancellation window has expired.");
      return;
    }

    if (order.inventoryDeducted) {
      setInventory(current => restoreInventoryForOrder(order, current));
    }

    setOrders(current =>
      current.map(o => {
        if (o.id !== id) return o;
        const nextPayStatus =
          o.paymentStatus === "cash_collected" ? "cash_refunded" :
          o.paymentStatus === "online_paid" ? "online_refunded" :
          o.paymentStatus;
        return { ...o, status: "cancelled" as OrderStatus, cancelledBy: "customer" as const, paymentStatus: nextPayStatus, inventoryDeducted: false };
      })
    );
  };

  const cancelOrderByCafe = (id: string) => {
    const order = orders.find(o => o.id === id);
    if (!order) return;
    if (order.status === "completed" || order.status === "cancelled") return;

    if (order.inventoryDeducted) {
      setInventory(current => restoreInventoryForOrder(order, current));
    }

    setOrders(current =>
      current.map(o => {
        if (o.id !== id) return o;
        const nextPayStatus =
          o.paymentStatus === "cash_collected" ? "cash_refunded" :
          o.paymentStatus === "online_paid" ? "online_refunded" :
          o.paymentStatus;
        return { ...o, status: "cancelled" as OrderStatus, cancelledBy: "cafe" as const, paymentStatus: nextPayStatus, inventoryDeducted: false };
      })
    );
  };

  const markCashCollected = (id: string) => {
    const order = orders.find(o => o.id === id);
    if (!order) return;
    if (order.paymentMethod !== "cash" || order.paymentStatus !== "cash_pending") return;

    setOrders(current =>
      current.map(o => {
        if (o.id !== id) return o;
        return {
          ...o,
          paymentStatus: "cash_collected" as const,
          paymentCollectedAt: new Date().toISOString()
        };
      })
    );
  };

  const addMenuItem = (newItem: Omit<MenuItem, "id">) => {
    const item: MenuItem = {
      ...newItem,
      id: crypto.randomUUID()
    };
    setMenu(current => [...current, item]);
  };

  const updateMenuItem = (id: string, updates: Partial<MenuItem>) => {
    setMenu(current => current.map(item => item.id === id ? { ...item, ...updates } : item));
    // also update item details in cart if item exists there
    setCart(current => current.map(item => item.id === id ? { ...item, ...updates } as CartItem : item));
  };

  const deleteMenuItem = (id: string) => {
    setMenu(current => current.filter(item => item.id !== id));
    // remove from cart too
    setCart(current => current.filter(item => item.id !== id));
  };

  const loginCustomer = (phone: string) => {
    const found = customers.find(c => c.phone === phone);
    if (found) {
      setCustomer(found);
    }
  };

  const logoutCustomer = () => {
    setCustomer(null);
  };

  const registerCustomer = (phone: string, name: string) => {
    const newCust = { phone, name };
    setCustomers(current => {
      const filtered = current.filter(c => c.phone !== phone);
      return [...filtered, newCust];
    });
    setOrders(current => current.map(order => {
      if (order.phone === phone) {
        return { ...order, customerName: name };
      }
      return order;
    }));
    setCustomer(newCust);
  };

  const updateCustomerName = (name: string) => {
    if (!customer) return;
    const updated = { ...customer, name };
    setCustomer(updated);
    setCustomers(current => current.map(c => c.phone === customer.phone ? updated : c));
    setOrders(current => current.map(order => {
      if (order.phone === customer.phone) {
        return { ...order, customerName: name };
      }
      return order;
    }));
  };

  const addRestrictedWord = (word: string) => {
    const trimmed = word.trim().toLowerCase();
    if (!trimmed) return;
    setRestrictedWords(current => {
      if (current.includes(trimmed)) return current;
      return [...current, trimmed];
    });
  };

  const updateRestrictedWord = (oldWord: string, newWord: string) => {
    const trimmedOld = oldWord.trim().toLowerCase();
    const trimmedNew = newWord.trim().toLowerCase();
    if (!trimmedNew) return;
    setRestrictedWords(current => {
      const filtered = current.filter(w => w !== trimmedOld);
      if (filtered.includes(trimmedNew)) return filtered;
      return [...filtered, trimmedNew];
    });
  };

  const deleteRestrictedWord = (word: string) => {
    const trimmed = word.trim().toLowerCase();
    setRestrictedWords(current => current.filter(w => w !== trimmed));
  };

  const addAddon = (name: string, price: number) => {
    const item: Addon = {
      id: crypto.randomUUID(),
      name: name.trim(),
      price
    };
    setAddons(current => [...current, item]);
  };

  const updateAddon = (id: string, name: string, price: number) => {
    setAddons(current => current.map(item => item.id === id ? { ...item, name: name.trim(), price } : item));
  };

  const deleteAddon = (id: string) => {
    setAddons(current => current.filter(item => item.id !== id));
  };

  const addInventoryItem = (newItem: Omit<InventoryItem, "id">) => {
    const item: InventoryItem = {
      ...newItem,
      id: crypto.randomUUID()
    };
    setInventory(current => [...current, item]);
  };

  const updateInventoryItem = (id: string, updates: Partial<InventoryItem>) => {
    setInventory(current => current.map(item => item.id === id ? { ...item, ...updates } : item));
  };

  const deleteInventoryItem = (id: string) => {
    setInventory(current => current.filter(item => item.id !== id));
  };

  const adjustStock = (id: string, delta: number) => {
    setInventory(current => current.map(item => {
      if (item.id !== id) return item;
      return { ...item, quantity: Math.max(0, item.quantity + delta) };
    }));
  };

  const updateCafeProfile = (updates: Partial<CafeProfile>) => {
    setCafeProfile(current => ({ ...current, ...updates }));
  };

  return (
    <StoreContext.Provider value={{
      cart, orders, menu, ready, add, changeQuantity,
      clearCart: () => setCart([]),
      placeOrder, updateStatus, cancelOrderByCustomer, cancelOrderByCafe, markCashCollected,
      addMenuItem, updateMenuItem, deleteMenuItem,
      customer, customers, loginCustomer, logoutCustomer, registerCustomer,
      updateCustomerName,
      restrictedWords, addRestrictedWord, updateRestrictedWord, deleteRestrictedWord,
      isCafeOnline, setCafeOnline,
      addons, addAddon, updateAddon, deleteAddon,
      inventory, addInventoryItem, updateInventoryItem, deleteInventoryItem, adjustStock,
      checkItemAvailability, canAddMoreOfItem, getCartIssues,
      cafeProfile, updateCafeProfile,
      coupons, couponRedemptions, appliedCoupon,
      applyCoupon, removeCoupon, addCoupon, updateCoupon, deleteCoupon, toggleCouponActive
    }}>
      {children}
    </StoreContext.Provider>
  );
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore must be used inside StoreProvider");
  return value;
}

