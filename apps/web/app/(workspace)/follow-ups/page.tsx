
"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import { createClient } from "../../../lib/supabase";

type FollowupStatus = "pending" | "completed";
type FollowupPriority = "low" | "medium" | "high";
type FilterType = "all" | "overdue" | "today" | "upcoming" | "completed";

interface Followup {
  id: string;
  customer_id: string;
  title: string;
  description: string | null;
  due_date: string;
  priority: FollowupPriority;
  status: FollowupStatus;
  created_at: string;
}

interface Customer {
  id: string;
  name: string;
  email: string;
}

interface FollowupWithCustomer extends Followup {
  customer: Customer | null;
}

const supabase = createClient();

const inputClass =
  "w-full min-w-0 rounded-xl border border-[#293950] bg-[#0B1424] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-[#64748B] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

function getLocalDateTimeValue(date: Date) {
  const offset = date.getTimezoneOffset();
  const localDate = new Date(date.getTime() - offset * 60 * 1000);
  return localDate.toISOString().slice(0, 16);
}

function formatDate(dateString: string) {
  return new Date(dateString).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function isOverdue(followup: Followup) {
  const dueDate = new Date(followup.due_date);

  return (
    followup.status === "pending" &&
    dueDate.getTime() < Date.now() &&
    dueDate.toDateString() !== new Date().toDateString()
  );
}

function isDueToday(followup: Followup) {
  return (
    followup.status === "pending" &&
    new Date(followup.due_date).toDateString() === new Date().toDateString()
  );
}

export default function FollowupsPage() {
  const [followups, setFollowups] = useState<FollowupWithCustomer[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [activeFilter, setActiveFilter] = useState<FilterType>("all");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [showModal, setShowModal] = useState(false);
  const [editingFollowup, setEditingFollowup] =
    useState<FollowupWithCustomer | null>(null);

  const [customerId, setCustomerId] = useState("");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [dueDate, setDueDate] = useState("");
  const [priority, setPriority] = useState<FollowupPriority>("medium");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const loadFollowups = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        setError("Please log in to view your follow-ups.");
        setLoading(false);
        return;
      }

      const { data: customerData, error: customerError } = await supabase
        .from("customers")
        .select("id, name, email")
        .eq("user_id", user.id)
        .order("name");

      if (customerError) throw customerError;

      const { data: followupData, error: followupError } = await supabase
        .from("customer_followups")
        .select("*")
        .eq("user_id", user.id)
        .order("due_date", { ascending: true });

      if (followupError) throw followupError;

      const customerList = (customerData || []) as Customer[];
      const customerMap = new Map(
        customerList.map((customer) => [customer.id, customer])
      );

      const combined = ((followupData || []) as Followup[]).map(
        (followup) => ({
          ...followup,
          customer: customerMap.get(followup.customer_id) || null,
        })
      );

      setCustomers(customerList);
      setFollowups(combined);
    } catch (err) {
      console.error("Error loading follow-ups:", err);
      setError("Unable to load follow-ups. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadFollowups();
  }, [loadFollowups]);

  function resetForm() {
    setCustomerId("");
    setTitle("");
    setDescription("");
    setDueDate(getLocalDateTimeValue(new Date(Date.now() + 60 * 60 * 1000)));
    setPriority("medium");
    setFormError("");
    setEditingFollowup(null);
  }

  function openCreateModal() {
    resetForm();
    setShowModal(true);
  }

  function openEditModal(followup: FollowupWithCustomer) {
    setEditingFollowup(followup);
    setCustomerId(followup.customer_id);
    setTitle(followup.title);
    setDescription(followup.description || "");
    setDueDate(getLocalDateTimeValue(new Date(followup.due_date)));
    setPriority(followup.priority);
    setFormError("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;
    setShowModal(false);
    resetForm();
  }

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFormError("");

    if (!customerId) {
      setFormError("Please select a customer.");
      return;
    }

    if (!title.trim()) {
      setFormError("Please enter a follow-up title.");
      return;
    }

    if (!dueDate) {
      setFormError("Please select a due date.");
      return;
    }

    setSaving(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Your session has expired. Please log in again.");
      }

      const payload = {
        customer_id: customerId,
        title: title.trim(),
        description: description.trim() || null,
        due_date: new Date(dueDate).toISOString(),
        priority,
      };

      if (editingFollowup) {
        const { error: updateError } = await supabase
          .from("customer_followups")
          .update(payload)
          .eq("id", editingFollowup.id)
          .eq("user_id", user.id);

        if (updateError) throw updateError;
      } else {
        const { error: insertError } = await supabase
          .from("customer_followups")
          .insert({
            ...payload,
            user_id: user.id,
            status: "pending",
          });

        if (insertError) throw insertError;
      }

      setShowModal(false);
      resetForm();
      await loadFollowups();
    } catch (err) {
      console.error("Error saving follow-up:", err);
      setFormError(
        err instanceof Error ? err.message : "Unable to save follow-up."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(followup: FollowupWithCustomer) {
    const newStatus: FollowupStatus =
      followup.status === "completed" ? "pending" : "completed";

    setUpdatingId(followup.id);

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("Please log in again.");

      const { error: updateError } = await supabase
        .from("customer_followups")
        .update({ status: newStatus })
        .eq("id", followup.id)
        .eq("user_id", user.id);

      if (updateError) throw updateError;

      setFollowups((current) =>
        current.map((item) =>
          item.id === followup.id
            ? { ...item, status: newStatus }
            : item
        )
      );
    } catch (err) {
      console.error("Error updating status:", err);
      setError("Unable to update follow-up status.");
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleDelete(followup: FollowupWithCustomer) {
    const confirmed = window.confirm(
      `Delete "${followup.title}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setUpdatingId(followup.id);
    setError("");

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (!user) throw new Error("Please log in again.");

      const { error: deleteError } = await supabase
        .from("customer_followups")
        .delete()
        .eq("id", followup.id)
        .eq("user_id", user.id);

      if (deleteError) throw deleteError;

      setFollowups((current) =>
        current.filter((item) => item.id !== followup.id)
      );
    } catch (err) {
      console.error("Error deleting follow-up:", err);
      setError("Unable to delete follow-up. Please try again.");
    } finally {
      setUpdatingId(null);
    }
  }

  const counts = useMemo(() => {
    const pending = followups.filter((item) => item.status === "pending");
    const completed = followups.filter(
      (item) => item.status === "completed"
    );

    return {
      total: followups.length,
      pending: pending.length,
      overdue: pending.filter(isOverdue).length,
      today: pending.filter(isDueToday).length,
      completed: completed.length,
    };
  }, [followups]);

  const filteredFollowups = useMemo(() => {
    let result = [...followups];

    switch (activeFilter) {
      case "overdue":
        result = result.filter(isOverdue);
        break;
      case "today":
        result = result.filter(isDueToday);
        break;
      case "upcoming":
        result = result.filter(
          (item) =>
            item.status === "pending" &&
            !isOverdue(item) &&
            !isDueToday(item)
        );
        break;
      case "completed":
        result = result.filter((item) => item.status === "completed");
        break;
      default:
        break;
    }

    const searchValue = search.trim().toLowerCase();

    if (searchValue) {
      result = result.filter((item) => {
        return (
          item.title.toLowerCase().includes(searchValue) ||
          (item.description || "").toLowerCase().includes(searchValue) ||
          (item.customer?.name || "").toLowerCase().includes(searchValue) ||
          (item.customer?.email || "").toLowerCase().includes(searchValue)
        );
      });
    }

    return result;
  }, [followups, activeFilter, search]);

  const filters: { label: string; value: FilterType; count: number }[] = [
    { label: "All", value: "all", count: counts.total },
    { label: "Overdue", value: "overdue", count: counts.overdue },
    { label: "Today", value: "today", count: counts.today },
    {
      label: "Upcoming",
      value: "upcoming",
      count: counts.pending - counts.overdue - counts.today,
    },
    { label: "Completed", value: "completed", count: counts.completed },
  ];

  function priorityClass(value: FollowupPriority) {
    switch (value) {
      case "high":
        return "border-red-500/20 bg-red-500/10 text-red-400";
      case "medium":
        return "border-amber-500/20 bg-amber-500/10 text-amber-400";
      default:
        return "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
    }
  }

  function statusLabel(followup: Followup) {
    if (followup.status === "completed") return "Completed";
    if (isOverdue(followup)) return "Overdue";
    if (isDueToday(followup)) return "Due today";
    return "Pending";
  }

  function statusClass(followup: Followup) {
    if (followup.status === "completed") {
      return "bg-emerald-500/10 text-emerald-400";
    }
    if (isOverdue(followup)) {
      return "bg-red-500/10 text-red-400";
    }
    if (isDueToday(followup)) {
      return "bg-amber-500/10 text-amber-400";
    }
    return "bg-slate-500/10 text-slate-300";
  }

  const metrics = [
    {
      label: "Total Follow-ups",
      value: counts.total,
      detail: "All recorded tasks",
      color: "blue",
      icon: "#",
    },
    {
      label: "Pending",
      value: counts.pending,
      detail: "Tasks awaiting action",
      color: "purple",
      icon: "◷",
    },
    {
      label: "Overdue",
      value: counts.overdue,
      detail: "Require your attention",
      color: "amber",
      icon: "!",
    },
    {
      label: "Completed",
      value: counts.completed,
      detail: "Successfully finished",
      color: "green",
      icon: "✓",
    },
  ];

  const metricColors: Record<string, string> = {
    blue: "border-blue-500/20 bg-blue-500/10 text-blue-400",
    purple: "border-purple-500/20 bg-purple-500/10 text-purple-400",
    amber: "border-amber-500/20 bg-amber-500/10 text-amber-400",
    green: "border-emerald-500/20 bg-emerald-500/10 text-emerald-400",
  };

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-6 lg:px-8">
      <div className="mx-auto w-full max-w-[1500px] min-w-0 space-y-6 sm:space-y-7">

        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center sm:gap-5">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
              Customer Management
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Follow-ups
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[#94A3B8]">
              Stay on top of customer conversations, reminders and deadlines.
            </p>
          </div>

          <button
            onClick={openCreateModal}
            className="inline-flex w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/30 transition hover:bg-blue-500 sm:w-auto"
          >
            <span className="text-lg leading-none">+</span>
            New Follow-up
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-300 sm:flex-row sm:items-center sm:justify-between">
            <span className="min-w-0 break-words">{error}</span>
            <button onClick={loadFollowups} className="shrink-0 self-start font-medium underline sm:self-auto">
              Retry
            </button>
          </div>
        )}

        {/* Metrics */}
        <div className="grid grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {metrics.map((metric) => (
            <div
              key={metric.label}
              className="min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition hover:border-[#3B506B] sm:p-5"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="min-w-0 text-sm font-medium text-[#A8B4C7]">
                  {metric.label}
                </p>
                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border text-sm font-semibold sm:h-9 sm:w-9 ${metricColors[metric.color]}`}
                >
                  {metric.icon}
                </div>
              </div>
              <p className="mt-3 break-words text-2xl font-semibold tracking-tight text-white sm:mt-4 sm:text-3xl">
                {metric.value}
              </p>
              <p className="mt-2 text-xs leading-5 text-[#718198]">
                {metric.detail}
              </p>
            </div>
          ))}
        </div>

        {/* Task management */}
        <section className="min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E]">
          <div className="border-b border-[#26364D] p-4 sm:p-6">
            <div className="flex min-w-0 flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div className="min-w-0">
                <h2 className="text-lg font-semibold text-white">
                  Follow-up Tasks
                </h2>
                <p className="mt-1 text-sm leading-6 text-[#8493A8]">
                  Manage and track your customer-related activities.
                </p>
              </div>

              <div className="relative w-full min-w-0 lg:max-w-sm">
                <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-[#718198]">
                  ⌕
                </span>
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search tasks or customers..."
                  className={`${inputClass} py-3 pl-10 pr-4`}
                />
              </div>
            </div>

            {/* Filters */}
            <div className="-mx-4 mt-5 overflow-x-auto px-4 pb-2 sm:-mx-6 sm:px-6">
              <div className="flex w-max min-w-full gap-2">
                {filters.map((filter) => (
                  <button
                    key={filter.value}
                    onClick={() => setActiveFilter(filter.value)}
                    className={`inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-medium transition ${
                      activeFilter === filter.value
                        ? "border border-blue-500/30 bg-blue-500/10 text-blue-300"
                        : "border border-[#293950] bg-[#17243A] text-[#94A3B8] hover:border-[#456080] hover:text-white"
                    }`}
                  >
                    {filter.label}
                    <span
                      className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                        activeFilter === filter.value
                          ? "bg-blue-500/15 text-blue-300"
                          : "bg-[#26364D] text-[#A8B4C7]"
                      }`}
                    >
                      {filter.count}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Loading */}
          {loading ? (
            <div className="flex flex-col items-center justify-center py-20">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-[#304158] border-t-blue-500" />
              <p className="mt-4 text-sm text-[#8493A8]">
                Loading follow-ups...
              </p>
            </div>
          ) : filteredFollowups.length === 0 ? (
            <div className="px-5 py-16 text-center sm:px-6 sm:py-20">
              <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-xl border border-[#304158] bg-[#17243A] text-xl text-blue-400">
                ✓
              </div>
              <h3 className="font-semibold text-white">
                {search || activeFilter !== "all"
                  ? "No matching follow-ups"
                  : "No follow-ups yet"}
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-[#8493A8]">
                {search || activeFilter !== "all"
                  ? "Try changing your search or filter."
                  : "Create your first follow-up to keep track of customer tasks."}
              </p>
              {!search && activeFilter === "all" && (
                <button
                  onClick={openCreateModal}
                  className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  Create Follow-up
                </button>
              )}
            </div>
          ) : (
            <div className="w-full min-w-0 overflow-x-auto">
              <table className="w-full min-w-[950px] text-left">
                <thead>
                  <tr className="border-b border-[#26364D] bg-[#142136] text-xs uppercase tracking-wider text-[#8292A9]">
                    <th className="px-6 py-4 font-medium">Task</th>
                    <th className="px-5 py-4 font-medium">Customer</th>
                    <th className="px-5 py-4 font-medium">Due Date</th>
                    <th className="px-5 py-4 font-medium">Priority</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-6 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>

                <tbody>
                  {filteredFollowups.map((followup) => (
                    <tr
                      key={followup.id}
                      className="border-b border-[#26364D]/70 transition last:border-0 hover:bg-[#17263B]/60"
                    >
                      <td className="px-6 py-4">
                        <p className="font-medium text-[#E5ECF5]">
                          {followup.title}
                        </p>
                        {followup.description && (
                          <p className="mt-1 max-w-xs truncate text-xs text-[#718198]">
                            {followup.description}
                          </p>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {followup.customer ? (
                          <>
                            <Link
                              href={`/customers/${followup.customer.id}`}
                              className="text-sm font-medium text-blue-400 transition hover:text-blue-300 hover:underline"
                            >
                              {followup.customer.name}
                            </Link>
                            {followup.customer.email && (
                              <p className="mt-1 text-xs text-[#718198]">
                                {followup.customer.email}
                              </p>
                            )}
                          </>
                        ) : (
                          <span className="text-sm text-[#718198]">
                            Customer unavailable
                          </span>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-5 py-4">
                        <p className="text-sm text-[#C5D0DF]">
                          {formatDate(followup.due_date)}
                        </p>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-lg border px-2.5 py-1 text-xs font-medium capitalize ${priorityClass(followup.priority)}`}
                        >
                          {followup.priority}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex rounded-lg px-2.5 py-1 text-xs font-medium ${statusClass(followup)}`}
                        >
                          {statusLabel(followup)}
                        </span>
                      </td>

                      <td className="px-6 py-4">
                        <div className="flex items-center justify-end gap-2">
                          <button
                            onClick={() => handleToggleStatus(followup)}
                            disabled={updatingId === followup.id}
                            className="rounded-lg border border-[#304158] px-3 py-2 text-xs font-medium text-[#C5D0DF] transition hover:bg-[#26364D] disabled:opacity-50"
                          >
                            {updatingId === followup.id
                              ? "..."
                              : followup.status === "completed"
                                ? "Reopen"
                                : "Complete"}
                          </button>

                          <button
                            onClick={() => openEditModal(followup)}
                            disabled={updatingId === followup.id}
                            className="rounded-lg border border-blue-500/20 px-3 py-2 text-xs font-medium text-blue-400 transition hover:bg-blue-500/10 disabled:opacity-50"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => handleDelete(followup)}
                            disabled={updatingId === followup.id}
                            className="rounded-lg border border-red-500/20 px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/10 disabled:opacity-50"
                          >
                            Delete
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          {!loading && (
            <div className="flex flex-col gap-2 border-t border-[#26364D] px-4 py-4 text-xs text-[#8493A8] sm:flex-row sm:items-center sm:justify-between sm:px-6">
              <span>
                Showing {filteredFollowups.length} of {followups.length} follow-ups
              </span>
              <span>
                {counts.pending} pending · {counts.completed} completed
              </span>
            </div>
          )}
        </section>
      </div>

      {/* Create / Edit Modal */}
      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/75 p-3 backdrop-blur-sm sm:p-4"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeModal();
          }}
        >
          <div className="my-auto flex max-h-[calc(100dvh-1.5rem)] w-full max-w-xl min-w-0 flex-col overflow-hidden rounded-2xl border border-[#304158] bg-[#111C2E] shadow-2xl shadow-black/40 sm:max-h-[calc(100dvh-2rem)]">
            <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#26364D] px-4 py-4 sm:px-6 sm:py-5">
              <div className="min-w-0">
                <div className="mb-1 text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Customer Management
                </div>
                <h2 className="text-lg font-semibold text-white sm:text-xl">
                  {editingFollowup ? "Edit Follow-up" : "Create Follow-up"}
                </h2>
                <p className="mt-1 text-xs leading-5 text-[#8493A8] sm:text-sm">
                  {editingFollowup
                    ? "Update the details of this task."
                    : "Create a task and assign it to a customer."}
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#304158] text-xl text-[#94A3B8] transition hover:bg-[#1D2E48] hover:text-white disabled:opacity-50"
                aria-label="Close modal"
              >
                ×
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-6">
              <form onSubmit={handleSubmit} className="space-y-5">
                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Customer <span className="text-red-400">*</span>
                  </label>
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    required
                    className={inputClass}
                  >
                    <option value="">Select a customer</option>
                    {customers.map((customer) => (
                      <option key={customer.id} value={customer.id}>
                        {customer.name}
                      </option>
                    ))}
                  </select>
                  {customers.length === 0 && (
                    <p className="mt-2 text-xs leading-5 text-amber-400">
                      You need to add a customer before creating a follow-up.
                    </p>
                  )}
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Task Title <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="text"
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="e.g. Call customer about proposal"
                    required
                    maxLength={150}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Description
                  </label>
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Add any additional details..."
                    rows={3}
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Due Date and Time <span className="text-red-400">*</span>
                  </label>
                  <input
                    type="datetime-local"
                    value={dueDate}
                    onChange={(e) => setDueDate(e.target.value)}
                    required
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium text-[#C5D0DF]">
                    Priority
                  </label>
                  <select
                    value={priority}
                    onChange={(e) =>
                      setPriority(e.target.value as FollowupPriority)
                    }
                    className={inputClass}
                  >
                    <option value="low">Low</option>
                    <option value="medium">Medium</option>
                    <option value="high">High</option>
                  </select>
                </div>

                {formError && (
                  <div className="break-words rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
                    {formError}
                  </div>
                )}

                <div className="flex flex-col-reverse gap-3 border-t border-[#26364D] pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    onClick={closeModal}
                    disabled={saving}
                    className="rounded-xl border border-[#304158] bg-[#17243A] px-5 py-3 text-sm font-medium text-[#C5D0DF] transition hover:bg-[#1D2E48] disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving || customers.length === 0}
                    className="rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving
                      ? "Saving..."
                      : editingFollowup
                        ? "Save Changes"
                        : "Create Follow-up"}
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
