
"use client";

import { useEffect, useMemo, useState } from "react";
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
  quantity: number;
  unit_price: number;
}

interface Product {
  id: string;
  name: string;
  cost_price: number;
}

interface Expense {
  id: string;
  title: string;
  category: string;
  amount: number;
  expense_date: string;
}

const formatCurrency = (value: number, code = "INR") =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: code,
    maximumFractionDigits: 0,
  }).format(value);

const card =
  "rounded-2xl border border-[#26364D] bg-[#111C2E] shadow-[0_8px_28px_rgba(0,0,0,0.12)]";

export default function ProfitLossPage() {
  const supabase = useMemo(() => createClient(), []);

  const [orders, setOrders] = useState<Order[]>([]);
  const [items, setItems] = useState<OrderItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    async function loadData() {
      setLoading(true);
      setError("");

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Please sign in to view profit and loss.");
        setLoading(false);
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
          .eq("user_id", user.id),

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
          .eq("user_id", user.id),
      ]);

      if (ordersResult.error) {
        setError(ordersResult.error.message);
      } else if (itemsResult.error) {
        setError(itemsResult.error.message);
      } else if (productsResult.error) {
        setError(productsResult.error.message);
      } else if (expensesResult.error) {
        setError(expensesResult.error.message);
      } else {
        setOrders(ordersResult.data || []);
        setItems(itemsResult.data || []);
        setProducts(productsResult.data || []);
        setExpenses(expensesResult.data || []);
      }

      setLoading(false);
    }

    loadData();
  }, [supabase]);

  const currencyCode =
    orders.find((order) => order.currency_code)?.currency_code || "INR";

  const analytics = useMemo(() => {
    const productMap = new Map(
      products.map((product) => [
        product.id,
        Number(product.cost_price || 0),
      ])
    );

    const activeOrders = orders.filter(
      (order) => order.status?.toLowerCase() !== "cancelled"
    );

    const activeOrderIds = new Set(
      activeOrders.map((order) => order.id)
    );

    const validItems = items.filter((item) =>
      activeOrderIds.has(item.order_id)
    );

    const revenue = validItems.reduce(
      (sum, item) =>
        sum + Number(item.quantity) * Number(item.unit_price),
      0
    );

    const cogs = validItems.reduce((sum, item) => {
      const cost = item.product_id
        ? productMap.get(item.product_id) || 0
        : 0;

      return sum + Number(item.quantity) * cost;
    }, 0);

    const grossProfit = revenue - cogs;
    const grossMargin =
      revenue > 0 ? (grossProfit / revenue) * 100 : 0;

    const totalExpenses = expenses.reduce(
      (sum, expense) => sum + Number(expense.amount || 0),
      0
    );

    const netProfit = grossProfit - totalExpenses;
    const netMargin =
      revenue > 0 ? (netProfit / revenue) * 100 : 0;

    const categoryMap = new Map<string, number>();

    expenses.forEach((expense) => {
      const category = expense.category || "Other";

      categoryMap.set(
        category,
        (categoryMap.get(category) || 0) +
          Number(expense.amount || 0)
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
      const key = item.product_id || item.product_name;

      const costPrice = item.product_id
        ? productMap.get(item.product_id) || 0
        : 0;

      const itemRevenue =
        Number(item.quantity) * Number(item.unit_price);

      const itemCost = Number(item.quantity) * costPrice;

      const existing = productStats.get(key) || {
        name: item.product_name,
        quantity: 0,
        revenue: 0,
        cost: 0,
        profit: 0,
      };

      existing.quantity += Number(item.quantity);
      existing.revenue += itemRevenue;
      existing.cost += itemCost;
      existing.profit += itemRevenue - itemCost;

      productStats.set(key, existing);
    });

    const monthly = [];

    for (let i = 5; i >= 0; i--) {
      const date = new Date();
      date.setDate(1);
      date.setMonth(date.getMonth() - i);

      const year = date.getFullYear();
      const month = date.getMonth();

      const monthOrders = activeOrders.filter((order) => {
        const orderDate = new Date(order.order_date);

        return (
          orderDate.getFullYear() === year &&
          orderDate.getMonth() === month &&
          (order.currency_code || "INR") === currencyCode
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
          sum + Number(item.quantity) * Number(item.unit_price),
        0
      );

      const monthCost = monthItems.reduce((sum, item) => {
        const cost = item.product_id
          ? productMap.get(item.product_id) || 0
          : 0;

        return sum + Number(item.quantity) * cost;
      }, 0);

      const monthExpenses = expenses
        .filter((expense) => {
          const expenseDate = new Date(
            `${expense.expense_date}T00:00:00`
          );

          return (
            expenseDate.getFullYear() === year &&
            expenseDate.getMonth() === month
          );
        })
        .reduce(
          (sum, expense) =>
            sum + Number(expense.amount || 0),
          0
        );

      const monthGrossProfit = monthRevenue - monthCost;
      const monthNetProfit =
        monthGrossProfit - monthExpenses;

      monthly.push({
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

    const zeroCostItems = validItems.filter(
      (item) =>
        !item.product_id ||
        !productMap.has(item.product_id) ||
        productMap.get(item.product_id) === 0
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
      itemCount: validItems.length,
      expenseCount: expenses.length,
    };
  }, [orders, items, products, expenses, currencyCode]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#0B1220] p-8 text-slate-400">
        <div className="mx-auto max-w-7xl">
          <div className="mb-6 h-3 w-32 animate-pulse rounded bg-[#26364D]" />
          <div className="mb-3 h-8 w-56 animate-pulse rounded bg-[#17243A]" />
          <div className="h-4 w-80 max-w-full animate-pulse rounded bg-[#17243A]" />
          <div className="mt-10 grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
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
      dot: "bg-blue-400",
      description: `${analytics.netMargin.toFixed(1)}% net margin`,
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B1220] px-4 py-7 text-[#E8EEF7] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">
        {/* Page header */}
        <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Financial analytics
            </div>

            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-[34px]">
              Profit & Loss
            </h1>

            <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-400">
              Understand your revenue, product costs, operating expenses,
              and estimated business profitability.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start rounded-xl border border-[#26364D] bg-[#111C2E] px-3.5 py-2.5 sm:self-auto">
            <span className="h-2 w-2 rounded-full bg-emerald-400" />
            <span className="text-xs font-medium text-slate-300">
              Financial overview
            </span>
          </div>
        </header>

        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3.5 text-sm text-red-300">
            <span className="mt-0.5">!</span>
            <span>{error}</span>
          </div>
        )}

        {analytics.zeroCostItems > 0 && (
          <div className="flex items-start gap-3 rounded-xl border border-amber-500/20 bg-amber-500/[0.07] px-4 py-4">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
              !
            </span>
            <div>
              <p className="text-sm font-semibold text-amber-200">
                Product cost information is incomplete
              </p>
              <p className="mt-1 text-xs leading-5 text-amber-200/70">
                {analytics.zeroCostItems} order item(s) have no matching
                product cost. Their cost is currently treated as ₹0.
                Update product cost prices for more accurate profit figures.
              </p>
            </div>
          </div>
        )}

        {/* KPI cards */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-300">
              Financial overview
            </h2>
            <span className="text-xs text-slate-500">
              All recorded transactions
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
            {kpis.map((item) => (
              <div
                key={item.label}
                className={`${card} min-w-0 p-5 transition duration-200 hover:border-[#354A67]`}
              >
                <div className="flex items-center justify-between gap-3">
                  <p className="text-xs font-medium text-slate-400">
                    {item.label}
                  </p>
                  <span className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`} />
                </div>

                <p className={`mt-4 break-words text-xl font-bold tracking-tight ${item.color}`}>
                  {item.value}
                </p>

                <p className="mt-2 text-[11px] text-slate-500">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Monthly performance */}
        <section className="grid gap-5 xl:grid-cols-3">
          <div className={`${card} p-5 sm:p-6 xl:col-span-2`}>
            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
              <div>
                <h2 className="text-base font-semibold text-white">
                  Monthly financial performance
                </h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">
                  Revenue composition and net profit over the last six months.
                </p>
              </div>
              <span className="w-fit rounded-lg border border-[#26364D] bg-[#17243A] px-2.5 py-1.5 text-[11px] text-slate-400">
                Last 6 months
              </span>
            </div>

            <div className="mt-7 space-y-6">
              {analytics.monthly.map((month) => {
                const costWidth =
                  month.revenue > 0
                    ? Math.min((month.cost / month.revenue) * 100, 100)
                    : 0;

                const profitWidth = Math.max(100 - costWidth, 0);

                return (
                  <div key={month.label}>
                    <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-slate-200">
                        {month.label}
                      </span>

                      <div className="text-right">
                        <span className="text-[11px] text-slate-500">
                          Net profit{" "}
                        </span>
                        <span
                          className={`text-sm font-semibold ${
                            month.netProfit >= 0
                              ? "text-emerald-400"
                              : "text-red-400"
                          }`}
                        >
                          {formatCurrency(month.netProfit, currencyCode)}
                        </span>
                      </div>
                    </div>

                    <div className="h-3 overflow-hidden rounded-full bg-[#1E3150]">
                      <div
                        className="flex h-full overflow-hidden rounded-full"
                        style={{
                          width: `${(month.revenue / analytics.maxMonthly) * 100}%`,
                        }}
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

                    <div className="mt-2.5 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] sm:grid-cols-3">
                      <span className="text-slate-500">
                        Revenue{" "}
                        <span className="ml-1 text-slate-300">
                          {formatCurrency(month.revenue, currencyCode)}
                        </span>
                      </span>
                      <span className="text-slate-500">
                        Product cost{" "}
                        <span className="ml-1 text-amber-400">
                          {formatCurrency(month.cost, currencyCode)}
                        </span>
                      </span>
                      <span className="text-slate-500">
                        Expenses{" "}
                        <span className="ml-1 text-orange-400">
                          {formatCurrency(month.expenses, currencyCode)}
                        </span>
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-3 border-t border-[#26364D] pt-5">
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-blue-500" />
                Product costs
              </span>
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
                Gross profit
              </span>
              <span className="flex items-center gap-2 text-xs text-slate-400">
                <span className="h-2.5 w-2.5 rounded-sm bg-orange-400" />
                Operating expenses (separate)
              </span>
            </div>
          </div>

          {/* Financial summary */}
          <div className={`${card} p-5 sm:p-6`}>
            <h2 className="text-base font-semibold text-white">
              Financial summary
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Key business performance indicators.
            </p>

            <div className="mt-5 divide-y divide-[#26364D]">
              <div className="flex items-center justify-between py-4">
                <span className="text-sm text-slate-400">Active orders</span>
                <span className="text-lg font-semibold tabular-nums text-white">
                  {analytics.orderCount}
                </span>
              </div>

              <div className="flex items-center justify-between py-4">
                <span className="text-sm text-slate-400">Items sold</span>
                <span className="text-lg font-semibold tabular-nums text-white">
                  {analytics.itemCount}
                </span>
              </div>

              <div className="flex items-center justify-between py-4">
                <span className="text-sm text-slate-400">Expenses recorded</span>
                <span className="text-lg font-semibold tabular-nums text-white">
                  {analytics.expenseCount}
                </span>
              </div>

              <div className="py-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-400">Gross profit margin</span>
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
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm text-slate-400">Net profit margin</span>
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
                      analytics.netMargin >= 0 ? "bg-blue-400" : "bg-red-400"
                    }`}
                    style={{
                      width: `${Math.min(Math.abs(analytics.netMargin), 100)}%`,
                    }}
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 py-4">
                <span className="text-sm text-slate-400">Net profit per order</span>
                <span
                  className={`text-right text-sm font-semibold ${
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
        <section className={`${card} p-5 sm:p-6`}>
          <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-base font-semibold text-white">
                Operating expense breakdown
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                See how your recorded business spending is distributed.
              </p>
            </div>
            <span className="w-fit rounded-lg border border-orange-500/15 bg-orange-500/[0.06] px-2.5 py-1.5 text-[11px] font-medium text-orange-300">
              {analytics.expenseCategories.length} categories
            </span>
          </div>

          {analytics.expenseCategories.length > 0 ? (
            <div className="mt-7 space-y-5">
              {analytics.expenseCategories.map((item, index) => (
                <div key={item.category}>
                  <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#1E3150] text-[11px] font-semibold text-slate-300">
                        {index + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-200">
                        {item.category}
                      </span>
                    </div>

                    <div className="text-right">
                      <span className="text-sm font-semibold text-white">
                        {formatCurrency(item.amount, currencyCode)}
                      </span>
                      <span className="ml-2 text-xs text-slate-500">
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

              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#26364D] pt-5">
                <span className="text-sm text-slate-400">
                  Total operating expenses
                </span>
                <span className="text-lg font-semibold text-orange-400">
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
                Add expenses from the Expenses page to see your spending breakdown here.
              </p>
            </div>
          )}
        </section>

        {/* Product profitability */}
        <section className={`${card} overflow-hidden`}>
          <div className="border-b border-[#26364D] p-5 sm:p-6">
            <h2 className="text-base font-semibold text-white">
              Product profitability
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Estimated gross profit generated by each product.
            </p>
          </div>

          <div className="overflow-x-auto">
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
                      <td className="px-6 py-4 font-medium text-slate-200">
                        {product.name}
                      </td>
                      <td className="px-6 py-4 tabular-nums text-slate-400">
                        {product.quantity}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-slate-200">
                        {formatCurrency(product.revenue, currencyCode)}
                      </td>
                      <td className="px-6 py-4 whitespace-nowrap text-amber-400">
                        {formatCurrency(product.cost, currencyCode)}
                      </td>
                      <td
                        className={`px-6 py-4 whitespace-nowrap font-semibold ${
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
        <div className="rounded-xl border border-[#26364D] bg-[#111C2E]/60 px-5 py-4">
          <p className="text-xs font-semibold text-slate-300">
            About these calculations
          </p>
          <p className="mt-2 text-xs leading-6 text-slate-500">
            Net profit is estimated as revenue minus cost of goods sold
            and recorded operating expenses. Product costs use the
            current cost_price stored in your products table, so
            historical profits may change if you update those costs.
            Expenses are grouped by their recorded expense date.
            Taxes, shipping, discounts, refunds, and other unrecorded
            costs are not included. Revenue is calculated from order
            items, excluding cancelled orders.
          </p>
        </div>
      </div>
    </div>
  );
}
