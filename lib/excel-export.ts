import * as XLSX from "xlsx";
import { Order } from "./types";
import { money } from "./data";

const paymentStatusLabels: Record<string, string> = {
  cash_pending: "Cash Pending",
  cash_collected: "Cash Collected",
  cash_refunded: "Cash Refunded",
  online_paid: "Online Paid",
  online_refunded: "Online Refunded",
};

export function exportOrderReportToExcel(orders: Order[], rangeLabel: string) {
  // 1. Summary calculations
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
  
  const summaryRows = [
    { Metric: "Report Date Range", Value: rangeLabel },
    { Metric: "Generated At", Value: new Date().toLocaleString() },
    { Metric: "", Value: "" },
    { Metric: "--- Order Volume ---", Value: "" },
    { Metric: "Total Orders Placed", Value: totalOrders },
    { Metric: "Completed Orders", Value: completedOrders },
    { Metric: "Orders In Progress", Value: ordersInProgress },
    { Metric: "Cancelled Orders", Value: cancelledOrders },
    { Metric: "", Value: "" },
    { Metric: "--- Revenue & Financials ---", Value: "" },
    { Metric: "Gross Revenue (All Placed)", Value: money(grossRevenue) },
    { Metric: "Net Revenue (Non-Cancelled)", Value: money(netRevenue) },
    { Metric: "Cash Orders Count", Value: cashOrdersCount },
    { Metric: "Cash Revenue Total", Value: money(cashRevenue) },
    { Metric: "Online/UPI Orders Count", Value: onlineOrdersCount },
    { Metric: "Online/UPI Revenue Total", Value: money(onlineRevenue) },
    { Metric: "Average Order Value (AOV)", Value: money(Number(averageOrderValue.toFixed(2))) },
    { Metric: "Highest Order Value", Value: money(highestOrderValue) },
    { Metric: "Lowest Order Value", Value: money(lowestOrderValue) },
    { Metric: "", Value: "" },
    { Metric: "--- Refund Analytics ---", Value: "" },
    { Metric: "Total Refunded Orders", Value: totalRefundedOrders },
    { Metric: "Total Return (Refund) Amount", Value: money(totalReturn) },
    { Metric: "Total Return Cash", Value: money(totalReturnCash) },
    { Metric: "Total Return Online", Value: money(totalReturnOnline) },
    { Metric: "Refunds due to Customer Cancellation", Value: money(refundCustomer) },
    { Metric: "Refunds due to Eleven Bites Cancellation", Value: money(refundCafe) }
  ];
  
  // 2. Orders Sheet Data
  const ordersRows = orders.map(o => ({
    "Order Number": o.orderNumber,
    "Customer Name": o.customerName,
    "Phone": o.phone,
    "Date & Time": new Date(o.createdAt).toLocaleString(),
    "Status": o.status.toUpperCase(),
    "Payment Method": o.paymentMethod.toUpperCase(),
    "Payment Status": (paymentStatusLabels[o.paymentStatus] || o.paymentStatus).toUpperCase(),
    "Order Total": o.total,
    "Source": o.source.toUpperCase(),
    "Cancelled By": o.cancelledBy ? o.cancelledBy.toUpperCase() : "N/A"
  }));
  
  // 3. Revenue Sheet Data
  const revenueRows = orders.filter(o => ["cash_collected", "online_paid"].includes(o.paymentStatus)).map(o => ({
    "Date & Time": new Date(o.createdAt).toLocaleString(),
    "Order Number": o.orderNumber,
    "Customer Name": o.customerName,
    "Payment Method": o.paymentMethod.toUpperCase(),
    "Order Total": o.total
  }));
  
  // 4. Payments Sheet Data
  const paymentsRows = activeOrders.map(o => ({
    "Order Number": o.orderNumber,
    "Customer Name": o.customerName,
    "Payment Method": o.paymentMethod.toUpperCase(),
    "Amount": o.total,
    "Status": (paymentStatusLabels[o.paymentStatus] || o.paymentStatus).toUpperCase()
  }));
  const paymentsSummary = [
    { "Payment Method": "CASH TOTAL", "Amount": cashRevenue },
    { "Payment Method": "ONLINE/UPI TOTAL", "Amount": onlineRevenue },
    { "Payment Method": "COMBINED TOTAL", "Amount": cashRevenue + onlineRevenue }
  ];
  
  // 5. Refunds Sheet Data
  const refundsRows = orders.filter(o => ["cash_refunded", "online_refunded"].includes(o.paymentStatus)).map(o => ({
    "Date & Time": new Date(o.createdAt).toLocaleString(),
    "Order Number": o.orderNumber,
    "Customer Name": o.customerName,
    "Cancelled By": o.cancelledBy ? o.cancelledBy.toUpperCase() : "UNKNOWN",
    "Refund Amount": o.total,
    "Payment Method": o.paymentMethod.toUpperCase()
  }));
  
  // Create workbook
  const wb = XLSX.utils.book_new();
  
  const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
  XLSX.utils.book_append_sheet(wb, wsSummary, "Summary");
  
  const wsOrders = XLSX.utils.json_to_sheet(ordersRows);
  XLSX.utils.book_append_sheet(wb, wsOrders, "Orders");
  
  const wsRevenue = XLSX.utils.json_to_sheet(revenueRows);
  XLSX.utils.book_append_sheet(wb, wsRevenue, "Revenue");
  
  const wsPayments = XLSX.utils.json_to_sheet(paymentsRows);
  if (paymentsRows.length > 0) {
    XLSX.utils.sheet_add_json(wsPayments, [{}], { skipHeader: true, origin: -1 });
  }
  XLSX.utils.sheet_add_json(wsPayments, paymentsSummary, { origin: -1 });
  XLSX.utils.book_append_sheet(wb, wsPayments, "Payments");
  
  const wsRefunds = XLSX.utils.json_to_sheet(refundsRows);
  if (refundsRows.length > 0) {
    const refundSummary = [
      { "Cancelled By": "CUSTOMER TOTAL", "Refund Amount": refundCustomer },
      { "Cancelled By": "CAFE TOTAL", "Refund Amount": refundCafe },
      { "Cancelled By": "CASH RETURN TOTAL", "Refund Amount": totalReturnCash },
      { "Cancelled By": "ONLINE RETURN TOTAL", "Refund Amount": totalReturnOnline },
      { "Cancelled By": "COMBINED TOTAL", "Refund Amount": refundedAmount }
    ];
    XLSX.utils.sheet_add_json(wsRefunds, [{}], { skipHeader: true, origin: -1 });
    XLSX.utils.sheet_add_json(wsRefunds, refundSummary, { origin: -1 });
  }
  XLSX.utils.book_append_sheet(wb, wsRefunds, "Refunds");
  
  // Save to file
  const dateStr = new Date().toISOString().split("T")[0];
  const cleanedRangeLabel = rangeLabel.replace(/\s+/g, "_");
  XLSX.writeFile(wb, `Eleven_Bites_Report_${cleanedRangeLabel}_${dateStr}.xlsx`);
}
