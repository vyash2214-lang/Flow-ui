
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

interface Order {
  id: string;
  order_date: string;
  status: string;
  currency_code: string | null;
}

interface OrderItem {
  order_id: string;
  product_id: string | null;
  product_name: string;
  quantity: number | string;
  unit_price: number | string;
}

interface Product {
  id: string;
  name: string;
  cost_price: number | string;
}

interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number | string;
  expense_date: string;
}

interface MonthlyData {
  key: string;
  label: string;
  revenue: number;
  cost: number;
  expenses: number;
  grossProfit: number;
  netProfit: number;
}

const supabase = createClient();

const formatCurrency = (value: number, code = "INR") => {
  const safeValue = Number.isFinite(value) ? value : 0;

  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: code,
      maximumFractionDigits: 0,
    }).format(safeValue);
  } catch {
    return `${code} ${Math.round(safeValue).toLocaleString("en-IN")}`;
  }
};

const toNumber = (value: number | string | null | undefined) => {
  const result = Number(value ?? 0);
  return Number.isFinite(result) ? result : 0;
};

const isCancelled = (status: string | null | undefined) => {
  const normalized = String(status || "").trim().toLowerCase();

  return normalized === "cancelled" || normalized === "canceled";
};

const getMonthKey = (dateString: string) => {
  const date = new Date(dateString);

  if (Number.isNaN(date.getTime())) return null;

  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}`;
};

const getExpenseDate = (dateString: string) => {
  // Parse date-only values as local dates to avoid timezone shifts.
  const date = /^\d{4}-\d{2}-\d{2}$/.test(dateString)
    ? new Date(`${dateString}T00:00:00`)
    : new Date(dateString);

  return Number.isNaN(date.getTime()) ? null : date;
};

const card =
  "min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] shadow-[0_8px_28px_rgba(0,0,0,0.12)]";

export default function ProfitLossPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadData = useCallback(async (isRefresh = false) => {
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
        setItems([]);
        setProducts([]);
        setExpenses([]);
        setError("Please sign in to view profit and loss.");
        return;
      }

      const [
        ordersResult,
        itemsResult,
        productsResult,
        expensesResult,
      ] = await Promise.all([
        supabase
          .from("orders")
          .select("id, order_date, status, currency_code")
          .eq("user_id", user.id)
          .order("order_date", { ascending: true }),

        supabase
          .from("order_items")
          .select("order_id, product_id, product_name, quantity, unit_price")
          .eq("user_id", user.id),

        supabase
          .from("products")
          .select("id, name, cost_price")
          .eq("user_id", user.id),

        supabase
          .from("expenses")
          .select("id, title, category, amount, expense_date")
          .eq("user_id", user.id)
          .order("expense_date", { ascending: false }),
      ]);

      if (ordersResult.error) throw ordersResult.error;
      if (itemsResult.error) throw itemsResult.error;
      if (productsResult.error) throw productsResult.error;
      if (expensesResult.error) throw expensesResult.error;

      setOrders((ordersResult.data || []) as Order[]);
      setItems((itemsResult.data || []) as OrderItem[]);
      setProducts((productsResult.data || []) as Product[]);
      setExpenses((expensesResult.data || []) as Expense[]);
    } catch (err) {
      console.error("Profit and loss loading error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Unable to load financial data. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  // Choose the most frequently used order currency.
  // This prevents revenue from different currencies being added together.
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

  const currencyOrders = useMemo(
    () =>
      orders.filter(
        (order) => (order.currency_code || "INR") === currencyCode
      ),
    [orders, currencyCode]
  );

  const analytics = useMemo(() => {
    const productMap = new Map(
      products.map((product) => [
        product.id,
        toNumber(product.cost_price),
      ])
    );

    const activeOrders = currencyOrders.filter(
      (order) => !isCancelled(order.status)
    );

    const activeOrderIds = new Set(
      activeOrders.map((order) => order.id)
    );

    const validItems = items.filter(
      (item) =>
        activeOrderIds.has(item.order_id) &&
        Number.isFinite(Number(item.quantity)) &&
        Number.isFinite(Number(item.unit_price))
    );

    const revenue = validItems.reduce(
      (sum, item) =>
        sum + toNumber(item.quantity) * toNumber(item.unit_price),
      0
    );

    const cogs = validItems.reduce((sum, item) => {
      const cost = item.product_id
        ? productMap.get(item.product_id) || 0
        : 0;

      return sum + toNumber(item.quantity) * cost;
    }, 0);

    const grossProfit = revenue - cogs;
    const grossMargin =
      revenue > 0 ? (grossProfit / revenue) * 100 : 0;

    const totalExpenses = expenses.reduce(
      (sum, expense) => sum + toNumber(expense.amount),
      0
    );

    const netProfit = grossProfit - totalExpenses;
    const netMargin =
      revenue > 0 ? (netProfit / revenue) * 100 : 0;

    // Expense categories
    const categoryMap = new Map<string, number>();

    expenses.forEach((expense) => {
      const category = expense.category?.trim() || "Other";

      categoryMap.set(
        category,
        (categoryMap.get(category) || 0) +
          toNumber(expense.amount)
      );
    });

    const expenseCategories = Array.from(categoryMap.entries())
      .map(([category, amount]) => ({
        category,
        amount,
        percentage:
          totalExpenses > 0
            ? (amount / totalExpenses) * 100
            : 0,
      }))
      .sort((a, b) => b.amount - a.amount);

    // Product profitability
    const productStats = new Map<
      string,
      {
        name: string;
        quantity: number;
        revenue: number;
        cost: number;
        profit: number;
      }
    >();

    validItems.forEach((item) => {
      const key = item.product_id
        ? `product:${item.product_id}`
        : `name:${item.product_name}`;

      const costPrice = item.product_id
        ? productMap.get(item.product_id) || 0
        : 0;

      const itemQuantity = toNumber(item.quantity);
      const itemRevenue = itemQuantity * toNumber(item.unit_price);
      const itemCost = itemQuantity * costPrice;

      const existing = productStats.get(key) || {
        name: item.product_name || "Unnamed product",
        quantity: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };

      existing.quantity += itemQuantity;
      existing.revenue += itemRevenue;
      existing.cost += itemCost;
      existing.profit += itemRevenue - itemCost;

      productStats.set(key, existing);
    });

    // Monthly performance
    const now = new Date();
    const monthly: MonthlyData[] = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date(
        now.getFullYear(),
        now.getMonth() - i,
        1
      );

      const year = date.getFullYear();
      const month = date.getMonth();

      const key = `${year}-${String(month + 1).padStart(2, "0")}`;

      const monthOrders = activeOrders.filter((order) => {
        const orderDate = new Date(order.order_date);

        return (
          !Number.isNaN(orderDate.getTime()) &&
          orderDate.getFullYear() === year &&
          orderDate.getMonth() === month
        );
      });

      const monthOrderIds = new Set(
        monthOrders.map((order) => order.id)
      );

      const monthItems = validItems.filter((item) =>
        monthOrderIds.has(item.order_id)
      );

      const monthRevenue = monthItems.reduce(
        (sum, item) =>
          sum + toNumber(item.quantity) * toNumber(item.unit_price),
        0
      );

      const monthCost = monthItems.reduce((sum, item) => {
        const cost = item.product_id
          ? productMap.get(item.product_id) || 0
          : 0;

        return sum + toNumber(item.quantity) * cost;
      }, 0);

      const monthExpenses = expenses
        .filter((expense) => {
          const expenseDate = getExpenseDate(expense.expense_date);

          return (
            expenseDate !== null &&
            expenseDate.getFullYear() === year &&
            expenseDate.getMonth() === month
          );
        })
        .reduce(
          (sum, expense) => sum + toNumber(expense.amount),
          0
        );

      const monthGrossProfit = monthRevenue - monthCost;
      const monthNetProfit = monthGrossProfit - monthExpenses;

      monthly.push({
        key,
        label: date.toLocaleDateString("en-IN", {
          month: "short",
          year: "2-digit",
        }),
        revenue: monthRevenue,
        cost: monthCost,
        expenses: monthExpenses,
        grossProfit: monthGrossProfit,
        netProfit: monthNetProfit,
      });
    }

    const productList = Array.from(productStats.values()).sort(
      (a, b) => b.profit - a.profit
    );

    const maxMonthly = Math.max(
      ...monthly.map((month) => month.revenue),
      1
    );

    const zeroCostItems = validItems.filter((item) => {
      if (!item.product_id) return true;

      return (
        !productMap.has(item.product_id) ||
        productMap.get(item.product_id) === 0
      );
    });

    const currenciesUsed = new Set(
      orders.map((order) => order.currency_code || "INR")
    );

    return {
      revenue,
      cogs,
      grossProfit,
      grossMargin,
      totalExpenses,
      netProfit,
      netMargin,
      expenseCategories,
      productList,
      monthly,
      maxMonthly,
      zeroCostItems: zeroCostItems.length,
      orderCount: activeOrders.length,
      itemCount: validItems.reduce(
        (sum, item) => sum + toNumber(item.quantity),
        0
      ),
      expenseCount: expenses.length,
      currenciesUsed: currenciesUsed.size,
    };
  }, [currencyOrders, orders, items, products, expenses]);

  if (loading) {
    return (
      <div className="min-h-screen w-full overflow-x-hidden bg-[#0B1220] px-4 py-6 text-slate-400 sm:p-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6 h-3 w-32 animate-pulse rounded bg-[#26364D]" />
          <div className="mb-3 h-8 w-56 animate-pulse rounded bg-[#17243A]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-[#17243A]" />

          <div className="mt-10 grid grid-cols-1 gap-4 min-[390px]:grid-cols-2 xl:grid-cols-5">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-28 animate-pulse rounded-2xl border border-[#26364D] bg-[#111C2E]"
              />
            ))}
          </div>
        </div>
      </div>
    );
  }

  const kpis = [
    {
      label: "Total revenue",
      value: formatCurrency(analytics.revenue, currencyCode),
      color: "text-blue-400",
      dot: "bg-blue-400",
      description: "From non-cancelled orders",
    },
    {
      label: "Cost of goods sold",
      value: formatCurrency(analytics.cogs, currencyCode),
      color: "text-amber-400",
      dot: "bg-amber-400",
      description: "Estimated product costs",
    },
    {
      label: "Gross profit",
      value: formatCurrency(analytics.grossProfit, currencyCode),
      color:
        analytics.grossProfit >= 0
          ? "text-emerald-400"
          : "text-red-400",
      dot: "bg-emerald-400",
      description: `${analytics.grossMargin.toFixed(1)}% gross margin`,
    },
    {
      label: "Operating expenses",
      value: formatCurrency(analytics.totalExpenses, currencyCode),
      color: "text-orange-400",
      dot: "bg-orange-400",
      description: `${analytics.expenseCount} recorded expenses`,
    },
    {
      label: "Net profit",
      value: formatCurrency(analytics.netProfit, currencyCode),
      color:
        analytics.netProfit >= 0
          ? "text-emerald-400"
          : "text-red-400",
      dot: "bg-[#D4AF37]",
      description: `${analytics.netMargin.toFixed(1)}% net margin`,
    },
  ];

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto min-w-0 max-w-7xl space-y-6 sm:space-y-7">

        {/* Page header */}
        <header className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-end sm:gap-5">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-[#D4AF37] sm:text-xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#D4AF37]" />
              Financial analytics
            </div>

            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl lg:text-[34px]">
              Profit &amp; Loss
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Understand your revenue, product costs, operating expenses,
              and estimated business profitability.
            </p>
          </div>

          <div className="flex w-full flex-col gap-2 min-[420px]:flex-row sm:w-auto sm:items-center">
            <div className="inline-flex w-fit max-w-full items-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-3.5 py-2.5">
              <span className="h-2 w-2 shrink-0 rounded-full bg-emerald-400" />
              <span className="text-xs font-medium text-slate-300">
                Currency: {currencyCode}
              </span>
            </div>

            <button
              type="button"
              onClick={() => loadData(true)}
              disabled={refreshing}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-[#30435E] bg-[#14233B] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:border-[#D4AF37]/50 hover:text-[#E6C45A] disabled:cursor-not-allowed disabled:opacity-50 min-[420px]:w-auto"
            >
              <span aria-hidden="true">{refreshing ? "↻" : "⟳"}</span>
              {refreshing ? "Refreshing..." : "Refresh data"}
            </button>
          </div>
        </header>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex min-w-0 items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3.5 text-sm text-red-300"
          >
            <span className="mt-0.5 shrink-0">!</span>
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {/* Currency information */}
        {analytics.currenciesUsed > 1 && (
          <div className="rounded-xl border border-amber-500/20 bg-amber-500/[0.06] px-4 py-3 text-xs leading-5 text-amber-200/80">
            Your orders contain multiple currencies. Revenue and product
            costs on this page are limited to {currencyCode}. Your expenses
            table does not currently expose a currency field, so expenses
            are assumed to use the same currency.
          </div>
        )}

        {/* Missing product costs */}
        {analytics.zeroCostItems > 0 && (
          <div className="flex min-w-0 items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-4 py-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
              !
            </span>

            <div className="min-w-0">
              <p className="text-sm font-semibold text-amber-200">
                Product cost information is incomplete
              </p>
              <p className="mt-1 break-words text-xs leading-5 text-amber-200/70">
                {analytics.zeroCostItems} order item(s) have no matching
                product cost. Their cost is currently treated as zero.
                Update product cost prices for more accurate profit figures.
              </p>
            </div>
          </div>
        )}

        {/* KPI cards */}
        <section className="min-w-0">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-300">
              Financial overview
            </h2>
            <span className="text-[11px] text-slate-500 sm:text-xs">
              All recorded transactions
            </span>
          </div>

          <div className="grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-5">
            {kpis.map((item) => (
              <div
                key={item.label}
                className={`${card} p-4 transition duration-200 hover:border-[#354A67] sm:p-5`}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="min-w-0 text-xs font-medium leading-5 text-slate-400">
                    {item.label}
                  </p>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`} />
                </div>

                <p className={`mt-3 break-words text-lg font-bold tracking-tight sm:mt-4 sm:text-xl [overflow-wrap:anywhere] ${item.color}`}>
                  {item.value}
                </p>

                <p className="mt-2 break-words text-[11px] leading-4 text-slate-500">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Monthly performance */}
        <section className="grid min-w-0 gap-5 xl:grid-cols-3">
          <div className={`${card} p-4 sm:p-6 xl:col-span-2`}>
            <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-start">
              <div className="min-w-0">
                <h2 className="text-base font-semibold text-white">
                  Monthly financial performance
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Revenue, product costs and net profit over the last six months.
                </p>
              </div>

              <span className="w-fit shrink-0 rounded-lg border border-[#26364D] bg-[#17243A] px-2.5 py-1.5 text-[11px] text-slate-400">
                Last 6 months
              </span>
            </div>

            <div className="mt-6 space-y-6 sm:mt-7">
              {analytics.monthly.map((month) => {
                const costWidth =
                  month.revenue > 0
                    ? Math.min((month.cost / month.revenue) * 100, 100)
                    : 0;

                const profitWidth = Math.max(100 - costWidth, 0);

                const revenueWidth =
                  (month.revenue / analytics.maxMonthly) * 100;

                return (
                  <div key={month.key} className="min-w-0">
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-200">
                        {month.label}
                      </span>

                      <div className="flex min-w-0 flex-wrap items-center justify-end gap-1.5">
                        <span className="text-[11px] text-slate-500">
                          Net profit
                        </span>
                        <span
                          className={`break-words text-sm font-semibold ${
                            month.netProfit >= 0
                              ? "text-emerald-400"
                              : "text-red-400"
                          }`}
                        >
                          {formatCurrency(month.netProfit, currencyCode)}
                        </span>
                      </div>
                    </div>

                    <div className="h-3 w-full overflow-hidden rounded-full bg-[#1E3150]">
                      <div
                        className="flex h-full overflow-hidden rounded-full"
                        style={{ width: `${revenueWidth}%` }}
                      >
                        <div
                          className="h-full bg-blue-500"
                          style={{ width: `${costWidth}%` }}
                        />
                        <div
                          className="h-full bg-gradient-to-r from-blue-400 to-emerald-400"
                          style={{ width: `${profitWidth}%` }}
                        />
                      </div>
                    </div>

                    <div className="mt-3 grid grid-cols-1 gap-2 min-[390px]:grid-cols-2 sm:grid-cols-3 sm:gap-3">
                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-500">Revenue</p>
                        <p className="break-words text-xs font-medium text-slate-300">
                          {formatCurrency(month.revenue, currencyCode)}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-500">Product cost</p>
                        <p className="break-words text-xs font-medium text-amber-400">
                          {formatCurrency(month.cost, currencyCode)}
                        </p>
                      </div>

                      <div className="min-w-0">
                        <p className="text-[10px] text-slate-500">Expenses</p>
                        <p className="break-words text-xs font-medium text-orange-400">
                          {formatCurrency(month.expenses, currencyCode)}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 border-t border-[#26364D] pt-5">
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-blue-500" />
                Product costs
              </span>

              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-emerald-400" />
                Gross profit
              </span>

              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 shrink-0 rounded-sm bg-orange-400" />
                Operating expenses (separate)
              </span>
            </div>
          </div>

          {/* Financial summary */}
          <div className={`${card} p-4 sm:p-6`}>
            <h2 className="text-base font-semibold text-white">
              Financial summary
            </h2>

            <p className="mt-1 text-xs text-slate-500">
              Key business performance indicators.
            </p>

            <div className="mt-5 divide-y divide-[#26364D]">
              <div className="flex items-center justify-between gap-3 py-4">
                <span className="text-sm text-slate-400">Active orders</span>
                <span className="shrink-0 text-lg font-semibold tabular-nums text-white">
                  {analytics.orderCount}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-4">
                <span className="text-sm text-slate-400">Items sold</span>
                <span className="shrink-0 text-lg font-semibold tabular-nums text-white">
                  {analytics.itemCount}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 py-4">
                <span className="text-sm text-slate-400">Expenses recorded</span>
                <span className="shrink-0 text-lg font-semibold tabular-nums text-white">
                  {analytics.expenseCount}
                </span>
              </div>

              <div className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-slate-400">
                    Gross profit margin
                  </span>
                  <span className="text-lg font-semibold text-emerald-400">
                    {analytics.grossMargin.toFixed(1)}%
                  </span>
                </div>

                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1E3150]">
                  <div
                    className="h-full rounded-full bg-emerald-400"
                    style={{
                      width: `${Math.min(Math.max(analytics.grossMargin, 0), 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm text-slate-400">
                    Net profit margin
                  </span>
                  <span
                    className={`text-lg font-semibold ${
                      analytics.netMargin >= 0
                        ? "text-blue-400"
                        : "text-red-400"
                    }`}
                  >
                    {analytics.netMargin.toFixed(1)}%
                  </span>
                </div>

                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1E3150]">
                  <div
                    className={`h-full rounded-full ${
                      analytics.netMargin >= 0
                        ? "bg-blue-400"
                        : "bg-red-400"
                    }`}
                    style={{
                      width: `${Math.min(Math.abs(analytics.netMargin), 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="flex flex-col justify-between gap-2 py-4 min-[390px]:flex-row min-[390px]:items-center">
                <span className="text-sm text-slate-400">
                  Net profit per order
                </span>
                <span
                  className={`break-words text-left text-sm font-semibold min-[390px]:text-right ${
                    analytics.netProfit >= 0
                      ? "text-emerald-400"
                      : "text-red-400"
                  }`}
                >
                  {formatCurrency(
                    analytics.orderCount > 0
                      ? analytics.netProfit / analytics.orderCount
                      : 0,
                    currencyCode
                  )}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* Expense breakdown */}
        <section className={`${card} p-4 sm:p-6`}>
          <div className="flex min-w-0 flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-white">
                Operating expense breakdown
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                See how your recorded business spending is distributed.
              </p>
            </div>

            <span className="w-fit shrink-0 rounded-lg border border-orange-500/15 bg-orange-500/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-orange-300">
              {analytics.expenseCategories.length} categories
            </span>
          </div>

          {analytics.expenseCategories.length > 0 ? (
            <div className="mt-6 space-y-5 sm:mt-7">
              {analytics.expenseCategories.map((item, index) => (
                <div key={item.category} className="min-w-0">
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#1E3150] text-[11px] font-semibold text-slate-300">
                        {index + 1}
                      </span>

                      <span className="break-words text-sm font-medium text-slate-200">
                        {item.category}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2 text-right">
                      <span className="text-sm font-semibold text-white">
                        {formatCurrency(item.amount, currencyCode)}
                      </span>
                      <span className="text-xs text-slate-500">
                        {item.percentage.toFixed(1)}%
                      </span>
                    </div>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-[#1E3150]">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-400"
                      style={{ width: `${item.percentage}%` }}
                    />
                  </div>
                </div>
              ))}

              <div className="flex flex-col justify-between gap-2 border-t border-[#26364D] pt-5 min-[390px]:flex-row min-[390px]:items-center">
                <span className="text-sm text-slate-400">
                  Total operating expenses
                </span>

                <span className="break-words text-lg font-semibold text-orange-400">
                  {formatCurrency(analytics.totalExpenses, currencyCode)}
                </span>
              </div>
            </div>
          ) : (
            <div className="mt-6 rounded-xl border border-dashed border-[#354A67] bg-[#0B1426]/50 px-5 py-10 text-center">
              <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-xl bg-[#1E3150] text-lg text-slate-400">
                ₹
              </div>

              <p className="mt-3 text-sm font-medium text-slate-300">
                No expenses recorded yet
              </p>

              <p className="mx-auto mt-1 max-w-sm text-xs leading-5 text-slate-500">
                Add expenses from your expense management section to see your
                spending breakdown here.
              </p>
            </div>
          )}
        </section>

        {/* Product profitability */}
        <section className={`${card} overflow-hidden`}>
          <div className="border-b border-[#26364D] p-4 sm:p-6">
            <h2 className="text-base font-semibold text-white">
              Product profitability
            </h2>

            <p className="mt-1 text-xs leading-5 text-slate-500">
              Estimated gross profit generated by each product.
            </p>

            <p className="mt-2 text-[10px] text-slate-500 sm:hidden">
              Swipe horizontally to view all columns →
            </p>
          </div>

          <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
            <table className="w-full min-w-[700px] text-left text-sm">
              <thead className="bg-[#17243A]/70 text-[11px] uppercase tracking-wider text-slate-500">
                <tr>
                  <th className="px-6 py-4 font-medium">Product</th>
                  <th className="px-6 py-4 font-medium">Units sold</th>
                  <th className="px-6 py-4 font-medium">Revenue</th>
                  <th className="px-6 py-4 font-medium">Product cost</th>
                  <th className="px-6 py-4 font-medium">Gross profit</th>
                  <th className="px-6 py-4 font-medium">Margin</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-[#26364D]">
                {analytics.productList.map((product) => {
                  const margin =
                    product.revenue > 0
                      ? (product.profit / product.revenue) * 100
                      : 0;

                  return (
                    <tr
                      key={product.name}
                      className="transition hover:bg-[#17243A]/50"
                    >
                      <td className="max-w-[220px] break-words px-6 py-4 font-medium text-slate-200">
                        {product.name}
                      </td>

                      <td className="px-6 py-4 tabular-nums text-slate-400">
                        {product.quantity}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-slate-200">
                        {formatCurrency(product.revenue, currencyCode)}
                      </td>

                      <td className="whitespace-nowrap px-6 py-4 text-amber-400">
                        {formatCurrency(product.cost, currencyCode)}
                      </td>

                      <td
                        className={`whitespace-nowrap px-6 py-4 font-semibold ${
                          product.profit >= 0
                            ? "text-emerald-400"
                            : "text-red-400"
                        }`}
                      >
                        {formatCurrency(product.profit, currencyCode)}
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center gap-2">
                          <span className="text-slate-300">
                            {margin.toFixed(1)}%
                          </span>

                          <div className="hidden h-1.5 w-14 overflow-hidden rounded-full bg-[#1E3150] sm:block">
                            <div
                              className="h-full rounded-full bg-blue-400"
                              style={{
                                width: `${Math.min(Math.max(margin, 0), 100)}%`,
                              }}
                            />
                          </div>
                        </div>
                      </td>
                    </tr>
                  );
                })}

                {analytics.productList.length === 0 && (
                  <tr>
                    <td
                      colSpan={6}
                      className="px-6 py-12 text-center text-sm text-slate-500"
                    >
                      No order item data available yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Calculation notes */}
        <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#111C2E]/60 px-4 py-4 sm:px-5">
          <p className="text-xs font-semibold text-slate-300">
            About these calculations
          </p>

          <p className="mt-2 break-words text-xs leading-6 text-slate-500">
            Net profit is estimated as revenue minus cost of goods sold and
            recorded operating expenses. Product costs use the current
            cost_price stored in your products table, so historical profits
            may change if you update those costs. Expenses are grouped by
            their recorded expense date. Taxes, shipping, discounts, refunds,
            and other unrecorded costs are not included. Revenue is calculated
            from order items belonging to non-cancelled orders. Expenses are
            assumed to use the selected order currency because the current
            expenses query does not include a currency field.
          </p>
        </div>
      </div>
    </div>
  );
}
