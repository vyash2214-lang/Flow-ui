
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

interface Order {
  id: string;
  order_date: string;
  currency_code: string | null;
  status: string;
}

interface OrderItem {
  order_id: string;
  quantity: number | string | null;
  unit_price: number | string | null;
}

interface MonthlyRevenue {
  key: string;
  label: string;
  revenue: number;
}

const supabase = createClient();

const toSafeNumber = (value: unknown): number => {
  const number = Number(value ?? 0);
  return Number.isFinite(number) ? number : 0;
};

const currency = (amount: number, code = "INR") => {
  const safeAmount = toSafeNumber(amount);

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(safeAmount);
  } catch {
    return `${code} ${Math.round(safeAmount).toLocaleString("en-IN")}`;
  }
};

function isCancelled(status: string | null | undefined) {
  const normalized = String(status || "").trim().toLowerCase();
  return normalized === "cancelled" || normalized === "canceled";
}

function getMonthKey(dateString: string) {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return null;

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}`;
}

function getMonthLabel(date: Date) {
  return date.toLocaleDateString("en-IN", {
    month: "short",
    year: "2-digit",
  });
}

export default function ForecastPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderTotals, setOrderTotals] = useState<Map<string, number>>(
    new Map()
  );

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshing, setRefreshing] = useState(false);

  const loadOrders = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    } else {
      setLoading(true);
    }

    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        setOrders([]);
        setOrderTotals(new Map());
        setError("Please sign in to view sales forecasts.");
        return;
      }

      const { data: orderData, error: orderError } = await supabase
        .from("orders")
        .select("id, order_date, currency_code, status")
        .eq("user_id", user.id)
        .order("order_date", { ascending: true });

      if (orderError) throw orderError;

      const fetchedOrders = ((orderData || []) as Order[]).filter(
        (order) => !isCancelled(order.status)
      );

      if (fetchedOrders.length === 0) {
        setOrders([]);
        setOrderTotals(new Map());
        return;
      }

      const orderIds = fetchedOrders.map((order) => order.id);

      const { data: itemData, error: itemError } = await supabase
        .from("order_items")
        .select("order_id, quantity, unit_price")
        .eq("user_id", user.id)
        .in("order_id", orderIds);

      if (itemError) throw itemError;

      const totals = new Map<string, number>();

      ((itemData || []) as OrderItem[]).forEach((item) => {
        const quantity = toSafeNumber(item.quantity);
        const unitPrice = toSafeNumber(item.unit_price);

        if (quantity <= 0 || unitPrice < 0) {
          return;
        }

        const lineTotal = quantity * unitPrice;

        if (!Number.isFinite(lineTotal)) return;

        totals.set(
          item.order_id,
          (totals.get(item.order_id) || 0) + lineTotal
        );
      });

      setOrders(fetchedOrders);
      setOrderTotals(totals);
    } catch (err) {
      console.error("Sales forecast loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load sales forecast data."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  // Select the most frequently used currency to avoid combining
  // revenue values from different currencies.
  const currencyCode = useMemo(() => {
    const counts = new Map<string, number>();

    orders.forEach((order) => {
      const code = order.currency_code || "INR";
      counts.set(code, (counts.get(code) || 0) + 1);
    });

    return (
      [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ||
      "INR"
    );
  }, [orders]);

  // Keep only orders belonging to the selected currency.
  const currencyOrders = useMemo(
    () =>
      orders.filter(
        (order) => (order.currency_code || "INR") === currencyCode
      ),
    [orders, currencyCode]
  );

  // Aggregate revenue by month in a single pass.
  const revenueByMonth = useMemo(() => {
    const result = new Map<string, number>();

    currencyOrders.forEach((order) => {
      const monthKey = getMonthKey(order.order_date);

      if (!monthKey) return;

      result.set(
        monthKey,
        (result.get(monthKey) || 0) +
          (orderTotals.get(order.id) || 0)
      );
    });

    return result;
  }, [currencyOrders, orderTotals]);

  // Generate six months of actual revenue.
  const monthlyData = useMemo(() => {
    const now = new Date();
    const months: MonthlyRevenue[] = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      const key = `${date.getFullYear()}-${String(
        date.getMonth() + 1
      ).padStart(2, "0")}`;

      months.push({
        key,
        label: getMonthLabel(date),
        revenue: revenueByMonth.get(key) || 0,
      });
    }

    return months;
  }, [revenueByMonth]);

  // Calculate the trend using the first and second halves
  // of the six-month period.
  const forecast = useMemo(() => {
    const values = monthlyData.map((month) => month.revenue);

    const average =
      values.reduce((sum, value) => sum + value, 0) /
      Math.max(values.length, 1);

    const firstHalf =
      values.slice(0, 3).reduce((sum, value) => sum + value, 0) / 3;

    const secondHalf =
      values.slice(3).reduce((sum, value) => sum + value, 0) / 3;

    const growth =
      firstHalf > 0
        ? (secondHalf - firstHalf) / firstHalf
        : 0;

    // Limit the trend adjustment to avoid extreme projections.
    const growthFactor = Math.max(-0.5, Math.min(growth, 0.5));

    const futureMonths: MonthlyRevenue[] = [];

    for (let i = 1; i <= 3; i++) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() + i);

      const projected = Math.max(
        0,
        average + (average * growthFactor * i) / 3
      );

      futureMonths.push({
        key: `${date.getFullYear()}-${String(
          date.getMonth() + 1
        ).padStart(2, "0")}`,
        label: getMonthLabel(date),
        revenue: projected,
      });
    }

    const maxRevenue = Math.max(
      ...values,
      ...futureMonths.map((month) => month.revenue),
      1
    );

    // Explicitly handle an empty array so TypeScript knows
    // bestMonth and worstMonth may be null.
    const bestMonth =
      monthlyData.length > 0
        ? monthlyData.reduce((best, current) =>
            current.revenue > best.revenue ? current : best
          )
        : null;

    const worstMonth =
      monthlyData.length > 0
        ? monthlyData.reduce((worst, current) =>
            current.revenue < worst.revenue ? current : worst
          )
        : null;

    return {
      average,
      growth,
      futureMonths,
      maxRevenue,
      bestMonth,
      worstMonth,
    };
  }, [monthlyData]);

  const totalRevenue = monthlyData.reduce(
    (sum, month) => sum + month.revenue,
    0
  );

  const projectedTotal = forecast.futureMonths.reduce(
    (sum, month) => sum + month.revenue,
    0
  );

  const chartData = [
    ...monthlyData.map((month) => ({
      ...month,
      projected: false,
    })),
    ...forecast.futureMonths.map((month) => ({
      ...month,
      projected: true,
    })),
  ];

  const hasSalesData = currencyOrders.length > 0;

  const metricCards = [
    {
      label: "Revenue · Last 6 Months",
      value: currency(totalRevenue, currencyCode),
      description: "Actual revenue generated",
      color: "text-white",
      dot: "bg-blue-400",
    },
    {
      label: "Average Monthly Revenue",
      value: currency(forecast.average, currencyCode),
      description: "Six-month monthly average",
      color: "text-blue-400",
      dot: "bg-blue-400",
    },
    {
      label: "Next Month Forecast",
      value: currency(
        forecast.futureMonths[0]?.revenue || 0,
        currencyCode
      ),
      description: "Estimated upcoming revenue",
      color: "text-[#E6C45A]",
      dot: "bg-[#D4AF37]",
    },
    {
      label: "3-Month Forecast",
      value: currency(projectedTotal, currencyCode),
      description: "Total projected revenue",
      color: "text-violet-400",
      dot: "bg-violet-400",
    },
  ];

  if (loading) {
    return (
      <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-6 text-slate-400 sm:px-6 sm:py-8 lg:px-8">
        <div className="mx-auto w-full max-w-7xl">
          <div className="mb-8 h-3 w-36 animate-pulse rounded bg-slate-800" />
          <div className="h-9 w-64 max-w-full animate-pulse rounded bg-slate-800" />

          <div className="mt-8 grid grid-cols-1 gap-4 min-[390px]:grid-cols-2 xl:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-32 animate-pulse rounded-2xl border border-slate-800 bg-[#111C2E]"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full max-w-7xl min-w-0 space-y-6 sm:space-y-7">

        {/* Header */}
        <header className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-[#D4AF37]">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4AF37]" />
              Analytics / Forecasting
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Sales Forecast
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Understand your sales performance and estimate upcoming revenue.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 min-[420px]:flex-row sm:w-auto sm:items-center">
            <div className="inline-flex w-fit max-w-full items-center rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-xs text-slate-400">
              <span className="mr-2 h-2 w-2 shrink-0 rounded-full bg-[#D4AF37]" />
              Currency:
              <span className="ml-1 font-medium text-slate-200">
                {currencyCode}
              </span>
            </div>

            <button
              onClick={() => loadOrders(true)}
              disabled={refreshing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#30435E] bg-[#14233B] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-[#D4AF37]/50 hover:text-[#E6C45A] disabled:cursor-not-allowed disabled:opacity-50 min-[420px]:w-auto"
            >
              <span>{refreshing ? "↻" : "⟳"}</span>
              {refreshing ? "Refreshing..." : "Refresh data"}
            </button>
          </div>
        </header>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex min-w-0 items-start gap-3 break-words rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300"
          >
            <span className="shrink-0">!</span>
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {/* Metrics */}
        <section className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {metricCards.map((item) => (
            <div
              key={item.label}
              className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition-colors hover:border-[#344966] sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm leading-5 text-slate-400">
                  {item.label}
                </p>
                <span
                  className={`mt-1 h-2 w-2 shrink-0 rounded-full ${item.dot}`}
                />
              </div>

              <p
                className={`mt-4 break-words text-xl font-semibold tracking-tight sm:text-2xl [overflow-wrap:anywhere] ${item.color}`}
              >
                {item.value}
              </p>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                {item.description}
              </p>
            </div>
          ))}
        </section>

        {!hasSalesData && (
          <div className="rounded-xl border border-[#D4AF37]/15 bg-[#D4AF37]/[0.04] p-4 text-sm leading-6 text-slate-400">
            No non-cancelled orders were found for forecasting. Add sales
            orders to start building your revenue forecast.
          </div>
        )}

        {/* Chart + Performance */}
        <section className="grid min-w-0 gap-4 sm:gap-5 xl:grid-cols-3">

          {/* Revenue chart */}
          <div className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 sm:p-5 md:p-6 xl:col-span-2">
            <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white">
                  Revenue Trend & Forecast
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Six months of actual performance and three months of projections
                </p>
              </div>

              <span className="w-fit shrink-0 rounded-lg border border-[#D4AF37]/20 bg-[#D4AF37]/10 px-3 py-1.5 text-xs font-medium text-[#E6C45A]">
                3-month projection
              </span>
            </div>

            {/* Legend */}
            <div className="mt-6 flex flex-wrap gap-4 text-xs text-slate-400 sm:gap-5">
              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-sm bg-blue-500" />
                Actual revenue
              </span>

              <span className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-sm border border-dashed border-[#D4AF37] bg-[#D4AF37]/20" />
                Projected revenue
              </span>
            </div>

            {/* Chart */}
            <div className="mt-7 w-full min-w-0 overflow-x-auto overscroll-x-contain pb-2">
              <div className="flex min-w-[580px] items-end gap-3">
                {chartData.map((month) => {
                  const height = Math.max(
                    (month.revenue / forecast.maxRevenue) * 100,
                    month.revenue > 0 ? 3 : 0
                  );

                  return (
                    <div
                      key={month.key}
                      className="flex min-w-0 flex-1 flex-col items-center"
                    >
                      <span className="mb-3 whitespace-nowrap text-[10px] font-medium text-slate-400">
                        {currency(month.revenue, currencyCode)}
                      </span>

                      <div className="flex h-40 w-full items-end rounded-t-lg border-b border-[#26364D] bg-[#0D1728] sm:h-48">
                        <div
                          className={`relative w-full rounded-t-md transition-all duration-500 ${
                            month.projected
                              ? "border border-dashed border-[#D4AF37]/70 bg-gradient-to-t from-[#D4AF37]/10 to-[#D4AF37]/25"
                              : "bg-gradient-to-t from-blue-700 to-blue-400"
                          }`}
                          style={{ height: `${height}%` }}
                          title={`${month.label}: ${currency(
                            month.revenue,
                            currencyCode
                          )}`}
                        >
                          {month.revenue > 0 && (
                            <span
                              className={`absolute -top-1 left-1/2 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full ${
                                month.projected
                                  ? "border-2 border-[#D4AF37] bg-[#111C2E]"
                                  : "bg-blue-200 shadow-[0_0_10px_rgba(96,165,250,0.5)]"
                              }`}
                            />
                          )}
                        </div>
                      </div>

                      <span
                        className={`mt-3 text-xs ${
                          month.projected
                            ? "font-medium text-[#E6C45A]"
                            : "text-slate-400"
                        }`}
                      >
                        {month.label}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="mt-5 rounded-xl border border-[#D4AF37]/15 bg-[#D4AF37]/[0.045] p-3 sm:mt-6 sm:p-4">
              <p className="text-xs leading-5 text-slate-400">
                The forecast uses your recent revenue trend to estimate the
                next three months. Projected values are estimates, not
                guaranteed sales.
              </p>
            </div>
          </div>

          {/* Performance Overview */}
          <div className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 sm:p-5 md:p-6">
            <h2 className="text-base font-semibold text-white">
              Performance Overview
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Highlights from your sales history
            </p>

            <div className="mt-7">
              <p className="text-sm text-slate-400">Revenue trend</p>

              <div className="mt-2 flex flex-wrap items-center gap-2">
                <p
                  className={`break-words text-3xl font-semibold tracking-tight ${
                    forecast.growth >= 0
                      ? "text-emerald-400"
                      : "text-red-400"
                  }`}
                >
                  {forecast.growth >= 0 ? "+" : ""}
                  {(forecast.growth * 100).toFixed(1)}%
                </p>

                <span
                  className={`rounded-md px-2 py-1 text-[10px] font-medium ${
                    forecast.growth >= 0
                      ? "bg-emerald-500/10 text-emerald-400"
                      : "bg-red-500/10 text-red-400"
                  }`}
                >
                  {forecast.growth >= 0 ? "Growing" : "Declining"}
                </span>
              </div>

              <p className="mt-2 text-xs leading-5 text-slate-500">
                Second three months compared with first three months.
              </p>
            </div>

            <div className="my-6 border-t border-[#26364D]" />

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Best performing month
                </p>
              </div>

              <p className="mt-3 text-xl font-semibold text-white">
                {forecast.bestMonth?.label || "—"}
              </p>

              <p className="mt-1 break-words text-sm font-medium text-emerald-400">
                {currency(
                  forecast.bestMonth?.revenue || 0,
                  currencyCode
                )}
              </p>
            </div>

            <div className="my-6 border-t border-[#26364D]" />

            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="h-2 w-2 shrink-0 rounded-full bg-amber-400" />
                <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                  Lowest performing month
                </p>
              </div>

              <p className="mt-3 text-xl font-semibold text-white">
                {forecast.worstMonth?.label || "—"}
              </p>

              <p className="mt-1 break-words text-sm font-medium text-amber-400">
                {currency(
                  forecast.worstMonth?.revenue || 0,
                  currencyCode
                )}
              </p>
            </div>
          </div>
        </section>

        {/* Forecast Details */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E]">
          <div className="border-b border-[#26364D] p-4 sm:p-5 md:p-6">
            <h2 className="text-base font-semibold text-white">
              Monthly Forecast Details
            </h2>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Estimated revenue for the next three months.
            </p>
          </div>

          <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[500px] text-left text-sm">
              <thead className="bg-[#0D1728] text-xs uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-4 py-4 font-medium sm:px-6">
                    Month
                  </th>

                  <th className="px-4 py-4 font-medium sm:px-6">
                    Estimated Revenue
                  </th>

                  <th className="px-4 py-4 font-medium sm:px-6">
                    Projection
                  </th>
                </tr>
              </thead>

              <tbody>
                {forecast.futureMonths.map((month, index) => (
                  <tr
                    key={month.key}
                    className="border-t border-[#26364D]/70 transition hover:bg-white/[0.02]"
                  >
                    <td className="px-4 py-5 font-medium text-white sm:px-6">
                      <div className="flex items-center gap-3">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#D4AF37]/10 text-xs font-semibold text-[#E6C45A]">
                          {index + 1}
                        </span>

                        {month.label}
                      </div>
                    </td>

                    <td className="px-4 py-5 font-semibold text-slate-200 sm:px-6">
                      {currency(month.revenue, currencyCode)}
                    </td>

                    <td className="px-4 py-5 sm:px-6">
                      <span className="rounded-md border border-[#D4AF37]/20 bg-[#D4AF37]/10 px-2.5 py-1 text-xs font-medium text-[#E6C45A]">
                        Estimated
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="border-t border-[#26364D] px-4 py-4 sm:px-6">
            <p className="text-xs leading-5 text-slate-500">
              Forecasts are estimates based on average revenue and the recent
              three-month trend. They are not guarantees of future sales.
              Only non-cancelled orders in the selected currency are included.
            </p>
          </div>
        </section>

      </div>
    </div>
  );
}
