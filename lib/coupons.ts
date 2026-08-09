import { Coupon, CouponRedemption, CouponStatus } from "./types";

export function calculateCouponDiscount(coupon: Coupon, subtotal: number): number {
  if (subtotal <= 0) return 0;
  if (coupon.minOrderValue && subtotal < coupon.minOrderValue) return 0;

  if (coupon.discountType === "percentage") {
    const rawDiscount = Math.round((subtotal * coupon.discountValue) / 100);
    if (coupon.maxDiscount && coupon.maxDiscount > 0) {
      return Math.min(rawDiscount, coupon.maxDiscount);
    }
    return rawDiscount;
  } else if (coupon.discountType === "fixed") {
    return Math.min(coupon.discountValue, subtotal);
  }

  return 0;
}

export function getCouponStatus(coupon: Coupon, redemptionsCount: number, now: Date = new Date()): CouponStatus {
  if (!coupon.active) return "disabled";

  if (coupon.expiryDate) {
    const exp = new Date(coupon.expiryDate);
    if (!isNaN(exp.getTime()) && exp < now) {
      return "expired";
    }
  }

  if (coupon.startDate) {
    const start = new Date(coupon.startDate);
    if (!isNaN(start.getTime()) && start > now) {
      return "scheduled";
    }
  }

  const effectiveLimit = Math.min(
    coupon.totalUsageLimit && coupon.totalUsageLimit > 0 ? coupon.totalUsageLimit : Infinity,
    coupon.firstNUsersLimit && coupon.firstNUsersLimit > 0 ? coupon.firstNUsersLimit : Infinity
  );

  if (effectiveLimit !== Infinity && redemptionsCount >= effectiveLimit) {
    return "limit_reached";
  }

  return "active";
}

export function validateCoupon(
  coupon: Coupon | undefined | null,
  subtotal: number,
  customerPhone: string | undefined,
  redemptions: CouponRedemption[],
  now: Date = new Date()
): { valid: boolean; message: string; discountAmount: number } {
  if (!coupon) {
    return { valid: false, message: "Coupon code not found.", discountAmount: 0 };
  }

  const totalRedemptions = redemptions.filter(r => r.couponId === coupon.id).length;
  const status = getCouponStatus(coupon, totalRedemptions, now);

  if (status === "disabled") {
    return { valid: false, message: "This coupon is currently disabled.", discountAmount: 0 };
  }

  if (status === "expired") {
    return { valid: false, message: "This coupon has expired.", discountAmount: 0 };
  }

  if (status === "scheduled") {
    return { valid: false, message: "This coupon is not active yet.", discountAmount: 0 };
  }

  if (status === "limit_reached") {
    const msg = coupon.failureMessage || (coupon.firstNUsersLimit
      ? `Coupon limit reached. This offer was available for the first ${coupon.firstNUsersLimit} customers and has now ended.`
      : "This coupon has already reached its usage limit.");
    return { valid: false, message: msg, discountAmount: 0 };
  }

  if (coupon.perCustomerLimit && coupon.perCustomerLimit > 0 && customerPhone) {
    const userRedemptions = redemptions.filter(
      r => r.couponId === coupon.id && r.customerPhone && r.customerPhone.trim() === customerPhone.trim()
    ).length;

    if (userRedemptions >= coupon.perCustomerLimit) {
      return { valid: false, message: "This coupon has already been used on your account.", discountAmount: 0 };
    }
  }

  if (coupon.minOrderValue && coupon.minOrderValue > 0 && subtotal < coupon.minOrderValue) {
    return {
      valid: false,
      message: `Minimum order value is ₹${coupon.minOrderValue}.`,
      discountAmount: 0
    };
  }

  const discountAmount = calculateCouponDiscount(coupon, subtotal);
  if (discountAmount <= 0) {
    return { valid: false, message: "Coupon discount is not applicable for this cart amount.", discountAmount: 0 };
  }

  const successMessage = coupon.successMessage || `Coupon ${coupon.code} applied successfully!`;
  return { valid: true, message: successMessage, discountAmount };
}
