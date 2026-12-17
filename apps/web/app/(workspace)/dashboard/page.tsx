
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { createClient } from "../../../lib/supabase";

type DateRange =
  | "7days"
  | "30days"
  | "90days"
  | "thisYear"
  | "lastYear"
  | "allTime";

interface Customer {
  id: string;
  name: string;
  email: string;
  country: string;
  created_at: string;
}

interface RawOrder {
  id: string;
  user_id: string;
  customer_id: string;
  order_number: number | string;
  order_date: string;
  status: string;
  currency_code: string;
  notes: string | null;
}

interface RawOrderItem {
  id: string;
  order_id: string;
  product_id: string | null;
  product_name: string;
  product_category: string;
  quantity: number;
  unit_price: number;
  line_total?: number | null;
}

interface DashboardOrder extends RawOrder {
  customer_name: string;
  customer_email: string;
  total: number;
}

interface ChartPoint {
  label: string;
  value: number;
}

interface RecentActivity {
  id: string;
  entity_type: string;
  entity_label: string | null;
  action: string;
  description: string | null;
  created_at: string;
}

const supabase = createClient();

const RANGE_OPTIONS: { label: string; value: DateRange }[] = [
  { label: "Last 7 days", value: "7days" },
  { label: "Last 30 days", value: "30days" },
  { label: "Last 90 days", value: "90days" },
  { label: "This year", value: "thisYear" },
  { label: "Last year", value: "lastYear" },
  { label: "All time", value: "allTime" },
];

const money = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(Number.isFinite(amount) ? amount : 0);

const shortDate = (date: string) =>
  new Date(date).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });

function formatActivityTime(date: string) {
  return new Date(date).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

function getLocalDateKey(date: Date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function getDateRange(range: DateRange) {
  const now = new Date();

  const start = new Date(now);
  const end = new Date(now);

  // End is exclusive: include the entire current day.
  end.setDate(end.getDate() + 1);
  end.setHours(0, 0, 0, 0);

  switch (range) {
    case "7days":
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      break;

    case "30days":
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      break;

    case "90days":
      start.setDate(start.getDate() - 89);
      start.setHours(0, 0, 0, 0);
      break;

    case "thisYear":
      start.setFullYear(now.getFullYear(), 0, 1);
      start.setHours(0, 0, 0, 0);
      break;

    case "lastYear":
      start.setFullYear(now.getFullYear() - 1, 0, 1);
      start.setHours(0, 0, 0, 0);

      end.setFullYear(now.getFullYear(), 0, 1);
      break;

    case "allTime":
      return null;
  }

  return {
    start: start.toISOString(),
    end: end.toISOString(),
  };
}

function getItemTotal(item: RawOrderItem) {
  return item.line_total != null
    ? Number(item.line_total)
    : Number(item.quantity) * Number(item.unit_price);
}

function getChartPoints(
  orders: DashboardOrder[],
  range: DateRange
): ChartPoint[] {
  const validOrders = orders.filter(
    (order) => order.status !== "Cancelled"
  );

  if (range === "allTime") {
    if (validOrders.length === 0) return [];

    const dates = validOrders
      .map((order) => new Date(order.order_date).getTime())
      .filter(Number.isFinite);

    if (dates.length === 0) return [];

    const earliest = new Date(Math.min(...dates));
    const current = new Date();

    const months: string[] = [];

    const cursor = new Date(
      earliest.getFullYear(),
      earliest.getMonth(),
      1
    );

    // Keep the most recent 60 months if the business has a
    // longer history.
    const earliestAllowed = new Date(current);
    earliestAllowed.setMonth(earliestAllowed.getMonth() - 59);
    earliestAllowed.setDate(1);
    earliestAllowed.setHours(0, 0, 0, 0);

    if (cursor < earliestAllowed) {
      cursor.setTime(earliestAllowed.getTime());
    }

    while (cursor <= current && months.length < 60) {
      months.push(
        `${cursor.getFullYear()}-${String(
          cursor.getMonth() + 1
        ).padStart(2, "0")}`
      );

      cursor.setMonth(cursor.getMonth() + 1);
    }

    return months.map((month) => {
      const total = validOrders
        .filter(
          (order) =>
            order.order_date.slice(0, 7) === month
        )
        .reduce((sum, order) => sum + order.total, 0);

      const [year, monthNumber] = month.split("-");

      return {
        label: new Date(
          Number(year),
          Number(monthNumber) - 1,
          1
        ).toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        value: total,
      };
    });
  }

  const days =
    range === "7days"
      ? 7
      : range === "30days"
        ? 30
        : range === "90days"
          ? 90
          : 0;

  if (days > 0) {
    const result: ChartPoint[] = [];

    for (let i = days - 1; i >= 0; i--) {
      const date = new Date();
      date.setDate(date.getDate() - i);

      const key = getLocalDateKey(date);

      const total = validOrders
        .filter(
          (order) =>
            getLocalDateKey(new Date(order.order_date)) === key
        )
        .reduce((sum, order) => sum + order.total, 0);

      result.push({
        label:
          days === 7
            ? date.toLocaleDateString("en-IN", {
                weekday: "short",
              })
            : date.toLocaleDateString("en-IN", {
                day: "numeric",
                month: "short",
              }),
        value: total,
      });
    }

    return result;
  }

  const year = new Date().getFullYear();
  const targetYear = range === "lastYear" ? year - 1 : year;

  return Array.from({ length: 12 }, (_, index) => {
    const total = validOrders
      .filter((order) => {
        const date = new Date(order.order_date);

        return (
          date.getFullYear() === targetYear &&
          date.getMonth() === index
        );
      })
      .reduce((sum, order) => sum + order.total, 0);

    return {
      label: new Date(
        targetYear,
        index,
        1
      ).toLocaleDateString("en-IN", {
        month: "short",
      }),
      value: total,
    };
  });
}

function getStatusStyle(status: string) {
  switch (status) {
    case "Order delivered":
      return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";

    case "Cancelled":
      return "border-red-500/20 bg-red-500/10 text-red-400";

    case "Order placed":
      return "border-amber-500/20 bg-amber-500/10 text-amber-400";

    case "Payment confirmed":
      return "border-blue-500/20 bg-blue-500/10 text-blue-400";

    default:
      return "border-[#26364B] bg-[#172337] text-[#91A0B5]";
  }
}

function SectionCard({
  title,
  subtitle,
  action,
  children,
  className = "",
}: {
  title: string;
  subtitle?: string;
  action?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={`min-w-0 rounded-xl border border-[#202D40] bg-[#101B2B] p-4 shadow-sm shadow-black/5 sm:p-6 ${className}`}
    >
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[15px] font-semibold tracking-tight text-[#E8EDF5]">
            {title}
          </h2>

          {subtitle && (
            <p className="mt-1 text-xs leading-relaxed text-[#91A0B5]">
              {subtitle}
            </p>
          )}
        </div>

        {action && (
          <div className="shrink-0">
            {action}
          </div>
        )}
      </div>

      {children}
    </section>
  );
}

function MetricCard({
  label,
  value,
  description,
  icon,
  color,
}: {
  label: string;
  value: string;
  description: string;
  icon: string;
  color: "blue" | "purple" | "green" | "amber";
}) {
  const styles = {
    blue: {
      icon: "border-blue-500/20 bg-blue-500/10 text-blue-400",
      value: "text-blue-400",
      accent: "bg-blue-500",
    },
    purple: {
      icon: "border-purple-500/20 bg-purple-500/10 text-purple-400",
      value: "text-purple-400",
      accent: "bg-purple-500",
    },
    green: {
      icon: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
      value: "text-emerald-400",
      accent: "bg-emerald-500",
    },
    amber: {
      icon: "border-amber-500/20 bg-amber-500/10 text-amber-400",
      value: "text-amber-400",
      accent: "bg-amber-500",
    },
  }[color];

  return (
    <div className="group relative min-w-0 overflow-hidden rounded-xl border border-[#202D40] bg-[#101B2B] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#34445B] sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-medium text-[#A8B4C7]">
          {label}
        </p>

        <span
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-lg ${styles.icon}`}
        >
          {icon}
        </span>
      </div>

      <p
        className={`mt-5 break-words text-[25px] font-bold tracking-tight sm:mt-6 sm:text-[29px] ${styles.value}`}
      >
        {value}
      </p>

      <p className="mt-2 text-xs leading-relaxed text-[#8190A5]">
        {description}
      </p>

      <div
        className={`absolute bottom-0 left-0 h-[2px] w-0 ${styles.accent} transition-all duration-300 group-hover:w-full`}
      />
    </div>
  );
}

function LoadingLine({ width = "w-full" }: { width?: string }) {
  return (
    <div
      className={`h-3 animate-pulse rounded-md bg-[#26364B] ${width}`}
    />
  );
}

export default function DashboardPage() {
  const [range, setRange] = useState<DateRange>("30days");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [orders, setOrders] = useState<DashboardOrder[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [orderItems, setOrderItems] = useState<RawOrderItem[]>([]);
  const [recentActivity, setRecentActivity] = useState<RecentActivity[]>([]);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error("Please sign in to view your dashboard.");
      }

      const dateRange = getDateRange(range);

      let orderQuery = supabase
        .from("orders")
        .select("*")
        .eq("user_id", user.id)
        .order("order_date", { ascending: false });

      let customerQuery = supabase
        .from("customers")
        .select("*")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (dateRange) {
        orderQuery = orderQuery
          .gte("order_date", dateRange.start)
          .lt("order_date", dateRange.end);

        customerQuery = customerQuery
          .gte("created_at", dateRange.start)
          .lt("created_at", dateRange.end);
      }

      const [
        { data: orderData, error: orderError },
        { data: customerData, error: customerError },
        { data: allCustomerData, error: allCustomerError },
        { data: activityData, error: activityError },
      ] = await Promise.all([
        orderQuery,
        customerQuery,
        supabase
          .from("customers")
          .select("*")
          .eq("user_id", user.id),
        supabase
          .from("audit_logs")
          .select(
            "id, entity_type, entity_label, action, description, created_at"
          )
          .eq("user_id", user.id)
          .order("created_at", { ascending: false })
          .limit(6),
      ]);

      if (orderError) throw orderError;
      if (customerError) throw customerError;
      if (allCustomerError) throw allCustomerError;

      if (activityError) {
        console.error(
          "Recent activity loading error:",
          activityError
        );
        setRecentActivity([]);
      } else {
        setRecentActivity(
          (activityData || []) as RecentActivity[]
        );
      }

      const rawOrders = (orderData || []) as RawOrder[];
      const customerList = (customerData || []) as Customer[];
      const everyCustomer = (allCustomerData || []) as Customer[];

      setCustomers(customerList);

      if (rawOrders.length === 0) {
        setOrders([]);
        setOrderItems([]);
        return;
      }

      const orderIds = rawOrders.map((order) => order.id);

      const { data: itemData, error: itemError } = await supabase
        .from("order_items")
        .select("*")
        .eq("user_id", user.id)
        .in("order_id", orderIds);

      if (itemError) throw itemError;

      const items = (itemData || []) as RawOrderItem[];

      setOrderItems(items);

      const customerMap = new Map(
        everyCustomer.map((customer) => [
          customer.id,
          customer,
        ])
      );

      const itemTotals = new Map<string, number>();

      items.forEach((item) => {
        const total = getItemTotal(item);

        itemTotals.set(
          item.order_id,
          (itemTotals.get(item.order_id) || 0) + total
        );
      });

      const combinedOrders: DashboardOrder[] = rawOrders.map(
        (order) => {
          const customer = customerMap.get(order.customer_id);

          return {
            ...order,
            customer_name: customer?.name || "Unknown customer",
            customer_email: customer?.email || "",
            total: itemTotals.get(order.id) ?? 0,
          };
        }
      );

      setOrders(combinedOrders);
    } catch (err) {
      console.error("Dashboard loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load dashboard data."
      );

      setOrders([]);
      setCustomers([]);
      setOrderItems([]);
      setRecentActivity([]);
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  const completedOrders = useMemo(
    () =>
      orders.filter(
        (order) => order.status === "Order delivered"
      ),
    [orders]
  );

  const validOrders = useMemo(
    () =>
      orders.filter(
        (order) => order.status !== "Cancelled"
      ),
    [orders]
  );

  const revenue = useMemo(
    () =>
      validOrders.reduce(
        (sum, order) => sum + order.total,
        0
      ),
    [validOrders]
  );

  const activeOrders = useMemo(
    () =>
      orders.filter(
        (order) =>
          order.status === "Order placed" ||
          order.status === "Payment confirmed"
      ),
    [orders]
  );

  const cancelledOrders = useMemo(
    () =>
      orders.filter(
        (order) => order.status === "Cancelled"
      ),
    [orders]
  );

  const averageOrderValue =
    validOrders.length > 0
      ? revenue / validOrders.length
      : 0;

  const cancellationRate =
    orders.length > 0
      ? (cancelledOrders.length / orders.length) * 100
      : 0;

  const chartPoints = useMemo(
    () => getChartPoints(orders, range),
    [orders, range]
  );

  const chartMax = Math.max(
    ...chartPoints.map((point) => point.value),
    1
  );

  const chartCoordinates = chartPoints.map((point, index) => {
    const x =
      chartPoints.length <= 1
        ? 50
        : (index / (chartPoints.length - 1)) * 100;

    const y = 100 - (point.value / chartMax) * 85;

    return { x, y };
  });

  const chartPath = chartCoordinates
    .map(
      (point, index) =>
        `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`
    )
    .join(" ");

  const chartAreaPath = chartPath
    ? `${chartPath} L 100 100 L 0 100 Z`
    : "";

  const categoryStats = useMemo(() => {
    const categories = new Map<string, number>();

    const orderStatusMap = new Map(
      orders.map((order) => [order.id, order.status])
    );

    orderItems.forEach((item) => {
      if (
        orderStatusMap.get(item.order_id) === "Cancelled"
      ) {
        return;
      }

      const category =
        item.product_category || "Uncategorized";

      const amount = getItemTotal(item);

      categories.set(
        category,
        (categories.get(category) || 0) + amount
      );
    });

    return Array.from(categories.entries())
      .map(([name, amount]) => ({ name, amount }))
      .sort((a, b) => b.amount - a.amount);
  }, [orderItems, orders]);

  const topCustomers = useMemo(() => {
    const customerTotals = new Map<
      string,
      {
        name: string;
        email: string;
        total: number;
        orders: number;
      }
    >();

    validOrders.forEach((order) => {
      const current = customerTotals.get(
        order.customer_id
      ) || {
        name: order.customer_name,
        email: order.customer_email,
        total: 0,
        orders: 0,
      };

      current.total += order.total;
      current.orders += 1;

      customerTotals.set(order.customer_id, current);
    });

    return Array.from(customerTotals.values())
      .sort((a, b) => b.total - a.total)
      .slice(0, 5);
  }, [validOrders]);

  const bestSellers = useMemo(() => {
    const productTotals = new Map<
      string,
      {
        name: string;
        quantity: number;
        revenue: number;
      }
    >();

    const orderStatusMap = new Map(
      orders.map((order) => [order.id, order.status])
    );

    orderItems.forEach((item) => {
      if (
        orderStatusMap.get(item.order_id) === "Cancelled"
      ) {
        return;
      }

      const key = item.product_id || item.product_name;

      const current = productTotals.get(key) || {
        name: item.product_name,
        quantity: 0,
        revenue: 0,
      };

      current.quantity += Number(item.quantity) || 0;
      current.revenue += getItemTotal(item);

      productTotals.set(key, current);
    });

    return Array.from(productTotals.values())
      .sort((a, b) => b.quantity - a.quantity)
      .slice(0, 5);
  }, [orderItems, orders]);

  const oldestOrders = useMemo(
    () =>
      [...orders]
        .sort(
          (a, b) =>
            new Date(a.order_date).getTime() -
            new Date(b.order_date).getTime()
        )
        .slice(0, 5),
    [orders]
  );

  const maxCategoryAmount = Math.max(
    ...categoryStats.map((category) => category.amount),
    1
  );

  const maxProductQuantity = Math.max(
    ...bestSellers.map((product) => product.quantity),
    1
  );

  const maxCustomerRevenue = Math.max(
    ...topCustomers.map((customer) => customer.total),
    1
  );

  const quickActions = [
    {
      title: "New customer",
      description: "Add a customer",
      icon: "＋",
      href: "/customers",
      color:
        "text-blue-400 bg-blue-500/10 border-blue-500/20",
    },
    {
      title: "New product",
      description: "Update your catalog",
      icon: "▦",
      href: "/products",
      color:
        "text-purple-400 bg-purple-500/10 border-purple-500/20",
    },
    {
      title: "Create order",
      description: "Record a new order",
      icon: "↗",
      href: "/orders",
      color:
        "text-emerald-400 bg-emerald-500/10 border-emerald-500/20",
    },
    {
      title: "Follow-ups",
      description: "Manage reminders",
      icon: "◷",
      href: "/follow-ups",
      color:
        "text-amber-400 bg-amber-500/10 border-amber-500/20",
    },
  ];

  const selectedRange =
    RANGE_OPTIONS.find(
      (item) => item.value === range
    )?.label || "Last 30 days";

  return (
    <div className="min-h-screen w-full min-w-0 bg-[#080D18] px-4 py-6 text-[#E8EDF5] sm:px-6 sm:py-7 lg:px-8 xl:px-10">
      <div className="mx-auto w-full max-w-[1600px] min-w-0 space-y-7 sm:space-y-8">

        {/* Header */}
        <header className="flex flex-col justify-between gap-5 xl:flex-row xl:items-center">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2 text-[10px] font-semibold uppercase tracking-[2px] text-[#5799F5]">
              <span className="h-1.5 w-1.5 rounded-full bg-[#2685F5]" />
              BUSINESS OVERVIEW
            </div>

            <h1 className="text-[28px] font-bold tracking-tight text-[#F1F5FA] sm:text-[36px]">
              Dashboard
            </h1>

            <p className="mt-2 text-sm leading-relaxed text-[#91A0B5]">
              Monitor your business performance and daily operations.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center sm:gap-3">
            <select
              value={range}
              onChange={(event) =>
                setRange(event.target.value as DateRange)
              }
              className="h-10 w-full rounded-lg border border-[#26364B] bg-[#101B2B] px-4 text-sm text-[#DCE5F2] outline-none transition focus:border-[#2879E5] focus:ring-2 focus:ring-blue-500/10 sm:w-auto"
            >
              {RANGE_OPTIONS.map((option) => (
                <option
                  key={option.value}
                  value={option.value}
                  className="bg-[#101B2B]"
                >
                  {option.label}
                </option>
              ))}
            </select>

            <button
              onClick={loadDashboard}
              disabled={loading}
              className="flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-[#26364B] bg-[#101B2B] px-4 text-sm font-medium text-[#DCE5F2] transition hover:border-[#2879E5]/50 hover:bg-[#172337] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
            >
              <span className={loading ? "animate-spin" : ""}>
                ↻
              </span>
              Refresh
            </button>
          </div>
        </header>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex items-start gap-3 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400"
          >
            <span className="font-bold">!</span>
            <p className="min-w-0 break-words">{error}</p>
          </div>
        )}

        {/* KPI cards */}
        <section>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#E8EDF5]">
                Performance snapshot
              </h2>

              <p className="mt-1 text-xs text-[#8190A5]">
                Your key business numbers
              </p>
            </div>

            <span className="rounded-md border border-[#26364B] bg-[#101B2B] px-3 py-1.5 text-[11px] text-[#A8B4C7]">
              {selectedRange}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
            <MetricCard
              label="Gross revenue"
              value={money(revenue)}
              description="From non-cancelled orders"
              icon="₹"
              color="blue"
            />

            <MetricCard
              label="Total orders"
              value={orders.length.toLocaleString("en-IN")}
              description="Orders in selected period"
              icon="▤"
              color="purple"
            />

            <MetricCard
              label="New customers"
              value={customers.length.toLocaleString("en-IN")}
              description="Customers added in this period"
              icon="♙"
              color="green"
            />

            <MetricCard
              label="Delivered orders"
              value={completedOrders.length.toLocaleString("en-IN")}
              description="Successfully completed orders"
              icon="✓"
              color="amber"
            />
          </div>
        </section>

        {/* Revenue and business insights */}
        <section className="grid min-w-0 gap-5 xl:grid-cols-[minmax(0,1.8fr)_minmax(280px,0.8fr)]">

          {/* Revenue chart */}
          <div className="min-w-0 rounded-xl border border-[#202D40] bg-[#101B2B] p-4 sm:p-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[1.7px] text-[#8190A5]">
                  REVENUE ANALYTICS
                </p>

                <h2 className="mt-2 text-lg font-semibold text-[#E8EDF5]">
                  Revenue overview
                </h2>

                <p className="mt-1 text-xs text-[#8190A5]">
                  Revenue trend across your selected period
                </p>
              </div>

              <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-[11px] font-medium text-blue-400">
                {selectedRange}
              </span>
            </div>

            <div className="mt-7 flex flex-wrap items-end justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs text-[#8190A5]">
                  Total revenue
                </p>

                <p className="mt-2 break-words text-[27px] font-bold tracking-tight text-[#E8EDF5] sm:text-[32px]">
                  {money(revenue)}
                </p>
              </div>

              <div className="flex items-center gap-2 text-xs text-[#A8B4C7]">
                <span className="h-2 w-2 rounded-full bg-[#2685F5]" />
                Revenue
              </div>
            </div>

            {loading ? (
              <div className="mt-5 space-y-4">
                <LoadingLine width="w-1/3" />
                <div className="h-[225px] animate-pulse rounded-lg bg-[#172337]" />
              </div>
            ) : chartPoints.length === 0 ? (
              <div className="flex h-[250px] flex-col items-center justify-center text-center">
                <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-blue-500/20 bg-blue-500/10 text-xl text-blue-400">
                  ↗
                </div>

                <p className="text-sm font-medium text-[#E8EDF5]">
                  No revenue data yet
                </p>

                <p className="mt-1 max-w-xs text-xs leading-relaxed text-[#8190A5]">
                  Revenue trends will appear here as you create orders.
                </p>
              </div>
            ) : (
              <>
                <div className="relative mt-5 h-[200px] w-full sm:h-[225px]">
                  <div className="absolute inset-0 flex flex-col justify-between">
                    {[0, 1, 2, 3, 4].map((line) => (
                      <div
                        key={line}
                        className="border-t border-dashed border-[#26364B]"
                      />
                    ))}
                  </div>

                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 h-full w-full overflow-visible"
                    role="img"
                    aria-label="Revenue trend chart"
                  >
                    <defs>
                      <linearGradient
                        id="revenueGradient"
                        x1="0"
                        y1="0"
                        x2="0"
                        y2="1"
                      >
                        <stop
                          offset="0%"
                          stopColor="#2685F5"
                          stopOpacity="0.28"
                        />

                        <stop
                          offset="100%"
                          stopColor="#2685F5"
                          stopOpacity="0"
                        />
                      </linearGradient>
                    </defs>

                    {chartAreaPath && (
                      <path
                        d={chartAreaPath}
                        fill="url(#revenueGradient)"
                      />
                    )}

                    {chartPath && (
                      <path
                        d={chartPath}
                        fill="none"
                        stroke="#2685F5"
                        strokeWidth="1.5"
                        vectorEffect="non-scaling-stroke"
                        strokeLinecap="round"
                        strokeLinejoin="round"
                      />
                    )}

                    {chartCoordinates.map((point, index) => (
                      <circle
                        key={index}
                        cx={point.x}
                        cy={point.y}
                        r="1.3"
                        fill="#65A5FF"
                        stroke="#101B2B"
                        strokeWidth="0.5"
                        vectorEffect="non-scaling-stroke"
                      />
                    ))}
                  </svg>
                </div>

                <div className="mt-3 flex justify-between gap-2 overflow-hidden">
                  {chartPoints
                    .filter((_, index) => {
                      const interval = Math.max(
                        1,
                        Math.ceil(chartPoints.length / 7)
                      );

                      return (
                        index % interval === 0 ||
                        index === chartPoints.length - 1
                      );
                    })
                    .map((point, index) => (
                      <span
                        key={`${point.label}-${index}`}
                        className="whitespace-nowrap text-[10px] text-[#8190A5]"
                      >
                        {point.label}
                      </span>
                    ))}
                </div>
              </>
            )}
          </div>

          {/* Quick insights */}
          <div className="flex min-w-0 flex-col gap-4">
            <div className="rounded-xl border border-[#26364B] bg-[#101B2B] p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#91A0B5]">
                  AVERAGE ORDER VALUE
                </p>

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-purple-500/20 bg-purple-500/10 text-lg text-purple-400">
                  ₹
                </span>
              </div>

              <p className="mt-5 break-words text-[27px] font-bold text-purple-400">
                {money(averageOrderValue)}
              </p>

              <p className="mt-2 text-xs text-[#8190A5]">
                Average revenue per valid order
              </p>
            </div>

            <div className="flex-1 rounded-xl border border-[#26364B] bg-[#101B2B] p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#91A0B5]">
                  AWAITING COMPLETION
                </p>

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-amber-500/20 bg-amber-500/10 text-lg text-amber-400">
                  ◷
                </span>
              </div>

              <p className="mt-5 text-[27px] font-bold text-[#E8EDF5]">
                {activeOrders.length.toLocaleString("en-IN")}
              </p>

              <p className="mt-2 text-xs text-[#8190A5]">
                Orders placed or payment confirmed
              </p>

              <Link
                href="/orders"
                className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-blue-400 transition hover:text-blue-300"
              >
                Review orders <span>→</span>
              </Link>
            </div>

            <div className="rounded-xl border border-[#26364B] bg-[#101B2B] p-5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[10px] font-semibold uppercase tracking-[1.5px] text-[#91A0B5]">
                  CANCELLATION RATE
                </p>

                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/20 bg-red-500/10 text-lg text-red-400">
                  %
                </span>
              </div>

              <p className="mt-4 text-[25px] font-bold text-[#E8EDF5]">
                {cancellationRate.toFixed(1)}%
              </p>

              <p className="mt-1 text-xs text-[#8190A5]">
                {cancelledOrders.length} cancelled orders
              </p>
            </div>
          </div>
        </section>

        {/* Quick actions */}
        <section>
          <div className="mb-4">
            <h2 className="text-sm font-semibold text-[#E8EDF5]">
              Quick actions
            </h2>

            <p className="mt-1 text-xs text-[#8190A5]">
              Get things done faster
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4">
            {quickActions.map((action) => (
              <Link
                key={action.title}
                href={action.href}
                className="group flex min-w-0 items-center gap-4 rounded-xl border border-[#202D40] bg-[#101B2B] p-4 transition duration-200 hover:-translate-y-0.5 hover:border-[#34445B] hover:bg-[#172337] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <div
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border text-xl ${action.color}`}
                >
                  {action.icon}
                </div>

                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-[#E8EDF5]">
                    {action.title}
                  </p>

                  <p className="mt-1 text-xs text-[#8190A5]">
                    {action.description}
                  </p>
                </div>

                <span className="shrink-0 text-[#8190A5] transition group-hover:translate-x-1 group-hover:text-blue-400">
                  →
                </span>
              </Link>
            ))}
          </div>
        </section>

        {/* Category sales and top customers */}
        <div className="grid min-w-0 gap-5 xl:grid-cols-2">
          <SectionCard
            title="Sales by category"
            subtitle="Revenue contribution by product category"
          >
            {loading ? (
              <div className="space-y-5 py-2">
                <LoadingLine width="w-1/2" />
                <LoadingLine />
                <LoadingLine width="w-3/4" />
                <LoadingLine />
              </div>
            ) : categoryStats.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#8190A5]">
                No category sales available yet.
              </p>
            ) : (
              <div className="space-y-5">
                {categoryStats.slice(0, 6).map((category, index) => {
                  const colors = [
                    "bg-[#2685F5]",
                    "bg-[#A855F7]",
                    "bg-[#19B77A]",
                    "bg-[#E5A52E]",
                    "bg-[#38A6C9]",
                    "bg-[#7890AA]",
                  ];

                  return (
                    <div key={category.name}>
                      <div className="mb-2 flex items-center justify-between gap-3">
                        <div className="flex min-w-0 items-center gap-2">
                          <span
                            className={`h-2 w-2 shrink-0 rounded-full ${colors[index % colors.length]}`}
                          />

                          <span className="truncate text-sm text-[#E8EDF5]">
                            {category.name}
                          </span>
                        </div>

                        <span className="shrink-0 text-sm font-semibold text-[#DCE5F2]">
                          {money(category.amount)}
                        </span>
                      </div>

                      <div className="h-2 overflow-hidden rounded-full bg-[#080D18]">
                        <div
                          className={`h-full rounded-full ${colors[index % colors.length]} transition-all duration-500`}
                          style={{
                            width: `${Math.max(0, (category.amount / maxCategoryAmount) * 100)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Top customers"
            subtitle="Customers ranked by total order value"
            action={
              <Link
                href="/customers"
                className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
              >
                View customers →
              </Link>
            }
          >
            {loading ? (
              <div className="space-y-5 py-2">
                <LoadingLine />
                <LoadingLine width="w-3/4" />
                <LoadingLine />
                <LoadingLine width="w-1/2" />
              </div>
            ) : topCustomers.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#8190A5]">
                No customer purchases available yet.
              </p>
            ) : (
              <div className="space-y-4">
                {topCustomers.map((customer, index) => (
                  <div
                    key={`${customer.name}-${index}`}
                    className="flex items-center gap-3"
                  >
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-blue-500/20 bg-blue-500/10 text-sm font-bold text-blue-400">
                      {customer.name.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-[#E8EDF5]">
                          {customer.name}
                        </p>

                        <p className="shrink-0 text-sm font-semibold text-[#DCE5F2]">
                          {money(customer.total)}
                        </p>
                      </div>

                      <div className="mt-1 flex items-center justify-between gap-2">
                        <p className="truncate text-xs text-[#8190A5]">
                          {customer.orders} orders
                        </p>

                        <div className="h-1.5 w-20 shrink-0 overflow-hidden rounded-full bg-[#080D18]">
                          <div
                            className="h-full rounded-full bg-[#2685F5]"
                            style={{
                              width: `${Math.max(0, (customer.total / maxCustomerRevenue) * 100)}%`,
                            }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Best sellers and oldest orders */}
        <div className="grid min-w-0 gap-5 xl:grid-cols-2">
          <SectionCard
            title="Best sellers"
            subtitle="Products ranked by units sold"
            action={
              <Link
                href="/products"
                className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
              >
                View products →
              </Link>
            }
          >
            {loading ? (
              <div className="space-y-5 py-2">
                <LoadingLine />
                <LoadingLine width="w-3/4" />
                <LoadingLine />
                <LoadingLine width="w-1/2" />
              </div>
            ) : bestSellers.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#8190A5]">
                No product sales available yet.
              </p>
            ) : (
              <div className="space-y-4">
                {bestSellers.map((product, index) => (
                  <div key={`${product.name}-${index}`}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <div className="flex min-w-0 items-center gap-3">
                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-[#26364B] bg-[#172337] text-xs font-semibold text-[#A8B4C7]">
                          {index + 1}
                        </span>

                        <span className="truncate text-sm font-medium text-[#E8EDF5]">
                          {product.name}
                        </span>
                      </div>

                      <div className="shrink-0 text-right">
                        <p className="text-sm font-semibold text-[#DCE5F2]">
                          {product.quantity} sold
                        </p>

                        <p className="text-[10px] text-[#8190A5]">
                          {money(product.revenue)}
                        </p>
                      </div>
                    </div>

                    <div className="h-1.5 overflow-hidden rounded-full bg-[#080D18]">
                      <div
                        className="h-full rounded-full bg-[#A855F7]"
                        style={{
                          width: `${Math.max(0, (product.quantity / maxProductQuantity) * 100)}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </SectionCard>

          <SectionCard
            title="Oldest orders"
            subtitle="Your five earliest orders in this period"
            action={
              <Link
                href="/orders"
                className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
              >
                View orders →
              </Link>
            }
          >
            {loading ? (
              <div className="space-y-4 py-2">
                <LoadingLine />
                <LoadingLine width="w-3/4" />
                <LoadingLine />
                <LoadingLine width="w-1/2" />
              </div>
            ) : oldestOrders.length === 0 ? (
              <p className="py-10 text-center text-sm text-[#8190A5]">
                No orders available yet.
              </p>
            ) : (
              <div className="space-y-2">
                {oldestOrders.map((order) => (
                  <Link
                    key={order.id}
                    href={`/orders/${order.id}`}
                    className="flex min-w-0 items-center justify-between gap-3 rounded-lg border border-transparent px-3 py-3 transition hover:border-[#26364B] hover:bg-[#172337] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-[#E8EDF5]">
                        {order.customer_name}
                      </p>

                      <p className="mt-1 text-xs text-[#8190A5]">
                        Order #{order.order_number} ·{" "}
                        {shortDate(order.order_date)}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <p className="text-sm font-semibold text-[#E8EDF5]">
                        {money(order.total)}
                      </p>

                      <span
                        className={`mt-1 inline-flex max-w-[130px] rounded-full border px-2 py-0.5 text-[10px] font-medium ${getStatusStyle(order.status)}`}
                      >
                        {order.status}
                      </span>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </SectionCard>
        </div>

        {/* Recent business activity */}
        <SectionCard
          title="Recent business activity"
          subtitle="Latest changes recorded across your business"
          action={
            <Link
              href="/audit-logs"
              className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
            >
              View audit trail →
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-4 py-2">
              <LoadingLine />
              <LoadingLine width="w-3/4" />
              <LoadingLine />
            </div>
          ) : recentActivity.length === 0 ? (
            <div className="py-8 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl border border-[#26364B] bg-[#172337] text-lg text-[#8190A5]">
                ◷
              </div>

              <p className="text-sm font-medium text-[#E8EDF5]">
                No recent business activity
              </p>

              <p className="mt-1 text-xs text-[#8190A5]">
                Changes recorded in your Audit Trail will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-1">
              {recentActivity.map((activity) => (
                <div
                  key={activity.id}
                  className="flex min-w-0 items-center gap-3 rounded-lg px-3 py-3 transition hover:bg-[#172337]"
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border text-sm ${
                      activity.action === "insert"
                        ? "border-emerald-500/20 bg-emerald-500/10 text-emerald-400"
                        : activity.action === "delete"
                          ? "border-red-500/20 bg-red-500/10 text-red-400"
                          : "border-blue-500/20 bg-blue-500/10 text-blue-400"
                    }`}
                  >
                    {activity.action === "insert"
                      ? "+"
                      : activity.action === "delete"
                        ? "−"
                        : "↻"}
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium text-[#E8EDF5]">
                      {activity.description ||
                        `${activity.entity_type} ${activity.action}`}
                    </p>

                    <p className="mt-1 truncate text-xs text-[#8190A5]">
                      {activity.entity_label || activity.entity_type}
                    </p>
                  </div>

                  <span className="shrink-0 text-right text-[10px] text-[#8190A5]">
                    {formatActivityTime(activity.created_at)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>

        {/* New customers */}
        <SectionCard
          title="New customers"
          subtitle="Recently added customers"
          action={
            <Link
              href="/customers"
              className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
            >
              View all customers →
            </Link>
          }
        >
          {loading ? (
            <div className="space-y-4 py-2">
              <LoadingLine />
              <LoadingLine width="w-3/4" />
              <LoadingLine />
            </div>
          ) : customers.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-[#E8EDF5]">
                No new customers in this period.
              </p>

              <Link
                href="/customers"
                className="mt-3 inline-block text-xs font-semibold text-blue-400 hover:text-blue-300"
              >
                Add your first customer →
              </Link>
            </div>
          ) : (
            <div className="-mx-1 overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[600px] text-left">
                <thead>
                  <tr className="border-b border-[#26364B] text-[10px] font-semibold uppercase tracking-[1.3px] text-[#8190A5]">
                    <th className="px-3 py-3">Customer</th>
                    <th className="px-3 py-3">Email</th>
                    <th className="px-3 py-3">Country</th>
                    <th className="px-3 py-3 text-right">Joined</th>
                  </tr>
                </thead>

                <tbody>
                  {customers.slice(0, 5).map((customer) => (
                    <tr
                      key={customer.id}
                      className="border-b border-[#202D40] transition hover:bg-[#172337]/60 last:border-0"
                    >
                      <td className="px-3 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-blue-500/20 bg-blue-500/10 text-xs font-bold text-blue-400">
                            {customer.name.charAt(0).toUpperCase()}
                          </div>

                          <span className="text-sm font-medium text-[#E8EDF5]">
                            {customer.name}
                          </span>
                        </div>
                      </td>

                      <td className="px-3 py-4 text-sm text-[#A8B4C7]">
                        {customer.email || "—"}
                      </td>

                      <td className="px-3 py-4 text-sm text-[#A8B4C7]">
                        {customer.country || "—"}
                      </td>

                      <td className="px-3 py-4 text-right text-sm text-[#A8B4C7]">
                        {shortDate(customer.created_at)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </SectionCard>

        {/* Footer */}
        <footer className="flex flex-col items-center justify-between gap-2 border-t border-[#202D40] pt-5 text-xs text-[#8190A5] sm:flex-row">
          <p>
            <span className="font-bold text-blue-400">Flow.</span>{" "}
            Business Management
          </p>

          <p>Your business, in one place.</p>
        </footer>
      </div>
    </div>
  );
}
