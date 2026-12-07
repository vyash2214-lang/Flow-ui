
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

interface Expense {
  id: string;
  title: string;
  description: string | null;
  category: string;
  amount: number;
  expense_date: string;
  payment_method: string;
  created_at: string;
}

const categories = [
  "Rent",
  "Salaries",
  "Marketing",
  "Utilities",
  "Transport",
  "Software",
  "Office Supplies",
  "Maintenance",
  "Travel",
  "Other",
];

const paymentMethods = [
  "Cash",
  "Bank Transfer",
  "Credit Card",
  "Debit Card",
  "UPI",
  "Other",
];

const formatCurrency = (amount: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(amount);

const today = () => {
  const date = new Date();
  const offset = date.getTimezoneOffset();
  return new Date(date.getTime() - offset * 60000)
    .toISOString()
    .split("T")[0];
};

const initialForm = {
  title: "",
  description: "",
  category: "Other",
  amount: "",
  expense_date: today(),
  payment_method: "UPI",
};

const inputClass =
  "w-full rounded-xl border border-[#293950] bg-[#0B1424] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-[#64748B] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

const buttonSecondary =
  "rounded-xl border border-[#304158] bg-[#17243A] px-4 py-2.5 text-sm font-medium text-[#C5D0DF] transition hover:border-[#456080] hover:bg-[#1D2E48]";

export default function ExpensesPage() {
  const supabase = createClient();

  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const [dateFilter, setDateFilter] = useState("all");

  const [showModal, setShowModal] = useState(false);
  const [editingExpense, setEditingExpense] =
    useState<Expense | null>(null);

  const [form, setForm] = useState(initialForm);

  const loadExpenses = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in to view expenses.");
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("expenses")
      .select("*")
      .eq("user_id", user.id)
      .order("expense_date", { ascending: false });

    if (queryError) {
      setError(queryError.message);
    } else {
      setExpenses(data || []);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadExpenses();
  }, [loadExpenses]);

  const filteredExpenses = useMemo(() => {
    const now = new Date();
    const currentMonth =
      `${now.getFullYear()}-${String(
        now.getMonth() + 1
      ).padStart(2, "0")}`;

    return expenses.filter((expense) => {
      const matchesSearch =
        expense.title.toLowerCase().includes(search.toLowerCase()) ||
        (expense.description || "")
          .toLowerCase()
          .includes(search.toLowerCase());

      const matchesCategory =
        categoryFilter === "All" ||
        expense.category === categoryFilter;

      let matchesDate = true;

      if (dateFilter === "month") {
        matchesDate = expense.expense_date.startsWith(currentMonth);
      } else if (dateFilter === "last30") {
        const date = new Date(
          `${expense.expense_date}T00:00:00`
        );
        const cutoff = new Date();
        cutoff.setDate(cutoff.getDate() - 30);

        matchesDate = date >= cutoff && date <= now;
      }

      return matchesSearch && matchesCategory && matchesDate;
    });
  }, [expenses, search, categoryFilter, dateFilter]);

  const totalExpenses = filteredExpenses.reduce(
    (sum, expense) => sum + Number(expense.amount),
    0
  );

  const currentMonthTotal = useMemo(() => {
    const now = new Date();
    const key = `${now.getFullYear()}-${String(
      now.getMonth() + 1
    ).padStart(2, "0")}`;

    return expenses
      .filter((expense) => expense.expense_date.startsWith(key))
      .reduce(
        (sum, expense) => sum + Number(expense.amount),
        0
      );
  }, [expenses]);

  const averageExpense =
    filteredExpenses.length > 0
      ? totalExpenses / filteredExpenses.length
      : 0;

  const categoryTotals = useMemo(() => {
    const totals: Record<string, number> = {};

    filteredExpenses.forEach((expense) => {
      totals[expense.category] =
        (totals[expense.category] || 0) +
        Number(expense.amount);
    });

    return Object.entries(totals).sort(
      (a, b) => b[1] - a[1]
    );
  }, [filteredExpenses]);

  function openAddModal() {
    setEditingExpense(null);
    setForm({
      ...initialForm,
      expense_date: today(),
    });
    setError("");
    setSuccess("");
    setShowModal(true);
  }

  function openEditModal(expense: Expense) {
    setEditingExpense(expense);

    setForm({
      title: expense.title,
      description: expense.description || "",
      category: expense.category,
      amount: String(expense.amount),
      expense_date: expense.expense_date,
      payment_method: expense.payment_method,
    });

    setError("");
    setSuccess("");
    setShowModal(true);
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    setSaving(true);
    setError("");
    setSuccess("");

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Your session has expired. Please sign in again.");
      setSaving(false);
      return;
    }

    const amount = Number(form.amount);

    if (!form.title.trim()) {
      setError("Expense title is required.");
      setSaving(false);
      return;
    }

    if (!Number.isFinite(amount) || amount <= 0) {
      setError("Enter a valid expense amount.");
      setSaving(false);
      return;
    }

    const payload = {
      user_id: user.id,
      title: form.title.trim(),
      description: form.description.trim() || null,
      category: form.category,
      amount,
      expense_date: form.expense_date,
      payment_method: form.payment_method,
      updated_at: new Date().toISOString(),
    };

    let result;

    if (editingExpense) {
      result = await supabase
        .from("expenses")
        .update(payload)
        .eq("id", editingExpense.id)
        .eq("user_id", user.id);
    } else {
      result = await supabase
        .from("expenses")
        .insert(payload);
    }

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setShowModal(false);
    setForm(initialForm);
    setEditingExpense(null);

    await loadExpenses();

    setSuccess(
      editingExpense
        ? "Expense updated successfully."
        : "Expense added successfully."
    );

    setSaving(false);
  }

  async function handleDelete(expense: Expense) {
    const confirmed = window.confirm(
      `Delete "${expense.title}"? This cannot be undone.`
    );

    if (!confirmed) return;

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Please sign in again.");
      return;
    }

    const { error: deleteError } = await supabase
      .from("expenses")
      .delete()
      .eq("id", expense.id)
      .eq("user_id", user.id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSuccess("Expense deleted successfully.");
    await loadExpenses();
  }

  function exportCSV() {
    const headers = [
      "Title",
      "Category",
      "Amount",
      "Date",
      "Payment Method",
      "Description",
    ];

    const rows = filteredExpenses.map((expense) => [
      expense.title,
      expense.category,
      expense.amount,
      expense.expense_date,
      expense.payment_method,
      expense.description || "",
    ]);

    const escapeCSV = (value: unknown) =>
      `"${String(value ?? "").replace(/"/g, '""')}"`;

    const csv = [
      headers.map(escapeCSV).join(","),
      ...rows.map((row) => row.map(escapeCSV).join(",")),
    ].join("\n");

    const blob = new Blob(["\uFEFF", csv], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");

    link.href = url;
    link.download = "flow-expenses.csv";
    link.click();

    URL.revokeObjectURL(url);
  }

  const metrics = [
    {
      label: "Filtered Expenses",
      value: formatCurrency(totalExpenses),
      detail: "Based on current filters",
      color: "blue",
      icon: "₹",
    },
    {
      label: "This Month",
      value: formatCurrency(currentMonthTotal),
      detail: "Across all expense records",
      color: "purple",
      icon: "↗",
    },
    {
      label: "Total Records",
      value: filteredExpenses.length.toLocaleString("en-IN"),
      detail: "Matching expense entries",
      color: "green",
      icon: "#",
    },
    {
      label: "Average Expense",
      value: formatCurrency(averageExpense),
      detail: "Per filtered record",
      color: "amber",
      icon: "∅",
    },
  ];

  const metricColors: Record<string, string> = {
    blue: "bg-blue-500/10 text-blue-400 border-blue-500/20",
    purple: "bg-purple-500/10 text-purple-400 border-purple-500/20",
    green: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20",
    amber: "bg-amber-500/10 text-amber-400 border-amber-500/20",
  };

  return (
    <div className="min-h-screen bg-[#0B1220] px-4 py-6 text-[#E8EEF7] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-[1500px] space-y-7">

        {/* Header */}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Financial Management
            </div>
            <h1 className="text-3xl font-semibold tracking-tight text-white">
              Expenses
            </h1>
            <p className="mt-2 text-sm text-[#94A3B8]">
              Monitor spending, organize costs and manage business expenses.
            </p>
          </div>

          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500"
          >
            <span className="text-lg leading-none">+</span>
            Add Expense
          </button>
        </div>

        {/* Notifications */}
        {error && !showModal && (
          <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300">
            <span>!</span>
            {error}
          </div>
        )}

        {success && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-300">
            <span>{success}</span>
            <button
              onClick={() => setSuccess("")}
              className="text-emerald-300/70 hover:text-emerald-200"
            >
              ×
            </button>
          </div>
        )}

        {/* Metrics */}
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="group rounded-2xl border border-[#26364D] bg-[#111C2E] p-5 transition hover:border-[#3B506B]"
            >
              <div className="flex items-start justify-between">
                <p className="text-sm font-medium text-[#A8B4C7]">
                  {metric.label}
                </p>
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl border text-sm font-semibold ${metricColors[metric.color]}`}
                >
                  {metric.icon}
                </div>
              </div>
              <p className="mt-4 break-words text-2xl font-semibold tracking-tight text-white">
                {metric.value}
              </p>
              <p className="mt-2 text-xs text-[#718198]">
                {metric.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Category Breakdown */}
        <section className="rounded-2xl border border-[#26364D] bg-[#111C2E] p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Expense Breakdown
              </h2>
              <p className="mt-1 text-sm text-[#8493A8]">
                Understand where your business spending goes.
              </p>
            </div>
            <span className="rounded-lg border border-[#304158] bg-[#17243A] px-3 py-1.5 text-xs text-[#A8B4C7]">
              {categoryTotals.length} categories
            </span>
          </div>

          {categoryTotals.length === 0 ? (
            <div className="mt-8 rounded-xl border border-dashed border-[#304158] py-12 text-center">
              <div className="mx-auto mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-[#1A2A40] text-xl text-[#7D8DA5]">
                ₹
              </div>
              <p className="text-sm font-medium text-[#C5D0DF]">
                No spending data available
              </p>
              <p className="mt-1 text-xs text-[#718198]">
                Expenses will appear here once you add records.
              </p>
            </div>
          ) : (
            <div className="mt-7 grid gap-x-10 gap-y-6 lg:grid-cols-2">
              {categoryTotals.map(([category, amount]) => {
                const percentage =
                  totalExpenses > 0
                    ? (amount / totalExpenses) * 100
                    : 0;

                return (
                  <div key={category}>
                    <div className="mb-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-[#DCE5F0]">
                          {category}
                        </p>
                        <p className="mt-1 text-xs text-[#718198]">
                          {percentage.toFixed(1)}% of filtered spending
                        </p>
                      </div>
                      <p className="shrink-0 text-sm font-semibold tabular-nums text-white">
                        {formatCurrency(amount)}
                      </p>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-[#26364D]">
                      <div
                        className="h-full rounded-full bg-gradient-to-r from-blue-700 via-blue-500 to-cyan-400 transition-all duration-500"
                        style={{ width: `${percentage}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Expense Records */}
        <section className="overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E]">
          <div className="flex flex-col justify-between gap-4 border-b border-[#26364D] p-5 sm:flex-row sm:items-center sm:p-6">
            <div>
              <h2 className="text-lg font-semibold text-white">
                Expense Records
              </h2>
              <p className="mt-1 text-sm text-[#8493A8]">
                Review and manage your recorded transactions.
              </p>
            </div>

            <button
              onClick={exportCSV}
              disabled={filteredExpenses.length === 0}
              className="inline-flex items-center justify-center gap-2 rounded-xl border border-[#304158] bg-[#17243A] px-4 py-2.5 text-sm font-medium text-[#C5D0DF] transition hover:border-blue-500/40 hover:bg-blue-500/10 hover:text-blue-300 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <span>↓</span>
              Export CSV
            </button>
          </div>

          {/* Filters */}
          <div className="grid gap-3 border-b border-[#26364D] p-5 sm:grid-cols-2 lg:grid-cols-3 sm:p-6">
            <div className="relative">
              <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#718198]">
                ⌕
              </span>
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search expenses..."
                className={`${inputClass} pl-10`}
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className={inputClass}
            >
              <option value="All">All categories</option>
              {categories.map((category) => (
                <option key={category} value={category}>
                  {category}
                </option>
              ))}
            </select>

            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className={inputClass}
            >
              <option value="all">All dates</option>
              <option value="month">This month</option>
              <option value="last30">Last 30 days</option>
            </select>
          </div>

          {/* Table */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#304158] border-t-blue-500" />
              <p className="mt-4 text-sm text-[#8493A8]">
                Loading expenses...
              </p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#26364D] bg-[#142136] text-xs uppercase tracking-wider text-[#8292A9]">
                      <th className="px-6 py-4 font-medium">Expense</th>
                      <th className="px-5 py-4 font-medium">Category</th>
                      <th className="px-5 py-4 font-medium">Date</th>
                      <th className="px-5 py-4 font-medium">Payment</th>
                      <th className="px-5 py-4 font-medium">Amount</th>
                      <th className="px-6 py-4 text-right font-medium">Actions</th>
                    </tr>
                  </thead>

                  <tbody>
                    {filteredExpenses.map((expense) => (
                      <tr
                        key={expense.id}
                        className="border-b border-[#26364D]/70 transition last:border-0 hover:bg-[#17263B]/60"
                      >
                        <td className="px-6 py-4">
                          <p className="font-medium text-[#E5ECF5]">
                            {expense.title}
                          </p>
                          {expense.description && (
                            <p className="mt-1 max-w-xs truncate text-xs text-[#718198]">
                              {expense.description}
                            </p>
                          )}
                        </td>

                        <td className="px-5 py-4">
                          <span className="inline-flex rounded-lg border border-blue-500/15 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-300">
                            {expense.category}
                          </span>
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-[#A8B4C7]">
                          {new Date(
                            `${expense.expense_date}T00:00:00`
                          ).toLocaleDateString("en-IN")}
                        </td>

                        <td className="px-5 py-4 text-[#A8B4C7]">
                          {expense.payment_method}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 font-semibold tabular-nums text-white">
                          {formatCurrency(Number(expense.amount))}
                        </td>

                        <td className="px-6 py-4">
                          <div className="flex justify-end gap-4">
                            <button
                              onClick={() => openEditModal(expense)}
                              className="text-xs font-medium text-blue-400 transition hover:text-blue-300"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleDelete(expense)}
                              className="text-xs font-medium text-red-400 transition hover:text-red-300"
                            >
                              Delete
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}

                    {filteredExpenses.length === 0 && (
                      <tr>
                        <td colSpan={6} className="px-6 py-20 text-center">
                          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl border border-[#304158] bg-[#17243A] text-xl text-[#8493A8]">
                            ₹
                          </div>
                          <p className="text-sm font-medium text-[#DCE5F0]">
                            No expenses found
                          </p>
                          <p className="mt-1 text-xs text-[#718198]">
                            Try adjusting your filters or add a new expense.
                          </p>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#26364D] px-5 py-4 text-xs text-[#8493A8] sm:px-6">
                <span>
                  Showing {filteredExpenses.length} of {expenses.length} expenses
                </span>
                <span>
                  Total: <strong className="font-semibold text-[#DCE5F0]">{formatCurrency(totalExpenses)}</strong>
                </span>
              </div>
            </>
          )}
        </section>
      </div>

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-4 backdrop-blur-sm">
          <div className="my-auto w-full max-w-xl overflow-hidden rounded-2xl border border-[#304158] bg-[#111C2E] shadow-2xl shadow-black/40">
            <div className="flex items-center justify-between border-b border-[#26364D] px-6 py-5">
              <div>
                <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Expense Management
                </div>
                <h2 className="text-xl font-semibold text-white">
                  {editingExpense ? "Edit Expense" : "Add Expense"}
                </h2>
                <p className="mt-1 text-sm text-[#8493A8]">
                  Enter your business expense details.
                </p>
              </div>

              <button
                onClick={() => setShowModal(false)}
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#304158] text-xl text-[#94A3B8] transition hover:bg-[#1D2E48] hover:text-white"
              >
                ×
              </button>
            </div>

            <div className="max-h-[75vh] overflow-y-auto p-6">
              {error && (
                <div className="mb-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Expense Title <span className="text-red-400">*</span>
                  </label>
                  <input
                    required
                    value={form.title}
                    onChange={(e) =>
                      setForm({ ...form, title: e.target.value })
                    }
                    placeholder="e.g. Office electricity bill"
                    className={inputClass}
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                      Amount <span className="text-red-400">*</span>
                    </label>
                    <input
                      required
                      type="number"
                      min="0.01"
                      step="0.01"
                      value={form.amount}
                      onChange={(e) =>
                        setForm({ ...form, amount: e.target.value })
                      }
                      placeholder="0.00"
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                      Expense Date <span className="text-red-400">*</span>
                    </label>
                    <input
                      required
                      type="date"
                      value={form.expense_date}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          expense_date: e.target.value,
                        })
                      }
                      className={inputClass}
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                      Category <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={form.category}
                      onChange={(e) =>
                        setForm({ ...form, category: e.target.value })
                      }
                      className={inputClass}
                    >
                      {categories.map((category) => (
                        <option key={category} value={category}>
                          {category}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                      Payment Method <span className="text-red-400">*</span>
                    </label>
                    <select
                      value={form.payment_method}
                      onChange={(e) =>
                        setForm({
                          ...form,
                          payment_method: e.target.value,
                        })
                      }
                      className={inputClass}
                    >
                      {paymentMethods.map((method) => (
                        <option key={method} value={method}>
                          {method}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    value={form.description}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        description: e.target.value,
                      })
                    }
                    placeholder="Optional additional details..."
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="flex flex-col-reverse gap-3 border-t border-[#26364D] pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={() => setShowModal(false)}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving
                      ? "Saving..."
                      : editingExpense
                        ? "Save Changes"
                        : "Add Expense"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
