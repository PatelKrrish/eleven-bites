export type Addon = {
  id: string;
  name: string;
  price: number;
};

export type SelectedAddon = {
  addonId: string;
  name: string;
  price: number;
  quantity: number;
};

export type InventoryItem = {
  id: string;
  name: string;
  quantity: number;
  unit: string;
};

export type MenuItemIngredient = {
  ingredientId: string;
  quantityRequired: number;
};

export type MenuItem = {
  id: string;
  name: string;
  description: string;
  price: number;
  category: string;
  image: string;
  vegetarian?: boolean;
  available: boolean;
  addons?: { addonId: string; maxQuantity: number }[];
  ingredients?: MenuItemIngredient[];
};

export type CartItem = MenuItem & {
  quantity: number;
  selectedAddons?: SelectedAddon[];
  cartItemId: string;
};
export type OrderStatus = "new" | "confirmed" | "preparing" | "ready" | "completed" | "cancelled";
export type PaymentMethod = "cash" | "upi";
export type PaymentStatus = "cash_pending" | "cash_collected" | "cash_refunded" | "online_paid" | "online_refunded";

export type Order = {
  id: string;
  orderNumber: string;
  customerName: string;
  phone: string;
  items: CartItem[];
  subtotal?: number;
  discountTotal?: number;
  total: number;
  status: OrderStatus;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  paymentCollectedAt?: string;
  source: "online" | "counter";
  note?: string;
  createdAt: string;
  cancelledBy?: "customer" | "cafe";
  inventoryDeducted?: boolean;
  coupon?: AppliedCoupon;
};

export type CouponDiscountType = "percentage" | "fixed";
export type CouponStatus = "active" | "scheduled" | "expired" | "disabled" | "limit_reached";

export type Coupon = {
  id: string;
  code: string;
  name: string;
  discountType: CouponDiscountType;
  discountValue: number;
  maxDiscount?: number;
  minOrderValue?: number;
  totalUsageLimit?: number;
  firstNUsersLimit?: number;
  perCustomerLimit?: number;
  startDate?: string;
  expiryDate?: string;
  active: boolean;
  successMessage?: string;
  failureMessage?: string;
  createdAt: string;
};

export type CouponRedemption = {
  id: string;
  couponId: string;
  couponCode: string;
  orderId: string;
  customerPhone?: string;
  discountAmount: number;
  createdAt: string;
};

export type AppliedCoupon = {
  code: string;
  name?: string;
  discountType: CouponDiscountType;
  discountValue: number;
  discountAmount: number;
};

export type Customer = {
  phone: string;
  name: string;
};

export type CafeProfile = {
  name: string;
  logo?: string;
  gst?: string;
  address: string;
  phone: string;
  footer?: string;
};