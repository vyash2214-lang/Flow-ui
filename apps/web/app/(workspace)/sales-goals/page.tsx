
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

type SalesTarget = {
  id: string;
  target_month: string;
  revenue_target: number;
};

type Order = {
  id: string;
  order_date: string;
  status: string;
  currency_code: string | null;
};

type OrderItem = {
  order_id: string;
  quantity: number;
  unit_price: number;
};

const supabase = createClient();

function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount || 0);
}

function getMonthDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(
    2,
    "0"
  )}-01`;
}

function formatMonth(dateString: string) {
  return new Date(`${dateString.slice(0, 7)}-02T00:00:00`).toLocaleDateString(
    "en-IN",
    { month: "long", year: "numeric" }
  );
}

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#26364D] bg-[#0B1220] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

const cardClass =
  "min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] shadow-[0_8px_30px_rgba(0,0,0,0.12)]";

export default function SalesGoalsPage() {
  const [targets, setTargets] = useState<SalesTarget[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderItems, setOrderItems] = useState<OrderItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [targetInput, setTargetInput] = useState("");
  const [selectedMonth, setSelectedMonth] = useState(
    getMonthDate(new Date())
  );
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in to view your sales goals.");
      setLoading(false);
      return;
    }

    const [targetResult, orderResult] = await Promise.all([
      supabase
        .from("sales_targets")
        .select("id, target_month, revenue_target")
        .eq("user_id", user.id)
        .order("target_month", { ascending: false }),

      supabase
        .from("orders")
        .select("id, order_date, status, currency_code")
        .eq("user_id", user.id)
        .neq("status", "Cancelled")
        .order("order_date", { ascending: false }),
    ]);

    if (targetResult.error) {
      setError(targetResult.error.message);
      setLoading(false);
      return;
    }

    if (orderResult.error) {
      setError(orderResult.error.message);
      setLoading(false);
      return;
    }

    const fetchedOrders = orderResult.data || [];
    const orderIds = fetchedOrders.map((order) => order.id);

    let fetchedItems: OrderItem[] = [];

    if (orderIds.length > 0) {
      const itemResult = await supabase
        .from("order_items")
        .select("order_id, quantity, unit_price")
        .in("order_id", orderIds);

      if (itemResult.error) {
        setError(itemResult.error.message);
        setLoading(false);
        return;
      }

      fetchedItems = (itemResult.data || []) as OrderItem[];
    }

    setTargets(targetResult.data || []);
    setOrders(fetchedOrders);
    setOrderItems(fetchedItems);
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const orderRevenue = useMemo(() => {
    const revenueByOrder = new Map<string, number>();

    orderItems.forEach((item) => {
      const itemRevenue =
        Number(item.quantity || 0) * Number(item.unit_price || 0);

      revenueByOrder.set(
        item.order_id,
        (revenueByOrder.get(item.order_id) || 0) + itemRevenue
      );
    });

    return revenueByOrder;
  }, [orderItems]);

  const selectedTarget = targets.find(
    (target) => target.target_month === selectedMonth
  );

  const selectedMonthOrders = useMemo(() => {
    return orders.filter(
      (order) =>
        getMonthDate(new Date(order.order_date)) === selectedMonth
    );
  }, [orders, selectedMonth]);

  const actualRevenue = selectedMonthOrders.reduce(
    (sum, order) => sum + (orderRevenue.get(order.id) || 0),
    0
  );

  const revenueTarget = Number(selectedTarget?.revenue_target || 0);
  const remaining = Math.max(revenueTarget - actualRevenue, 0);
  const achievement =
    revenueTarget > 0 ? (actualRevenue / revenueTarget) * 100 : 0;
  const progress = Math.min(achievement, 100);

  const previousMonth = useMemo(() => {
    const date = new Date(`${selectedMonth}T00:00:00`);
    date.setMonth(date.getMonth() - 1);
    return getMonthDate(date);
  }, [selectedMonth]);

  const previousRevenue = orders
    .filter(
      (order) =>
        getMonthDate(new Date(order.order_date)) === previousMonth
    )
    .reduce(
      (sum, order) => sum + (orderRevenue.get(order.id) || 0),
      0
    );

  const revenueChange =
    previousRevenue > 0
      ? ((actualRevenue - previousRevenue) / previousRevenue) * 100
      : null;

  const handleSaveTarget = async () => {
    const amount = Number(targetInput);

    if (!targetInput.trim() || !Number.isFinite(amount) || amount < 0) {
      setError("Enter a valid target amount.");
      return;
    }

    setSaving(true);
    setError("");
    setSuccess("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in to save your sales target.");
      setSaving(false);
      return;
    }

    const { error: saveError } = await supabase
      .from("sales_targets")
      .upsert(
        {
          user_id: user.id,
          target_month: selectedMonth,
          revenue_target: amount,
          updated_at: new Date().toISOString(),
        },
        { onConflict: "user_id,target_month" }
      );

    if (saveError) {
      setError(saveError.message);
    } else {
      setSuccess("Sales target saved successfully.");
      setTargetInput("");
      await loadData();
    }

    setSaving(false);
  };

  const changeMonth = (direction: number) => {
    const date = new Date(`${selectedMonth}T00:00:00`);
    date.setMonth(date.getMonth() + direction);
    setSelectedMonth(getMonthDate(date));
    setTargetInput("");
    setError("");
    setSuccess("");
  };

  const monthlyHistory = targets
    .slice()
    .sort(
      (a, b) =>
        new Date(b.target_month).getTime() -
        new Date(a.target_month).getTime()
    );

  if (loading) {
    return (
      <div className="flex min-h-screen w-full min-w-0 items-center justify-center overflow-x-hidden bg-[#0B1220] px-4 text-sm text-slate-400">
        <div className="flex items-center gap-3">
          <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-blue-500/20 border-t-blue-500" />
          Loading sales goals...
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8">
      <div className="mx-auto w-full min-w-0 max-w-7xl space-y-6 sm:space-y-7">
        <header className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-500" />
              Performance
            </div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight sm:text-3xl">
              Sales Goals
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-400">
              Set revenue targets and track your business performance.
            </p>
          </div>

          <button
            onClick={loadData}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#30435E] bg-[#14233B] px-4 py-3 text-sm font-medium text-slate-300 transition hover:border-blue-500/50 hover:bg-[#1A2B45] hover:text-white sm:w-auto sm:py-2.5"
          >
            <span className="text-base">↻</span>
            Refresh data
          </button>
        </header>

        {error && (
          <div className="flex min-w-0 items-start gap-3 break-words rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3.5 text-sm text-red-300">
            <span className="mt-0.5 shrink-0">!</span>
            <span className="min-w-0 break-words">{error}</span>
          </div>
        )}

        {success && (
          <div className="flex min-w-0 items-start gap-3 break-words rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-3.5 text-sm text-emerald-300">
            <span className="shrink-0">✓</span>
            <span className="min-w-0 break-words">{success}</span>
          </div>
        )}

        <section className={`${cardClass} p-4 sm:p-6`}>
          <div className="flex min-w-0 flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <p className="text-xs font-medium uppercase tracking-wider text-slate-500">
                Selected period
              </p>
              <h2 className="mt-1.5 break-words text-xl font-semibold">
                {formatMonth(selectedMonth)}
              </h2>
            </div>

            <div className="flex w-full items-center gap-2 sm:w-auto">
              <button
                onClick={() => changeMonth(-1)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#30435E] bg-[#17243A] text-lg text-slate-300 transition hover:border-blue-500/50 hover:text-white"
                aria-label="Previous month"
              >
                ←
              </button>

              <button
                onClick={() => {
                  setSelectedMonth(getMonthDate(new Date()));
                  setTargetInput("");
                  setError("");
                  setSuccess("");
                }}
                className="min-w-0 flex-1 rounded-xl border border-[#30435E] bg-[#17243A] px-3 py-2.5 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:text-white sm:flex-none sm:px-4"
              >
                This month
              </button>

              <button
                onClick={() => changeMonth(1)}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#30435E] bg-[#17243A] text-lg text-slate-300 transition hover:border-blue-500/50 hover:text-white"
                aria-label="Next month"
              >
                →
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 xl:grid-cols-4 sm:mt-6">
            <div className="min-w-0 rounded-xl border border-blue-500/15 bg-blue-500/[0.055] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-xs font-medium text-slate-400">
                  Revenue achieved
                </p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-400">
                  ↗
                </span>
              </div>
              <p className="mt-4 break-words text-xl font-semibold tracking-tight text-blue-300 sm:text-2xl [overflow-wrap:anywhere]">
                {formatCurrency(actualRevenue)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {selectedMonthOrders.length} non-cancelled orders
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#14233B] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-xs font-medium text-slate-400">
                  Monthly target
                </p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-purple-500/10 text-purple-400">
                  ◎
                </span>
              </div>
              <p className="mt-4 break-words text-xl font-semibold tracking-tight sm:text-2xl [overflow-wrap:anywhere]">
                {formatCurrency(revenueTarget)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {selectedTarget ? "Target configured" : "No target set"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#14233B] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-xs font-medium text-slate-400">
                  Remaining
                </p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-500/10 text-amber-400">
                  ◷
                </span>
              </div>
              <p className="mt-4 break-words text-xl font-semibold tracking-tight sm:text-2xl [overflow-wrap:anywhere]">
                {formatCurrency(remaining)}
              </p>
              <p className="mt-1.5 text-xs text-slate-500">
                {revenueTarget > 0 && actualRevenue >= revenueTarget
                  ? "Target achieved"
                  : "To reach your target"}
              </p>
            </div>

            <div className="min-w-0 rounded-xl border border-[#26364D] bg-[#14233B] p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-xs font-medium text-slate-400">
                  Achievement
                </p>
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-400">
                  %
                </span>
              </div>
              <p className="mt-4 break-words text-xl font-semibold tracking-tight sm:text-2xl">
                {achievement.toFixed(1)}%
              </p>
              <p
                className={`mt-1.5 break-words text-xs ${
                  revenueChange === null
                    ? "text-slate-500"
                    : revenueChange >= 0
                    ? "text-emerald-400"
                    : "text-red-400"
                }`}
              >
                {revenueChange === null
                  ? "No previous month comparison"
                  : `${revenueChange >= 0 ? "+" : ""}${revenueChange.toFixed(
                      1
                    )}% vs previous month`}
              </p>
            </div>
          </div>

          <div className="mt-5 min-w-0 rounded-xl border border-[#26364D] bg-[#0E192A] p-4 sm:mt-7 sm:p-5">
            <div className="mb-4 flex min-w-0 flex-col justify-between gap-3 min-[420px]:flex-row min-[420px]:items-center">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold">Target progress</h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                  Revenue performance for {formatMonth(selectedMonth)}
                </p>
              </div>
              <span className="self-start rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-1.5 text-sm font-semibold text-blue-300 min-[420px]:shrink-0">
                {achievement.toFixed(1)}%
              </span>
            </div>

            <div className="h-3 w-full overflow-hidden rounded-full bg-[#26364D]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-blue-600 to-blue-400 shadow-[0_0_14px_rgba(59,130,246,0.25)] transition-all duration-700"
                style={{ width: `${progress}%` }}
              />
            </div>

            <div className="mt-3 flex flex-wrap justify-between gap-x-4 gap-y-2 text-xs text-slate-500">
              <span className="break-words">
                {formatCurrency(actualRevenue)} achieved
              </span>
              <span className="break-words">
                {formatCurrency(revenueTarget)} target
              </span>
            </div>

            {revenueTarget > 0 && actualRevenue >= revenueTarget && (
              <div className="mt-4 flex items-start gap-2 text-sm text-emerald-400">
                <span className="shrink-0">✓</span>
                <span>
                  Congratulations! You have achieved your monthly revenue
                  target.
                </span>
              </div>
            )}

            {revenueTarget === 0 && (
              <p className="mt-4 text-xs text-slate-500">
                Set a monthly target below to start tracking your progress.
              </p>
            )}
          </div>
        </section>

        <section className="grid min-w-0 gap-5 lg:grid-cols-2">
          <div className={`${cardClass} p-4 sm:p-6`}>
            <div className="flex min-w-0 items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold">Set monthly target</h2>
                <p className="mt-1 text-sm leading-relaxed text-slate-400">
                  Configure a revenue goal for {formatMonth(selectedMonth)}.
                </p>
              </div>
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                +
              </span>
            </div>

            <div className="mt-6">
              <label className="mb-2 block text-sm font-medium text-slate-300">
                Revenue target (INR)
              </label>
              <div className="relative">
                <span className="absolute left-4 top-1/2 -translate-y-1/2 text-sm text-slate-500">
                  ₹
                </span>
                <input
                  type="number"
                  min="0"
                  step="100"
                  value={targetInput}
                  onChange={(event) => setTargetInput(event.target.value)}
                  placeholder={
                    selectedTarget
                      ? String(selectedTarget.revenue_target)
                      : "e.g. 100000"
                  }
                  className={`${inputClass} pl-9`}
                />
              </div>
              <p className="mt-2 text-xs leading-relaxed text-slate-500">
                Enter the total revenue you want to achieve this month.
              </p>
            </div>

            <button
              onClick={handleSaveTarget}
              disabled={saving || !targetInput.trim()}
              className="mt-5 w-full rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/20 transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {saving
                ? "Saving..."
                : selectedTarget
                ? "Update target"
                : "Save target"}
            </button>

            {selectedTarget && (
              <p className="mt-3 break-words text-center text-xs text-slate-500">
                Current target: {formatCurrency(revenueTarget)}
              </p>
            )}
          </div>

          <div className={`${cardClass} p-4 sm:p-6`}>
            <div className="min-w-0">
              <h2 className="text-lg font-semibold">Performance summary</h2>
              <p className="mt-1 text-sm leading-relaxed text-slate-400">
                Revenue breakdown for {formatMonth(selectedMonth)}.
              </p>
            </div>

            <div className="mt-6 space-y-6 sm:mt-7">
              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-400">Revenue achieved</span>
                  <span className="break-words font-medium text-slate-200">
                    {formatCurrency(actualRevenue)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#26364D]">
                  <div
                    className="h-full rounded-full bg-blue-500 transition-all duration-500"
                    style={{ width: `${progress}%` }}
                  />
                </div>
              </div>

              <div>
                <div className="mb-2 flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span className="text-slate-400">Remaining target</span>
                  <span className="break-words font-medium text-slate-200">
                    {formatCurrency(remaining)}
                  </span>
                </div>
                <div className="h-2 overflow-hidden rounded-full bg-[#26364D]">
                  <div
                    className="h-full rounded-full bg-amber-400 transition-all duration-500"
                    style={{
                      width:
                        revenueTarget > 0
                          ? `${Math.min(
                              (remaining / revenueTarget) * 100,
                              100
                            )}%`
                          : "0%",
                    }}
                  />
                </div>
              </div>

              <div className="flex min-w-0 flex-col justify-between gap-4 border-t border-[#26364D] pt-5 min-[420px]:flex-row min-[420px]:items-center">
                <div className="min-w-0">
                  <p className="text-xs text-slate-500">
                    Previous month revenue
                  </p>
                  <p className="mt-1.5 break-words text-xl font-semibold [overflow-wrap:anywhere]">
                    {formatCurrency(previousRevenue)}
                  </p>
                </div>
                <div className="min-w-0 min-[420px]:text-right">
                  <p className="text-xs text-slate-500">Month-over-month</p>
                  <p
                    className={`mt-1.5 text-sm font-semibold ${
                      revenueChange === null
                        ? "text-slate-400"
                        : revenueChange >= 0
                        ? "text-emerald-400"
                        : "text-red-400"
                    }`}
                  >
                    {revenueChange === null
                      ? "—"
                      : `${revenueChange >= 0 ? "+" : ""}${revenueChange.toFixed(
                          1
                        )}%`}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className={`${cardClass} overflow-hidden`}>
          <div className="border-b border-[#26364D] p-4 sm:p-6">
            <h2 className="text-lg font-semibold">Target history</h2>
            <p className="mt-1 text-sm text-slate-400">
              Review targets saved for previous months.
            </p>
          </div>

          {monthlyHistory.length === 0 ? (
            <div className="p-8 text-center sm:p-12">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl border border-[#30435E] bg-[#17243A] text-xl text-slate-400">
                ◎
              </div>
              <p className="mt-4 font-medium text-slate-200">
                No sales targets yet
              </p>
              <p className="mt-2 text-sm text-slate-500">
                Set your first monthly target to start tracking progress.
              </p>
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto overscroll-x-contain">
              <table className="w-full min-w-[650px] text-left text-sm">
                <thead className="bg-[#14233B] text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-6 py-4 font-medium">Month</th>
                    <th className="px-6 py-4 font-medium">Target</th>
                    <th className="px-6 py-4 font-medium">Actual revenue</th>
                    <th className="px-6 py-4 font-medium">Achievement</th>
                    <th className="px-6 py-4 text-right font-medium">
                      Action
                    </th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#26364D]">
                  {monthlyHistory.map((target) => {
                    const monthRevenue = orders
                      .filter(
                        (order) =>
                          getMonthDate(new Date(order.order_date)) ===
                          target.target_month
                      )
                      .reduce(
                        (sum, order) =>
                          sum + (orderRevenue.get(order.id) || 0),
                        0
                      );

                    const percentage =
                      Number(target.revenue_target) > 0
                        ? (monthRevenue / Number(target.revenue_target)) * 100
                        : 0;

                    return (
                      <tr
                        key={target.id}
                        className={`transition hover:bg-[#17243A]/60 ${
                          target.target_month === selectedMonth
                            ? "bg-blue-500/[0.045]"
                            : ""
                        }`}
                      >
                        <td className="px-6 py-4">
                          <div className="flex items-center gap-2">
                            <span className="font-medium text-slate-200">
                              {formatMonth(target.target_month)}
                            </span>
                            {target.target_month === selectedMonth && (
                              <span className="rounded-md bg-blue-500/10 px-2 py-0.5 text-[10px] font-semibold text-blue-300">
                                SELECTED
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-6 py-4 text-slate-300">
                          {formatCurrency(Number(target.revenue_target))}
                        </td>

                        <td className="px-6 py-4 font-medium text-slate-200">
                          {formatCurrency(monthRevenue)}
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex items-center gap-3">
                            <span
                              className={`min-w-[55px] font-semibold ${
                                percentage >= 100
                                  ? "text-emerald-400"
                                  : "text-blue-300"
                              }`}
                            >
                              {percentage.toFixed(1)}%
                            </span>

                            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-[#26364D]">
                              <div
                                className={`h-full rounded-full ${
                                  percentage >= 100
                                    ? "bg-emerald-500"
                                    : "bg-blue-500"
                                }`}
                                style={{
                                  width: `${Math.min(percentage, 100)}%`,
                                }}
                              />
                            </div>
                          </div>
                        </td>

                        <td className="px-6 py-4 text-right">
                          <button
                            onClick={() => {
                              setSelectedMonth(target.target_month);
                              setTargetInput("");
                              setError("");
                              setSuccess("");
                            }}
                            className="rounded-lg border border-[#30435E] px-3 py-1.5 text-xs font-medium text-blue-300 transition hover:border-blue-500/50 hover:bg-blue-500/10 hover:text-blue-200"
                          >
                            View
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
