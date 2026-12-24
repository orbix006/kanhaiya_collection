"use client";

import React, { useState, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  Package,
  Inbox,
  Clock,
  Truck,
  CheckCircle2,
  Search,
  Filter,
  ArrowRight,
  Copy,
  Check,
  CreditCard,
  Banknote,
  AlertCircle,
  Eye,
  XCircle,
  RotateCcw,
  Calendar,
  ChevronLeft,
  ChevronRight,
  X,
  MapPin,
  User,
  ShieldCheck,
  Sparkles,
  FileText,
  AlertTriangle,
  Send,
  Archive,
  Trash2,
  Loader2,
  Download,
  Scale,
} from "lucide-react";
import {
  isPaymentSettled,
  type OrderDetails,
  type OrderStatus,
  type PaymentStatus,
  type AdminOrderListResult,
} from "@/lib/data/order-types";
import { maskPhone } from "@/lib/security/pii-mask";
import { getOrderKPIs } from "@/lib/mock-data/admin-store";
import {
  updateOrderStatusAction,
  updateOrderPaymentStatusAction,
  markOrderAsReadAction,
  archiveOrderAction,
  deleteOrderAction,
} from "@/app/(admin)/admin/orders/actions";
import { ConfirmationDialog } from "@/components/admin/confirmation-dialog";

interface OrderManagerProps {
  initialOrders: OrderDetails[];
  stats: Omit<AdminOrderListResult, "orders">;
}

const STATUS_CONFIG: Record<
  OrderStatus,
  { label: string; bg: string; text: string; border: string; icon: React.ComponentType<{ className?: string }> }
> = {
  pending: {
    label: "Pending",
    bg: "bg-amber-500/10",
    text: "text-amber-700 dark:text-amber-400",
    border: "border-amber-500/20",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    bg: "bg-blue-500/10",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-500/20",
    icon: CheckCircle2,
  },
  in_progress: {
    label: "In Progress",
    bg: "bg-blue-500/10",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-500/20",
    icon: Package,
  },
  processing: {
    label: "Packed",
    bg: "bg-indigo-500/10",
    text: "text-indigo-700 dark:text-indigo-400",
    border: "border-indigo-500/20",
    icon: Package,
  },
  shipped: {
    label: "Shipped",
    bg: "bg-purple-500/10",
    text: "text-purple-700 dark:text-purple-400",
    border: "border-purple-500/20",
    icon: Truck,
  },
  delivered: {
    label: "Delivered",
    bg: "bg-emerald-500/10",
    text: "text-emerald-700 dark:text-emerald-400",
    border: "border-emerald-500/20",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelled",
    bg: "bg-destructive/10",
    text: "text-destructive",
    border: "border-destructive/20",
    icon: XCircle,
  },
  refunded: {
    label: "Refunded",
    bg: "bg-orange-500/10",
    text: "text-orange-700 dark:text-orange-400",
    border: "border-orange-500/20",
    icon: RotateCcw,
  },
};

const PAYMENT_STATUS_CONFIG: Record<
  PaymentStatus,
  { label: string; bg: string; text: string }
> = {
  created: {
    label: "Created",
    bg: "bg-slate-500/15 text-slate-700 dark:text-slate-300",
    text: "Created",
  },
  pending: {
    label: "Pending",
    bg: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    text: "Pending",
  },
  authorized: {
    label: "Authorized",
    bg: "bg-blue-500/15 text-blue-700 dark:text-blue-400",
    text: "Authorized",
  },
  captured: {
    label: "Captured",
    bg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    text: "Captured",
  },
  paid: {
    label: "Paid",
    bg: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400",
    text: "Paid",
  },
  failed: {
    label: "Failed",
    bg: "bg-destructive/15 text-destructive",
    text: "Failed",
  },
  cancelled: {
    label: "Cancelled",
    bg: "bg-zinc-500/15 text-zinc-700 dark:text-zinc-400",
    text: "Cancelled",
  },
  refunded: {
    label: "Refunded",
    bg: "bg-orange-500/15 text-orange-700 dark:text-orange-400",
    text: "Refunded",
  },
  partially_refunded: {
    label: "Partially Refunded",
    bg: "bg-amber-500/15 text-amber-700 dark:text-amber-400",
    text: "Partially Refunded",
  },
  voided: {
    label: "Voided",
    bg: "bg-muted text-muted-foreground",
    text: "Voided",
  },
};

export function OrderManager({ initialOrders, stats }: OrderManagerProps) {
  // Orders State (initialized safely from server props)
  const [orders, setOrders] = useState<OrderDetails[]>(initialOrders);
  const [viewMode, setViewMode] = useState<"orders" | "reconciliation">("orders");

  // Search & Filter States
  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [readFilter, setReadFilter] = useState<"all" | "read" | "unread">("all");
  const [paymentStatusFilter, setPaymentStatusFilter] = useState<string>("all");
  const [dateRangeFilter, setDateRangeFilter] = useState<"all" | "today" | "7d" | "30d">("all");
  const [sortBy, setSortBy] = useState<"date_desc" | "date_asc" | "amount_desc" | "amount_asc" | "order_asc">("date_desc");

  // Pagination: Default 50 orders per page (Phase 2 Requirement B)
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(50);

  // Clipboard & Drawer States
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [selectedDrawerOrder, setSelectedDrawerOrder] = useState<OrderDetails | null>(null);

  // Administrative Notes input state for drawer
  const [orderNoteInput, setOrderNoteInput] = useState<string>("");
  const [isSavingNote, setIsSavingNote] = useState<boolean>(false);
  const [isMarkingRead, setIsMarkingRead] = useState<string | null>(null);

  // Feedback Banner & Confirmation Dialogs
  const [actionFeedback, setActionFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Administrative action loading states
  const [isDeletingOrder, setIsDeletingOrder] = useState<string | null>(null);
  const [isUpdatingStatus, setIsUpdatingStatus] = useState<string | null>(null);
  const [isUpdatingPayment, setIsUpdatingPayment] = useState<string | null>(null);

  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    title: string;
    description: string;
    actionType: "approve" | "cancel" | "archive" | "delete";
    order: OrderDetails | null;
  }>({
    isOpen: false,
    title: "",
    description: "",
    actionType: "approve",
    order: null,
  });
  const [isDialogSubmitting, setIsDialogSubmitting] = useState(false);

  // Synchronize state when initialOrders prop updates
  useEffect(() => {
    setOrders(initialOrders || []);
  }, [initialOrders]);

  // Sync drawer notes when an order is opened
  useEffect(() => {
    if (selectedDrawerOrder) {
      setOrderNoteInput(selectedDrawerOrder.notes || "");
    }
  }, [selectedDrawerOrder]);

  // Four KPI Cards (Strict requirement calculation matching database rules):
  // 1. Total Orders: Count all orders received
  // 2. New Orders: is_read = false
  // 3. Delivered Orders: status = 'delivered'
  // 4. In Progress Orders: is_read = true AND status not in ('delivered', 'cancelled')
  const kpis = useMemo(() => {
    if (stats?.kpis) {
      return stats.kpis;
    }
    const totalOrders = orders.length;
    const newOrders = orders.filter((o) => o.is_read === false).length;
    const deliveredOrders = orders.filter((o) => o.status === "delivered").length;
    const inProgressOrders = orders.filter(
      (o) => o.is_read !== false && o.status !== "delivered" && o.status !== "cancelled" && o.status !== "refunded"
    ).length;

    return {
      totalOrders,
      newOrders,
      deliveredOrders,
      inProgressOrders,
    };
  }, [orders, stats]);

  // Handler to mark an order as read without changing customer-facing status
  const handleMarkAsRead = async (orderId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setIsMarkingRead(orderId);
    try {
      const res = await markOrderAsReadAction(orderId);
      if (res.success) {
        setOrders((prev) =>
          prev.map((o) => (o.id === orderId ? { ...o, is_read: true } : o))
        );
        if (selectedDrawerOrder?.id === orderId) {
          setSelectedDrawerOrder((prev) => (prev ? { ...prev, is_read: true } : null));
        }
        setActionFeedback({
          type: "success",
          message: "Order marked as read.",
        });
      } else {
        setActionFeedback({
          type: "error",
          message: res.error || "Failed to mark order as read.",
        });
      }
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err.message || "An unexpected error occurred.",
      });
    } finally {
      setIsMarkingRead(null);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  // Financial & Settlement Reconciliation Aggregates
  const settlementStats = useMemo(() => {
    let grossCapturedPaise = 0;
    let processedRefundPaise = 0;
    let pendingRefundPaise = 0;
    let totalGatewayFeePaise = 0;

    for (const o of orders) {
      const amountPaise = o.amount_paise ?? Math.round((o.total || 0) * 100);
      if (isPaymentSettled(o.payment_status) || o.payment_status === "refunded") {
        grossCapturedPaise += amountPaise;
        totalGatewayFeePaise += (o.gateway_fee_paise || 0) + (o.gateway_tax_paise || 0);
      }
      processedRefundPaise += o.refunded_amount_paise || 0;
      for (const r of o.refund_records || []) {
        if (r.status === "pending") {
          pendingRefundPaise += r.amountPaise;
        }
      }
    }

    const netSettlementPaise = Math.max(
      0,
      grossCapturedPaise - processedRefundPaise - totalGatewayFeePaise
    );

    return {
      grossCapturedPaise,
      processedRefundPaise,
      pendingRefundPaise,
      totalGatewayFeePaise,
      netSettlementPaise,
    };
  }, [orders]);

  // Copy order ID helper
  const handleCopyOrderId = (id: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(id);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 2000);
  };

  // Status Tab Counts for Quick Navigation Tabs
  const statusTabCounts = useMemo(() => {
    return {
      all: orders.length,
      pending: orders.filter((o) => o.status === "pending").length,
      confirmed: orders.filter((o) => o.status === "confirmed").length,
      processing: orders.filter((o) => o.status === "processing").length,
      shipped: orders.filter((o) => o.status === "shipped").length,
      delivered: orders.filter((o) => o.status === "delivered").length,
      cancelled: orders.filter((o) => o.status === "cancelled").length,
    };
  }, [orders]);

  // Handler to update an order's status
  const handleUpdateStatus = async (
    orderId: string,
    newStatus: OrderStatus,
    e?: React.SyntheticEvent
  ) => {
    if (e) e.stopPropagation();
    setIsUpdatingStatus(orderId);
    try {
      const res = await updateOrderStatusAction(orderId, newStatus);
      if (res.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId || o.order_number === orderId
              ? { ...o, status: newStatus, updated_at: new Date().toISOString() }
              : o
          )
        );
        if (
          selectedDrawerOrder &&
          (selectedDrawerOrder.id === orderId || selectedDrawerOrder.order_number === orderId)
        ) {
          setSelectedDrawerOrder((prev) =>
            prev ? { ...prev, status: newStatus, updated_at: new Date().toISOString() } : null
          );
        }
        setActionFeedback({
          type: "success",
          message: res.message || `Order status updated to '${newStatus}'.`,
        });
      } else {
        setActionFeedback({
          type: "error",
          message: res.error || "Failed to update order status.",
        });
      }
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err.message || "An unexpected error occurred while updating status.",
      });
    } finally {
      setIsUpdatingStatus(null);
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  // Handler to update payment status
  const handleUpdatePaymentStatus = async (
    orderId: string,
    newPaymentStatus: PaymentStatus,
    e?: React.SyntheticEvent
  ) => {
    if (e) e.stopPropagation();
    setIsUpdatingPayment(orderId);
    try {
      const res = await updateOrderPaymentStatusAction(orderId, newPaymentStatus);
      if (res.success) {
        setOrders((prev) =>
          prev.map((o) =>
            o.id === orderId || o.order_number === orderId
              ? { ...o, payment_status: newPaymentStatus, updated_at: new Date().toISOString() }
              : o
          )
        );
        if (
          selectedDrawerOrder &&
          (selectedDrawerOrder.id === orderId || selectedDrawerOrder.order_number === orderId)
        ) {
          setSelectedDrawerOrder((prev) =>
            prev ? { ...prev, payment_status: newPaymentStatus, updated_at: new Date().toISOString() } : null
          );
        }
        setActionFeedback({
          type: "success",
          message: res.message || `Payment status updated to '${newPaymentStatus}'.`,
        });
      } else {
        setActionFeedback({
          type: "error",
          message: res.error || "Failed to update payment status.",
        });
      }
    } catch (err: any) {
      setActionFeedback({
        type: "error",
        message: err.message || "An unexpected error occurred while updating payment status.",
      });
    } finally {
      setIsUpdatingPayment(null);
      setTimeout(() => setActionFeedback(null), 5000);
    }
  };

  // Filtered and Sorted Orders
  const filteredOrders = useMemo(() => {
    const result = orders.filter((order) => {
      // Read / Unread Filter
      if (readFilter === "unread" && order.is_read !== false) {
        return false;
      }
      if (readFilter === "read" && order.is_read === false) {
        return false;
      }

      // Status filter
      if (statusFilter === "in_progress") {
        if (order.status === "delivered" || order.status === "cancelled" || order.status === "refunded" || order.is_read === false) {
          return false;
        }
      } else if (statusFilter === "new") {
        if (order.is_read !== false) return false;
      } else if (statusFilter === "pending") {
        if (order.status !== "pending") return false;
      } else if (statusFilter !== "all" && order.status !== statusFilter) {
        return false;
      }

      // Payment Status filter
      if (paymentStatusFilter !== "all" && order.payment_status !== paymentStatusFilter) {
        return false;
      }

      // Date Range filter
      if (dateRangeFilter !== "all") {
        const orderDate = new Date(order.placed_at).getTime();
        const now = Date.now();
        if (dateRangeFilter === "today" && now - orderDate > 24 * 60 * 60 * 1000) {
          return false;
        }
        if (dateRangeFilter === "7d" && now - orderDate > 7 * 24 * 60 * 60 * 1000) {
          return false;
        }
        if (dateRangeFilter === "30d" && now - orderDate > 30 * 24 * 60 * 60 * 1000) {
          return false;
        }
      }

      // Search term filter
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const orderNum = order.order_number.toLowerCase();
        const custName = (order.customer?.full_name || order.shipping_address?.full_name || "Customer").toLowerCase();
        const custEmail = (order.customer?.email || "No email on file").toLowerCase();
        const phone = (order.shipping_address?.phone || order.customer?.phone || "").toLowerCase();
        const city = (order.shipping_address?.city || "").toLowerCase();
        const itemNames = (order.items || []).map((i) => i.product_name.toLowerCase()).join(" ");

        return (
          orderNum.includes(q) ||
          custName.includes(q) ||
          custEmail.includes(q) ||
          phone.includes(q) ||
          city.includes(q) ||
          itemNames.includes(q)
        );
      }

      return true;
    });

    // Sort order
    result.sort((a, b) => {
      switch (sortBy) {
        case "date_asc":
          return new Date(a.placed_at).getTime() - new Date(b.placed_at).getTime();
        case "amount_desc":
          return (b.total || 0) - (a.total || 0);
        case "amount_asc":
          return (a.total || 0) - (b.total || 0);
        case "order_asc":
          return a.order_number.localeCompare(b.order_number);
        case "date_desc":
        default:
          return new Date(b.placed_at).getTime() - new Date(a.placed_at).getTime();
      }
    });

    return result;
  }, [orders, statusFilter, readFilter, paymentStatusFilter, dateRangeFilter, searchTerm, sortBy]);

  // Reset page when filters change
  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, statusFilter, readFilter, paymentStatusFilter, dateRangeFilter, sortBy]);

  // Pagination calculations (50 per page default)
  const totalPages = Math.max(1, Math.ceil(filteredOrders.length / pageSize));
  const paginatedOrders = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredOrders.slice(start, start + pageSize);
  }, [filteredOrders, currentPage, pageSize]);

  // Action: Prompt Approve Order
  const handlePromptApprove = (order: OrderDetails, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmDialog({
      isOpen: true,
      title: `Approve Order #${order.order_number}?`,
      description: `This will mark the order as Confirmed, validate available inventory, decrement product stock quantities, and increment sold counts per store business rules.`,
      actionType: "approve",
      order,
    });
  };

  // Action: Prompt Cancel Order
  const handlePromptCancel = (order: OrderDetails, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    const isAlreadyConfirmed =
      order.status === "confirmed" ||
      order.status === "in_progress" ||
      order.status === "processing";
    setConfirmDialog({
      isOpen: true,
      title: `Cancel Order #${order.order_number}?`,
      description: isAlreadyConfirmed
        ? `Are you sure you want to cancel this order? Cancelling will reverse the inventory deduction and restore all items back to available stock.`
        : `Are you sure you want to cancel this order? This order will be marked as Cancelled.`,
      actionType: "cancel",
      order,
    });
  };

  // Action: Prompt Archive Order
  const handlePromptArchive = (order: OrderDetails, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setConfirmDialog({
      isOpen: true,
      title: `Archive Order #${order.order_number}?`,
      description: order.has_invoice
        ? `This order references tax invoice ${order.invoice_number}. Archiving hides the order from active listings while keeping all invoice and payment records intact.`
        : `Archiving removes this order from active listings while preserving its historical records and payment ledger.`,
      actionType: "archive",
      order,
    });
  };

  // Action: Prompt Safe Delete Order
  const handlePromptDelete = (order: OrderDetails, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    if (order.has_invoice || order.payment_status === "paid" || order.payment_status === "refunded") {
      setConfirmDialog({
        isOpen: true,
        title: `Cannot Permanently Delete Order #${order.order_number}`,
        description: `This order is linked to ${
          order.has_invoice
            ? `tax invoice ${order.invoice_number} (invoices_order_id_fkey)`
            : "captured financial payment records"
        } and cannot be permanently deleted. Archive it instead to hide it from active listings while preserving financial records.`,
        actionType: "archive",
        order,
      });
      return;
    }

    setConfirmDialog({
      isOpen: true,
      title: `Permanently Delete Order #${order.order_number}?`,
      description:
        "This unpaid order has no tax invoice or captured payment records. Deleting removes the draft order permanently. Orders with financial records must be archived instead.",
      actionType: "delete",
      order,
    });
  };

  // Execute Confirmed Decision Action
  const handleExecuteDecision = async () => {
    if (!confirmDialog.order) return;
    const order = confirmDialog.order;
    const actionType = confirmDialog.actionType;
    setIsDialogSubmitting(true);

    try {
      if (actionType === "archive") {
        const res = await archiveOrderAction(order.id);
        if (res.success) {
          setActionFeedback({
            type: "success",
            message: res.message || `Order #${order.order_number} archived.`,
          });
          setOrders((prev) => prev.filter((o) => o.id !== order.id));
          if (selectedDrawerOrder?.id === order.id) {
            setSelectedDrawerOrder(null);
          }
        } else {
          setActionFeedback({
            type: "error",
            message: res.error || "Failed to archive order.",
          });
        }
        setConfirmDialog({ isOpen: false, title: "", description: "", actionType: "approve", order: null });
        return;
      }

      if (actionType === "delete") {
        setIsDeletingOrder(order.id);
        let res;
        try {
          res = await deleteOrderAction(order.id);
        } finally {
          setIsDeletingOrder(null);
        }
        if (res.success) {
          setActionFeedback({
            type: "success",
            message: res.message || `Order #${order.order_number} permanently deleted.`,
          });
          setOrders((prev) => prev.filter((o) => o.id !== order.id));
          if (selectedDrawerOrder?.id === order.id) {
            setSelectedDrawerOrder(null);
          }
          setConfirmDialog({ isOpen: false, title: "", description: "", actionType: "approve", order: null });
        } else if (res.requiresArchive) {
          setConfirmDialog({
            isOpen: true,
            title: `Archive Order #${order.order_number} Instead?`,
            description:
              res.error ||
              "This order references protected financial/invoice records. Archive it instead to hide it from active listings while preserving invoices.",
            actionType: "archive",
            order,
          });
          setActionFeedback({
            type: "error",
            message: res.error || "Order cannot be permanently deleted.",
          });
        } else {
          setConfirmDialog({ isOpen: false, title: "", description: "", actionType: "approve", order: null });
          setActionFeedback({
            type: "error",
            message: res.error || "Failed to delete order.",
          });
        }
        return;
      }

      const isApprove = actionType === "approve";
      const nextStatus: OrderStatus = isApprove ? "confirmed" : "cancelled";
      const res = await updateOrderStatusAction(order.id, nextStatus);
      if (res.success) {
        setActionFeedback({
          type: "success",
          message: isApprove
            ? `Order #${order.order_number} has been approved and confirmed.`
            : `Order #${order.order_number} has been cancelled.`,
        });
        setOrders((prev) =>
          prev.map((o) =>
            o.id === order.id
              ? { ...o, status: nextStatus, updated_at: new Date().toISOString() }
              : o
          )
        );
        if (selectedDrawerOrder?.id === order.id) {
          setSelectedDrawerOrder((prev) => (prev ? { ...prev, status: nextStatus } : null));
        }
      } else {
        setActionFeedback({
          type: "error",
          message: res.error || `Failed to ${isApprove ? "approve" : "cancel"} order.`,
        });
      }
      setConfirmDialog({ isOpen: false, title: "", description: "", actionType: "approve", order: null });
    } catch (err: unknown) {
      setActionFeedback({
        type: "error",
        message: err instanceof Error ? err.message : "An unexpected error occurred while updating the order.",
      });
      setConfirmDialog({ isOpen: false, title: "", description: "", actionType: "approve", order: null });
    } finally {
      setIsDialogSubmitting(false);
      setTimeout(() => setActionFeedback(null), 7000);
    }
  };

  // Action: Save Order Note
  const handleSaveNote = () => {
    if (!selectedDrawerOrder) return;
    setIsSavingNote(true);
    try {
      setOrders((prev) =>
        prev.map((o) => (o.id === selectedDrawerOrder.id ? { ...o, notes: orderNoteInput } : o))
      );
      setSelectedDrawerOrder((prev) => (prev ? { ...prev, notes: orderNoteInput } : null));
      setActionFeedback({
        type: "success",
        message: `Note updated for order #${selectedDrawerOrder.order_number}.`,
      });
    } catch {
      setActionFeedback({
        type: "error",
        message: "Failed to save note.",
      });
    } finally {
      setIsSavingNote(false);
      setTimeout(() => setActionFeedback(null), 4000);
    }
  };

  return (
    <div className="space-y-6 font-sans">
      {/* Feedback Alert Banner */}
      {actionFeedback && (
        <div
          className={`flex items-center justify-between p-4 rounded-xl border text-xs font-semibold animate-in fade-in slide-in-from-top-2 ${
            actionFeedback.type === "success"
              ? "bg-emerald-50 text-emerald-900 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-800"
              : "bg-rose-50 text-rose-900 border-rose-200 dark:bg-rose-950/40 dark:text-rose-200 dark:border-rose-800"
          }`}
        >
          <div className="flex items-center gap-2">
            {actionFeedback.type === "success" ? (
              <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 shrink-0" />
            )}
            <span>{actionFeedback.message}</span>
          </div>
          <button
            onClick={() => setActionFeedback(null)}
            className="text-xs hover:underline cursor-pointer font-bold"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* 1. FOUR KPI CARDS (Phase 2 Requirement A) */}
      <section aria-labelledby="order-kpis-heading">
        <h2 id="order-kpis-heading" className="sr-only">Order Management Key Performance Indicators</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {/* Card 1: Total Orders */}
          <div
            onClick={() => {
              setStatusFilter("all");
              setReadFilter("all");
              setPaymentStatusFilter("all");
            }}
            className={`cursor-pointer rounded-2xl border ${
              statusFilter === "all" && readFilter === "all"
                ? "border-primary/60 bg-primary/5 ring-1 ring-primary/40"
                : "border-border/80 bg-card hover:border-border"
            } p-5 shadow-xs transition-all`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Total Orders
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-600 dark:text-blue-400">
                <Package className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-black text-foreground font-mono">
                {kpis.totalOrders}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                All records in store repository
              </p>
            </div>
          </div>

          {/* Card 2: New Orders (is_read = false) */}
          <div
            onClick={() => {
              setStatusFilter("all");
              setReadFilter("unread");
            }}
            className={`cursor-pointer rounded-2xl border ${
              readFilter === "unread"
                ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/40"
                : kpis.newOrders > 0
                ? "border-amber-500/40 bg-amber-500/5 hover:border-amber-500/60"
                : "border-border/80 bg-card hover:border-border"
            } p-5 shadow-xs transition-all`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-700 dark:text-amber-400 uppercase tracking-wider">
                New Orders
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400">
                <Clock className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-black text-amber-700 dark:text-amber-400 font-mono">
                {kpis.newOrders}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Unread orders (is_read = false)
              </p>
            </div>
          </div>

          {/* Card 3: Delivered Orders */}
          <div
            onClick={() => {
              setStatusFilter("delivered");
              setReadFilter("all");
            }}
            className={`cursor-pointer rounded-2xl border ${
              statusFilter === "delivered"
                ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/40"
                : "border-border/80 bg-card hover:border-border"
            } p-5 shadow-xs transition-all`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                Delivered Orders
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-black text-foreground font-mono">
                {kpis.deliveredOrders}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Successfully fulfilled & received
              </p>
            </div>
          </div>

          {/* Card 4: In Progress Orders */}
          <div
            onClick={() => {
              setStatusFilter("in_progress");
              setReadFilter("read");
            }}
            className={`cursor-pointer rounded-2xl border ${
              statusFilter === "in_progress"
                ? "border-indigo-500 bg-indigo-500/10 ring-1 ring-indigo-500/40"
                : "border-border/80 bg-card hover:border-border"
            } p-5 shadow-xs transition-all`}
          >
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-wider">
                In Progress Orders
              </span>
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                <Truck className="h-4.5 w-4.5" />
              </div>
            </div>
            <div className="mt-3">
              <div className="text-2xl sm:text-3xl font-black text-foreground font-mono">
                {kpis.inProgressOrders}
              </div>
              <p className="text-[11px] text-muted-foreground mt-0.5">
                Read and active (excluding delivered/cancelled)
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 2. STATUS FILTER TABS */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 border-b border-border/60 scrollbar-none">
        {[
          { key: "all", label: "All Orders", count: statusTabCounts.all },
          { key: "pending", label: "Pending", count: statusTabCounts.pending },
          { key: "confirmed", label: "Confirmed", count: statusTabCounts.confirmed },
          { key: "processing", label: "Processing", count: statusTabCounts.processing },
          { key: "shipped", label: "Shipped", count: statusTabCounts.shipped },
          { key: "delivered", label: "Delivered", count: statusTabCounts.delivered },
          { key: "cancelled", label: "Cancelled", count: statusTabCounts.cancelled },
        ].map((tab) => {
          const isActive = statusFilter === tab.key;
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setStatusFilter(tab.key);
                setReadFilter("all");
              }}
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                isActive
                  ? "bg-primary text-primary-foreground shadow-2xs font-bold"
                  : "bg-card border border-border/80 text-muted-foreground hover:text-foreground hover:bg-muted/50"
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`px-1.5 py-0.2 rounded-full text-[10px] font-mono font-bold ${
                  isActive
                    ? "bg-primary-foreground/20 text-primary-foreground"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* 3. SEARCH, FILTER & SORT CONTROLS BAR */}
      <div className="rounded-2xl border border-border/80 bg-card p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
          {/* Search Box */}
          <div className="relative flex-1 max-w-md">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search by Order #, customer name, email, city..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full pl-10 pr-4 py-2 text-xs rounded-xl border border-border bg-background text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-primary shadow-2xs"
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground p-0.5"
                title="Clear search"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          {/* Quick Filters */}
          <div className="flex items-center gap-2 flex-wrap">
            {/* Status Filter Dropdown */}
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter by order status"
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:outline-none shadow-2xs"
            >
              <option value="all">All Order Statuses</option>
              <option value="pending">Pending</option>
              <option value="in_progress">In Progress</option>
              <option value="delivered">Delivered</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>

            {/* Read / Unread Filter */}
            <select
              value={readFilter}
              onChange={(e) => setReadFilter(e.target.value as any)}
              aria-label="Filter by read state"
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:outline-none shadow-2xs"
            >
              <option value="all">All Read Statuses</option>
              <option value="unread">Unread / New</option>
              <option value="read">Read</option>
            </select>

            {/* Payment Filter Dropdown */}
            <select
              value={paymentStatusFilter}
              onChange={(e) => setPaymentStatusFilter(e.target.value)}
              aria-label="Filter by payment status"
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:outline-none shadow-2xs"
            >
              <option value="all">All Payments</option>
              <option value="captured">Captured</option>
              <option value="authorized">Authorized</option>
              <option value="paid">Paid (Legacy / COD)</option>
              <option value="pending">Pending</option>
              <option value="failed">Failed</option>
              <option value="cancelled">Cancelled</option>
              <option value="refunded">Refunded</option>
            </select>

            {/* Date Range Filter */}
            <select
              value={dateRangeFilter}
              onChange={(e) => setDateRangeFilter(e.target.value as any)}
              aria-label="Filter by date range"
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:outline-none shadow-2xs"
            >
              <option value="all">All Dates</option>
              <option value="today">Today (24h)</option>
              <option value="7d">Last 7 Days</option>
              <option value="30d">Last 30 Days</option>
            </select>

            {/* Sort Dropdown */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as any)}
              aria-label="Sort orders"
              className="rounded-xl border border-border bg-background px-3 py-2 text-xs font-semibold text-foreground focus:outline-none shadow-2xs"
            >
              <option value="date_desc">Date: Newest First</option>
              <option value="date_asc">Date: Oldest First</option>
              <option value="amount_desc">Total: Highest First</option>
              <option value="amount_asc">Total: Lowest First</option>
              <option value="order_asc">Order #: A to Z</option>
            </select>
          </div>
        </div>

        {/* Filter Summary & Page Size Controls */}
        <div className="flex items-center justify-between text-xs text-muted-foreground pt-2 border-t border-border/40">
          <div className="flex items-center gap-2">
            <span>
              Showing <strong className="text-foreground">{filteredOrders.length}</strong> of{" "}
              <strong className="text-foreground">{orders.length}</strong> total orders
            </span>
            {(statusFilter !== "all" || paymentStatusFilter !== "all" || dateRangeFilter !== "all" || searchTerm) && (
              <button
                onClick={() => {
                  setSearchTerm("");
                  setStatusFilter("all");
                  setPaymentStatusFilter("all");
                  setDateRangeFilter("all");
                  setSortBy("date_desc");
                }}
                className="text-primary hover:underline font-semibold ml-2"
              >
                Reset Filters
              </button>
            )}
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="inline-flex rounded-xl border border-border bg-background p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("orders")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors ${
                  viewMode === "orders"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                Fulfillment View
              </button>
              <button
                type="button"
                onClick={() => setViewMode("reconciliation")}
                className={`px-3 py-1 rounded-lg text-xs font-semibold transition-colors inline-flex items-center gap-1.5 ${
                  viewMode === "reconciliation"
                    ? "bg-primary text-primary-foreground"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Scale className="h-3.5 w-3.5" />
                <span>Reconciliation Ledger</span>
              </button>
            </div>

            <a
              href={`/api/admin/orders/reconciliation/export?paymentStatus=${encodeURIComponent(
                paymentStatusFilter
              )}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-background hover:bg-muted text-foreground text-xs font-semibold transition-colors shadow-2xs"
            >
              <Download className="h-3.5 w-3.5 text-primary" />
              <span>Export Reconciliation CSV</span>
            </a>

            <span>Rows per page:</span>
            <select
              value={pageSize}
              onChange={(e) => {
                setPageSize(Number(e.target.value));
                setCurrentPage(1);
              }}
              aria-label="Rows per page"
              className="rounded-lg border border-border bg-background px-2 py-1 text-xs font-bold text-foreground focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50 (Default)</option>
              <option value={100}>100</option>
            </select>
          </div>
        </div>
      </div>

      {/* 3A. FINANCIAL & SETTLEMENT RECONCILIATION VIEW */}
      {viewMode === "reconciliation" && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Gross Captured
              </p>
              <p className="text-xl font-black text-foreground font-mono mt-1">
                ₹{(settlementStats.grossCapturedPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Processed Refunds
              </p>
              <p className="text-xl font-black text-orange-600 font-mono mt-1">
                ₹{(settlementStats.processedRefundPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Pending Refunds
              </p>
              <p className="text-xl font-black text-amber-600 font-mono mt-1">
                ₹{(settlementStats.pendingRefundPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </p>
            </div>
            <div className="p-4 rounded-2xl border border-border/80 bg-card shadow-xs">
              <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                Net Settlement (Post Fee/Refund)
              </p>
              <p className="text-xl font-black text-emerald-600 font-mono mt-1">
                ₹{(settlementStats.netSettlementPaise / 100).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-x-auto">
            {paginatedOrders.length === 0 ? (
              <div className="p-12 text-center text-sm text-muted-foreground">
                No transactions match the selected reconciliation filters.
              </div>
            ) : (
              <table className="w-full text-left text-xs">
                <thead className="bg-muted/40 border-b border-border/80 text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
                  <tr>
                    <th className="py-3 px-4">Order # / Internal ID</th>
                    <th className="py-3 px-4">Razorpay IDs</th>
                    <th className="py-3 px-4">Refund IDs</th>
                    <th className="py-3 px-4">Method & Fee</th>
                    <th className="py-3 px-4 text-right">Gross (₹)</th>
                    <th className="py-3 px-4 text-right">Refunded (₹)</th>
                    <th className="py-3 px-4">Payment / Fulfillment</th>
                    <th className="py-3 px-4">Timestamps</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/60">
                  {paginatedOrders.map((order) => {
                    const grossPaise = order.amount_paise ?? Math.round((order.total || 0) * 100);
                    const refundedPaise = order.refunded_amount_paise || 0;
                    const feeTotalPaise =
                      (order.gateway_fee_paise || 0) + (order.gateway_tax_paise || 0);
                    const payBadge = PAYMENT_STATUS_CONFIG[order.payment_status] || {
                      label: order.payment_status,
                      bg: "bg-muted text-foreground",
                    };

                    return (
                      <tr key={order.id} className="hover:bg-muted/10">
                        <td className="py-3 px-4 align-top">
                          <Link
                            href={`/admin/orders/${order.id}`}
                            className="font-bold text-primary hover:underline block"
                          >
                            {order.order_number}
                          </Link>
                          <span className="font-mono text-[10px] text-muted-foreground">
                            {order.id}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top font-mono text-[11px] space-y-0.5">
                          <div className="text-foreground">
                            O: {order.razorpay_order_id || "—"}
                          </div>
                          <div className="text-muted-foreground">
                            P: {order.razorpay_payment_id || "—"}
                          </div>
                        </td>
                        <td className="py-3 px-4 align-top font-mono text-[11px]">
                          {(order.razorpay_refund_ids || []).length > 0 ? (
                            <div className="space-y-0.5">
                              {order.razorpay_refund_ids!.map((rid) => (
                                <div key={rid}>{rid}</div>
                              ))}
                            </div>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                        <td className="py-3 px-4 align-top">
                          <span className="font-semibold capitalize block">
                            {order.gateway_payment_method || order.payment_method || "—"}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            Fee+Tax:{" "}
                            {order.gateway_fee_paise !== null && order.gateway_fee_paise !== undefined
                              ? `₹${(feeTotalPaise / 100).toFixed(2)}`
                              : "N/A"}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono font-bold text-foreground">
                          ₹{(grossPaise / 100).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 align-top text-right font-mono text-orange-600 font-semibold">
                          ₹{(refundedPaise / 100).toFixed(2)}
                        </td>
                        <td className="py-3 px-4 align-top space-y-1">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md text-[10px] font-bold ${payBadge.bg}`}
                          >
                            {payBadge.label}
                          </span>
                          <span className="block text-[10px] text-muted-foreground capitalize">
                            Fulfillment: {order.fulfillment_status || order.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 align-top text-[10px] text-muted-foreground font-mono space-y-0.5">
                          <div>Placed: {new Date(order.placed_at).toLocaleString("en-IN")}</div>
                          <div>
                            Captured:{" "}
                            {order.captured_at || order.payment_verified_at
                              ? new Date(order.captured_at || order.payment_verified_at!).toLocaleString("en-IN")
                              : "—"}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* 3. ORDER TABLE (Phase 2 Requirement B - Fits at desktop width without horizontal scroll) */}
      {viewMode === "orders" && (
      <div className="rounded-2xl border border-border/80 bg-card shadow-xs overflow-hidden">
        {orders.length === 0 ? (
          <div className="py-16 text-center text-stone-400">
            <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
              <Inbox className="h-7 w-7 text-muted-foreground" />
            </div>
            <p className="text-lg font-medium text-foreground">No orders found</p>
            <p className="text-sm text-stone-500 mt-1">
              Real-time customer orders will appear here once placed.
            </p>
          </div>
        ) : (
          <>
        {/* Desktop Table View (visible on md screens and above, horizontal scroll on narrower viewports) */}
        <div className="hidden md:block w-full overflow-x-auto">
          {paginatedOrders.length === 0 ? (
            <div className="p-12 text-center">
              <div className="flex flex-col items-center justify-center gap-3">
                <div className="h-12 w-12 rounded-2xl bg-muted flex items-center justify-center text-muted-foreground">
                  <AlertCircle className="h-6 w-6" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-bold text-base text-foreground">No orders found</h3>
                  <p className="text-xs text-muted-foreground max-w-sm">
                    No orders match your selected search criteria or filters. Try adjusting your search term or clearing active filters.
                  </p>
                </div>
                <button
                  onClick={() => {
                    setSearchTerm("");
                    setStatusFilter("all");
                    setPaymentStatusFilter("all");
                    setDateRangeFilter("all");
                  }}
                  className="mt-2 px-3.5 py-1.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-colors shadow-2xs"
                >
                  Clear All Filters
                </button>
              </div>
            </div>
          ) : (
            <table className="w-full min-w-[960px] text-left text-xs">
              <thead className="bg-muted/40 border-b border-border/80 text-muted-foreground font-bold uppercase tracking-wider text-[10px]">
                <tr>
                  <th className="py-3.5 px-3">Order Number</th>
                  <th className="py-3.5 px-3">Customer</th>
                  <th className="py-3.5 px-3">Date</th>
                  <th className="py-3.5 px-3">Items</th>
                  <th className="py-3.5 px-3">Total</th>
                  <th className="py-3.5 px-3">Payment</th>
                  <th className="py-3.5 px-3 min-w-[120px] whitespace-nowrap">Status</th>
                  <th className="py-3.5 px-3 min-w-[210px] whitespace-nowrap text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {paginatedOrders.map((order) => {
                  const statusConf = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
                  const paymentConf = PAYMENT_STATUS_CONFIG[order.payment_status] || PAYMENT_STATUS_CONFIG.pending;
                  const customerName =
                    order.customer?.full_name ||
                    order.shipping_address?.full_name ||
                    "Customer";

                  const customerEmail =
                    order.customer?.email ||
                    order.shipping_address?.phone ||
                    "No email on file";

                  const itemsTitle =
                    order.items?.map((i) => `${i.quantity}x ${i.product_name}`).join(", ") ||
                    `${order.items?.length || 0} items`;

                  const formattedDate = new Date(order.placed_at).toLocaleDateString("en-IN", {
                    day: "numeric",
                    month: "short",
                    year: "numeric",
                  });

                  return (
                    <tr
                      key={order.id}
                      onClick={() => setSelectedDrawerOrder(order)}
                      className="hover:bg-muted/30 transition-colors cursor-pointer group"
                    >
                      {/* 1. Order Number */}
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-1.5">
                          {order.is_read === false && (
                            <span className="h-2 w-2 rounded-full bg-amber-500 shrink-0" title="Unread Order" />
                          )}
                          <span className="font-mono font-bold text-foreground text-xs group-hover:text-primary transition-colors truncate">
                            {order.order_number}
                          </span>
                          <button
                            type="button"
                            onClick={(e) => handleCopyOrderId(order.order_number, e)}
                            className="p-1 rounded hover:bg-muted text-muted-foreground hover:text-foreground transition-colors shrink-0"
                            title="Copy order number"
                          >
                            {copiedId === order.order_number ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </td>

                      {/* 2. Customer */}
                      <td className="py-3 px-3">
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-foreground truncate" title={customerName}>
                            {customerName}
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate font-mono" title={customerEmail}>
                            {order.shipping_address?.city
                              ? `${order.shipping_address.city}, ${order.shipping_address.state}`
                              : maskPhone(order.shipping_address?.phone) || "Patron on file"}
                          </span>
                        </div>
                      </td>

                      {/* 3. Date */}
                      <td className="py-3 px-3 text-muted-foreground whitespace-nowrap">
                        <span className="font-medium text-foreground">{formattedDate}</span>
                        <span className="block text-[10px] text-muted-foreground/80">
                          {new Date(order.placed_at).toLocaleTimeString("en-IN", {
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </span>
                      </td>

                      {/* 4. Items */}
                      <td className="py-3 px-3" title={itemsTitle}>
                        <div className="flex flex-col min-w-0">
                          <span className="font-semibold text-foreground">
                            {order.items?.length || 0} {(order.items?.length || 0) === 1 ? "item" : "items"}
                          </span>
                          <span className="text-[11px] text-muted-foreground truncate">
                            {itemsTitle}
                          </span>
                        </div>
                      </td>

                      {/* 5. Total */}
                      <td className="py-3 px-3 font-mono font-bold text-foreground whitespace-nowrap">
                        <div className="text-xs font-black">
                          ₹{(order.total || 0).toLocaleString("en-IN")}
                        </div>
                      </td>

                      {/* 6. Payment Status Dropdown */}
                      <td className="py-3 px-3" onClick={(e) => e.stopPropagation()}>
                        <div className="relative inline-flex items-center">
                          <select
                            value={order.payment_status}
                            disabled={isUpdatingPayment === order.id}
                            onChange={(e) => handleUpdatePaymentStatus(order.id, e.target.value as PaymentStatus, e)}
                            className={`inline-flex items-center px-2 py-0.5 rounded-md text-[10px] font-bold border-0 focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer transition-colors ${paymentConf.bg}`}
                            title="Click to update payment status"
                          >
                            <option value="pending">Pending</option>
                            <option value="paid">Paid</option>
                            <option value="failed">Failed</option>
                            <option value="refunded">Refunded</option>
                          </select>
                        </div>
                      </td>

                      {/* 7. Order Status Dropdown */}
                      <td className="py-3 px-3 min-w-[120px] whitespace-nowrap align-middle" onClick={(e) => e.stopPropagation()}>
                        <div className="relative inline-flex items-center">
                          <select
                            value={order.status}
                            disabled={isUpdatingStatus === order.id}
                            onChange={(e) => handleUpdateStatus(order.id, e.target.value as OrderStatus, e)}
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer transition-colors ${statusConf.bg} ${statusConf.text} ${statusConf.border}`}
                            title="Click to update order status"
                          >
                            <option value="pending">Pending</option>
                            <option value="confirmed">Confirmed</option>
                            <option value="processing">Processing</option>
                            <option value="shipped">Shipped</option>
                            <option value="delivered">Delivered</option>
                            <option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                      </td>

                      {/* 8. Compact Action Icons */}
                      <td className="py-3 px-3 min-w-[210px] whitespace-nowrap align-middle text-right" onClick={(e) => e.stopPropagation()}>
                        <div className="inline-flex items-center justify-end gap-2">
                          {/* Mark as read button if unread */}
                          {order.is_read === false && (
                            <button
                              type="button"
                              disabled={isMarkingRead === order.id}
                              onClick={(e) => handleMarkAsRead(order.id, e)}
                              className="p-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 transition-colors shadow-2xs cursor-pointer"
                              title="Mark as Read"
                              aria-label="Mark as Read"
                            >
                              <ShieldCheck className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Quick Approve Action: For pending orders */}
                          {order.status === "pending" && (
                            <button
                              type="button"
                              onClick={(e) => handlePromptApprove(order, e)}
                              className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white transition-colors shadow-2xs cursor-pointer"
                              title="Approve Order"
                              aria-label="Approve Order"
                            >
                              <Check className="h-3.5 w-3.5" />
                            </button>
                          )}

                          {/* Cancel Action: Available for pending or in-progress orders */}
                          {(order.status === "pending" ||
                            order.status === "confirmed" ||
                            order.status === "in_progress" ||
                            order.status === "processing") && (
                            <button
                              type="button"
                              onClick={(e) => handlePromptCancel(order, e)}
                              className="p-1.5 rounded-lg border border-border hover:bg-destructive/10 hover:border-destructive/30 text-muted-foreground hover:text-destructive transition-colors shadow-2xs"
                              title="Cancel Order"
                              aria-label="Cancel Order"
                            >
                              <X className="h-3.5 w-3.5" />
                            </button>
                          )}
                          {/* Inspect Details Action */}
                          <button
                            type="button"
                            onClick={() => setSelectedDrawerOrder(order)}
                            className="p-1.5 rounded-lg border border-border bg-card hover:bg-muted text-foreground transition-colors shadow-2xs cursor-pointer"
                            title="Inspect Order Details"
                            aria-label="Inspect Order Details"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>

                          {/* Delete Order Action (for test/trial orders) */}
                          <button
                            type="button"
                            disabled={isDeletingOrder === order.id}
                            onClick={(e) => handlePromptDelete(order, e)}
                            className="p-1.5 rounded-lg border border-border bg-card hover:bg-rose-50 hover:border-rose-300 text-muted-foreground hover:text-rose-600 dark:hover:bg-rose-950/40 dark:hover:border-rose-800 transition-colors shadow-2xs cursor-pointer"
                            title="Delete Order (Permanently delete trial/test order)"
                            aria-label="Delete Order"
                          >
                            {isDeletingOrder === order.id ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-600" />
                            ) : (
                              <Trash2 className="h-3.5 w-3.5" />
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Mobile Responsive Cards View (rendered on screens < md, zero horizontal scroll) */}
        <div className="block md:hidden divide-y divide-border/60">
          {paginatedOrders.length === 0 ? (
            <div className="p-8 text-center text-xs text-muted-foreground">
              No orders matched your active filters.
            </div>
          ) : (
            paginatedOrders.map((order) => {
              const statusConf = STATUS_CONFIG[order.status] || STATUS_CONFIG.pending;
              const paymentConf = PAYMENT_STATUS_CONFIG[order.payment_status] || PAYMENT_STATUS_CONFIG.pending;
              const customerName =
                order.customer?.full_name ||
                order.shipping_address?.full_name ||
                "Customer";

              return (
                <div
                  key={order.id}
                  onClick={() => setSelectedDrawerOrder(order)}
                  className="p-4 space-y-2.5 active:bg-muted/40 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-foreground text-xs">
                      {order.order_number}
                    </span>
                    <span
                      className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold border ${statusConf.bg} ${statusConf.text} ${statusConf.border}`}
                    >
                      {statusConf.label}
                    </span>
                  </div>

                  <div className="flex items-center justify-between text-xs">
                    <div>
                      <div className="font-semibold text-foreground">{customerName}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {order.items?.length || 0} items • {new Date(order.placed_at).toLocaleDateString("en-IN", { month: "short", day: "numeric" })}
                      </div>
                    </div>
                    <div className="text-right">
                      <div className="font-mono font-black text-sm text-foreground">
                        ₹{(order.total || 0).toLocaleString("en-IN")}
                      </div>
                      <span className={`inline-block px-1.5 py-0.2 rounded text-[9px] font-bold ${paymentConf.bg}`}>
                        {paymentConf.label}
                      </span>
                    </div>
                  </div>

                  {/* Mobile Action Buttons */}
                  <div className="flex items-center justify-end gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                    {order.status === "pending" && (
                      <button
                        type="button"
                        onClick={(e) => handlePromptApprove(order, e)}
                        className="px-2.5 py-1 rounded-lg bg-emerald-600 text-white text-xs font-semibold"
                      >
                        Approve
                      </button>
                    )}
                    {(order.status === "pending" ||
                      order.status === "confirmed" ||
                      order.status === "in_progress" ||
                      order.status === "processing") && (
                      <button
                        type="button"
                        onClick={(e) => handlePromptCancel(order, e)}
                        className="px-2.5 py-1 rounded-lg border border-border text-destructive text-xs font-semibold"
                      >
                        Cancel
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSelectedDrawerOrder(order)}
                      className="px-2.5 py-1 rounded-lg border border-border text-foreground text-xs font-semibold cursor-pointer"
                    >
                      View Details
                    </button>
                    <button
                      type="button"
                      disabled={isDeletingOrder === order.id}
                      onClick={(e) => handlePromptDelete(order, e)}
                      className="px-2.5 py-1 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                      title="Delete Order"
                    >
                      {isDeletingOrder === order.id ? (
                        <Loader2 className="h-3 w-3 animate-spin text-rose-600" />
                      ) : (
                        <Trash2 className="h-3 w-3 text-rose-600" />
                      )}
                      <span>Delete</span>
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* 4. PAGINATION CONTROLS BAR (Phase 2 Requirement B - Clean page navigation) */}
        <div className="p-4 border-t border-border/60 bg-muted/20 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
          <span className="text-muted-foreground">
            Page <strong className="text-foreground">{currentPage}</strong> of{" "}
            <strong className="text-foreground">{totalPages}</strong> ({filteredOrders.length} total orders)
          </span>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-card text-foreground font-semibold hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-2xs"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>Previous</span>
            </button>

            <div className="flex items-center gap-1 px-2 font-mono font-bold text-xs">
              <span>{currentPage}</span>
              <span className="text-muted-foreground">/</span>
              <span>{totalPages}</span>
            </div>

            <button
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
              disabled={currentPage >= totalPages}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-border bg-card text-foreground font-semibold hover:bg-muted disabled:opacity-40 disabled:cursor-not-allowed transition-all shadow-2xs"
            >
              <span>Next</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
          </>
        )}
      </div>
      )}

      {/* 5. ORDER DETAIL DRAWER (Phase 2 Requirement C & D) */}
      {selectedDrawerOrder && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-end bg-black/60 backdrop-blur-xs animate-in fade-in"
          onClick={() => setSelectedDrawerOrder(null)}
        >
          <div
            className="w-full max-w-xl h-full bg-card border-l border-border shadow-2xl overflow-y-auto flex flex-col animate-in slide-in-from-right duration-200"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Drawer Header */}
            <div className="p-5 border-b border-border bg-muted/30 sticky top-0 z-10 backdrop-blur-md flex items-center justify-between">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-mono font-black text-lg text-foreground">
                    #{selectedDrawerOrder.order_number}
                  </span>
                  <span
                    className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${
                      STATUS_CONFIG[selectedDrawerOrder.status]?.bg || ""
                    } ${STATUS_CONFIG[selectedDrawerOrder.status]?.text || ""} ${
                      STATUS_CONFIG[selectedDrawerOrder.status]?.border || ""
                    }`}
                  >
                    {STATUS_CONFIG[selectedDrawerOrder.status]?.label || selectedDrawerOrder.status}
                  </span>
                  {selectedDrawerOrder.is_read === false ? (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-500/10 text-amber-600 border border-amber-500/30">
                      Unread
                    </span>
                  ) : (
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold bg-muted text-muted-foreground border border-border">
                      Read
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Placed on {new Date(selectedDrawerOrder.placed_at).toLocaleString("en-IN")}
                </p>
              </div>

              <div className="flex items-center gap-1.5">
                {selectedDrawerOrder.is_read === false && (
                  <button
                    disabled={isMarkingRead === selectedDrawerOrder.id}
                    onClick={() => handleMarkAsRead(selectedDrawerOrder.id)}
                    className="px-2.5 py-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 text-xs font-semibold flex items-center gap-1 transition-colors"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    <span>Mark as Read</span>
                  </button>
                )}
                <button
                  onClick={() => setSelectedDrawerOrder(null)}
                  className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  title="Close Drawer"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
            </div>

            {/* Drawer Content */}
            <div className="p-5 space-y-6 flex-1 text-xs">
              {/* Primary Decision Banner (if pending) */}
              {selectedDrawerOrder.status === "pending" && (
                <div className="p-4 rounded-xl border border-amber-500/30 bg-amber-500/10 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                    <Clock className="h-4 w-4 text-amber-600" />
                    <span>Administrative Decision Required</span>
                  </div>
                  <p className="text-[11px] text-muted-foreground leading-relaxed">
                    This order is in &apos;pending&apos; status. Approving will validate inventory and decrement store stock. Cancelling will conclude the order.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={() => handlePromptApprove(selectedDrawerOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-2xs"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>Approve Order</span>
                    </button>
                    <button
                      onClick={() => handlePromptCancel(selectedDrawerOrder)}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border hover:bg-destructive/10 text-destructive font-semibold text-xs transition-colors"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Cancel Order</span>
                    </button>
                  </div>
                </div>
              )}

              {/* Customer & Contact Summary */}
              <div className="p-4 rounded-xl border border-border/80 bg-muted/20 space-y-2">
                <div className="font-bold text-foreground flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <User className="h-3.5 w-3.5 text-primary" />
                  <span>Customer Details</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Full Name:</span>
                    <span className="font-semibold text-foreground">
                      {selectedDrawerOrder.customer?.full_name ||
                        selectedDrawerOrder.shipping_address?.full_name ||
                        "Patron"}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Contact Phone:</span>
                    <span className="font-mono text-foreground font-semibold">
                      {selectedDrawerOrder.shipping_address?.phone ||
                        selectedDrawerOrder.customer?.phone ||
                        "Not provided"}
                    </span>
                  </div>
                  <div className="sm:col-span-2">
                    <span className="text-muted-foreground text-[11px] block">Email Address:</span>
                    <span className="text-foreground">
                      {selectedDrawerOrder.customer?.email ||
                        "No email recorded"}
                    </span>
                  </div>
                </div>
              </div>

              {/* Shipping Address Snapshot */}
              <div className="p-4 rounded-xl border border-border/80 bg-muted/20 space-y-2">
                <div className="font-bold text-foreground flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <MapPin className="h-3.5 w-3.5 text-primary" />
                  <span>Shipping Address Snapshot</span>
                </div>
                {selectedDrawerOrder.shipping_address ? (
                  <div className="text-foreground space-y-0.5 leading-relaxed">
                    {selectedDrawerOrder.shipping_address.full_name && (
                      <div className="font-semibold">{selectedDrawerOrder.shipping_address.full_name}</div>
                    )}
                    {selectedDrawerOrder.shipping_address.phone && (
                      <div className="text-muted-foreground font-mono text-[11px]">Phone: {selectedDrawerOrder.shipping_address.phone}</div>
                    )}
                    {selectedDrawerOrder.shipping_address.address_line1 && (
                      <div className="text-muted-foreground">{selectedDrawerOrder.shipping_address.address_line1}</div>
                    )}
                    {selectedDrawerOrder.shipping_address.address_line2 && (
                      <div className="text-muted-foreground">{selectedDrawerOrder.shipping_address.address_line2}</div>
                    )}
                    {selectedDrawerOrder.shipping_address.landmark && (
                      <div className="text-muted-foreground text-[11px]">Landmark: {selectedDrawerOrder.shipping_address.landmark}</div>
                    )}
                    {(selectedDrawerOrder.shipping_address.city || selectedDrawerOrder.shipping_address.state || selectedDrawerOrder.shipping_address.postal_code) && (
                      <div className="text-muted-foreground">
                        {[selectedDrawerOrder.shipping_address.city, selectedDrawerOrder.shipping_address.state].filter(Boolean).join(", ")}
                        {selectedDrawerOrder.shipping_address.postal_code ? ` — ${selectedDrawerOrder.shipping_address.postal_code}` : ""}
                      </div>
                    )}
                    <div className="text-muted-foreground font-medium">{selectedDrawerOrder.shipping_address.country || "India"}</div>
                  </div>
                ) : (
                  <p className="text-muted-foreground italic">No address snapshot recorded.</p>
                )}
              </div>

              {/* Purchased Items List */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-muted-foreground flex items-center justify-between">
                  <span>Purchased Items ({selectedDrawerOrder.items?.length || 0})</span>
                </div>
                <div className="divide-y divide-border/60 border border-border rounded-xl overflow-hidden bg-card">
                  {selectedDrawerOrder.items && selectedDrawerOrder.items.length > 0 ? (
                    selectedDrawerOrder.items.map((item) => (
                      <div key={item.id} className="p-3.5 flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          {item.image_url ? (
                            <div className="relative h-12 w-12 rounded-lg overflow-hidden border border-border shrink-0 bg-muted">
                              <Image
                                src={item.image_url}
                                alt={item.product_name}
                                fill
                                className="object-cover"
                                unoptimized
                              />
                            </div>
                          ) : (
                            <div className="h-12 w-12 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                              <Package className="h-5 w-5" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-foreground truncate">{item.product_name}</p>
                            {item.variant_name && (
                              <p className="text-[11px] text-muted-foreground truncate">{item.variant_name}</p>
                            )}
                            <p className="text-[11px] text-muted-foreground">
                              Qty: {item.quantity} × ₹{item.unit_price.toLocaleString("en-IN")}
                            </p>
                          </div>
                        </div>
                        <div className="text-right shrink-0 font-bold font-mono text-sm text-foreground">
                          ₹{item.subtotal.toLocaleString("en-IN")}
                        </div>
                      </div>
                    ))
                  ) : (
                    <div className="p-4 text-center text-muted-foreground">No item snapshots recorded.</div>
                  )}
                </div>
              </div>

              {/* Price Calculation Breakdown */}
              <div className="rounded-xl border border-border/80 bg-muted/20 p-4 space-y-2 text-xs">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span className="font-mono">₹{(selectedDrawerOrder.subtotal || 0).toLocaleString("en-IN")}</span>
                </div>
                {selectedDrawerOrder.discount > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>Discount</span>
                    <span className="font-mono">-₹{selectedDrawerOrder.discount.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between text-muted-foreground">
                  <span>Shipping Fee</span>
                  <span className="font-mono">
                    {selectedDrawerOrder.shipping_fee > 0 ? `₹${selectedDrawerOrder.shipping_fee}` : "FREE"}
                  </span>
                </div>
                {selectedDrawerOrder.tax > 0 && (
                  <div className="flex justify-between text-muted-foreground">
                    <span>GST / Taxes</span>
                    <span className="font-mono">₹{selectedDrawerOrder.tax.toLocaleString("en-IN")}</span>
                  </div>
                )}
                <div className="flex justify-between text-foreground font-bold text-sm pt-2 border-t border-border/60">
                  <span>Total Amount</span>
                  <span className="font-mono text-primary font-black">
                    ₹{(selectedDrawerOrder.total || 0).toLocaleString("en-IN")}
                  </span>
                </div>
              </div>

              {/* Payment Information */}
              <div className="p-4 rounded-xl border border-border/80 bg-muted/20 space-y-2">
                <div className="font-bold text-foreground flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <CreditCard className="h-3.5 w-3.5 text-primary" />
                  <span>Payment Information</span>
                </div>
                <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                  <div className="flex items-center gap-2 text-xs pt-1">
                    {selectedDrawerOrder.has_invoice && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-emerald-500/10 text-emerald-700 text-[10px] font-bold">
                        <FileText className="h-3 w-3" />
                        <span>Invoice {selectedDrawerOrder.invoice_number}</span>
                      </span>
                    )}
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Payment Method:</span>
                    <span className="font-medium text-foreground">{selectedDrawerOrder.payment_method || "Online"}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground text-[11px] block">Payment Status:</span>
                    <span
                      className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        PAYMENT_STATUS_CONFIG[selectedDrawerOrder.payment_status]?.bg || ""
                      }`}
                    >
                      {PAYMENT_STATUS_CONFIG[selectedDrawerOrder.payment_status]?.label || selectedDrawerOrder.payment_status}
                    </span>
                  </div>
                </div>
              </div>

              {/* Administrative Order Notes */}
              <div className="p-4 rounded-xl border border-border/80 bg-card space-y-2">
                <div className="font-bold text-foreground flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <FileText className="h-3.5 w-3.5 text-primary" />
                  <span>Administrative Notes</span>
                </div>
                <div className="space-y-2">
                  <textarea
                    rows={2}
                    value={orderNoteInput}
                    onChange={(e) => setOrderNoteInput(e.target.value)}
                    placeholder="Add fulfillment notes, dispatch tracking instructions, or special requests..."
                    className="w-full p-2.5 rounded-xl border border-border bg-background text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-primary placeholder:text-muted-foreground resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      disabled={isSavingNote}
                      onClick={handleSaveNote}
                      className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 disabled:opacity-50 transition-colors shadow-2xs"
                    >
                      <Send className="h-3 w-3" />
                      <span>{isSavingNote ? "Saving..." : "Save Note"}</span>
                    </button>
                  </div>
                </div>
              </div>
              {/* Status & Payment Quick Controls in Drawer */}
              <div className="p-4 rounded-xl border border-border/80 bg-muted/20 space-y-3">
                <div className="font-bold text-foreground flex items-center gap-1.5 text-xs text-muted-foreground uppercase tracking-wider">
                  <Sparkles className="h-3.5 w-3.5 text-primary" />
                  <span>Update Order Status & Payment</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div>
                    <label className="text-muted-foreground text-[11px] block mb-1 font-medium">Order Status:</label>
                    <select
                      value={selectedDrawerOrder.status}
                      disabled={isUpdatingStatus === selectedDrawerOrder.id}
                      onChange={(e) => handleUpdateStatus(selectedDrawerOrder.id, e.target.value as OrderStatus, e)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value="pending">Pending</option>
                      <option value="confirmed">Confirmed</option>
                      <option value="processing">Processing</option>
                      <option value="shipped">Shipped</option>
                      <option value="delivered">Delivered</option>
                      <option value="cancelled">Cancelled</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-muted-foreground text-[11px] block mb-1 font-medium">Payment Status:</label>
                    <select
                      value={selectedDrawerOrder.payment_status}
                      disabled={isUpdatingPayment === selectedDrawerOrder.id}
                      onChange={(e) => handleUpdatePaymentStatus(selectedDrawerOrder.id, e.target.value as PaymentStatus, e)}
                      className="w-full px-2.5 py-1.5 rounded-lg border border-border bg-background text-xs font-semibold text-foreground focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                    >
                      <option value="pending">Pending</option>
                      <option value="paid">Paid</option>
                      <option value="failed">Failed</option>
                      <option value="refunded">Refunded</option>
                    </select>
                  </div>
                </div>
              </div>
            </div>

            {/* Drawer Footer Actions */}
            <div className="p-4 border-t border-border bg-muted/30 sticky bottom-0 z-10 backdrop-blur-md flex flex-col sm:flex-row items-center justify-between gap-3">
              <Link
                href={`/admin/orders/${selectedDrawerOrder.id}`}
                className="text-xs font-semibold text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
              >
                <span>Full Page View</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>

              <div className="flex items-center gap-2 w-full sm:w-auto flex-wrap justify-end">
                {/* Archive Button (always safe, preserves invoices & ledger) */}
                <button
                  type="button"
                  onClick={() => handlePromptArchive(selectedDrawerOrder)}
                  className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-border bg-card hover:bg-muted text-foreground font-semibold text-xs transition-colors shadow-2xs"
                  title="Archive order while keeping invoices intact"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archive</span>
                </button>

                {/* Safe Delete Button (blocked cleanly if invoice exists) */}
                {!selectedDrawerOrder.has_invoice &&
                  selectedDrawerOrder.payment_status !== "paid" &&
                  selectedDrawerOrder.payment_status !== "refunded" && (
                    <button
                      type="button"
                      disabled={isDeletingOrder === selectedDrawerOrder.id}
                      onClick={() => handlePromptDelete(selectedDrawerOrder)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-destructive/30 bg-card hover:bg-destructive/10 text-destructive font-semibold text-xs transition-colors shadow-2xs"
                      title="Permanently delete unpaid draft order"
                    >
                      {isDeletingOrder === selectedDrawerOrder.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Trash2 className="h-3.5 w-3.5" />
                      )}
                      <span>Delete</span>
                    </button>
                  )}
                {/* Approve Button (when pending) */}
                {selectedDrawerOrder.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => handlePromptApprove(selectedDrawerOrder)}
                    className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition-colors shadow-xs"
                  >
                    <Check className="h-4 w-4" />
                    <span>Approve Order</span>
                  </button>
                )}

                {/* Cancel Button (when pending or in progress) */}
                {(selectedDrawerOrder.status === "pending" ||
                  selectedDrawerOrder.status === "confirmed" ||
                  selectedDrawerOrder.status === "in_progress" ||
                  selectedDrawerOrder.status === "processing") && (
                  <button
                    type="button"
                    onClick={() => handlePromptCancel(selectedDrawerOrder)}
                    className="px-3.5 py-2 rounded-xl border border-border bg-card hover:bg-destructive/10 hover:border-destructive/30 text-destructive font-semibold text-xs transition-colors shadow-2xs"
                  >
                    Cancel Order
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 6. APPROVE / CANCEL CONFIRMATION DIALOG */}
      <ConfirmationDialog
        isOpen={confirmDialog.isOpen}
        title={confirmDialog.title}
        description={confirmDialog.description}
        confirmText={
          confirmDialog.actionType === "approve"
            ? "Yes, Approve Order"
            : confirmDialog.actionType === "archive"
              ? "Yes, Archive Order"
              : confirmDialog.actionType === "delete"
                ? "Yes, Delete Order"
                : "Yes, Cancel Order"
        }
        cancelText="Keep as is"
        variant={
          confirmDialog.actionType === "approve" || confirmDialog.actionType === "archive"
            ? "primary"
            : "danger"
        }
        isLoading={isDialogSubmitting}
        onConfirm={handleExecuteDecision}
        onClose={() => {
          if (!isDialogSubmitting) {
            setConfirmDialog({ isOpen: false, title: "", description: "", actionType: "approve", order: null });
          }
        }}
      />
    </div>
  );
}
