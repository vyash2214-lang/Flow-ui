
"use client";

import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { createClient } from "../../../lib/supabase";

type Order = {
  id: string;
  order_number: number;
  customer_id: string | null;
  order_date: string;
  status: string;
  total_amount: number;
  currency_code: string;
};

type Customer = {
  id: string;
  name: string;
  email: string | null;
};

type OrderItem = {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number;
  unit_price: number;
};

type Product = {
  id: string;
  name: string;
};

type Range = "7" | "30" | "90" | "all";

type SalesPoint = {
  date: string;
  label: string;
  revenue: number;
  orders: number;
};

const panel = "rounded-2xl border border-[#26364D] bg-[#111C2E]";
const muted = "text-[#94A3B8]";

const inputStyle =
  "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1220] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-[#64748B] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

const buttonStyle =
  "inline-flex items-center justify-center rounded-xl border border-[#33445E] px-3 py-2.5 text-xs font-medium text-[#CBD5E1] transition hover:border-blue-500/50 hover:bg-blue-500/10 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-50";

const DAY_IN_MS = 24 * 60 * 60 * 1000;

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);
}

function getOrderTimestamp(order: Order) {
  const timestamp = new Date(order.order_date).getTime();
  return Number.isFinite(timestamp) ? timestamp : null;
}

function isCancelled(order: Order) {
  const status = String(order.status ?? "").trim().toLowerCase();
  return status === "cancelled" || status === "canceled";
}

function getDateKey(date: Date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0"),
  ].join("-");
}

function getMonthKey(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
}

function formatMonthLabel(date: string) {
  return new Date(`${date}-01T12:00:00`).toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
  });
}

function MetricCard({
  label,
  value,
  detail,
  accent = "blue",
}: {
  label: string;
  value: string;
  detail: string;
  accent?: "blue" | "purple" | "green" | "amber";
}) {
  const accents = {
    blue: "bg-blue-500",
    purple: "bg-purple-500",
    green: "bg-emerald-500",
    amber: "bg-amber-500",
  };

  const valueColors = {
    blue: "text-blue-400",
    purple: "text-purple-400",
    green: "text-emerald-400",
    amber: "text-amber-400",
  };

  return (
    <div className={`${panel} relative min-w-0 overflow-hidden p-4 sm:p-5`}>
      <div
        className={`absolute left-0 top-5 h-9 w-1 rounded-r-full ${accents[accent]}`}
      />
      <p className={`break-words text-xs sm:text-sm ${muted}`}>
        {label}
      </p>
      <p
        className={`mt-3 break-words text-xl font-semibold tracking-tight sm:text-2xl ${valueColors[accent]}`}
      >
        {value}
      </p>
      <p className="mt-2 break-words text-xs leading-5 text-[#718198]">
        {detail}
      </p>
    </div>
  );
}

function SectionHeading({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex min-w-0 flex-col justify-between gap-3 sm:mb-6 sm:flex-row sm:items-center">
      <div className="min-w-0">
        <h2 className="break-words text-lg font-semibold text-[#E8EEF7]">
          {title}
        </h2>
        <p className={`mt-1 break-words text-xs ${muted}`}>
          {description}
        </p>
      </div>
      {action && <div className="w-full shrink-0 sm:w-auto">{action}</div>}
    </div>
  );
}

export default function ReportsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [range, setRange] = useState<Range>("30");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let isMounted = true;

    async function loadReports() {
      setLoading(true);
      setError("");

      try {
        const { data: authData, error: authError } =
          await supabase.auth.getUser();

        if (authError || !authData.user) {
          if (isMounted) {
            setError("Please sign in to view reports.");
            setLoading(false);
          }
          return;
        }

        const userId = authData.user.id;

        const [
          ordersResult,
          customersResult,
          itemsResult,
          productsResult,
        ] = await Promise.all([
          supabase
            .from("orders")
            .select("*")
            .eq("user_id", userId)
            .order("order_date", { ascending: false }),

          supabase
            .from("customers")
            .select("id, name, email")
            .eq("user_id", userId),

          supabase
            .from("order_items")
            .select("*")
            .eq("user_id", userId),

          supabase
            .from("products")
            .select("id, name")
            .eq("user_id", userId),
        ]);

        const queryError =
          ordersResult.error ||
          customersResult.error ||
          itemsResult.error ||
          productsResult.error;

        if (queryError) {
          throw queryError;
        }

        if (!isMounted) return;

        setOrders((ordersResult.data || []) as Order[]);
        setCustomers((customersResult.data || []) as Customer[]);
        setItems((itemsResult.data || []) as OrderItem[]);
        setProducts((productsResult.data || []) as Product[]);
      } catch (err) {
        if (isMounted) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load business reports."
          );
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    }

    loadReports();

    return () => {
      isMounted = false;
    };
  }, [supabase]);

  // Orders inside the selected reporting period.
  const filteredOrders = useMemo(() => {
    if (range === "all") return orders;

    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - Number(range));
    cutoff.setHours(0, 0, 0, 0);

    return orders.filter((order) => {
      const timestamp = getOrderTimestamp(order);
      return timestamp !== null && timestamp >= cutoff.getTime();
    });
  }, [orders, range]);

  // Cancelled orders are excluded from performance calculations.
  const activeOrders = useMemo(
    () => filteredOrders.filter((order) => !isCancelled(order)),
    [filteredOrders]
  );

  const allActiveOrders = useMemo(
    () => orders.filter((order) => !isCancelled(order)),
    [orders]
  );

  const revenue = useMemo(
    () =>
      activeOrders.reduce(
        (sum, order) => sum + Number(order.total_amount || 0),
        0
      ),
    [activeOrders]
  );

  const averageOrderValue =
    activeOrders.length > 0 ? revenue / activeOrders.length : 0;

  const uniquePeriodCustomers = useMemo(
    () =>
      new Set(
        activeOrders
          .map((order) => order.customer_id)
          .filter((id): id is string => Boolean(id))
      ).size,
    [activeOrders]
  );

  // Customer retention metrics.
  const retentionMetrics = useMemo(() => {
    const cutoff = new Date();

    if (range !== "all") {
      cutoff.setDate(cutoff.getDate() - Number(range));
      cutoff.setHours(0, 0, 0, 0);
    }

    const periodCustomerIds = new Set(
      activeOrders
        .map((order) => order.customer_id)
        .filter((id): id is string => Boolean(id))
    );

    const purchaseCounts = new Map<string, number>();
    const firstPurchaseDates = new Map<string, number>();

    allActiveOrders.forEach((order) => {
      if (!order.customer_id) return;

      const timestamp = getOrderTimestamp(order);
      if (timestamp === null) return;

      purchaseCounts.set(
        order.customer_id,
        (purchaseCounts.get(order.customer_id) || 0) + 1
      );

      const previous = firstPurchaseDates.get(order.customer_id);

      if (previous === undefined || timestamp < previous) {
        firstPurchaseDates.set(order.customer_id, timestamp);
      }
    });

    let repeat = 0;
    let oneTime = 0;
    let newCustomers = 0;
    let returning = 0;

    periodCustomerIds.forEach((customerId) => {
      const count = purchaseCounts.get(customerId) || 0;
      const firstPurchase = firstPurchaseDates.get(customerId);

      if (count >= 2) {
        repeat++;
      } else {
        oneTime++;
      }

      if (
        firstPurchase !== undefined &&
        (range === "all" || firstPurchase >= cutoff.getTime())
      ) {
        newCustomers++;
      } else {
        returning++;
      }
    });

    const total = periodCustomerIds.size;

    return {
      total,
      repeat,
      oneTime,
      newCustomers,
      returning,
      repeatRate: total ? (repeat / total) * 100 : 0,
      oneTimeRate: total ? (oneTime / total) * 100 : 0,
    };
  }, [allActiveOrders, activeOrders, range]);

  const customerMap = useMemo(
    () => new Map(customers.map((customer) => [customer.id, customer])),
    [customers]
  );

  const productMap = useMemo(
    () => new Map(products.map((product) => [product.id, product])),
    [products]
  );

  // Revenue and order trend.
  const salesTrend = useMemo<SalesPoint[]>(() => {
    if (range === "all") {
      const grouped = new Map<
        string,
        { revenue: number; orders: number }
      >();

      activeOrders.forEach((order) => {
        const timestamp = getOrderTimestamp(order);
        if (timestamp === null) return;

        const key = getMonthKey(new Date(timestamp));

        const current = grouped.get(key) || {
          revenue: 0,
          orders: 0,
        };

        current.revenue += Number(order.total_amount || 0);
        current.orders += 1;
        grouped.set(key, current);
      });

      return Array.from(grouped.entries())
        .sort(([a], [b]) => a.localeCompare(b))
        .slice(-12)
        .map(([date, value]) => ({
          date,
          label: formatMonthLabel(date),
          ...value,
        }));
    }

    const days = Number(range);
    const result: SalesPoint[] = [];
    const today = new Date();

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(today.getDate() - i);

      const key = getDateKey(date);

      result.push({
        date: key,
        label:
          range === "7"
            ? date.toLocaleDateString("en-IN", { weekday: "short" })
            : date.toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              }),
        revenue: 0,
        orders: 0,
      });
    }

    const lookup = new Map(result.map((entry) => [entry.date, entry]));

    activeOrders.forEach((order) => {
      const timestamp = getOrderTimestamp(order);
      if (timestamp === null) return;

      const key = getDateKey(new Date(timestamp));
      const entry = lookup.get(key);

      if (entry) {
        entry.revenue += Number(order.total_amount || 0);
        entry.orders += 1;
      }
    });

    return result;
  }, [activeOrders, range]);

  // Monthly breakdown of first-time and returning customers.
  const retentionTrend = useMemo(() => {
    const cutoff = new Date();

    if (range !== "all") {
      cutoff.setDate(cutoff.getDate() - Number(range));
      cutoff.setHours(0, 0, 0, 0);
    }

    const firstPurchaseDates = new Map<string, number>();

    const sortedOrders = [...allActiveOrders].sort(
      (a, b) =>
        (getOrderTimestamp(a) ?? Infinity) -
        (getOrderTimestamp(b) ?? Infinity)
    );

    sortedOrders.forEach((order) => {
      if (!order.customer_id) return;

      const timestamp = getOrderTimestamp(order);
      if (timestamp === null) return;

      if (!firstPurchaseDates.has(order.customer_id)) {
        firstPurchaseDates.set(order.customer_id, timestamp);
      }
    });

    const grouped = new Map<
      string,
      { newCustomers: Set<string>; returningCustomers: Set<string> }
    >();

    sortedOrders.forEach((order) => {
      if (!order.customer_id) return;

      const timestamp = getOrderTimestamp(order);
      if (timestamp === null) return;

      const date = new Date(timestamp);

      if (range !== "all" && timestamp < cutoff.getTime()) return;

      const key = getMonthKey(date);

      if (!grouped.has(key)) {
        grouped.set(key, {
          newCustomers: new Set<string>(),
          returningCustomers: new Set<string>(),
        });
      }

      const bucket = grouped.get(key)!;
      const firstPurchase = firstPurchaseDates.get(order.customer_id);

      if (
        firstPurchase !== undefined &&
        getMonthKey(new Date(firstPurchase)) === key
      ) {
        bucket.newCustomers.add(order.customer_id);
      } else {
        bucket.returningCustomers.add(order.customer_id);
      }
    });

    return Array.from(grouped.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-12)
      .map(([date, data]) => ({
        date,
        label: formatMonthLabel(date),
        newCustomers: data.newCustomers.size,
        returningCustomers: data.returningCustomers.size,
      }));
  }, [allActiveOrders, range]);

  // Best-performing products.
  const topProducts = useMemo(() => {
    const orderIds = new Set(activeOrders.map((order) => order.id));

    const totals = new Map<
      string,
      { name: string; quantity: number; revenue: number }
    >();

    items.forEach((item) => {
      if (!orderIds.has(item.order_id)) return;

      const name =
        item.product_name ||
        productMap.get(item.product_id || "")?.name ||
        "Unknown product";

      const existing = totals.get(name) || {
        name,
        quantity: 0,
        revenue: 0,
      };

      existing.quantity += Number(item.quantity || 0);
      existing.revenue +=
        Number(item.quantity || 0) * Number(item.unit_price || 0);

      totals.set(name, existing);
    });

    return Array.from(totals.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [items, activeOrders, productMap]);

  // Best-performing customers.
  const topCustomers = useMemo(() => {
    const totals = new Map<
      string,
      { name: string; orders: number; revenue: number }
    >();

    activeOrders.forEach((order) => {
      const customerId = order.customer_id || "unknown";
      const customer = customerMap.get(customerId);

      const existing = totals.get(customerId) || {
        name: customer?.name || "Unknown customer",
        orders: 0,
        revenue: 0,
      };

      existing.orders += 1;
      existing.revenue += Number(order.total_amount || 0);

      totals.set(customerId, existing);
    });

    return Array.from(totals.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [activeOrders, customerMap]);

  // CSV export with spreadsheet formula-injection protection.
  function downloadCSV(
    filename: string,
    headers: string[],
    rows: (string | number)[][]
  ) {
    const escapeCSV = (value: string | number) => {
      let text = String(value ?? "");

      if (/^[\s]*[=+\-@]/.test(text)) {
        text = `'${text}`;
      }

      return `"${text.replace(/"/g, '""')}"`;
    };

    const content = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\r\n");

    const blob = new Blob(["\uFEFF" + content], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();

    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function exportOrders() {
    downloadCSV(
      "flow-orders.csv",
      ["Order Number", "Date", "Customer", "Status", "Total"],
      filteredOrders.map((order) => {
        const timestamp = getOrderTimestamp(order);

        return [
          order.order_number,
          timestamp
            ? new Date(timestamp).toLocaleDateString("en-IN")
            : "",
          customerMap.get(order.customer_id || "")?.name || "Unknown",
          order.status,
          order.total_amount,
        ];
      })
    );
  }

  function exportProducts() {
    downloadCSV(
      "flow-product-performance.csv",
      ["Product", "Units Sold", "Revenue"],
      topProducts.map((product) => [
        product.name,
        product.quantity,
        product.revenue,
      ])
    );
  }

  function exportCustomers() {
    downloadCSV(
      "flow-customer-performance.csv",
      ["Customer", "Orders", "Revenue"],
      topCustomers.map((customer) => [
        customer.name,
        customer.orders,
        customer.revenue,
      ])
    );
  }

  const maxProductRevenue = Math.max(
    ...topProducts.map((product) => product.revenue),
    1
  );

  const maxDailyRevenue = Math.max(
    ...salesTrend.map((day) => day.revenue),
    1
  );

  if (loading) {
    return (
      <div className="flex min-h-screen w-full min-w-0 items-center justify-center overflow-x-hidden bg-[#0B1220] p-5 text-sm text-[#94A3B8]">
        <div className="flex items-center gap-3">
          <span className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-blue-500/30 border-t-blue-400" />
          Loading business reports...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6 sm:space-y-7">
        {/* Header */}
        <header className="flex min-w-0 flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4AF37]" />
              Business intelligence
            </div>

            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Reports
            </h1>

            <p className={`mt-2 max-w-xl break-words text-sm leading-6 ${muted}`}>
              Monitor sales performance, understand customer behaviour and
              identify your best-performing products.
            </p>

            <a
              href="/sales-goals"
              className="mt-4 inline-flex max-w-full items-center justify-center gap-2 rounded-lg border border-[#D4AF37]/25 bg-[#D4AF37]/10 px-3.5 py-2 text-sm font-medium text-[#E6C45A] transition hover:border-[#D4AF37]/50 hover:bg-[#D4AF37]/15"
            >
              View Sales Goals
              <span>→</span>
            </a>
          </div>

          <div className="flex w-full min-w-0 flex-col gap-2 sm:flex-row sm:items-center lg:w-auto">
            <label
              htmlFor="report-range"
              className="text-xs font-medium text-[#94A3B8]"
            >
              Reporting period
            </label>
            <select
              id="report-range"
              value={range}
              onChange={(e) => setRange(e.target.value as Range)}
              className={`${inputStyle} sm:w-auto sm:min-w-[180px]`}
            >
              <option value="7">Last 7 days</option>
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
              <option value="all">All time</option>
            </select>
          </div>
        </header>

        {error && (
          <div
            role="alert"
            className="min-w-0 break-words rounded-xl border border-red-500/25 bg-red-500/10 p-4 text-sm text-red-300"
          >
            {error}
          </div>
        )}

        {/* Sales overview */}
        <section className="min-w-0">
          <div className="mb-4 flex min-w-0 flex-wrap items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-base font-semibold">Sales overview</h2>
              <p className={`mt-1 text-xs ${muted}`}>
                Performance for the selected period
              </p>
            </div>
            <span className="shrink-0 rounded-full border border-[#26364D] bg-[#111C2E] px-3 py-1.5 text-xs text-[#94A3B8]">
              {range === "all" ? "All time" : `Last ${range} days`}
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4 sm:gap-4">
            <MetricCard
              label="Total Revenue"
              value={formatCurrency(revenue)}
              detail="Excluding cancelled orders"
              accent="blue"
            />
            <MetricCard
              label="Total Orders"
              value={activeOrders.length.toString()}
              detail="Non-cancelled orders"
              accent="purple"
            />
            <MetricCard
              label="Average Order Value"
              value={formatCurrency(averageOrderValue)}
              detail="Revenue per order"
              accent="green"
            />
            <MetricCard
              label="Customers"
              value={uniquePeriodCustomers.toString()}
              detail="Customers with orders"
              accent="amber"
            />
          </div>
        </section>

        {/* Customer retention */}
        <section className="min-w-0 space-y-4 sm:space-y-5">
          <div className="min-w-0">
            <div className="text-xs font-semibold uppercase tracking-[0.14em] text-purple-400">
              Customer analytics
            </div>
            <h2 className="mt-2 text-xl font-semibold">
              Customer Retention
            </h2>
            <p className={`mt-1 break-words text-sm leading-6 ${muted}`}>
              Understand customer loyalty and repeat purchasing behaviour.
            </p>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4 sm:gap-4">
            <MetricCard
              label="Repeat Purchase Rate"
              value={`${retentionMetrics.repeatRate.toFixed(1)}%`}
              detail={`${retentionMetrics.repeat} repeat customers`}
              accent="purple"
            />
            <MetricCard
              label="One-Time Customer Rate"
              value={`${retentionMetrics.oneTimeRate.toFixed(1)}%`}
              detail={`${retentionMetrics.oneTime} customers with one order`}
              accent="amber"
            />
            <MetricCard
              label={range === "all" ? "Customers in History" : "New Customers"}
              value={retentionMetrics.newCustomers.toString()}
              detail={
                range === "all"
                  ? "Customers with available purchase history"
                  : "First purchase in selected period"
              }
              accent="green"
            />
            <MetricCard
              label={range === "all" ? "Repeat Customers" : "Returning Customers"}
              value={(
                range === "all"
                  ? retentionMetrics.repeat
                  : retentionMetrics.returning
              ).toString()}
              detail={
                range === "all"
                  ? "At least two purchases in history"
                  : "Purchased before this period"
              }
              accent="blue"
            />
          </div>

          <div className={`${panel} min-w-0 p-4 sm:p-6`}>
            <SectionHeading
              title="New vs Returning Customers"
              description="Monthly customer purchase breakdown"
            />

            {retentionTrend.length === 0 ? (
              <p className="py-12 text-center text-sm text-[#718198]">
                No customer retention data available.
              </p>
            ) : (
              <>
                <div className="mb-5 flex flex-wrap gap-x-5 gap-y-3 text-xs text-[#94A3B8]">
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-blue-500" />
                    New customers
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-purple-400" />
                    Returning customers
                  </div>
                </div>

                <div className="space-y-6">
                  {retentionTrend.map((month) => {
                    const total =
                      month.newCustomers + month.returningCustomers;

                    const newWidth = total
                      ? (month.newCustomers / total) * 100
                      : 0;

                    const returningWidth = total
                      ? (month.returningCustomers / total) * 100
                      : 0;

                    return (
                      <div key={month.date} className="min-w-0">
                        <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                          <span className="font-medium text-[#CBD5E1]">
                            {month.label}
                          </span>
                          <span className="text-xs text-[#718198]">
                            {total} customers
                          </span>
                        </div>

                        <div
                          className="flex h-3 w-full overflow-hidden rounded-full bg-[#1B2A40]"
                          aria-label={`${month.label}: ${month.newCustomers} new and ${month.returningCustomers} returning customers`}
                        >
                          <div
                            className="bg-blue-500 transition-all duration-500"
                            style={{ width: `${newWidth}%` }}
                          />
                          <div
                            className="bg-purple-400 transition-all duration-500"
                            style={{ width: `${returningWidth}%` }}
                          />
                        </div>

                        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#718198]">
                          <span>{month.newCustomers} new</span>
                          <span>{month.returningCustomers} returning</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          <p className="break-words text-xs leading-5 text-[#718198]">
            Retention metrics use non-cancelled orders. Repeat customers have
            at least two purchases in their available order history.
          </p>
        </section>

        {/* Sales performance */}
        <section className={`${panel} min-w-0 p-4 sm:p-6`}>
          <SectionHeading
            title="Sales Performance"
            description="Revenue generated over time"
            action={
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-[#94A3B8]">
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-blue-500" />
                  Revenue
                </span>
                <span className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full bg-purple-400" />
                  Orders
                </span>
              </div>
            }
          />

          {salesTrend.length === 0 ? (
            <p className="py-12 text-center text-sm text-[#718198]">
              No sales data available.
            </p>
          ) : (
            <>
              <div className="relative min-w-0 overflow-x-auto overscroll-x-contain pb-9">
                <div
                  className="flex h-56 min-w-0 items-end gap-1 border-b border-[#26364D] pb-2 sm:h-64 sm:gap-2"
                  style={{
                    minWidth:
                      range === "90"
                        ? "900px"
                        : range === "7"
                          ? "0"
                          : "600px",
                  }}
                >
                  {salesTrend.map((day) => (
                    <div
                      key={day.date}
                      className="group relative flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                      title={`${day.label}: ${formatCurrency(day.revenue)} · ${day.orders} orders`}
                    >
                      <div className="pointer-events-none absolute bottom-full z-20 mb-2 hidden min-w-[130px] rounded-lg border border-[#33445E] bg-[#17243A] px-3 py-2 text-xs shadow-xl group-hover:block">
                        <p className="font-medium text-[#E8EEF7]">
                          {day.label}
                        </p>
                        <p className="mt-1 text-blue-300">
                          {formatCurrency(day.revenue)}
                        </p>
                        <p className="mt-1 text-[#94A3B8]">
                          {day.orders} orders
                        </p>
                      </div>

                      <div className="flex h-full w-full max-w-8 items-end justify-center overflow-hidden rounded-t-md bg-blue-500/[0.07]">
                        <div
                          className="w-full rounded-t-md bg-gradient-to-t from-blue-700 to-blue-400 transition-all duration-300 group-hover:from-blue-500 group-hover:to-sky-300"
                          style={{
                            height: `${
                              day.revenue > 0
                                ? Math.max(
                                    (day.revenue / maxDailyRevenue) * 100,
                                    3
                                  )
                                : 0
                            }%`,
                          }}
                        />
                      </div>

                      <div className="absolute -bottom-7 flex w-full justify-center">
                        <span className="whitespace-nowrap text-[9px] text-[#718198] sm:text-[10px]">
                          {day.label}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-4 border-t border-[#26364D] pt-5 min-[390px]:grid-cols-2 sm:grid-cols-3">
                <div className="min-w-0">
                  <p className="text-xs text-[#718198]">Period revenue</p>
                  <p className="mt-1 break-words text-lg font-semibold text-blue-300">
                    {formatCurrency(
                      salesTrend.reduce((sum, day) => sum + day.revenue, 0)
                    )}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="text-xs text-[#718198]">Orders in period</p>
                  <p className="mt-1 text-lg font-semibold">
                    {salesTrend.reduce((sum, day) => sum + day.orders, 0)}
                  </p>
                </div>

                <div className="min-w-0">
                  <p className="text-xs text-[#718198]">Best sales day</p>
                  <p className="mt-1 break-words text-lg font-semibold">
                    {salesTrend.length > 0
                      ? salesTrend.reduce((best, day) =>
                          day.revenue > best.revenue ? day : best
                        ).label
                      : "—"}
                  </p>
                </div>
              </div>
            </>
          )}
        </section>

        {/* Product and customer rankings */}
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 lg:grid-cols-2">
          <section className={`${panel} min-w-0 p-4 sm:p-6`}>
            <SectionHeading
              title="Top Products"
              description="Ranked by revenue"
              action={
                <button
                  type="button"
                  onClick={exportProducts}
                  disabled={topProducts.length === 0}
                  className={`${buttonStyle} w-full sm:w-auto`}
                >
                  Export CSV ↓
                </button>
              }
            />

            {topProducts.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#718198]">
                No product sales in this period.
              </p>
            ) : (
              <div className="space-y-5">
                {topProducts.map((product, index) => (
                  <div key={product.name} className="min-w-0">
                    <div className="mb-2 flex min-w-0 items-center justify-between gap-2 text-sm">
                      <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-xs font-semibold text-blue-300">
                          {index + 1}
                        </span>
                        <span className="min-w-0 break-words text-[#CBD5E1]">
                          {product.name}
                        </span>
                      </div>
                      <span className="shrink-0 text-right text-xs font-medium text-[#E8EEF7] sm:text-sm">
                        {formatCurrency(product.revenue)}
                      </span>
                    </div>

                    <div className="ml-9 h-2 overflow-hidden rounded-full bg-[#1B2A40] sm:ml-10">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-700 to-blue-400"
                        style={{
                          width: `${
                            (product.revenue / maxProductRevenue) * 100
                          }%`,
                        }}
                      />
                    </div>

                    <p className="ml-9 mt-1.5 text-xs text-[#718198] sm:ml-10">
                      {product.quantity} units sold
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className={`${panel} min-w-0 p-4 sm:p-6`}>
            <SectionHeading
              title="Top Customers"
              description="Ranked by total spending"
              action={
                <button
                  type="button"
                  onClick={exportCustomers}
                  disabled={topCustomers.length === 0}
                  className={`${buttonStyle} w-full sm:w-auto`}
                >
                  Export CSV ↓
                </button>
              }
            />

            {topCustomers.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#718198]">
                No customer orders in this period.
              </p>
            ) : (
              <div className="space-y-1">
                {topCustomers.map((customer, index) => (
                  <div
                    key={`${customer.name}-${index}`}
                    className="flex min-w-0 items-center justify-between gap-2 border-b border-[#26364D]/70 py-4 last:border-0 sm:gap-3"
                  >
                    <div className="flex min-w-0 items-center gap-2 sm:gap-3">
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1B2A40] text-xs font-semibold text-[#A8B8CC]">
                        {index + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="break-words text-sm font-medium text-[#E8EEF7]">
                          {customer.name}
                        </p>
                        <p className="mt-1 text-xs text-[#718198]">
                          {customer.orders} orders
                        </p>
                      </div>
                    </div>

                    <p className="shrink-0 text-right text-xs font-semibold text-[#CBD5E1] sm:text-sm">
                      {formatCurrency(customer.revenue)}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>

        {/* Exports */}
        <section className={`${panel} min-w-0 p-4 sm:p-6`}>
          <SectionHeading
            title="Export Business Data"
            description="Download reports as spreadsheet-compatible CSV files."
            action={
              <button
                type="button"
                onClick={exportOrders}
                disabled={filteredOrders.length === 0}
                className="w-full rounded-xl bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#111827] transition hover:bg-[#E6C45A] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
              >
                Download Orders CSV ↓
              </button>
            }
          />

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:grid-cols-3">
            <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0D1829] p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-sm text-blue-400">
                  ↗
                </span>
                <p className="text-sm font-medium">Orders</p>
              </div>
              <p className="mt-3 break-words text-xs leading-5 text-[#718198]">
                Order numbers, dates, customers, statuses and totals.
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0D1829] p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-sm text-purple-400">
                  ▦
                </span>
                <p className="text-sm font-medium">Products</p>
              </div>
              <p className="mt-3 break-words text-xs leading-5 text-[#718198]">
                Units sold and product revenue.
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#0D1829] p-4">
              <div className="flex items-center gap-2">
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-sm text-emerald-400">
                  ◉
                </span>
                <p className="text-sm font-medium">Customers</p>
              </div>
              <p className="mt-3 break-words text-xs leading-5 text-[#718198]">
                Customer order counts and spending.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
