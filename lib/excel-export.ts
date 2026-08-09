import ExcelJS from "exceljs";
import { Order } from "./types";

// ─── Payment status labels (preserved from original) ─────────────────────────
const paymentStatusLabels: Record<string, string> = {
  cash_pending: "Cash Pending",
  cash_collected: "Cash Collected",
  cash_refunded: "Cash Refunded",
  online_paid: "Online Paid",
  online_refunded: "Online Refunded",
};

// ─── Design tokens ───────────────────────────────────────────────────────────
const COLORS = {
  dark: "171717",         // Near-black / charcoal
  accent: "D97706",       // Warm orange
  white: "FFFFFF",
  sectionBg: "F1F0ED",    // Very light neutral
  secondaryText: "78716C",
  border: "E7E5E4",       // Very light neutral border
};

const FONT_BASE = "Calibri";

const CURRENCY_FMT = "₹#,##0";

// ─── Reusable style helpers ──────────────────────────────────────────────────
function darkHeaderFill(): ExcelJS.FillPattern {
  return { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.dark } };
}

function sectionBgFill(): ExcelJS.FillPattern {
  return { type: "pattern", pattern: "solid", fgColor: { argb: COLORS.sectionBg } };
}

function thinBorder(): Partial<ExcelJS.Borders> {
  const side: Partial<ExcelJS.Border> = { style: "thin", color: { argb: COLORS.border } };
  return { top: side, bottom: side, left: side, right: side };
}

function orangeBottomBorder(): Partial<ExcelJS.Borders> {
  return { bottom: { style: "medium", color: { argb: COLORS.accent } } };
}

function headerFont(size = 10): Partial<ExcelJS.Font> {
  return { name: FONT_BASE, bold: true, size, color: { argb: COLORS.white } };
}

function bodyFont(size = 10): Partial<ExcelJS.Font> {
  return { name: FONT_BASE, size, color: { argb: COLORS.dark } };
}

function secondaryFont(size = 10): Partial<ExcelJS.Font> {
  return { name: FONT_BASE, size, color: { argb: COLORS.secondaryText } };
}

function accentFont(size = 10): Partial<ExcelJS.Font> {
  return { name: FONT_BASE, bold: true, size, color: { argb: COLORS.accent } };
}

// Format date as "09 Aug 2026 18:42"
function formatDateTime(dateStr: string): string {
  const d = new Date(dateStr);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  const month = months[d.getMonth()];
  const year = d.getFullYear();
  const hours = String(d.getHours()).padStart(2, "0");
  const minutes = String(d.getMinutes()).padStart(2, "0");
  return `${day} ${month} ${year} ${hours}:${minutes}`;
}

// Format date as "09 Aug" or "09 Aug 2026"
function formatDateShort(dateStr: string, includeYear = false): string {
  const d = new Date(dateStr);
  const months = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];
  const day = String(d.getDate()).padStart(2, "0");
  const month = months[d.getMonth()];
  if (includeYear) return `${day} ${month} ${d.getFullYear()}`;
  return `${day} ${month}`;
}

// Parse the rangeLabel into a formatted report period string
// rangeLabel comes as: "Today", "This Week", "This Month", "Custom (YYYY-MM-DD to YYYY-MM-DD)"
function buildReportPeriod(rangeLabel: string, orders: Order[]): string {
  const now = new Date();

  if (rangeLabel === "Today") {
    return `REPORT PERIOD  •  ${formatDateShort(now.toISOString(), true)}  •  Today`;
  }
  if (rangeLabel === "This Week") {
    const day = now.getDay();
    const diff = now.getDate() - day + (day === 0 ? -6 : 1);
    const weekStart = new Date(now);
    weekStart.setDate(diff);
    weekStart.setHours(0, 0, 0, 0);
    return `REPORT PERIOD  •  ${formatDateShort(weekStart.toISOString(), true)} → ${formatDateShort(now.toISOString(), true)}  •  This Week`;
  }
  if (rangeLabel === "This Month") {
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    return `REPORT PERIOD  •  ${formatDateShort(monthStart.toISOString(), true)} → ${formatDateShort(now.toISOString(), true)}  •  This Month`;
  }
  // Custom (YYYY-MM-DD to YYYY-MM-DD)
  const match = rangeLabel.match(/Custom\s*\((\S+)\s+to\s+(\S+)\)/i);
  if (match) {
    return `REPORT PERIOD  •  ${formatDateShort(match[1], true)} → ${formatDateShort(match[2], true)}  •  Custom`;
  }
  return `REPORT PERIOD  •  ${rangeLabel}`;
}

// Apply a dark-header row to a worksheet
function applyTableHeader(ws: ExcelJS.Worksheet, row: number, startCol: number, headers: string[], colWidths: number[]) {
  headers.forEach((h, i) => {
    const cell = ws.getCell(row, startCol + i);
    cell.value = h;
    cell.font = headerFont();
    cell.fill = darkHeaderFill();
    cell.alignment = { vertical: "middle", horizontal: "left" };
    cell.border = {
      ...thinBorder(),
      bottom: { style: "medium", color: { argb: COLORS.accent } },
    };
  });
  // Set column widths
  colWidths.forEach((w, i) => {
    const col = ws.getColumn(startCol + i);
    if (!col.width || col.width < w) col.width = w;
  });
  // Row height
  ws.getRow(row).height = 24;
}

// Apply body row styling
function applyTableBodyCell(cell: ExcelJS.Cell, isCurrency = false) {
  cell.font = bodyFont();
  cell.border = thinBorder();
  cell.alignment = { vertical: "middle", horizontal: "left" };
  if (isCurrency && typeof cell.value === "number") {
    cell.numFmt = CURRENCY_FMT;
  }
}

// Write section header (orange label with subtle background)
function writeSectionHeader(ws: ExcelJS.Worksheet, row: number, col: number, text: string, spanCols = 4) {
  const cell = ws.getCell(row, col);
  cell.value = text;
  cell.font = accentFont(11);
  cell.fill = sectionBgFill();
  cell.alignment = { vertical: "middle", horizontal: "left" };
  // Fill background across span
  for (let c = col + 1; c < col + spanCols; c++) {
    const sc = ws.getCell(row, c);
    sc.fill = sectionBgFill();
  }
  ws.getRow(row).height = 22;
}

// ─── MAIN EXPORT FUNCTION ────────────────────────────────────────────────────
export async function exportOrderReportToExcel(orders: Order[], rangeLabel: string) {
  // ═══════════════════════════════════════════════════════════════════════════
  // CALCULATIONS — ALL PRESERVED EXACTLY FROM ORIGINAL
  // ═══════════════════════════════════════════════════════════════════════════
  const totalOrders = orders.length;
  const completedOrders = orders.filter(o => o.status === "completed").length;
  const cancelledOrders = orders.filter(o => o.status === "cancelled").length;
  const ordersInProgress = orders.filter(o => !["completed", "cancelled"].includes(o.status)).length;

  const activeOrders = orders.filter(o => o.status !== "cancelled");
  const grossRevenue = orders.reduce((sum, o) => sum + o.total, 0);
  const refundedAmount = orders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus)).reduce((sum, o) => sum + o.total, 0);

  const cashOrdersCount = orders.filter(o => o.paymentStatus === "cash_collected").length;
  const cashRevenue = orders.filter(o => o.paymentStatus === "cash_collected").reduce((sum, o) => sum + o.total, 0);

  const onlineOrdersCount = orders.filter(o => o.paymentStatus === "online_paid").length;
  const onlineRevenue = orders.filter(o => o.paymentStatus === "online_paid").reduce((sum, o) => sum + o.total, 0);

  const netRevenue = cashRevenue + onlineRevenue;

  const paidOrders = orders.filter(o => ["cash_collected", "online_paid"].includes(o.paymentStatus));
  const averageOrderValue = paidOrders.length > 0 ? netRevenue / paidOrders.length : 0;

  const orderAmounts = activeOrders.map(o => o.total);
  const highestOrderValue = orderAmounts.length > 0 ? Math.max(...orderAmounts) : 0;
  const lowestOrderValue = orderAmounts.length > 0 ? Math.min(...orderAmounts) : 0;

  const totalRefundedOrders = orders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus)).length;
  const refundCustomer = orders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus) && o.cancelledBy === "customer").reduce((sum, o) => sum + o.total, 0);
  const refundCafe = orders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus) && o.cancelledBy === "cafe").reduce((sum, o) => sum + o.total, 0);

  const totalReturn = refundedAmount;
  const totalReturnCash = orders.filter(o => o.paymentStatus === "cash_refunded").reduce((sum, o) => sum + o.total, 0);
  const totalReturnOnline = orders.filter(o => o.paymentStatus === "online_refunded").reduce((sum, o) => sum + o.total, 0);

  // Cancellation counts by who cancelled
  const cancelledByCustomerCount = orders.filter(o => o.status === "cancelled" && o.cancelledBy === "customer").length;
  const cancelledByCafeCount = orders.filter(o => o.status === "cancelled" && o.cancelledBy === "cafe").length;
  const cancelledByCustomerAmount = orders.filter(o => o.status === "cancelled" && o.cancelledBy === "customer").reduce((sum, o) => sum + o.total, 0);
  const cancelledByCafeAmount = orders.filter(o => o.status === "cancelled" && o.cancelledBy === "cafe").reduce((sum, o) => sum + o.total, 0);

  // Pending amounts
  const cashPendingAmount = orders.filter(o => o.paymentStatus === "cash_pending").reduce((sum, o) => sum + o.total, 0);

  // Revenue by day aggregation
  const revenueByDay: Record<string, { orders: number; gross: number; refunds: number; net: number }> = {};
  orders.forEach(o => {
    const dateKey = new Date(o.createdAt).toISOString().split("T")[0];
    if (!revenueByDay[dateKey]) revenueByDay[dateKey] = { orders: 0, gross: 0, refunds: 0, net: 0 };
    revenueByDay[dateKey].orders += 1;
    revenueByDay[dateKey].gross += o.total;
    if (["cash_refunded", "online_refunded"].includes(o.paymentStatus)) {
      revenueByDay[dateKey].refunds += o.total;
    }
    if (["cash_collected", "online_paid"].includes(o.paymentStatus)) {
      revenueByDay[dateKey].net += o.total;
    }
  });

  const reportPeriod = buildReportPeriod(rangeLabel, orders);
  const refundPercent = grossRevenue > 0 ? Math.round((refundedAmount / grossRevenue) * 100) : 0;
  const avgNetOrder = paidOrders.length > 0 ? Math.round(netRevenue / paidOrders.length) : 0;

  // ═══════════════════════════════════════════════════════════════════════════
  // WORKBOOK CREATION
  // ═══════════════════════════════════════════════════════════════════════════
  const wb = new ExcelJS.Workbook();
  wb.creator = "Eleven Bites";
  wb.created = new Date();

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 1 — SUMMARY
  // ═══════════════════════════════════════════════════════════════════════════
  const wsSummary = wb.addWorksheet("Summary");

  // Print setup
  wsSummary.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Column widths for summary layout (8 columns used)
  wsSummary.getColumn(1).width = 18;
  wsSummary.getColumn(2).width = 14;
  wsSummary.getColumn(3).width = 16;
  wsSummary.getColumn(4).width = 12;
  wsSummary.getColumn(5).width = 18;
  wsSummary.getColumn(6).width = 14;
  wsSummary.getColumn(7).width = 16;
  wsSummary.getColumn(8).width = 12;

  // ── Top Header ──
  // Row 1: ELEVEN BITES
  const titleCell = wsSummary.getCell(1, 1);
  titleCell.value = "ELEVEN BITES";
  titleCell.font = { name: FONT_BASE, bold: true, size: 22, color: { argb: COLORS.dark } };
  titleCell.alignment = { vertical: "middle" };
  wsSummary.mergeCells(1, 1, 1, 8);
  wsSummary.getRow(1).height = 36;

  // Row 2: BUSINESS REPORT
  const subtitleCell = wsSummary.getCell(2, 1);
  subtitleCell.value = "BUSINESS REPORT";
  subtitleCell.font = { name: FONT_BASE, bold: true, size: 13, color: { argb: COLORS.dark } };
  subtitleCell.alignment = { vertical: "middle" };
  wsSummary.mergeCells(2, 1, 2, 8);

  // Row 3: Report period
  const periodCell = wsSummary.getCell(3, 1);
  periodCell.value = reportPeriod;
  periodCell.font = secondaryFont(10);
  periodCell.alignment = { vertical: "middle" };
  wsSummary.mergeCells(3, 1, 3, 8);

  // Row 4: spacer

  // ── Primary KPI Row ──
  // Row 5: KPI labels
  const kpiLabels1 = ["TOTAL ORDERS", "", "GROSS SALES", "", "REFUNDS", "", "NET SALES", ""];
  const kpiCols1 = [1, 2, 3, 4, 5, 6, 7, 8];
  const kpiLabelPositions = [
    { col: 1, span: 2, label: "TOTAL ORDERS" },
    { col: 3, span: 2, label: "GROSS SALES" },
    { col: 5, span: 2, label: "REFUNDS" },
    { col: 7, span: 2, label: "NET SALES" },
  ];
  kpiLabelPositions.forEach(({ col, span, label }) => {
    const cell = wsSummary.getCell(5, col);
    cell.value = label;
    cell.font = { name: FONT_BASE, bold: true, size: 9, color: { argb: COLORS.secondaryText } };
    cell.alignment = { vertical: "bottom", horizontal: "left" };
    if (span > 1) wsSummary.mergeCells(5, col, 5, col + span - 1);
  });
  wsSummary.getRow(5).height = 20;

  // Row 6: KPI values
  const kpiValues1 = [
    { col: 1, span: 2, value: totalOrders, isCurrency: false },
    { col: 3, span: 2, value: grossRevenue, isCurrency: true },
    { col: 5, span: 2, value: refundedAmount, isCurrency: true },
    { col: 7, span: 2, value: netRevenue, isCurrency: true },
  ];
  kpiValues1.forEach(({ col, span, value, isCurrency }) => {
    const cell = wsSummary.getCell(6, col);
    cell.value = value;
    cell.font = { name: FONT_BASE, bold: true, size: 20, color: { argb: COLORS.dark } };
    cell.alignment = { vertical: "top", horizontal: "left" };
    if (isCurrency) cell.numFmt = CURRENCY_FMT;
    if (span > 1) wsSummary.mergeCells(6, col, 6, col + span - 1);
  });
  wsSummary.getRow(6).height = 32;

  // Row 7: spacer

  // ── Secondary KPI Row ──
  // Row 8 (was 9): labels
  const kpiLabelPositions2 = [
    { col: 1, span: 2, label: "COMPLETED" },
    { col: 3, span: 2, label: "CANCELLED" },
    { col: 5, span: 2, label: "CASH" },
    { col: 7, span: 2, label: "UPI" },
  ];
  kpiLabelPositions2.forEach(({ col, span, label }) => {
    const cell = wsSummary.getCell(9, col);
    cell.value = label;
    cell.font = { name: FONT_BASE, bold: true, size: 9, color: { argb: COLORS.secondaryText } };
    cell.alignment = { vertical: "bottom", horizontal: "left" };
    if (span > 1) wsSummary.mergeCells(9, col, 9, col + span - 1);
  });
  wsSummary.getRow(9).height = 20;

  // Row 10: KPI values
  const kpiValues2 = [
    { col: 1, span: 2, value: completedOrders, isCurrency: false },
    { col: 3, span: 2, value: cancelledOrders, isCurrency: false },
    { col: 5, span: 2, value: cashRevenue, isCurrency: true },
    { col: 7, span: 2, value: onlineRevenue, isCurrency: true },
  ];
  kpiValues2.forEach(({ col, span, value, isCurrency }) => {
    const cell = wsSummary.getCell(10, col);
    cell.value = value;
    cell.font = { name: FONT_BASE, bold: true, size: 20, color: { argb: COLORS.dark } };
    cell.alignment = { vertical: "top", horizontal: "left" };
    if (isCurrency) cell.numFmt = CURRENCY_FMT;
    if (span > 1) wsSummary.mergeCells(10, col, 10, col + span - 1);
  });
  wsSummary.getRow(10).height = 32;

  // Rows 11-13: spacers

  // ── ORDER PERFORMANCE (Left) ──
  writeSectionHeader(wsSummary, 14, 1, "ORDER PERFORMANCE", 4);
  applyTableHeader(wsSummary, 15, 1, ["Status", "Orders", "Amount", "Share"], [18, 14, 16, 12]);

  const completedAmount = orders.filter(o => o.status === "completed").reduce((sum, o) => sum + o.total, 0);
  const cancelledAmount = orders.filter(o => o.status === "cancelled").reduce((sum, o) => sum + o.total, 0);
  const activeAmount = orders.filter(o => !["completed", "cancelled"].includes(o.status)).reduce((sum, o) => sum + o.total, 0);

  const perfRows = [
    { status: "Completed", count: completedOrders, amount: completedAmount, share: totalOrders > 0 ? Math.round((completedOrders / totalOrders) * 100) + "%" : "—" },
    { status: "Cancelled", count: cancelledOrders, amount: cancelledAmount, share: totalOrders > 0 ? Math.round((cancelledOrders / totalOrders) * 100) + "%" : "—" },
    { status: "Active", count: ordersInProgress, amount: activeAmount, share: totalOrders > 0 && ordersInProgress > 0 ? Math.round((ordersInProgress / totalOrders) * 100) + "%" : "—" },
  ];
  perfRows.forEach((row, i) => {
    const r = 16 + i;
    const c1 = wsSummary.getCell(r, 1); c1.value = row.status; applyTableBodyCell(c1);
    const c2 = wsSummary.getCell(r, 2); c2.value = row.count; applyTableBodyCell(c2);
    const c3 = wsSummary.getCell(r, 3); c3.value = row.amount; applyTableBodyCell(c3, true);
    const c4 = wsSummary.getCell(r, 4); c4.value = row.share; applyTableBodyCell(c4);
  });

  // ── PAYMENT MIX (Right, beside Order Performance) ──
  writeSectionHeader(wsSummary, 14, 5, "PAYMENT MIX", 4);
  applyTableHeader(wsSummary, 15, 5, ["Method", "Orders", "Amount", "Share"], [18, 14, 16, 12]);

  const totalPaidOrders = cashOrdersCount + onlineOrdersCount;
  const payMixRows = [
    { method: "Cash", count: cashOrdersCount, amount: cashRevenue, share: totalPaidOrders > 0 ? Math.round((cashOrdersCount / totalPaidOrders) * 100) + "%" : "—" },
    { method: "UPI", count: onlineOrdersCount, amount: onlineRevenue, share: totalPaidOrders > 0 ? Math.round((onlineOrdersCount / totalPaidOrders) * 100) + "%" : "—" },
    { method: "Total", count: totalPaidOrders, amount: netRevenue, share: "100%" },
  ];
  payMixRows.forEach((row, i) => {
    const r = 16 + i;
    const c1 = wsSummary.getCell(r, 5); c1.value = row.method; applyTableBodyCell(c1);
    const c2 = wsSummary.getCell(r, 6); c2.value = row.count; applyTableBodyCell(c2);
    const c3 = wsSummary.getCell(r, 7); c3.value = row.amount; applyTableBodyCell(c3, true);
    const c4 = wsSummary.getCell(r, 8); c4.value = row.share; applyTableBodyCell(c4);
  });

  // Row 19: spacer

  // ── CANCELLATIONS & REFUNDS (Left) ──
  writeSectionHeader(wsSummary, 21, 1, "CANCELLATIONS & REFUNDS", 4);
  applyTableHeader(wsSummary, 22, 1, ["Cancelled By", "Orders", "Reversed", "Avg. Refund"], [18, 14, 16, 12]);

  const avgRefundCustomer = cancelledByCustomerCount > 0 ? Math.round(refundCustomer / cancelledByCustomerCount) : 0;
  const avgRefundCafe = cancelledByCafeCount > 0 ? Math.round(refundCafe / cancelledByCafeCount) : 0;
  const avgRefundTotal = cancelledOrders > 0 ? Math.round(refundedAmount / cancelledOrders) : 0;

  const cancelRows = [
    { by: "Customer", count: cancelledByCustomerCount, reversed: refundCustomer, avg: avgRefundCustomer },
    { by: "Cafe", count: cancelledByCafeCount, reversed: refundCafe, avg: avgRefundCafe },
    { by: "Total", count: cancelledOrders, reversed: refundedAmount, avg: avgRefundTotal },
  ];
  cancelRows.forEach((row, i) => {
    const r = 23 + i;
    const c1 = wsSummary.getCell(r, 1); c1.value = row.by; applyTableBodyCell(c1);
    const c2 = wsSummary.getCell(r, 2); c2.value = row.count; applyTableBodyCell(c2);
    const c3 = wsSummary.getCell(r, 3); c3.value = row.reversed; applyTableBodyCell(c3, true);
    const c4 = wsSummary.getCell(r, 4); c4.value = row.avg; applyTableBodyCell(c4, true);
  });

  // ── QUICK READ (Right, beside Cancellations) ──
  writeSectionHeader(wsSummary, 21, 5, "QUICK READ", 4);

  const qr1 = wsSummary.getCell(22, 5);
  qr1.value = "Net sales after refunds";
  qr1.font = secondaryFont(10);
  wsSummary.mergeCells(22, 5, 22, 8);

  const qr2 = wsSummary.getCell(23, 5);
  qr2.value = netRevenue;
  qr2.font = { name: FONT_BASE, bold: true, size: 18, color: { argb: COLORS.dark } };
  qr2.numFmt = CURRENCY_FMT;
  wsSummary.mergeCells(23, 5, 23, 8);

  const qr3 = wsSummary.getCell(24, 5);
  qr3.value = `${totalOrders} orders  •  ₹${avgNetOrder.toLocaleString("en-IN")} avg. net order`;
  qr3.font = secondaryFont(10);
  wsSummary.mergeCells(24, 5, 24, 8);

  const qr4 = wsSummary.getCell(25, 5);
  qr4.value = `Refunds represent ${refundPercent}% of gross sales`;
  qr4.font = accentFont(10);
  wsSummary.mergeCells(25, 5, 25, 8);

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 2 — ORDERS
  // ═══════════════════════════════════════════════════════════════════════════
  const wsOrders = wb.addWorksheet("Orders");
  wsOrders.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Title
  const ordTitle = wsOrders.getCell(1, 1);
  ordTitle.value = "ELEVEN BITES";
  ordTitle.font = { name: FONT_BASE, bold: true, size: 22, color: { argb: COLORS.dark } };
  wsOrders.mergeCells(1, 1, 1, 10);
  wsOrders.getRow(1).height = 36;

  const ordSub = wsOrders.getCell(2, 1);
  ordSub.value = "ORDER LEDGER";
  ordSub.font = { name: FONT_BASE, bold: true, size: 13, color: { argb: COLORS.dark } };
  wsOrders.mergeCells(2, 1, 2, 10);

  const ordPeriod = wsOrders.getCell(3, 1);
  ordPeriod.value = reportPeriod;
  ordPeriod.font = secondaryFont(10);
  wsOrders.mergeCells(3, 1, 3, 10);

  // Row 4: spacer

  // Table header at row 5
  const ordHeaders = ["Order #", "Date & Time", "Customer", "Phone", "Source", "Status", "Payment Method", "Payment Status", "Order Total", "Cancelled By"];
  const ordWidths = [12, 20, 18, 16, 12, 14, 18, 18, 14, 14];
  applyTableHeader(wsOrders, 5, 1, ordHeaders, ordWidths);

  // Data rows
  orders.forEach((o, i) => {
    const r = 6 + i;
    const vals: (string | number)[] = [
      `#${o.orderNumber}`,
      formatDateTime(o.createdAt),
      o.customerName,
      o.phone,
      o.source.charAt(0).toUpperCase() + o.source.slice(1),
      o.status.charAt(0).toUpperCase() + o.status.slice(1),
      o.paymentMethod.toUpperCase(),
      paymentStatusLabels[o.paymentStatus] || o.paymentStatus,
      o.total,
      o.cancelledBy ? o.cancelledBy.charAt(0).toUpperCase() + o.cancelledBy.slice(1) : "—",
    ];
    vals.forEach((v, ci) => {
      const cell = wsOrders.getCell(r, ci + 1);
      cell.value = v;
      applyTableBodyCell(cell, ci === 8); // Order Total column
    });
  });

  // Freeze row 5 (header) and enable auto-filter
  wsOrders.views = [{ state: "frozen", xSplit: 0, ySplit: 5 }];
  if (orders.length > 0) {
    wsOrders.autoFilter = { from: { row: 5, column: 1 }, to: { row: 5 + orders.length, column: 10 } };
  }

  // Print: repeat header row
  wsOrders.pageSetup.printTitlesRow = "5:5";

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 3 — REVENUE
  // ═══════════════════════════════════════════════════════════════════════════
  const wsRevenue = wb.addWorksheet("Revenue");
  wsRevenue.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Title
  const revTitle = wsRevenue.getCell(1, 1);
  revTitle.value = "ELEVEN BITES";
  revTitle.font = { name: FONT_BASE, bold: true, size: 22, color: { argb: COLORS.dark } };
  wsRevenue.mergeCells(1, 1, 1, 5);
  wsRevenue.getRow(1).height = 36;

  const revSub = wsRevenue.getCell(2, 1);
  revSub.value = "REVENUE";
  revSub.font = { name: FONT_BASE, bold: true, size: 13, color: { argb: COLORS.dark } };
  wsRevenue.mergeCells(2, 1, 2, 5);

  const revPeriod = wsRevenue.getCell(3, 1);
  revPeriod.value = reportPeriod;
  revPeriod.font = secondaryFont(10);
  wsRevenue.mergeCells(3, 1, 3, 5);

  // Row 4: spacer

  // ── Revenue Snapshot ──
  writeSectionHeader(wsRevenue, 5, 1, "REVENUE SNAPSHOT", 3);
  applyTableHeader(wsRevenue, 6, 1, ["Metric", "Amount", "Notes"], [22, 16, 22]);

  const revSnapRows = [
    { metric: "Gross Order Value", amount: grossRevenue, notes: "Before refunds" },
    { metric: "Refunds", amount: refundedAmount, notes: "Cancelled orders" },
    { metric: "Net Revenue", amount: netRevenue, notes: "After refunds" },
  ];
  revSnapRows.forEach((row, i) => {
    const r = 7 + i;
    const c1 = wsRevenue.getCell(r, 1); c1.value = row.metric; applyTableBodyCell(c1);
    const c2 = wsRevenue.getCell(r, 2); c2.value = row.amount; applyTableBodyCell(c2, true);
    const c3 = wsRevenue.getCell(r, 3); c3.value = row.notes; applyTableBodyCell(c3); c3.font = secondaryFont(10);
  });

  // Spacer rows 10-11

  // ── Revenue by Day ──
  writeSectionHeader(wsRevenue, 12, 1, "REVENUE BY DAY", 5);
  applyTableHeader(wsRevenue, 13, 1, ["Date", "Orders", "Gross Sales", "Refunds", "Net Sales"], [16, 12, 16, 16, 16]);

  wsRevenue.getColumn(1).width = 22;
  wsRevenue.getColumn(2).width = 16;
  wsRevenue.getColumn(3).width = 16;
  wsRevenue.getColumn(4).width = 16;
  wsRevenue.getColumn(5).width = 16;

  const sortedDays = Object.keys(revenueByDay).sort();
  sortedDays.forEach((dateKey, i) => {
    const r = 14 + i;
    const day = revenueByDay[dateKey];
    const c1 = wsRevenue.getCell(r, 1); c1.value = formatDateShort(dateKey, true); applyTableBodyCell(c1);
    const c2 = wsRevenue.getCell(r, 2); c2.value = day.orders; applyTableBodyCell(c2);
    const c3 = wsRevenue.getCell(r, 3); c3.value = day.gross; applyTableBodyCell(c3, true);
    const c4 = wsRevenue.getCell(r, 4); c4.value = day.refunds; applyTableBodyCell(c4, true);
    const c5 = wsRevenue.getCell(r, 5); c5.value = day.net; applyTableBodyCell(c5, true);
  });

  // Freeze header row for daily table
  wsRevenue.views = [{ state: "frozen", xSplit: 0, ySplit: 13 }];

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 4 — PAYMENTS
  // ═══════════════════════════════════════════════════════════════════════════
  const wsPayments = wb.addWorksheet("Payments");
  wsPayments.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Title
  const payTitle = wsPayments.getCell(1, 1);
  payTitle.value = "ELEVEN BITES";
  payTitle.font = { name: FONT_BASE, bold: true, size: 22, color: { argb: COLORS.dark } };
  wsPayments.mergeCells(1, 1, 1, 6);
  wsPayments.getRow(1).height = 36;

  const paySub = wsPayments.getCell(2, 1);
  paySub.value = "PAYMENT RECONCILIATION";
  paySub.font = { name: FONT_BASE, bold: true, size: 13, color: { argb: COLORS.dark } };
  wsPayments.mergeCells(2, 1, 2, 6);

  const payPeriod = wsPayments.getCell(3, 1);
  payPeriod.value = reportPeriod;
  payPeriod.font = secondaryFont(10);
  wsPayments.mergeCells(3, 1, 3, 6);

  // Row 4: spacer

  // ── Payment Overview ──
  writeSectionHeader(wsPayments, 5, 1, "PAYMENT OVERVIEW", 5);
  applyTableHeader(wsPayments, 6, 1, ["Method", "Orders", "Collected", "Pending", "Refunded"], [18, 14, 16, 16, 16]);

  wsPayments.getColumn(1).width = 18;
  wsPayments.getColumn(2).width = 14;
  wsPayments.getColumn(3).width = 16;
  wsPayments.getColumn(4).width = 16;
  wsPayments.getColumn(5).width = 16;
  wsPayments.getColumn(6).width = 16;

  const cashPending = orders.filter(o => o.paymentStatus === "cash_pending").reduce((sum, o) => sum + o.total, 0);
  // UPI has no pending — online_paid is immediate
  const overviewRows = [
    { method: "Cash", orders: cashOrdersCount, collected: cashRevenue, pending: cashPending, refunded: totalReturnCash },
    { method: "UPI", orders: onlineOrdersCount, collected: onlineRevenue, pending: 0, refunded: totalReturnOnline },
    { method: "Total", orders: cashOrdersCount + onlineOrdersCount, collected: netRevenue, pending: cashPending, refunded: refundedAmount },
  ];
  overviewRows.forEach((row, i) => {
    const r = 7 + i;
    const c1 = wsPayments.getCell(r, 1); c1.value = row.method; applyTableBodyCell(c1);
    const c2 = wsPayments.getCell(r, 2); c2.value = row.orders; applyTableBodyCell(c2);
    const c3 = wsPayments.getCell(r, 3); c3.value = row.collected; applyTableBodyCell(c3, true);
    const c4 = wsPayments.getCell(r, 4); c4.value = row.pending; applyTableBodyCell(c4, true);
    const c5 = wsPayments.getCell(r, 5); c5.value = row.refunded; applyTableBodyCell(c5, true);
  });

  // Spacer rows 10-12

  // ── CASH subsection (left) ──
  writeSectionHeader(wsPayments, 13, 1, "CASH", 3);
  applyTableHeader(wsPayments, 14, 1, ["Metric", "Amount", "Status"], [18, 14, 16]);

  const netCash = cashRevenue - totalReturnCash;
  const cashDetailRows = [
    { metric: "Cash Collected", amount: cashRevenue, status: "Collected" },
    { metric: "Cash Refunded", amount: totalReturnCash, status: "Refunded" },
    { metric: "Net Cash", amount: netCash, status: "Net" },
  ];
  cashDetailRows.forEach((row, i) => {
    const r = 15 + i;
    const c1 = wsPayments.getCell(r, 1); c1.value = row.metric; applyTableBodyCell(c1);
    const c2 = wsPayments.getCell(r, 2); c2.value = row.amount; applyTableBodyCell(c2, true);
    const c3 = wsPayments.getCell(r, 3); c3.value = row.status; applyTableBodyCell(c3);
  });

  // ── UPI subsection (right) ──
  writeSectionHeader(wsPayments, 13, 4, "UPI", 3);
  applyTableHeader(wsPayments, 14, 4, ["Metric", "Amount", "Status"], [18, 14, 16]);

  const netUpi = onlineRevenue - totalReturnOnline;
  const upiDetailRows = [
    { metric: "UPI Received", amount: onlineRevenue, status: "Received" },
    { metric: "UPI Refunded", amount: totalReturnOnline, status: "Refunded" },
    { metric: "Net UPI", amount: netUpi, status: "Net" },
  ];
  upiDetailRows.forEach((row, i) => {
    const r = 15 + i;
    const c1 = wsPayments.getCell(r, 4); c1.value = row.metric; applyTableBodyCell(c1);
    const c2 = wsPayments.getCell(r, 5); c2.value = row.amount; applyTableBodyCell(c2, true);
    const c3 = wsPayments.getCell(r, 6); c3.value = row.status; applyTableBodyCell(c3);
  });

  // ═══════════════════════════════════════════════════════════════════════════
  // SHEET 5 — REFUNDS
  // ═══════════════════════════════════════════════════════════════════════════
  const wsRefunds = wb.addWorksheet("Refunds");
  wsRefunds.pageSetup = { orientation: "landscape", fitToPage: true, fitToWidth: 1, fitToHeight: 0 };

  // Title
  const refTitle = wsRefunds.getCell(1, 1);
  refTitle.value = "ELEVEN BITES";
  refTitle.font = { name: FONT_BASE, bold: true, size: 22, color: { argb: COLORS.dark } };
  wsRefunds.mergeCells(1, 1, 1, 6);
  wsRefunds.getRow(1).height = 36;

  const refSub = wsRefunds.getCell(2, 1);
  refSub.value = "REFUND AUDIT";
  refSub.font = { name: FONT_BASE, bold: true, size: 13, color: { argb: COLORS.dark } };
  wsRefunds.mergeCells(2, 1, 2, 6);

  const refPeriod = wsRefunds.getCell(3, 1);
  refPeriod.value = reportPeriod;
  refPeriod.font = secondaryFont(10);
  wsRefunds.mergeCells(3, 1, 3, 6);

  // Row 4: spacer

  // ── Refund Snapshot (3 metric pairs across 6 columns) ──
  writeSectionHeader(wsRefunds, 5, 1, "REFUND SNAPSHOT", 6);
  applyTableHeader(wsRefunds, 6, 1, ["Metric", "Value", "Metric", "Value", "Metric", "Value"], [18, 12, 18, 12, 18, 12]);

  wsRefunds.getColumn(1).width = 18;
  wsRefunds.getColumn(2).width = 12;
  wsRefunds.getColumn(3).width = 18;
  wsRefunds.getColumn(4).width = 12;
  wsRefunds.getColumn(5).width = 18;
  wsRefunds.getColumn(6).width = 12;

  // Row 7: Cancelled Orders / Total Refunded / Customer Refunds
  const snap7 = [
    { col: 1, metric: "Cancelled Orders", value: cancelledOrders, isCurrency: false },
    { col: 3, metric: "Total Refunded", value: refundedAmount, isCurrency: true },
    { col: 5, metric: "Customer Refunds", value: refundCustomer, isCurrency: true },
  ];
  snap7.forEach(({ col, metric, value, isCurrency }) => {
    const mc = wsRefunds.getCell(7, col); mc.value = metric; applyTableBodyCell(mc);
    const vc = wsRefunds.getCell(7, col + 1); vc.value = value; applyTableBodyCell(vc, isCurrency);
  });

  // Row 8: Cafe Refunds / Cash Refunded / UPI Refunded
  const snap8 = [
    { col: 1, metric: "Cafe Refunds", value: refundCafe, isCurrency: true },
    { col: 3, metric: "Cash Refunded", value: totalReturnCash, isCurrency: true },
    { col: 5, metric: "UPI Refunded", value: totalReturnOnline, isCurrency: true },
  ];
  snap8.forEach(({ col, metric, value, isCurrency }) => {
    const mc = wsRefunds.getCell(8, col); mc.value = metric; applyTableBodyCell(mc);
    const vc = wsRefunds.getCell(8, col + 1); vc.value = value; applyTableBodyCell(vc, isCurrency);
  });

  // Spacer rows 9-11

  // ── Refund Transactions ──
  const refundOrders = orders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus));

  writeSectionHeader(wsRefunds, 12, 1, "REFUND TRANSACTIONS", 6);
  const refTxHeaders = ["Date & Time", "Order #", "Customer", "Cancelled By", "Refund Amount", "Refund Method"];
  const refTxWidths = [20, 12, 18, 16, 16, 16];
  applyTableHeader(wsRefunds, 13, 1, refTxHeaders, refTxWidths);

  refundOrders.forEach((o, i) => {
    const r = 14 + i;
    const vals: (string | number)[] = [
      formatDateTime(o.createdAt),
      `#${o.orderNumber}`,
      o.customerName,
      o.cancelledBy ? o.cancelledBy.charAt(0).toUpperCase() + o.cancelledBy.slice(1) : "Unknown",
      o.total,
      o.paymentMethod.toUpperCase(),
    ];
    vals.forEach((v, ci) => {
      const cell = wsRefunds.getCell(r, ci + 1);
      cell.value = v;
      applyTableBodyCell(cell, ci === 4); // Refund Amount column
    });
  });

  // Freeze header row and auto-filter for refund transactions
  wsRefunds.views = [{ state: "frozen", xSplit: 0, ySplit: 13 }];
  if (refundOrders.length > 0) {
    wsRefunds.autoFilter = { from: { row: 13, column: 1 }, to: { row: 13 + refundOrders.length, column: 6 } };
  }
  wsRefunds.pageSetup.printTitlesRow = "13:13";

  // ═══════════════════════════════════════════════════════════════════════════
  // SAVE WORKBOOK
  // ═══════════════════════════════════════════════════════════════════════════
  const dateStr = new Date().toISOString().split("T")[0];
  const cleanedRangeLabel = rangeLabel.replace(/\s+/g, "_");
  const filename = `Eleven_Bites_Report_${cleanedRangeLabel}_${dateStr}.xlsx`;

  // Generate buffer and trigger download in the browser
  const buffer = await wb.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
