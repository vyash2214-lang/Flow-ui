
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { createClient } from "../../../../lib/supabase";

interface Customer {
  id: string;
  user_id: string;
  name: string;
  email: string;
  country: string;
  created_at: string;
  updated_at: string;
}

interface CustomerActivity {
  id: string;
  activity_type: string;
  description: string;
  created_at: string;
}

interface CustomerNote {
  id: string;
  content: string;
  created_at: string;
  updated_at: string;
}

interface CustomerFollowup {
  id: string;
  title: string;
  description: string;
  due_date: string;
  priority: "low" | "medium" | "high";
  status: "pending" | "completed";
  created_at: string;
  updated_at: string;
}

interface CustomerOrder {
  id: string;
  order_number: number | string | null;
  order_date: string;
  status: string;
  currency_code: string | null;
  order_items: {
    quantity: number;
    unit_price: number;
  }[];
}

const inputClass =
  "w-full rounded-xl border border-[#26364d] bg-[#0b1424] px-4 py-3 text-sm text-[#e8edf5] outline-none transition placeholder:text-[#64748b] focus:border-blue-500 focus:ring-2 focus:ring-blue-500/15";

const buttonPrimary =
  "rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-50";

const buttonSecondary =
  "rounded-xl border border-[#2a3b54] bg-[#172337] px-4 py-2.5 text-sm font-medium text-[#cbd5e1] transition hover:border-blue-500/50 hover:bg-[#1c2c43]";

function formatDate(value: string) {
  if (!value) return "—";

  return new Date(value).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatDateTime(value: string) {
  if (!value) return "—";

  return new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCurrency(value: number, currency = "INR") {
  try {
    return new Intl.NumberFormat("en-IN", {
      style: "currency",
      currency: currency || "INR",
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${currency || "INR"} ${value.toFixed(2)}`;
  }
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || "")
    .join("");
}

function isOverdue(followup: CustomerFollowup) {
  return (
    followup.status === "pending" &&
    new Date(followup.due_date).getTime() < Date.now()
  );
}

function toLocalDateTimeInput(dateString: string) {
  const date = new Date(dateString);
  const offset = date.getTimezoneOffset() * 60000;

  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function StatusBadge({ status }: { status: string }) {
  const normalized = status.toLowerCase();

  let styles = "border-slate-500/20 bg-slate-500/10 text-slate-300";

  if (
    normalized.includes("deliver") ||
    normalized.includes("complete") ||
    normalized === "paid"
  ) {
    styles = "border-emerald-500/20 bg-emerald-500/10 text-emerald-400";
  } else if (
    normalized.includes("cancel") ||
    normalized.includes("overdue")
  ) {
    styles = "border-red-500/20 bg-red-500/10 text-red-400";
  } else if (
    normalized.includes("pending") ||
    normalized.includes("placed") ||
    normalized.includes("confirm")
  ) {
    styles = "border-amber-500/20 bg-amber-500/10 text-amber-400";
  }

  return (
    <span
      className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-medium capitalize ${styles}`}
    >
      {status.replaceAll("_", " ")}
    </span>
  );
}

export default function CustomerProfilePage() {
  const supabase = useMemo(() => createClient(), []);
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const customerId = params.id;

  const [userId, setUserId] = useState("");

  const [customer, setCustomer] = useState<Customer | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [customerOrders, setCustomerOrders] = useState<CustomerOrder[]>([]);
  const [ordersLoading, setOrdersLoading] = useState(true);
  const [ordersError, setOrdersError] = useState("");

  const [activities, setActivities] = useState<CustomerActivity[]>([]);
  const [activityLoading, setActivityLoading] = useState(true);
  const [activityError, setActivityError] = useState("");

  const [notes, setNotes] = useState<CustomerNote[]>([]);
  const [notesLoading, setNotesLoading] = useState(true);
  const [noteContent, setNoteContent] = useState("");
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteSaving, setNoteSaving] = useState(false);
  const [noteError, setNoteError] = useState("");

  const [followups, setFollowups] = useState<CustomerFollowup[]>([]);
  const [followupsLoading, setFollowupsLoading] = useState(true);
  const [followupTitle, setFollowupTitle] = useState("");
  const [followupDescription, setFollowupDescription] = useState("");
  const [followupDueDate, setFollowupDueDate] = useState("");
  const [followupPriority, setFollowupPriority] = useState<
    "low" | "medium" | "high"
  >("medium");
  const [editingFollowupId, setEditingFollowupId] = useState<string | null>(
    null
  );
  const [followupSaving, setFollowupSaving] = useState(false);
  const [followupError, setFollowupError] = useState("");

  const [editingCustomer, setEditingCustomer] = useState(false);
  const [editName, setEditName] = useState("");
  const [editEmail, setEditEmail] = useState("");
  const [editCountry, setEditCountry] = useState("");
  const [customerSaving, setCustomerSaving] = useState(false);
  const [customerSavingError, setCustomerSavingError] = useState("");

  const [deletingCustomer, setDeletingCustomer] = useState(false);
  const [deletingNoteId, setDeletingNoteId] = useState<string | null>(null);
  const [deletingFollowupId, setDeletingFollowupId] = useState<string | null>(
    null
  );

  const loadCustomer = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Your session could not be verified. Please sign in again.");
      setLoading(false);
      return;
    }

    setUserId(user.id);

    const { data, error: customerError } = await supabase
      .from("customers")
      .select(
        "id, user_id, name, email, country, created_at, updated_at"
      )
      .eq("id", customerId)
      .eq("user_id", user.id)
      .single();

    if (customerError || !data) {
      setError("Customer not found or you do not have permission to view it.");
      setCustomer(null);
      setLoading(false);
      return;
    }

    const customerData = data as Customer;

    setCustomer(customerData);
    setEditName(customerData.name || "");
    setEditEmail(customerData.email || "");
    setEditCountry(customerData.country || "");
    setLoading(false);
  }, [customerId, supabase]);

  const loadOrders = useCallback(async () => {
    setOrdersLoading(true);
    setOrdersError("");

    const { data, error: queryError } = await supabase
      .from("orders")
      .select(
        `
          id,
          order_number,
          order_date,
          status,
          currency_code,
          order_items (
            quantity,
            unit_price
          )
        `
      )
      .eq("customer_id", customerId)
      .eq("user_id", userId)
      .order("order_date", { ascending: false });

    if (queryError) {
      setOrdersError(queryError.message);
      setCustomerOrders([]);
    } else {
      setCustomerOrders((data || []) as unknown as CustomerOrder[]);
    }

    setOrdersLoading(false);
  }, [customerId, supabase, userId]);

  const loadActivities = useCallback(async () => {
    setActivityLoading(true);
    setActivityError("");

    const { data, error: queryError } = await supabase
      .from("customer_activities")
      .select("id, activity_type, description, created_at")
      .eq("customer_id", customerId)
      .eq("user_id", userId)
      .order("created_at", { ascending: false });

    if (queryError) {
      setActivityError(queryError.message);
      setActivities([]);
    } else {
      setActivities((data || []) as CustomerActivity[]);
    }

    setActivityLoading(false);
  }, [customerId, supabase, userId]);

  const loadNotes = useCallback(async () => {
    setNotesLoading(true);
    setNoteError("");

    const { data, error: queryError } = await supabase
      .from("customer_notes")
      .select("id, content, created_at, updated_at")
      .eq("customer_id", customerId)
      .eq("user_id", userId)
      .order("updated_at", { ascending: false });

    if (queryError) {
      setNoteError(queryError.message);
      setNotes([]);
    } else {
      setNotes((data || []) as CustomerNote[]);
    }

    setNotesLoading(false);
  }, [customerId, supabase, userId]);

  const loadFollowups = useCallback(async () => {
    setFollowupsLoading(true);
    setFollowupError("");

    const { data, error: queryError } = await supabase
      .from("customer_followups")
      .select("*")
      .eq("customer_id", customerId)
      .eq("user_id", userId)
      .order("due_date", { ascending: true });

    if (queryError) {
      setFollowupError(queryError.message);
      setFollowups([]);
    } else {
      setFollowups((data || []) as CustomerFollowup[]);
    }

    setFollowupsLoading(false);
  }, [customerId, supabase, userId]);

  useEffect(() => {
    loadCustomer();
  }, [loadCustomer]);

  useEffect(() => {
    if (!userId) return;

    loadOrders();
    loadActivities();
    loadNotes();
    loadFollowups();
  }, [userId, loadOrders, loadActivities, loadNotes, loadFollowups]);

  const logActivity = async (type: string, description: string) => {
    if (!userId) return;

    const { error: insertError } = await supabase
      .from("customer_activities")
      .insert({
        user_id: userId,
        customer_id: customerId,
        activity_type: type,
        description,
      });

    if (!insertError) {
      loadActivities();
    }
  };

  const saveCustomer = async () => {
    if (!customer) return;

    if (!editName.trim()) {
      setCustomerSavingError("Customer name is required.");
      return;
    }

    setCustomerSaving(true);
    setCustomerSavingError("");

    const { data, error: updateError } = await supabase
      .from("customers")
      .update({
        name: editName.trim(),
        email: editEmail.trim(),
        country: editCountry.trim(),
      })
      .eq("id", customerId)
      .eq("user_id", userId)
      .select(
        "id, user_id, name, email, country, created_at, updated_at"
      )
      .single();

    if (updateError) {
      setCustomerSavingError(updateError.message);
    } else if (data) {
      setCustomer(data as Customer);
      setEditingCustomer(false);
      await logActivity("customer_updated", "Customer information was updated.");
    }

    setCustomerSaving(false);
  };

  const deleteCustomer = async () => {
    if (!customer) return;

    const confirmed = window.confirm(
      `Delete ${customer.name}? This action cannot be undone.`
    );

    if (!confirmed) return;

    setDeletingCustomer(true);

    const { error: deleteError } = await supabase
      .from("customers")
      .delete()
      .eq("id", customerId)
      .eq("user_id", userId);

    if (deleteError) {
      setError(deleteError.message);
      setDeletingCustomer(false);
      return;
    }

    router.push("/customers");
    router.refresh();
  };

  const saveNote = async () => {
    if (!noteContent.trim()) {
      setNoteError("Write something before saving.");
      return;
    }

    setNoteSaving(true);
    setNoteError("");

    if (editingNoteId) {
      const { error: updateError } = await supabase
        .from("customer_notes")
        .update({
          content: noteContent.trim(),
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingNoteId)
        .eq("customer_id", customerId)
        .eq("user_id", userId);

      if (updateError) {
        setNoteError(updateError.message);
      } else {
        setNoteContent("");
        setEditingNoteId(null);
        await loadNotes();
        await logActivity("note_updated", "A customer note was updated.");
      }
    } else {
      const { error: insertError } = await supabase
        .from("customer_notes")
        .insert({
          user_id: userId,
          customer_id: customerId,
          content: noteContent.trim(),
        });

      if (insertError) {
        setNoteError(insertError.message);
      } else {
        setNoteContent("");
        await loadNotes();
        await logActivity("note_added", "A new customer note was added.");
      }
    }

    setNoteSaving(false);
  };

  const editNote = (note: CustomerNote) => {
    setEditingNoteId(note.id);
    setNoteContent(note.content);
    setNoteError("");
  };

  const cancelNoteEdit = () => {
    setEditingNoteId(null);
    setNoteContent("");
    setNoteError("");
  };

  const deleteNote = async (noteId: string) => {
    if (!window.confirm("Delete this note?")) return;

    setDeletingNoteId(noteId);

    const { error: deleteError } = await supabase
      .from("customer_notes")
      .delete()
      .eq("id", noteId)
      .eq("customer_id", customerId)
      .eq("user_id", userId);

    if (deleteError) {
      setNoteError(deleteError.message);
    } else {
      await loadNotes();
      await logActivity("note_deleted", "A customer note was deleted.");
    }

    setDeletingNoteId(null);
  };

  const resetFollowupForm = () => {
    setFollowupTitle("");
    setFollowupDescription("");
    setFollowupDueDate("");
    setFollowupPriority("medium");
    setEditingFollowupId(null);
    setFollowupError("");
  };

  const editFollowup = (followup: CustomerFollowup) => {
    setEditingFollowupId(followup.id);
    setFollowupTitle(followup.title);
    setFollowupDescription(followup.description || "");
    setFollowupDueDate(
      followup.due_date ? toLocalDateTimeInput(followup.due_date) : ""
    );
    setFollowupPriority(followup.priority);
    setFollowupError("");
  };

  const saveFollowup = async () => {
    if (!followupTitle.trim()) {
      setFollowupError("Follow-up title is required.");
      return;
    }

    if (!followupDueDate) {
      setFollowupError("Please select a due date.");
      return;
    }

    setFollowupSaving(true);
    setFollowupError("");

    const payload = {
      title: followupTitle.trim(),
      description: followupDescription.trim(),
      due_date: new Date(followupDueDate).toISOString(),
      priority: followupPriority,
      updated_at: new Date().toISOString(),
    };

    if (editingFollowupId) {
      const { error: updateError } = await supabase
        .from("customer_followups")
        .update(payload)
        .eq("id", editingFollowupId)
        .eq("customer_id", customerId)
        .eq("user_id", userId);

      if (updateError) {
        setFollowupError(updateError.message);
      } else {
        resetFollowupForm();
        await loadFollowups();
        await logActivity("followup_updated", "A customer follow-up was updated.");
      }
    } else {
      const { error: insertError } = await supabase
        .from("customer_followups")
        .insert({
          ...payload,
          user_id: userId,
          customer_id: customerId,
          status: "pending",
        });

      if (insertError) {
        setFollowupError(insertError.message);
      } else {
        resetFollowupForm();
        await loadFollowups();
        await logActivity("followup_created", "A new customer follow-up was created.");
      }
    }

    setFollowupSaving(false);
  };

  const toggleFollowup = async (followup: CustomerFollowup) => {
    const nextStatus =
      followup.status === "completed" ? "pending" : "completed";

    const { error: updateError } = await supabase
      .from("customer_followups")
      .update({
        status: nextStatus,
        updated_at: new Date().toISOString(),
      })
      .eq("id", followup.id)
      .eq("customer_id", customerId)
      .eq("user_id", userId);

    if (updateError) {
      setFollowupError(updateError.message);
      return;
    }

    await loadFollowups();
    await logActivity(
      "followup_status_changed",
      `Follow-up "${followup.title}" was marked ${nextStatus}.`
    );
  };

  const deleteFollowup = async (followupId: string) => {
    if (!window.confirm("Delete this follow-up?")) return;

    setDeletingFollowupId(followupId);

    const { error: deleteError } = await supabase
      .from("customer_followups")
      .delete()
      .eq("id", followupId)
      .eq("customer_id", customerId)
      .eq("user_id", userId);

    if (deleteError) {
      setFollowupError(deleteError.message);
    } else {
      await loadFollowups();
      await logActivity("followup_deleted", "A customer follow-up was deleted.");
    }

    setDeletingFollowupId(null);
  };

  const orderTotal = (order: CustomerOrder) =>
    (order.order_items || []).reduce(
      (sum, item) =>
        sum + Number(item.quantity || 0) * Number(item.unit_price || 0),
      0
    );

  const totalSpent = customerOrders.reduce(
    (sum, order) => sum + orderTotal(order),
    0
  );

  const completedFollowups = followups.filter(
    (item) => item.status === "completed"
  ).length;

  const pendingFollowups = followups.filter(
    (item) => item.status === "pending"
  ).length;

  const overdueFollowups = followups.filter(isOverdue).length;

  const averageOrderValue =
    customerOrders.length > 0 ? totalSpent / customerOrders.length : 0;

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="flex items-center gap-3 text-sm text-slate-400">
          <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-500 border-t-transparent" />
          Loading customer profile...
        </div>
      </div>
    );
  }

  if (!customer) {
    return (
      <div className="mx-auto max-w-3xl py-20 text-center">
        <div className="mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-2xl border border-red-500/20 bg-red-500/10 text-2xl text-red-400">
          !
        </div>
        <h2 className="text-xl font-semibold text-white">
          Unable to load customer
        </h2>
        <p className="mt-2 text-sm text-slate-400">
          {error || "This customer could not be found."}
        </p>
        <Link href="/customers" className={`${buttonSecondary} mt-6 inline-flex`}>
          Back to customers
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[1500px] space-y-7 pb-12">
      {/* Header */}
      <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
        <div>
          <div className="mb-3 flex items-center gap-2 text-sm text-slate-500">
            <Link
              href="/customers"
              className="transition hover:text-blue-400"
            >
              Customers
            </Link>
            <span>/</span>
            <span className="text-slate-300">Customer profile</span>
          </div>

          <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
            Customer Profile
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            View customer information, purchases, notes and follow-ups.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link href="/customers" className={buttonSecondary}>
            ← Back
          </Link>
          <button
            onClick={() => {
              setEditingCustomer(!editingCustomer);
              setCustomerSavingError("");
            }}
            className={buttonSecondary}
          >
            {editingCustomer ? "Cancel editing" : "Edit customer"}
          </button>
          <button
            onClick={deleteCustomer}
            disabled={deletingCustomer}
            className="rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/20 disabled:opacity-50"
          >
            {deletingCustomer ? "Deleting..." : "Delete"}
          </button>
        </div>
      </div>

      {/* Customer identity */}
      <section className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5 sm:p-7">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex h-20 w-20 shrink-0 items-center justify-center rounded-2xl border border-blue-400/20 bg-gradient-to-br from-blue-600/30 to-indigo-600/20 text-2xl font-bold text-blue-300">
            {getInitials(customer.name)}
          </div>

          <div className="min-w-0 flex-1">
            <h2 className="truncate text-2xl font-bold text-white">
              {customer.name}
            </h2>
            <p className="mt-1 break-all text-sm text-slate-400">
              {customer.email || "No email address"}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-500">
              <span className="rounded-lg border border-[#2a3b54] bg-[#172337] px-2.5 py-1.5">
                {customer.country || "Country not specified"}
              </span>
              <span>Customer since {formatDate(customer.created_at)}</span>
            </div>
          </div>
        </div>

        {editingCustomer && (
          <div className="mt-7 border-t border-[#26364d] pt-6">
            <h3 className="mb-4 text-sm font-semibold text-white">
              Edit customer information
            </h3>

            <div className="grid gap-4 md:grid-cols-3">
              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Full name
                </label>
                <input
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className={inputClass}
                  placeholder="Customer name"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Email address
                </label>
                <input
                  type="email"
                  value={editEmail}
                  onChange={(e) => setEditEmail(e.target.value)}
                  className={inputClass}
                  placeholder="customer@example.com"
                />
              </div>

              <div>
                <label className="mb-2 block text-xs font-medium text-slate-400">
                  Country
                </label>
                <input
                  value={editCountry}
                  onChange={(e) => setEditCountry(e.target.value)}
                  className={inputClass}
                  placeholder="Country"
                />
              </div>
            </div>

            {customerSavingError && (
              <p className="mt-3 text-sm text-red-400">
                {customerSavingError}
              </p>
            )}

            <div className="mt-5 flex gap-2">
              <button
                onClick={saveCustomer}
                disabled={customerSaving}
                className={buttonPrimary}
              >
                {customerSaving ? "Saving..." : "Save changes"}
              </button>
              <button
                onClick={() => {
                  setEditingCustomer(false);
                  setEditName(customer.name);
                  setEditEmail(customer.email || "");
                  setEditCountry(customer.country || "");
                  setCustomerSavingError("");
                }}
                className={buttonSecondary}
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Analytics */}
      <section>
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Customer overview
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Purchase and follow-up performance
            </p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <div className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Total orders</span>
              <span className="rounded-lg bg-blue-500/10 px-2.5 py-2 text-blue-400">
                ↗
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold text-white">
              {ordersLoading ? "—" : customerOrders.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Orders placed by this customer
            </p>
          </div>

          <div className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Total spent</span>
              <span className="rounded-lg bg-emerald-500/10 px-2.5 py-2 text-emerald-400">
                ₹
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold text-white">
              {ordersLoading
                ? "—"
                : formatCurrency(totalSpent, customerOrders[0]?.currency_code || "INR")}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Calculated from order items
            </p>
          </div>

          <div className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Average order</span>
              <span className="rounded-lg bg-purple-500/10 px-2.5 py-2 text-purple-400">
                ◈
              </span>
            </div>
            <p className="mt-4 text-2xl font-bold text-white">
              {ordersLoading
                ? "—"
                : formatCurrency(
                    averageOrderValue,
                    customerOrders[0]?.currency_code || "INR"
                  )}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Average value per order
            </p>
          </div>

          <div className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-slate-400">Pending follow-ups</span>
              <span className="rounded-lg bg-amber-500/10 px-2.5 py-2 text-amber-400">
                ◷
              </span>
            </div>
            <p className="mt-4 text-3xl font-bold text-white">
              {followupsLoading ? "—" : pendingFollowups}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {followupsLoading ? "Loading..." : `${overdueFollowups} overdue`}
            </p>
          </div>
        </div>
      </section>

      {/* Main content */}
      <div className="grid items-start gap-6 xl:grid-cols-[1.35fr_0.85fr]">
        <div className="space-y-6">
          {/* Orders */}
          <section className="overflow-hidden rounded-2xl border border-[#26364d] bg-[#111c2e]">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#26364d] p-5">
              <div>
                <h2 className="font-semibold text-white">Purchase history</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Recent orders from this customer
                </p>
              </div>
              <Link
                href="/orders"
                className="text-xs font-semibold text-blue-400 transition hover:text-blue-300"
              >
                View all orders →
              </Link>
            </div>

            {ordersLoading ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Loading orders...
              </div>
            ) : ordersError ? (
              <div className="p-5 text-sm text-red-400">
                Unable to load orders: {ordersError}
              </div>
            ) : customerOrders.length === 0 ? (
              <div className="p-9 text-center">
                <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-[#172337] text-xl text-slate-400">
                  ▤
                </div>
                <p className="text-sm font-medium text-slate-300">
                  No orders yet
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Orders associated with this customer will appear here.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[550px] text-left text-sm">
                  <thead className="bg-[#0d1727] text-xs uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-5 py-3 font-medium">Order</th>
                      <th className="px-5 py-3 font-medium">Date</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 text-right font-medium">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#26364d]">
                    {customerOrders.map((order) => (
                      <tr
                        key={order.id}
                        className="transition hover:bg-[#172337]/60"
                      >
                        <td className="px-5 py-4">
                          <Link
                            href={`/orders/${order.id}`}
                            className="font-semibold text-blue-400 hover:text-blue-300"
                          >
                            #{order.order_number ?? order.id.slice(0, 8)}
                          </Link>
                        </td>
                        <td className="px-5 py-4 text-slate-400">
                          {formatDate(order.order_date)}
                        </td>
                        <td className="px-5 py-4">
                          <StatusBadge status={order.status} />
                        </td>
                        <td className="px-5 py-4 text-right font-medium text-white">
                          {formatCurrency(
                            orderTotal(order),
                            order.currency_code || "INR"
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Notes */}
          <section className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5 sm:p-6">
            <div className="mb-5 flex items-center justify-between">
              <div>
                <h2 className="font-semibold text-white">Customer notes</h2>
                <p className="mt-1 text-xs text-slate-500">
                  Keep track of important customer information
                </p>
              </div>
              <span className="rounded-lg bg-blue-500/10 px-3 py-1.5 text-xs font-semibold text-blue-400">
                {notes.length} notes
              </span>
            </div>

            <div className="space-y-3">
              <textarea
                value={noteContent}
                onChange={(e) => setNoteContent(e.target.value)}
                rows={3}
                className={inputClass}
                placeholder="Write a note about this customer..."
              />

              {noteError && (
                <p className="text-xs text-red-400">{noteError}</p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={saveNote}
                  disabled={noteSaving || !noteContent.trim()}
                  className={buttonPrimary}
                >
                  {noteSaving
                    ? "Saving..."
                    : editingNoteId
                      ? "Update note"
                      : "Add note"}
                </button>
                {editingNoteId && (
                  <button onClick={cancelNoteEdit} className={buttonSecondary}>
                    Cancel
                  </button>
                )}
              </div>
            </div>

            <div className="mt-6 space-y-3">
              {notesLoading ? (
                <p className="py-5 text-center text-sm text-slate-500">
                  Loading notes...
                </p>
              ) : notes.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#2a3b54] p-6 text-center">
                  <p className="text-sm text-slate-400">No notes added yet</p>
                  <p className="mt-1 text-xs text-slate-500">
                    Your notes will be saved to this customer's profile.
                  </p>
                </div>
              ) : (
                notes.map((note) => (
                  <div
                    key={note.id}
                    className="rounded-xl border border-[#26364d] bg-[#0d1727] p-4"
                  >
                    <p className="whitespace-pre-wrap break-words text-sm leading-6 text-slate-300">
                      {note.content}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#26364d] pt-3">
                      <span className="text-xs text-slate-500">
                        Updated {formatDateTime(note.updated_at)}
                      </span>
                      <div className="flex gap-3">
                        <button
                          onClick={() => editNote(note)}
                          className="text-xs font-medium text-blue-400 hover:text-blue-300"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => deleteNote(note.id)}
                          disabled={deletingNoteId === note.id}
                          className="text-xs font-medium text-red-400 hover:text-red-300 disabled:opacity-50"
                        >
                          {deletingNoteId === note.id ? "Deleting..." : "Delete"}
                        </button>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        </div>

        <div className="space-y-6">
          {/* Follow-ups */}
          <section className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="font-semibold text-white">Follow-ups</h2>
              <p className="mt-1 text-xs text-slate-500">
                Schedule and manage customer follow-ups
              </p>
            </div>

            <div className="mb-5 grid grid-cols-3 gap-2">
              <div className="rounded-xl border border-amber-500/15 bg-amber-500/5 p-3">
                <p className="text-xl font-bold text-amber-400">
                  {pendingFollowups}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Pending</p>
              </div>
              <div className="rounded-xl border border-red-500/15 bg-red-500/5 p-3">
                <p className="text-xl font-bold text-red-400">
                  {overdueFollowups}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Overdue</p>
              </div>
              <div className="rounded-xl border border-emerald-500/15 bg-emerald-500/5 p-3">
                <p className="text-xl font-bold text-emerald-400">
                  {completedFollowups}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">Completed</p>
              </div>
            </div>

            <div className="space-y-3 rounded-xl border border-[#26364d] bg-[#0d1727] p-4">
              <h3 className="text-sm font-semibold text-white">
                {editingFollowupId ? "Edit follow-up" : "Create follow-up"}
              </h3>

              <input
                value={followupTitle}
                onChange={(e) => setFollowupTitle(e.target.value)}
                className={inputClass}
                placeholder="Follow-up title"
              />

              <textarea
                value={followupDescription}
                onChange={(e) => setFollowupDescription(e.target.value)}
                rows={2}
                className={inputClass}
                placeholder="Description (optional)"
              />

              <div>
                <label className="mb-2 block text-xs text-slate-400">
                  Due date and time
                </label>
                <input
                  type="datetime-local"
                  value={followupDueDate}
                  onChange={(e) => setFollowupDueDate(e.target.value)}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="mb-2 block text-xs text-slate-400">
                  Priority
                </label>
                <select
                  value={followupPriority}
                  onChange={(e) =>
                    setFollowupPriority(
                      e.target.value as "low" | "medium" | "high"
                    )
                  }
                  className={inputClass}
                >
                  <option value="low">Low</option>
                  <option value="medium">Medium</option>
                  <option value="high">High</option>
                </select>
              </div>

              {followupError && (
                <p className="text-xs text-red-400">{followupError}</p>
              )}

              <div className="flex flex-wrap gap-2">
                <button
                  onClick={saveFollowup}
                  disabled={followupSaving}
                  className={buttonPrimary}
                >
                  {followupSaving
                    ? "Saving..."
                    : editingFollowupId
                      ? "Update follow-up"
                      : "Add follow-up"}
                </button>

                {editingFollowupId && (
                  <button
                    onClick={resetFollowupForm}
                    className={buttonSecondary}
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>

            <div className="mt-5 space-y-3">
              {followupsLoading ? (
                <p className="py-5 text-center text-sm text-slate-500">
                  Loading follow-ups...
                </p>
              ) : followups.length === 0 ? (
                <div className="rounded-xl border border-dashed border-[#2a3b54] p-6 text-center">
                  <p className="text-sm text-slate-400">
                    No follow-ups scheduled
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Create one above to stay on top of customer communication.
                  </p>
                </div>
              ) : (
                followups.map((followup) => (
                  <div
                    key={followup.id}
                    className={`rounded-xl border p-4 ${
                      followup.status === "completed"
                        ? "border-emerald-500/15 bg-emerald-500/[0.03]"
                        : isOverdue(followup)
                          ? "border-red-500/20 bg-red-500/[0.03]"
                          : "border-[#26364d] bg-[#0d1727]"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <button
                        onClick={() => toggleFollowup(followup)}
                        title={
                          followup.status === "completed"
                            ? "Reopen follow-up"
                            : "Mark as completed"
                        }
                        className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs transition ${
                          followup.status === "completed"
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : "border-slate-600 text-transparent hover:border-blue-400"
                        }`}
                      >
                        ✓
                      </button>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3
                            className={`break-words text-sm font-semibold ${
                              followup.status === "completed"
                                ? "text-slate-500 line-through"
                                : "text-slate-200"
                            }`}
                          >
                            {followup.title}
                          </h3>

                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                              followup.priority === "high"
                                ? "bg-red-500/10 text-red-400"
                                : followup.priority === "medium"
                                  ? "bg-amber-500/10 text-amber-400"
                                  : "bg-slate-500/10 text-slate-400"
                            }`}
                          >
                            {followup.priority}
                          </span>
                        </div>

                        {followup.description && (
                          <p className="mt-2 whitespace-pre-wrap break-words text-xs leading-5 text-slate-400">
                            {followup.description}
                          </p>
                        )}

                        <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px]">
                          <span className="text-slate-500">
                            Due {formatDateTime(followup.due_date)}
                          </span>

                          {isOverdue(followup) && (
                            <span className="rounded-full bg-red-500/10 px-2 py-0.5 font-medium text-red-400">
                              Overdue
                            </span>
                          )}

                          {followup.status === "completed" && (
                            <span className="rounded-full bg-emerald-500/10 px-2 py-0.5 font-medium text-emerald-400">
                              Completed
                            </span>
                          )}
                        </div>

                        <div className="mt-3 flex gap-3 border-t border-[#26364d] pt-3">
                          <button
                            onClick={() => editFollowup(followup)}
                            className="text-xs font-medium text-blue-400 hover:text-blue-300"
                          >
                            Edit
                          </button>
                          <button
                            onClick={() => deleteFollowup(followup.id)}
                            disabled={deletingFollowupId === followup.id}
                            className="text-xs font-medium text-red-400 hover:text-red-300 disabled:opacity-50"
                          >
                            {deletingFollowupId === followup.id
                              ? "Deleting..."
                              : "Delete"}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          {/* Activity timeline */}
          <section className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5 sm:p-6">
            <div className="mb-5">
              <h2 className="font-semibold text-white">Activity timeline</h2>
              <p className="mt-1 text-xs text-slate-500">
                Recent changes and interactions
              </p>
            </div>

            {activityLoading ? (
              <p className="py-5 text-center text-sm text-slate-500">
                Loading activity...
              </p>
            ) : activityError ? (
              <p className="text-sm text-red-400">
                Unable to load activity: {activityError}
              </p>
            ) : activities.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#2a3b54] p-6 text-center">
                <p className="text-sm text-slate-400">No activity recorded</p>
                <p className="mt-1 text-xs text-slate-500">
                  Customer activity will appear here.
                </p>
              </div>
            ) : (
              <div className="relative space-y-5 before:absolute before:bottom-2 before:left-[9px] before:top-2 before:w-px before:bg-[#2a3b54]">
                {activities.map((activity) => (
                  <div key={activity.id} className="relative flex gap-3">
                    <div className="z-10 mt-1 h-[19px] w-[19px] shrink-0 rounded-full border-4 border-[#111c2e] bg-blue-500 shadow-[0_0_0_1px_#3b82f6]" />

                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-200">
                        {activity.description}
                      </p>
                      <p className="mt-1 text-xs capitalize text-slate-500">
                        {activity.activity_type.replaceAll("_", " ")}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-600">
                        {formatDateTime(activity.created_at)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Customer metadata */}
      <section className="rounded-2xl border border-[#26364d] bg-[#111c2e] p-5 sm:p-6">
        <h2 className="mb-4 font-semibold text-white">Customer information</h2>

        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="text-xs text-slate-500">Customer name</p>
            <p className="mt-1 break-words text-sm font-medium text-slate-200">
              {customer.name}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Email address</p>
            <p className="mt-1 break-all text-sm font-medium text-slate-200">
              {customer.email || "Not provided"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Country</p>
            <p className="mt-1 text-sm font-medium text-slate-200">
              {customer.country || "Not provided"}
            </p>
          </div>

          <div>
            <p className="text-xs text-slate-500">Created on</p>
            <p className="mt-1 text-sm font-medium text-slate-200">
              {formatDate(customer.created_at)}
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
