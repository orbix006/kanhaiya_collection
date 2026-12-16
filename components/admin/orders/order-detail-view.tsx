"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import {
  ArrowLeft,
  Package,
  Clock,
  Truck,
  CheckCircle2,
  XCircle,
  RotateCcw,
  Copy,
  Check,
  ShieldCheck,
  CreditCard,
  Banknote,
  MapPin,
  User,
  AlertTriangle,
  Lock,
  Loader2,
  Printer,
  Sparkles,
  Info,
  Archive,
  Trash2,
  RefreshCw,
  History,
} from "lucide-react";
import type {
  OrderDetails,
  OrderStatus,
  PaymentStatus,
} from "@/lib/data/order-types";
import {
  VALID_ORDER_TRANSITIONS,
  canTransitionOrderStatus,
  canTransitionPaymentStatus,
  isPaymentSettled,
} from "@/lib/data/order-types";
import {
  updateOrderStatusAction,
  updateOrderPaymentStatusAction,
  archiveOrderAction,
  deleteOrderAction,
  initiateAdminRefundAction,
  syncAdminRefundAction,
  cancelAdminOrderAction,
} from "@/app/(admin)/admin/orders/actions";


interface OrderDetailViewProps {
  order: OrderDetails;
}

const STATUS_DETAILS: Record<
  OrderStatus,
  {
    label: string;
    bg: string;
    text: string;
    border: string;
    description: string;
    icon: any;
  }
> = {
  pending: {
    label: "Pending Confirmation",
    bg: "bg-amber-500/10",
    text: "text-amber-700 dark:text-amber-400",
    border: "border-amber-500/30",
    description: "Customer placed the order. Stock has not yet been deducted from store inventory.",
    icon: Clock,
  },
  confirmed: {
    label: "Confirmed",
    bg: "bg-blue-500/10",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-500/30",
    description: "Order confirmed and accepted for fulfillment.",
    icon: CheckCircle2,
  },
  in_progress: {
    label: "In Progress",
    bg: "bg-blue-500/10",
    text: "text-blue-700 dark:text-blue-400",
    border: "border-blue-500/30",
    description: "Order accepted and currently moving through fulfillment.",
    icon: Package,
  },
  processing: {
    label: "Processing / Packaging",
    bg: "bg-indigo-500/10",
    text: "text-indigo-700 dark:text-indigo-400",
    border: "border-indigo-500/30",
    description: "Warehouse is packaging, consecrating, and quality-checking products.",
    icon: Package,
  },
  shipped: {
    label: "Shipped / In Transit",
    bg: "bg-purple-500/10",
    text: "text-purple-700 dark:text-purple-400",
    border: "border-purple-500/30",
    description: "Dispatched with courier logistics. In transit to destination address.",
    icon: Truck,
  },
  delivered: {
    label: "Delivered",
    bg: "bg-emerald-500/10",
    text: "text-emerald-700 dark:text-emerald-400",
    border: "border-emerald-500/30",
    description: "Order successfully delivered to customer.",
    icon: CheckCircle2,
  },
  cancelled: {
    label: "Cancelled",
    bg: "bg-destructive/10",
    text: "text-destructive",
    border: "border-destructive/30",
    description: "Order cancelled. Inventory has been returned to stock. Terminal state.",
    icon: XCircle,
  },
  refunded: {
    label: "Refunded",
    bg: "bg-orange-500/10",
    text: "text-orange-700 dark:text-orange-400",
    border: "border-orange-500/30",
    description: "Return inspected and payment refunded to original payment method. Terminal state.",
    icon: RotateCcw,
  },
};

const ACTION_LABELS: Record<OrderStatus, { title: string; hint: string }> = {
  confirmed: {
    title: "Confirm Order",
    hint: "Fires DB trigger to adjust stock & sold counts exactly once.",
  },
  in_progress: {
    title: "Mark In Progress",
    hint: "Accept order and start active fulfillment.",
  },
  processing: {
    title: "Begin Processing",
    hint: "Mark order as being prepared in warehouse.",
  },
  shipped: {
    title: "Mark as Shipped",
    hint: "Courier dispatched package to recipient.",
  },
  delivered: {
    title: "Mark as Delivered",
    hint: "Package received by recipient.",
  },
  cancelled: {
    title: "Cancel Order",
    hint: "Order cancelled. Restores product inventory.",
  },
  refunded: {
    title: "Mark as Refunded",
    hint: "Return inspected and payment refunded to buyer.",
  },
  pending: {
    title: "Return to Pending",
    hint: "Not permitted from active states.",
  },
};

export function OrderDetailView({ order: initialOrder }: OrderDetailViewProps) {
  const router = useRouter();
  const [order, setOrder] = useState<OrderDetails>(initialOrder);
  const [copiedField, setCopiedField] = useState<string | null>(null);

  // Status Change State
  const [selectedNextStatus, setSelectedNextStatus] = useState<OrderStatus | null>(null);
  const [isChangingStatus, setIsChangingStatus] = useState(false);
  const [statusActionMessage, setStatusActionMessage] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  // Confirmation Modal State
  const [confirmDialog, setConfirmDialog] = useState<{
    isOpen: boolean;
    targetStatus: OrderStatus | null;
    title: string;
    description: string;
  }>({
    isOpen: false,
    targetStatus: null,
    title: "",
    description: "",
  });

  // Payment Status & Retention State
  const [isChangingPayment, setIsChangingPayment] = useState(false);
  const [isArchivingOrDeleting, setIsArchivingOrDeleting] = useState(false);
  const [archiveOfferReason, setArchiveOfferReason] = useState<string | null>(null);

  // Delete Order State
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const handleExecuteDelete = async () => {
    setIsDeleting(true);
    setStatusActionMessage(null);
    try {
      const res = await deleteOrderAction(order.id);
      if (res.success) {
        router.push("/admin/orders");
      } else {
        setStatusActionMessage({
          type: "error",
          text: res.error || "Failed to delete order.",
        });
        setDeleteConfirmOpen(false);
      }
    } catch (err: any) {
      setStatusActionMessage({
        type: "error",
        text: err.message || "An unexpected error occurred while deleting the order.",
      });
      setDeleteConfirmOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  // Admin Refund & Cancellation Panel State
  const capturedPaise = order.amount_paise ?? Math.round((order.total || 0) * 100);
  const refundedPaise = order.refunded_amount_paise || 0;
  const remainingRefundablePaise = Math.max(0, capturedPaise - refundedPaise);
  const [refundAmountInr, setRefundAmountInr] = useState<string>(
    (remainingRefundablePaise / 100).toFixed(2)
  );
  const [refundReason, setRefundReason] = useState<string>("Customer requested cancellation / return");
  const [isInitiatingRefund, setIsInitiatingRefund] = useState(false);
  const [syncingRefundId, setSyncingRefundId] = useState<string | null>(null);
  const [isAdminCancelling, setIsAdminCancelling] = useState(false);

  // Synchronize state when initialOrder prop updates
  useEffect(() => {
    setOrder(initialOrder);
    const cap = initialOrder.amount_paise ?? Math.round((initialOrder.total || 0) * 100);
    const ref = initialOrder.refunded_amount_paise || 0;
    setRefundAmountInr((Math.max(0, cap - ref) / 100).toFixed(2));
  }, [initialOrder]);

  const handleInitiateRefund = async () => {
    const parsedAmount = Number(refundAmountInr);
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setStatusActionMessage({ type: "error", text: "Enter a valid positive refund amount in INR." });
      return;
    }

    setIsInitiatingRefund(true);
    setStatusActionMessage(null);
    try {
      const res = await initiateAdminRefundAction({
        orderId: order.id,
        amountInr: parsedAmount,
        reason: refundReason,
      });

      if (!res.success || !res.refund) {
        setStatusActionMessage({ type: "error", text: res.error || "Failed to initiate refund." });
        return;
      }

      setOrder((prev) => ({
        ...prev,
        payment_status: res.paymentStatus || prev.payment_status,
        status: res.fulfillmentStatus || prev.status,
        fulfillment_status: res.fulfillmentStatus || prev.fulfillment_status,
        refunded_amount_paise: res.refundedAmountPaise ?? prev.refunded_amount_paise,
        razorpay_refund_ids: Array.from(
          new Set([...(prev.razorpay_refund_ids || []), res.refund!.refundId])
        ),
        refund_records: [...(prev.refund_records || []), res.refund!],
        updated_at: new Date().toISOString(),
      }));
      setStatusActionMessage({
        type: "success",
        text: res.message || `Refund ${res.refund.refundId} recorded.`,
      });
    } catch (err: any) {
      setStatusActionMessage({ type: "error", text: err.message || "Refund initiation error." });
    } finally {
      setIsInitiatingRefund(false);
    }
  };

  const handleSyncRefundStatus = async (refundId: string) => {
    setSyncingRefundId(refundId);
    setStatusActionMessage(null);
    try {
      const res = await syncAdminRefundAction({ orderId: order.id, refundId });
      if (!res.success || !res.refund) {
        setStatusActionMessage({ type: "error", text: res.error || "Failed to sync refund status." });
        return;
      }

      setOrder((prev) => ({
        ...prev,
        payment_status: res.paymentStatus || prev.payment_status,
        status: res.fulfillmentStatus || prev.status,
        fulfillment_status: res.fulfillmentStatus || prev.fulfillment_status,
        refunded_amount_paise: res.refundedAmountPaise ?? prev.refunded_amount_paise,
        refund_records: (prev.refund_records || []).map((r) =>
          r.refundId === refundId ? res.refund! : r
        ),
        updated_at: new Date().toISOString(),
      }));
      setStatusActionMessage({
        type: "success",
        text: `Refund ${refundId} status synced: ${res.refund.status}`,
      });
    } finally {
      setSyncingRefundId(null);
    }
  };

  const handleAdminCancelWithInventoryRestore = async (refundCapturedPayment: boolean) => {
    setIsAdminCancelling(true);
    setStatusActionMessage(null);
    try {
      const res = await cancelAdminOrderAction({
        orderId: order.id,
        reason: refundReason || "Cancelled by administrator",
        refundCapturedPayment,
      });
      if (!res.success) {
        setStatusActionMessage({ type: "error", text: res.error || "Cancellation failed." });
        return;
      }
      setOrder((prev) => ({
        ...prev,
        status: res.status || "cancelled",
        fulfillment_status: res.status || "cancelled",
        payment_status: res.paymentStatus || prev.payment_status,
        stock_restored: res.inventoryRestored ? true : prev.stock_restored,
        ...(res.refund
          ? {
              refund_records: [...(prev.refund_records || []), res.refund],
              razorpay_refund_ids: Array.from(
                new Set([...(prev.razorpay_refund_ids || []), res.refund.refundId])
              ),
            }
          : {}),
        updated_at: new Date().toISOString(),
      }));
      setStatusActionMessage({
        type: "success",
        text: res.message || "Order cancelled cleanly.",
      });
    } finally {
      setIsAdminCancelling(false);
    }
  };

  const copyToClipboard = (key: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedField(key);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const allowedTransitions = VALID_ORDER_TRANSITIONS[order.status] || [];
  const statusInfo = STATUS_DETAILS[order.status] || {
    label: order.status,
    bg: "bg-muted",
    text: "text-foreground",
    border: "border-border",
    description: "",
    icon: Package,
  };
  const StatusIcon = statusInfo.icon;

  // Trigger confirmation dialog for sensitive transitions
  const initiateStatusChange = (targetStatus: OrderStatus) => {
    if (targetStatus === "cancelled") {
      setConfirmDialog({
        isOpen: true,
        targetStatus,
        title: "Cancel this Order?",
        description:
          "Are you sure you want to cancel this order? This is a terminal state. Any reserved inventory will be automatically restored to store stock according to business rules.",
      });
      return;
    }

    if (targetStatus === "refunded") {
      setConfirmDialog({
        isOpen: true,
        targetStatus,
        title: "Process Order Refund?",
        description:
          "Are you sure you want to mark this order as refunded? This indicates all return items have been inspected and monetary refund recorded.",
      });
      return;
    }

    if (targetStatus === "confirmed" && order.status === "pending") {
      setConfirmDialog({
        isOpen: true,
        targetStatus,
        title: "Confirm Order & Deduct Inventory?",
        description:
          "Confirming this order will execute the database trigger 'apply_order_confirmation', reducing product stock and incrementing sold counts. Proceed?",
      });
      return;
    }

    // Normal non-sensitive transitions
    executeStatusChange(targetStatus);
  };

  const executeStatusChange = async (targetStatus: OrderStatus) => {
    setConfirmDialog({ isOpen: false, targetStatus: null, title: "", description: "" });
    setIsChangingStatus(true);
    setStatusActionMessage(null);

    try {
      const res = await updateOrderStatusAction(order.id, targetStatus);
      if (!res.success) {
        setStatusActionMessage({ type: "error", text: res.error || "Status transition rejected." });
        return;
      }

      setOrder((prev) => ({
        ...prev,
        status: targetStatus,
        updated_at: new Date().toISOString(),
        can_cancel: false,
      }));

      setStatusActionMessage({
        type: "success",
        text: `Order status successfully transitioned from '${order.status}' to '${targetStatus}'.`,
      });
      setSelectedNextStatus(null);
    } catch (err: any) {
      setStatusActionMessage({
        type: "error",
        text: err.message || "Failed to update order status.",
      });
    } finally {
      setIsChangingStatus(false);
    }
  };

  const handlePaymentStatusChange = async (newPayment: PaymentStatus) => {
    if (newPayment === order.payment_status) return;

    if (!canTransitionPaymentStatus(order.payment_status, newPayment)) {
      setStatusActionMessage({
        type: "error",
        text: `Invalid payment transition from '${order.payment_status}' to '${newPayment}'.`,
      });
      return;
    }

    setIsChangingPayment(true);
    setStatusActionMessage(null);

    try {
      const res = await updateOrderPaymentStatusAction(order.id, newPayment);
      if (!res.success) {
        setStatusActionMessage({ type: "error", text: res.error || "Payment update rejected." });
        return;
      }

      setOrder((prev) => ({
        ...prev,
        payment_status: newPayment,
        updated_at: new Date().toISOString(),
      }));

      setStatusActionMessage({
        type: "success",
        text: `Payment status successfully updated to '${newPayment}'.`,
      });
    } catch (err: any) {
      setStatusActionMessage({
        type: "error",
        text: err.message || "Failed to update payment status.",
      });
    } finally {
      setIsChangingPayment(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const handleArchiveOrder = async () => {
    setIsArchivingOrDeleting(true);
    setStatusActionMessage(null);
    setArchiveOfferReason(null);
    try {
      const res = await archiveOrderAction(order.id);
      if (!res.success) {
        setStatusActionMessage({ type: "error", text: res.error || "Failed to archive order." });
        return;
      }
      setStatusActionMessage({
        type: "success",
        text: res.message || "Order archived safely. Redirecting to active orders...",
      });
      router.push("/admin/orders");
      router.refresh();
    } catch (err: any) {
      setStatusActionMessage({ type: "error", text: err?.message || "Failed to archive order." });
    } finally {
      setIsArchivingOrDeleting(false);
    }
  };

  const handleDeleteOrder = async () => {
    if (!confirm(`Attempt permanent deletion of Order #${order.order_number}? Orders with tax invoices or captured payments are protected and will not be deleted.`)) {
      return;
    }
    setIsArchivingOrDeleting(true);
    setStatusActionMessage(null);
    setArchiveOfferReason(null);
    try {
      const res = await deleteOrderAction(order.id);
      if (res.success) {
        router.push("/admin/orders");
        router.refresh();
        return;
      }
      if (res.requiresArchive) {
        setArchiveOfferReason(
          res.error ||
            "This order is referenced by tax invoice or payment records and cannot be permanently deleted."
        );
      }
      setStatusActionMessage({
        type: "error",
        text: res.error || "Order cannot be permanently deleted.",
      });
    } catch (err: any) {
      setStatusActionMessage({ type: "error", text: err?.message || "Failed to delete order." });
    } finally {
      setIsArchivingOrDeleting(false);
    }
  };

  const items = order.items || [];

  return (
    <div className="space-y-8 max-w-6xl mx-auto pb-16">
      {/* Top Breadcrumb & Actions (Hidden on Print) */}
      <div className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border/70">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground transition-colors group"
        >
          <ArrowLeft className="h-4 w-4 group-hover:-translate-x-0.5 transition-transform" />
          <span>Back to All Orders</span>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-border bg-card hover:bg-muted text-xs font-semibold text-foreground transition-colors shadow-2xs"
            title="Print Official Order Invoice / Receipt"
          >
            <Printer className="h-3.5 w-3.5 text-primary" />
            <span>Print Invoice</span>
          </button>

          <span className="text-xs text-muted-foreground font-mono">
            ID: {order.id}
          </span>
          <button
            type="button"
            onClick={() => copyToClipboard("order_id", order.id)}
            className="p-1 rounded-md hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
            title="Copy internal ID"
          >
            {copiedField === "order_id" ? (
              <Check className="h-3.5 w-3.5 text-emerald-600" />
            ) : (
              <Copy className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* PRINT-ONLY INVOICE HEADER (Visible only during window.print()) */}
      <div className="hidden print:block mb-8 pb-6 border-b-2 border-black space-y-4">
        <div className="flex justify-between items-start">
          <div>
            <h1 className="text-2xl font-black tracking-tight text-black">
              KANHAIYA COLLECTION
            </h1>
            <p className="text-xs text-gray-700">
              Handcrafted Sacred Brass Murtis, Pooja Thalis & Spiritual Artifacts
            </p>
            <p className="text-xs text-gray-600">
              RD ENCLAVE, 269, GT Rd, Belur Math, Belur, Liluah, Howrah, West Bengal 711204 · Tel: +91 8240262142
            </p>
            <p className="text-[11px] text-gray-500 font-mono mt-0.5">
              Official Storefront Invoice · Kanhaiya Collection
            </p>
          </div>
          <div className="text-right">
            <div className="inline-block px-3 py-1 bg-black text-white text-xs font-black uppercase tracking-wider mb-1">
              Retail Tax Invoice
            </div>
            <p className="text-sm font-bold font-mono text-black">
              Invoice #{order.order_number}
            </p>
            <p className="text-xs text-gray-700">
              Date: {new Date(order.placed_at).toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
                year: "numeric",
              })}
            </p>
            <p className="text-xs text-gray-700">
              Status: <span className="font-bold uppercase">{order.status}</span> · Payment:{" "}
              <span className="font-bold uppercase">{order.payment_status}</span>
            </p>
          </div>
        </div>
      </div>

      {/* Screen Order Header Banner (Hidden on Print) */}
      <div className="print:hidden p-6 rounded-3xl border border-border/80 bg-card shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-6">
        <div className="space-y-1.5">
          <div className="flex items-center gap-2.5">
            <h1 className="text-2xl sm:text-3xl font-black text-foreground tracking-tight font-mono">
              {order.order_number}
            </h1>
            <button
              type="button"
              onClick={() => copyToClipboard("order_number", order.order_number)}
              className="p-1.5 rounded-lg border border-border bg-muted/40 hover:bg-muted text-muted-foreground hover:text-foreground cursor-pointer"
              title="Copy Order Number"
            >
              {copiedField === "order_number" ? (
                <Check className="h-3.5 w-3.5 text-emerald-600" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          <p className="text-xs text-muted-foreground flex items-center gap-3">
            <span>
              Placed:{" "}
              <strong className="text-foreground">
                {new Date(order.placed_at).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </strong>
            </span>
            <span>·</span>
            <span>
              Updated:{" "}
              <strong className="text-foreground">
                {new Date(order.updated_at).toLocaleString("en-IN", {
                  dateStyle: "medium",
                  timeStyle: "short",
                })}
              </strong>
            </span>
          </p>
        </div>

        {/* Current Status Pill, Print Button & Delete Button */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border border-border bg-card hover:bg-muted text-xs font-bold text-foreground transition-all shadow-2xs cursor-pointer"
          >
            <Printer className="h-4 w-4 text-primary" />
            <span>Print Invoice</span>
          </button>

          <button
            type="button"
            disabled={isDeleting}
            onClick={() => setDeleteConfirmOpen(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-2xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-xs font-bold text-rose-700 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-300 transition-all shadow-2xs cursor-pointer"
            title="Permanently Delete Trial/Test Order"
          >
            {isDeleting ? (
              <Loader2 className="h-4 w-4 animate-spin text-rose-600" />
            ) : (
              <Trash2 className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            )}
            <span>Delete Order</span>
          </button>

          <div
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-2xl border ${statusInfo.bg} ${statusInfo.text} ${statusInfo.border}`}
          >
            <StatusIcon className="h-4 w-4" />
            <div className="flex flex-col">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                Order Status
              </span>
              <span className="text-xs font-black">{statusInfo.label}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Status Action Feedback Banner */}
      {statusActionMessage && (
        <div
          className={`print:hidden p-4 rounded-2xl border text-xs font-semibold flex items-center gap-2 animate-in fade-in ${
            statusActionMessage.type === "success"
              ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
              : "border-destructive/20 bg-destructive/10 text-destructive"
          }`}
        >
          {statusActionMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusActionMessage.text}</span>
        </div>
      )}

      {/* Controlled Status Change Module (Hidden on Print) */}
      <div className="print:hidden p-6 rounded-3xl border border-primary/20 bg-card shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-border/70">
          <div>
            <h3 className="font-bold text-sm text-foreground">
              Controlled Business Status Workflow
            </h3>
            <p className="text-xs text-muted-foreground mt-0.5">
              {statusInfo.description}
            </p>
          </div>

          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-muted text-[11px] font-semibold text-muted-foreground">
            <Lock className="h-3 w-3" />
            <span>Schema Trigger Enforced</span>
          </div>
        </div>

        {/* Allowed Next Transitions */}
        {allowedTransitions.length > 0 ? (
          <div className="space-y-3">
            <span className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Permitted Status Transitions from &apos;{order.status}&apos;:
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {allowedTransitions.map((nextStatus) => {
                const conf = STATUS_DETAILS[nextStatus];
                const actionMeta = ACTION_LABELS[nextStatus];
                const isSelected = selectedNextStatus === nextStatus;
                const isDestructive = nextStatus === "cancelled" || nextStatus === "refunded";

                return (
                  <button
                    key={nextStatus}
                    type="button"
                    disabled={isChangingStatus}
                    onClick={() => initiateStatusChange(nextStatus)}
                    className={`p-4 rounded-2xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-3 ${
                      isSelected
                        ? "border-primary bg-primary/5 ring-2 ring-primary/20"
                        : isDestructive
                        ? "border-destructive/30 bg-destructive/5 hover:border-destructive hover:bg-destructive/10"
                        : "border-border hover:border-primary/50 hover:bg-muted/40"
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between">
                        <span className="font-bold text-xs text-foreground">
                          {actionMeta.title}
                        </span>
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-md ${conf.bg} ${conf.text}`}
                        >
                          → {conf.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-muted-foreground mt-1 line-clamp-2">
                        {actionMeta.hint}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 text-[11px] font-bold text-primary">
                      {isChangingStatus ? (
                        <>
                          <Loader2 className="h-3 w-3 animate-spin" />
                          <span>Updating...</span>
                        </>
                      ) : (
                        <span>Click to execute status change</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        ) : (
          <div className="p-4 rounded-2xl bg-muted/40 border border-border flex items-center gap-3 text-xs text-muted-foreground">
            <Lock className="h-4 w-4 shrink-0" />
            <span>
              This order has reached terminal status &apos;<strong>{order.status}</strong>&apos;. Under database schema rules, orders in terminal status cannot transition further.
            </span>
          </div>
        )}
      </div>

      {/* Main Order Details Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Left Column: Delivery & Addresses */}
        <div className="lg:col-span-2 space-y-6">
          {/* Shipping Address Snapshot Card */}
          <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-4 print:border-black print:shadow-none">
            <div className="flex items-center justify-between pb-3 border-b border-border/70 print:border-black">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-primary print:text-black" />
                <h3 className="font-bold text-sm text-foreground print:text-black">
                  Shipping Address Snapshot
                </h3>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground print:hidden bg-muted px-2 py-0.5 rounded-md">
                Immutable Order Record
              </span>
            </div>

            {order.shipping_address ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
                <div className="flex flex-col space-y-1">
                  <span className="text-muted-foreground font-medium uppercase text-[10px] tracking-wider">
                    Recipient Information
                  </span>
                  <span className="font-bold text-foreground text-sm print:text-black">
                    {order.shipping_address.full_name}
                  </span>
                  <span className="text-muted-foreground font-mono">
                    Phone: {order.shipping_address.phone}
                  </span>
                  {order.shipping_address.type && (
                    <span className="inline-block mt-1 text-[10px] font-semibold text-primary capitalize">
                      Address Type: {order.shipping_address.type}
                    </span>
                  )}
                </div>

                <div className="flex flex-col space-y-1">
                  <span className="text-muted-foreground font-medium uppercase text-[10px] tracking-wider">
                    Destination Location
                  </span>
                  {order.shipping_address.address_line1 && (
                    <span className="text-foreground font-medium print:text-black">
                      {order.shipping_address.address_line1}
                    </span>
                  )}
                  {order.shipping_address.address_line2 && (
                    <span className="text-muted-foreground">
                      {order.shipping_address.address_line2}
                    </span>
                  )}
                  {order.shipping_address.landmark && (
                    <span className="text-muted-foreground text-[11px]">
                      Landmark: {order.shipping_address.landmark}
                    </span>
                  )}
                  {(order.shipping_address.city || order.shipping_address.state || order.shipping_address.postal_code) && (
                    <span className="text-foreground font-bold print:text-black">
                      {[order.shipping_address.city, order.shipping_address.state].filter(Boolean).join(", ")}
                      {order.shipping_address.postal_code ? ` — ${order.shipping_address.postal_code}` : ""}
                    </span>
                  )}
                  <span className="text-muted-foreground">
                    {order.shipping_address.country || "India"}
                  </span>
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic">No shipping address recorded</p>
            )}
          </div>

          {/* Billing Address Card */}
          <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-3 print:border-black print:shadow-none">
            <div className="flex items-center justify-between pb-3 border-b border-border/70 print:border-black">
              <div className="flex items-center gap-2">
                <MapPin className="h-4 w-4 text-muted-foreground print:text-black" />
                <h3 className="font-bold text-sm text-foreground print:text-black">
                  Billing Address Snapshot
                </h3>
              </div>
            </div>

            {order.billing_address ? (
              <div className="text-xs flex flex-col space-y-1">
                {order.billing_address.full_name && (
                  <span className="font-bold text-foreground text-sm print:text-black">
                    {order.billing_address.full_name}
                  </span>
                )}
                {order.billing_address.phone && (
                  <span className="text-muted-foreground font-mono">
                    Phone: {order.billing_address.phone}
                  </span>
                )}
                {order.billing_address.address_line1 && (
                  <span className="text-foreground mt-1 print:text-black">
                    {order.billing_address.address_line1}
                  </span>
                )}
                {order.billing_address.address_line2 && (
                  <span className="text-muted-foreground">
                    {order.billing_address.address_line2}
                  </span>
                )}
                {order.billing_address.landmark && (
                  <span className="text-muted-foreground text-[11px]">
                    Landmark: {order.billing_address.landmark}
                  </span>
                )}
                {(order.billing_address.city || order.billing_address.state || order.billing_address.postal_code) && (
                  <span className="text-foreground font-semibold print:text-black">
                    {[order.billing_address.city, order.billing_address.state].filter(Boolean).join(", ")}
                    {order.billing_address.postal_code ? ` — ${order.billing_address.postal_code}` : ""}
                  </span>
                )}
                <span className="text-muted-foreground">
                  {order.billing_address.country || "India"}
                </span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground italic px-1">
                Same as delivery / shipping address.
              </p>
            )}
          </div>
        </div>

        {/* Right Column: Customer & Payment Information */}
        <div className="space-y-6">
          {/* Customer Account */}
          <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-4 print:border-black print:shadow-none">
            <div className="flex items-center justify-between pb-3 border-b border-border/70 print:border-black">
              <div className="flex items-center gap-2">
                <User className="h-4 w-4 text-primary print:text-black" />
                <h3 className="font-bold text-sm text-foreground print:text-black">
                  Customer Profile
                </h3>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground print:hidden">
                UID: {order.user_id ? `${order.user_id.slice(0, 8)}...` : "N/A"}
              </span>
            </div>

            <div className="flex items-center gap-3.5">
              <div className="h-10 w-10 rounded-2xl bg-primary/10 text-primary flex items-center justify-center font-bold text-sm shrink-0">
                {(order.customer?.full_name || order.shipping_address?.full_name || "C")[0]}
              </div>
              <div className="flex flex-col min-w-0">
                <span className="font-bold text-foreground text-sm truncate print:text-black">
                  {order.customer?.full_name || order.shipping_address?.full_name || "Guest Customer"}
                </span>
                <span className="text-xs text-muted-foreground truncate">
                  {order.customer?.email || "No email on record"}
                </span>
                <span className="text-xs text-muted-foreground font-medium font-mono">
                  {order.customer?.phone || order.shipping_address?.phone || "—"}
                </span>
              </div>
            </div>
          </div>

          {/* Payment & Gateway Card */}
          <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-4 print:border-black print:shadow-none">
            <div className="flex items-center justify-between pb-3 border-b border-border/70 print:border-black">
              <div className="flex items-center gap-2">
                <CreditCard className="h-4 w-4 text-primary print:text-black" />
                <h3 className="font-bold text-sm text-foreground print:text-black">
                  Payment Details
                </h3>
              </div>

              {/* Payment Status Dropdown for Admin */}
              <div className="flex items-center gap-2 print:hidden">
                <select
                  value={order.payment_status}
                  disabled={isChangingPayment}
                  onChange={(e) => handlePaymentStatusChange(e.target.value as PaymentStatus)}
                  className="text-xs font-bold px-2 py-1 rounded-lg border border-border bg-card text-foreground cursor-pointer focus:outline-hidden focus:border-primary"
                >
                  <option value="created">Created</option>
                  <option value="pending">Pending</option>
                  <option value="authorized">Authorized</option>
                  <option value="captured">Captured</option>
                  <option value="paid">Paid</option>
                  <option value="failed">Failed</option>
                  <option value="cancelled">Cancelled</option>
                  <option value="refunded">Refunded</option>
                </select>
                {isChangingPayment && (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-muted-foreground" />
                )}
              </div>
            </div>

            <div className="space-y-2 text-xs">
              <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                <span className="text-muted-foreground font-medium">Payment Status:</span>
                <span className="font-bold uppercase text-foreground print:text-black">
                  {order.payment_status}
                </span>
              </div>

              <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                <span className="text-muted-foreground font-medium">Payment Method:</span>
                <span className="font-bold text-foreground print:text-black flex items-center gap-1">
                  {order.payment_method || "Online"}
                </span>
              </div>

              {order.razorpay_order_id && (
                <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                  <span className="text-muted-foreground font-medium">Gateway Order ID:</span>
                  <span className="font-mono text-foreground font-semibold print:text-black">
                    {order.razorpay_order_id}
                  </span>
                </div>
              )}

              {order.razorpay_payment_id && (
                <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                  <span className="text-muted-foreground font-medium">Transaction ID:</span>
                  <span className="font-mono text-foreground font-semibold print:text-black">
                    {order.razorpay_payment_id}
                  </span>
                </div>
              )}

              {order.has_invoice && (
                <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                  <span className="text-muted-foreground font-medium">Tax Invoice:</span>
                  <span className="font-mono text-emerald-700 font-bold print:text-black">
                    {order.invoice_number}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                <span className="text-muted-foreground font-medium">Gateway Method:</span>
                <span className="font-semibold uppercase text-foreground print:text-black">
                  {order.gateway_payment_method || order.payment_method || "—"}
                </span>
              </div>

              {(order.gateway_fee_paise !== null && order.gateway_fee_paise !== undefined) && (
                <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                  <span className="text-muted-foreground font-medium">Gateway Fee + Tax:</span>
                  <span className="font-mono text-foreground font-semibold print:text-black">
                    ₹{((order.gateway_fee_paise || 0) / 100).toFixed(2)} + ₹{((order.gateway_tax_paise || 0) / 100).toFixed(2)}
                  </span>
                </div>
              )}

              {(order.captured_at || order.payment_verified_at) && (
                <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                  <span className="text-muted-foreground font-medium">Captured At:</span>
                  <span className="font-mono text-foreground print:text-black">
                    {new Date(order.captured_at || order.payment_verified_at!).toLocaleString("en-IN")}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between py-1 border-b border-border/50 print:border-gray-300">
                <span className="text-muted-foreground font-medium">Refunded Total:</span>
                <span className="font-mono font-bold text-orange-600 print:text-black">
                  ₹{(refundedPaise / 100).toFixed(2)} / ₹{(capturedPaise / 100).toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between py-1">
                <span className="text-muted-foreground font-medium">Inventory State:</span>
                <span className="font-semibold text-foreground print:text-black">
                  {order.stock_restored
                    ? "Restored to Stock"
                    : order.stock_decremented
                      ? "Allocated / Deducted"
                      : "Pending Allocation"}
                </span>
              </div>
            </div>
          </div>

          {/* Safe Archive & Deletion Controls (Hidden on Print) */}
          <div className="print:hidden p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-4">
            <div className="flex items-center gap-2 pb-2 border-b border-border/70">
              <Archive className="h-4 w-4 text-primary" />
              <h3 className="font-bold text-sm text-foreground">Order Retention</h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {order.has_invoice
                ? `Tax invoice ${order.invoice_number} references this order (invoices_order_id_fkey). Permanent deletion is disabled to preserve GST and financial integrity; archive it instead.`
                : "Archive completed orders to remove them from active queues while preserving audit history."}
            </p>
            {archiveOfferReason && (
              <div className="p-3 rounded-xl border border-amber-500/30 bg-amber-500/10 text-amber-800 text-xs space-y-2">
                <p>{archiveOfferReason}</p>
                <button
                  type="button"
                  disabled={isArchivingOrDeleting}
                  onClick={handleArchiveOrder}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-primary text-primary-foreground font-bold text-xs cursor-pointer"
                >
                  <Archive className="h-3.5 w-3.5" />
                  <span>Archive Order Instead</span>
                </button>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                disabled={isArchivingOrDeleting}
                onClick={handleArchiveOrder}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-border bg-muted/40 hover:bg-muted text-xs font-bold text-foreground transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Archive className="h-3.5 w-3.5" />
                <span>Archive Order</span>
              </button>
              {!order.has_invoice &&
                order.payment_status !== "paid" &&
                order.payment_status !== "refunded" && (
                  <button
                    type="button"
                    disabled={isArchivingOrDeleting}
                    onClick={handleDeleteOrder}
                    className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl border border-destructive/30 text-destructive hover:bg-destructive/10 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Delete</span>
                  </button>
                )}
            </div>
          </div>

          {/* Admin Refund & Cancellation Panel */}
          <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-4 print:hidden">
            <div className="flex items-center justify-between pb-3 border-b border-border/70">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-primary" />
                <h3 className="font-bold text-sm text-foreground">
                  Admin Refund & Cancellation
                </h3>
              </div>
              <span className="text-[10px] font-mono text-muted-foreground">
                Remaining: ₹{(remainingRefundablePaise / 100).toFixed(2)}
              </span>
            </div>

            {isPaymentSettled(order.payment_status) && remainingRefundablePaise > 0 && (
              <div className="space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Refund Amount (₹ INR)
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="1"
                      max={(remainingRefundablePaise / 100).toFixed(2)}
                      value={refundAmountInr}
                      onChange={(e) => setRefundAmountInr(e.target.value)}
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs font-mono text-foreground"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-muted-foreground mb-1">
                      Reason / Audit Note
                    </label>
                    <input
                      type="text"
                      value={refundReason}
                      onChange={(e) => setRefundReason(e.target.value)}
                      placeholder="Customer return / cancellation"
                      className="w-full rounded-xl border border-border bg-background px-3 py-1.5 text-xs text-foreground"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={
                      isInitiatingRefund ||
                      (order.refund_records || []).some((r) => r.status === "pending")
                    }
                    onClick={handleInitiateRefund}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-orange-600 text-white text-xs font-bold hover:bg-orange-700 disabled:opacity-50"
                  >
                    {isInitiatingRefund ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RotateCcw className="h-3.5 w-3.5" />
                    )}
                    <span>Initiate Verified Refund</span>
                  </button>

                  {order.status !== "cancelled" && order.status !== "refunded" && order.status !== "delivered" && (
                    <button
                      type="button"
                      disabled={isAdminCancelling}
                      onClick={() => handleAdminCancelWithInventoryRestore(true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-destructive/40 text-destructive text-xs font-bold hover:bg-destructive/10 disabled:opacity-50"
                    >
                      {isAdminCancelling ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <XCircle className="h-3.5 w-3.5" />
                      )}
                      <span>Cancel & Refund + Restore Stock</span>
                    </button>
                  )}
                </div>
              </div>
            )}

            {!isPaymentSettled(order.payment_status) &&
              order.status !== "cancelled" &&
              order.status !== "refunded" &&
              order.status !== "delivered" && (
                <button
                  type="button"
                  disabled={isAdminCancelling}
                  onClick={() => handleAdminCancelWithInventoryRestore(false)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-destructive/40 text-destructive text-xs font-bold hover:bg-destructive/10 disabled:opacity-50"
                >
                  {isAdminCancelling ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <XCircle className="h-3.5 w-3.5" />
                  )}
                  <span>Cancel Unpaid Order & Restore Stock</span>
                </button>
              )}

            {/* Tracked Refund Records */}
            {(order.refund_records || []).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border/50">
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider">
                  Refund Gateway Ledger
                </p>
                {order.refund_records!.map((rec) => (
                  <div
                    key={rec.refundId}
                    className="flex items-center justify-between gap-2 rounded-xl border border-border/60 bg-background p-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-mono font-bold text-foreground truncate">
                        {rec.refundId}
                      </p>
                      <p className="text-[10px] text-muted-foreground">
                        ₹{(rec.amountPaise / 100).toFixed(2)} • {rec.reason || "Refund"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase ${
                          rec.status === "processed"
                            ? "bg-emerald-500/15 text-emerald-700"
                            : rec.status === "failed"
                              ? "bg-destructive/15 text-destructive"
                              : "bg-amber-500/15 text-amber-700"
                        }`}
                      >
                        {rec.status}
                      </span>
                      {rec.status === "pending" && (
                        <button
                          type="button"
                          disabled={syncingRefundId === rec.refundId}
                          onClick={() => handleSyncRefundStatus(rec.refundId)}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg border border-border text-[10px] font-semibold hover:bg-muted"
                        >
                          <RefreshCw
                            className={`h-3 w-3 ${
                              syncingRefundId === rec.refundId ? "animate-spin" : ""
                            }`}
                          />
                          <span>Sync</span>
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Audit Trail */}
            {(order.payment_audit_log || []).length > 0 && (
              <div className="space-y-2 pt-2 border-t border-border/50">
                <p className="text-[11px] font-bold text-muted-foreground uppercase tracking-wider flex items-center gap-1.5">
                  <History className="h-3.5 w-3.5" />
                  <span>Payment & Refund Audit Trail</span>
                </p>
                <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                  {order.payment_audit_log!.map((entry, idx) => (
                    <div
                      key={`${entry.event}-${idx}`}
                      className="rounded-lg bg-muted/40 px-2.5 py-1.5 text-[10px] space-y-0.5"
                    >
                      <div className="flex items-center justify-between font-bold text-foreground">
                        <span>{entry.event}</span>
                        <span className="font-mono text-muted-foreground">
                          {new Date(entry.timestamp).toLocaleString("en-IN")}
                        </span>
                      </div>
                      <p className="text-muted-foreground">
                        {entry.from_status || "init"} → {entry.to_status} ({entry.actor})
                        {entry.correlation_id ? ` • ${entry.correlation_id}` : ""}
                      </p>
                      {entry.note && <p className="text-foreground/80">{entry.note}</p>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Immutable Item Snapshots Table */}
      <div className="p-6 rounded-3xl border border-border/80 bg-card shadow-xs space-y-4 print:border-black print:shadow-none">
        <div className="flex items-center justify-between pb-3 border-b border-border/70 print:border-black">
          <div className="flex items-center gap-2">
            <Package className="h-4 w-4 text-primary print:text-black" />
            <h3 className="font-bold text-sm text-foreground print:text-black">
              Immutable Order Items Snapshot
            </h3>
          </div>
          <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground bg-muted px-2 py-0.5 rounded-md print:bg-transparent print:text-black">
            {items.length} {items.length === 1 ? "Line Item" : "Line Items"}
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-muted/40 border-b border-border/80 text-muted-foreground font-bold uppercase tracking-wider text-[10px] print:bg-gray-100 print:text-black print:border-black">
              <tr>
                <th className="py-3 px-4">Item & Variant Snapshot</th>
                <th className="py-3 px-4 text-right">Unit Price</th>
                <th className="py-3 px-4 text-center">Quantity</th>
                <th className="py-3 px-4 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60 print:divide-gray-300">
              {items.length > 0 ? (
                items.map((item) => (
                  <tr key={item.id} className="hover:bg-muted/10 transition-colors">
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-3">
                        {item.image_url && (
                          <div className="relative h-10 w-10 rounded-lg overflow-hidden border border-border shrink-0 print:hidden">
                            <Image
                              src={item.image_url}
                              alt={item.product_name}
                              fill
                              className="object-cover"
                              unoptimized
                            />
                          </div>
                        )}
                        <div className="flex flex-col min-w-0">
                          <span className="font-bold text-foreground text-sm print:text-black">
                            {item.product_name}
                          </span>
                          {item.variant_name && (
                            <span className="text-[11px] text-muted-foreground print:text-gray-700">
                              Variant: {item.variant_name}
                            </span>
                          )}
                          {item.product_id && (
                            <span className="text-[10px] text-muted-foreground font-mono print:hidden">
                              PID: {item.product_id.slice(0, 8)}...
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right font-medium text-muted-foreground print:text-black">
                      ₹{item.unit_price.toLocaleString("en-IN")}
                    </td>
                    <td className="py-3.5 px-4 text-center font-bold text-foreground print:text-black">
                      {item.quantity}
                    </td>
                    <td className="py-3.5 px-4 text-right font-bold text-foreground print:text-black">
                      ₹{item.subtotal.toLocaleString("en-IN")}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={4} className="py-8 text-center text-muted-foreground italic">
                    No items found in this order snapshot.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Pricing Math Summary */}
        <div className="border-t border-border/70 pt-4 flex justify-end print:border-black">
          <div className="w-full sm:w-72 space-y-2 text-xs">
            <div className="flex justify-between text-muted-foreground print:text-black">
              <span>Items Subtotal:</span>
              <span className="font-medium text-foreground print:text-black">
                ₹{(order.subtotal || 0).toLocaleString("en-IN")}
              </span>
            </div>

            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-600 font-medium">
                <span>Discount Applied:</span>
                <span>-₹{order.discount.toLocaleString("en-IN")}</span>
              </div>
            )}

            <div className="flex justify-between text-muted-foreground print:text-black">
              <span>Shipping Fee:</span>
              <span className="font-medium text-foreground print:text-black">
                {order.shipping_fee === 0 ? "Free" : `₹${order.shipping_fee}`}
              </span>
            </div>

            {order.tax > 0 && (
              <div className="flex justify-between text-muted-foreground print:text-black">
                <span>Estimated Taxes / GST:</span>
                <span className="font-medium text-foreground print:text-black">
                  ₹{order.tax.toLocaleString("en-IN")}
                </span>
              </div>
            )}

            <div className="border-t border-border/80 pt-2 flex justify-between text-sm font-black text-foreground print:text-black print:border-black">
              <span>Grand Total:</span>
              <span className="text-base text-primary print:text-black">
                ₹{(order.total || 0).toLocaleString("en-IN")}
              </span>
            </div>
          </div>
        </div>

        {/* Print Invoice Signatory Footer (Visible only during printing) */}
        <div className="hidden print:block pt-12 mt-12 border-t border-gray-300">
          <div className="flex justify-between items-end text-xs text-gray-700">
            <div>
              <p className="font-bold">Terms & Conditions:</p>
              <p className="text-[10px] text-gray-600">
                1. All handcrafted items are inspected for ritual purity before dispatch.
              </p>
              <p className="text-[10px] text-gray-600">
                2. Sacred items damaged during logistics must be reported within 48 hours.
              </p>
              <p className="text-[10px] text-gray-600 mt-2 font-semibold">
                Thank you for choosing Kanhaiya Collection Varanasi!
              </p>
            </div>
            <div className="text-right">
              <div className="w-48 border-b border-black mb-1"></div>
              <p className="font-bold text-black">Authorized Signatory</p>
              <p className="text-[10px] text-gray-500">For Kanhaiya Collection</p>
            </div>
          </div>
        </div>
      </div>

      {/* CONFIRMATION DIALOG MODAL FOR SENSITIVE TRANSITIONS */}
      {confirmDialog.isOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-card border border-border rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-amber-600">
              <AlertTriangle className="h-6 w-6 shrink-0" />
              <h3 className="text-base font-bold text-foreground">
                {confirmDialog.title}
              </h3>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              {confirmDialog.description}
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setConfirmDialog({ isOpen: false, targetStatus: null, title: "", description: "" })}
                className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:bg-muted"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => confirmDialog.targetStatus && executeStatusChange(confirmDialog.targetStatus)}
                className={`px-4 py-2 rounded-xl text-xs font-bold text-white shadow-sm ${
                  confirmDialog.targetStatus === "cancelled" || confirmDialog.targetStatus === "refunded"
                    ? "bg-destructive hover:bg-destructive/90"
                    : "bg-primary hover:bg-primary/90"
                }`}
              >
                Confirm Transition
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE ORDER CONFIRMATION MODAL */}
      {deleteConfirmOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md bg-card border border-rose-300 dark:border-rose-900 rounded-3xl p-6 shadow-2xl space-y-4 animate-in zoom-in-95 duration-150">
            <div className="flex items-center gap-3 text-rose-600">
              <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-rose-100 dark:bg-rose-950/60 shrink-0">
                <Trash2 className="h-5 w-5 text-rose-600 dark:text-rose-400" />
              </div>
              <h3 className="text-base font-bold text-foreground">
                Permanently Delete Order #{order.order_number}?
              </h3>
            </div>

            <p className="text-xs text-muted-foreground leading-relaxed">
              Are you sure you want to permanently delete order <strong className="text-foreground">#{order.order_number}</strong>?
              This will remove the order record, line items, and payment ledgers. Products, customer accounts, and store inventory will remain unaffected.
              <span className="block mt-1 font-semibold text-rose-600 dark:text-rose-400">
                This action cannot be undone.
              </span>
            </p>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-border">
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteConfirmOpen(false)}
                className="px-4 py-2 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:bg-muted cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleExecuteDelete}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 shadow-sm cursor-pointer disabled:opacity-50"
              >
                {isDeleting ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    <span>Deleting...</span>
                  </>
                ) : (
                  <>
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Yes, Permanently Delete</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
