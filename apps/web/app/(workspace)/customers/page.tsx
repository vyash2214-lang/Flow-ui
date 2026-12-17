
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";

import {
  ColumnDef,
  flexRender,
  getCoreRowModel,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  SortingState,
  useReactTable,
} from "@tanstack/react-table";

import { createClient } from "../../../lib/supabase";
import { ConfirmDialog } from "@workspace/ui/components/confirm-dialog";

interface Customer {
  id: string;
  user_id: string;
  name: string;
  email: string;
  country: string;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

interface CustomerForm {
  name: string;
  email: string;
  country: string;
}

type CustomerView = "active" | "archived";

const emptyForm: CustomerForm = {
  name: "",
  email: "",
  country: "",
};

const inputClass =
  "w-full rounded-xl border border-[#26364C] bg-[#080F1C] px-4 py-3 text-sm text-[#EDF3FC] outline-none transition-all placeholder:text-[#64748B] focus:border-[#1677F9] focus:ring-2 focus:ring-[#1677F9]/15";

export default function CustomersPage() {
  const supabase = useMemo(() => createClient(), []);

  const [customers, setCustomers] = useState<Customer[]>([]);
  const [userId, setUserId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [view, setView] = useState<CustomerView>("active");
  const [search, setSearch] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] =
    useState<Customer | null>(null);

  const [form, setForm] = useState<CustomerForm>(emptyForm);
  const [error, setError] = useState("");

  // Archive states
  const [customerToDelete, setCustomerToDelete] =
    useState<Customer | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  // Restore states
  const [customerToRestore, setCustomerToRestore] =
    useState<Customer | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [restoreError, setRestoreError] = useState("");

  // Notifications
const [successMessage, setSuccessMessage] = useState("");
const [activityWarning, setActivityWarning] = useState("");

  // Load customers according to the selected view
  const loadCustomers = useCallback(
    async (
      currentUserId: string,
      selectedView: CustomerView = "active"
    ) => {
      let query = supabase
        .from("customers")
        .select("*")
        .eq("user_id", currentUserId);

      if (selectedView === "active") {
        query = query.is("archived_at", null);
      } else {
        query = query.not("archived_at", "is", null);
      }

      const { data, error } = await query.order("created_at", {
        ascending: false,
      });

      if (error) {
        setError(error.message);
        return;
      }

      setCustomers((data || []) as Customer[]);
      setError("");
    },
    [supabase]
  );

  // Initialize authenticated user
  useEffect(() => {
    async function initialize() {
      setLoading(true);

      const { data, error } = await supabase.auth.getUser();

      if (error || !data.user) {
        setError("Please sign in to view your customers.");
        setLoading(false);
        return;
      }

      setUserId(data.user.id);
      await loadCustomers(data.user.id, "active");
      setLoading(false);
    }

    initialize();
  }, [supabase, loadCustomers]);

  // Switch between active and archived customers
  const switchView = async (selectedView: CustomerView) => {
    if (selectedView === view || loading) return;

    setView(selectedView);
    setSearch("");
    setSorting([]);
    setError("");
    setSuccessMessage("");
    setLoading(true);

    await loadCustomers(userId, selectedView);

    setLoading(false);
  };

  const openAddDialog = () => {
    setEditingCustomer(null);
    setForm(emptyForm);
    setError("");
    setDialogOpen(true);
  };

  const openEditDialog = (customer: Customer) => {
    setEditingCustomer(customer);
    setForm({
      name: customer.name,
      email: customer.email,
      country: customer.country,
    });
    setError("");
    setDialogOpen(true);
  };

  const closeDialog = () => {
    if (saving) return;

    setDialogOpen(false);
    setEditingCustomer(null);
    setForm(emptyForm);
    setError("");
  };

  // Open archive confirmation
  const handleDelete = useCallback((customer: Customer) => {
    setCustomerToDelete(customer);
    setDeleteError("");
    setSuccessMessage("");
  }, []);

  // Archive customer
  const confirmDelete = async () => {
    if (!customerToDelete || deleting || !userId) return;

    setDeleting(true);
    setDeleteError("");

    try {
      const { data, error } = await supabase
        .from("customers")
        .update({
          archived_at: new Date().toISOString(),
        })
        .eq("id", customerToDelete.id)
        .eq("user_id", userId)
        .is("archived_at", null)
        .select("id")
        .maybeSingle();

      if (error) {
        setDeleteError(error.message);
        return;
      }

      if (!data) {
        setDeleteError(
          "This customer could not be archived. They may already be archived or unavailable."
        );
        return;
      }

      const archivedName = customerToDelete.name;

      setCustomers((previous) =>
        previous.filter((item) => item.id !== customerToDelete.id)
      );

      setCustomerToDelete(null);
      setSuccessMessage(`${archivedName} was successfully archived.`);
    } catch {
      setDeleteError(
        "Something went wrong while archiving this customer. Please try again."
      );
    } finally {
      setDeleting(false);
    }
  };

  // Open restore confirmation
  const handleRestore = useCallback((customer: Customer) => {
    setCustomerToRestore(customer);
    setRestoreError("");
    setSuccessMessage("");
  }, []);

  // Restore archived customer
  const confirmRestore = async () => {
    if (!customerToRestore || restoring || !userId) return;

    setRestoring(true);
    setRestoreError("");

    try {
      const { data, error } = await supabase
        .from("customers")
        .update({
          archived_at: null,
          updated_at: new Date().toISOString(),
        })
        .eq("id", customerToRestore.id)
        .eq("user_id", userId)
        .not("archived_at", "is", null)
        .select("id")
        .maybeSingle();

      if (error) {
        setRestoreError(
          error.code === "23505"
            ? "This customer could not be restored because another customer already uses the same unique information."
            : error.message
        );
        return;
      }

      if (!data) {
        setRestoreError(
          "This customer could not be restored. They may already be active or unavailable."
        );
        return;
      }

      const restoredName = customerToRestore.name;

      setCustomers((previous) =>
        previous.filter((item) => item.id !== customerToRestore.id)
      );

      setCustomerToRestore(null);
      setSuccessMessage(`${restoredName} was successfully restored.`);
    } catch {
      setRestoreError(
        "Something went wrong while restoring this customer. Please try again."
      );
    } finally {
      setRestoring(false);
    }
  };

// Log customer activity
const logCustomerActivity = async (
  customerId: string,
  activityType: string,
  description: string
) => {
  const { error } = await supabase
    .from("customer_activities")
    .insert({
      user_id: userId,
      customer_id: customerId,
      activity_type: activityType,
      description,
    });

  if (error) {
    console.error("Activity logging failed:", error.message);

    setActivityWarning(
      "Customer was saved successfully, but its activity history could not be updated."
    );
  }
};

  // Add or update customer
  const handleSubmit = async (
    event: React.FormEvent<HTMLFormElement>
  ) => {
    event.preventDefault();
    setError("");

    const name = form.name.trim();
    const email = form.email.trim().toLowerCase();
    const country = form.country.trim();

    if (!name || !email || !country) {
      setError("Please fill in all three fields.");
      return;
    }

    setSaving(true);

    try {
      if (editingCustomer) {
        const { data, error } = await supabase
          .from("customers")
          .update({
            name,
            email,
            country,
            updated_at: new Date().toISOString(),
          })
          .eq("id", editingCustomer.id)
          .eq("user_id", userId)
          .is("archived_at", null)
          .select("id")
          .single();

        if (error || !data) {
          setError(
            error?.code === "23505"
              ? "A customer with this email already exists."
              : error?.message || "Unable to update customer."
          );
          return;
        }

        await logCustomerActivity(
          data.id,
          "updated",
          `Updated customer details for ${name}.`
        );
      } else {
        const { data, error } = await supabase
          .from("customers")
          .insert({
            user_id: userId,
            name,
            email,
            country,
          })
          .select("id")
          .single();

        if (error || !data) {
          setError(
            error?.code === "23505"
              ? "A customer with this email already exists."
              : error?.message || "Unable to create customer."
          );
          return;
        }

        await logCustomerActivity(
          data.id,
          "created",
          `Created customer ${name}.`
        );
      }

      await loadCustomers(userId, "active");

      setDialogOpen(false);
      setEditingCustomer(null);
      setForm(emptyForm);
      setError("");
    } catch {
      setError("Something went wrong. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  // Customer table columns
  const columns = useMemo<ColumnDef<Customer>[]>(
    () => [
      {
        accessorKey: "name",
        header: "CUSTOMER",
        cell: ({ row }) => (
          <div className="flex items-center gap-3.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1677F9]/20 bg-[#1677F9]/10 text-sm font-semibold text-[#65A5FF]">
              {row.original.name.charAt(0).toUpperCase()}
            </div>

            <div className="min-w-0">
              <Link
                href={`/customers/${row.original.id}`}
                className="font-medium text-[#EDF3FC] transition-colors hover:text-[#65A5FF]"
              >
                {row.original.name}
              </Link>

              <p className="mt-1 text-xs text-[#718096]">
                {view === "archived" ? "Archived customer" : "Customer"}
              </p>
            </div>
          </div>
        ),
      },
      {
        accessorKey: "email",
        header: "EMAIL ADDRESS",
        cell: ({ row }) => (
          <span className="text-sm text-[#AAB8CC]">
            {row.original.email}
          </span>
        ),
      },
      {
        accessorKey: "country",
        header: "COUNTRY",
        cell: ({ row }) => (
          <span className="inline-flex items-center rounded-lg border border-[#26364C] bg-[#111C2D] px-3 py-1.5 text-xs font-medium text-[#C4D0E0]">
            {row.original.country}
          </span>
        ),
      },
      {
        accessorKey: "created_at",
        header: "DATE ADDED",
        cell: ({ row }) => (
          <span className="text-sm text-[#8190A5]">
            {new Date(row.original.created_at).toLocaleDateString(
              "en-IN",
              {
                day: "2-digit",
                month: "short",
                year: "numeric",
              }
            )}
          </span>
        ),
      },
      ...(view === "archived"
        ? [
            {
              id: "archived_at",
              header: "ARCHIVED ON",
              enableSorting: false,
              cell: ({ row }: { row: { original: Customer } }) => (
                <span className="text-sm text-[#8190A5]">
                  {row.original.archived_at
                    ? new Date(
                        row.original.archived_at
                      ).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })
                    : "—"}
                </span>
              ),
            } as ColumnDef<Customer>,
          ]
        : []),
      {
        id: "actions",
        header: "ACTIONS",
        enableSorting: false,
        cell: ({ row }) => (
          <div className="flex items-center gap-2">
            {view === "active" ? (
              <>
                <button
                  type="button"
                  onClick={() => openEditDialog(row.original)}
                  className="rounded-lg border border-[#26364C] bg-[#111C2D]/60 px-3 py-2 text-xs font-medium text-[#C4D0E0] transition-all hover:border-[#1677F9]/50 hover:bg-[#1677F9]/10 hover:text-[#65A5FF]"
                >
                  Edit
                </button>

                <button
                  type="button"
                  onClick={() => handleDelete(row.original)}
                  className="rounded-lg px-3 py-2 text-xs font-medium text-[#E58C96] transition-all hover:bg-red-500/10 hover:text-red-300"
                >
                  Archive
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => handleRestore(row.original)}
                className="rounded-lg border border-emerald-500/20 bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-400 transition-all hover:border-emerald-500/40 hover:bg-emerald-500/15"
              >
                Restore
              </button>
            )}
          </div>
        ),
      },
    ],
    [view, handleDelete, handleRestore]
  );

  const table = useReactTable({
    data: customers,
    columns,
    state: {
      globalFilter: search,
      sorting,
    },
    onSortingChange: setSorting,
    onGlobalFilterChange: setSearch,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    initialState: {
      pagination: {
        pageSize: 10,
        pageIndex: 0,
      },
    },
  });

  const filteredCount = table.getFilteredRowModel().rows.length;
  const pageCount = table.getPageCount();
  const currentPage = table.getState().pagination.pageIndex;

  const firstItem =
    filteredCount === 0 ? 0 : currentPage * 10 + 1;

  const lastItem = Math.min(
    (currentPage + 1) * 10,
    filteredCount
  );

  const recentlyAdded = customers.filter((customer) => {
    const date = new Date(customer.created_at);
    const now = new Date();

    return (
      date.getMonth() === now.getMonth() &&
      date.getFullYear() === now.getFullYear()
    );
  }).length;

  return (
    <div className="min-h-screen min-w-0 bg-[#070D19] text-[#EDF3FC]">
      <main className="min-w-0 px-4 py-5 sm:px-6 sm:py-7 lg:px-9 lg:py-9">
        <div className="mx-auto min-w-0 max-w-[1500px]">

          {/* Page heading */}
          <div className="mb-7 flex min-w-0 flex-col justify-between gap-4 sm:mb-8 lg:flex-row lg:items-center">
            <div className="min-w-0">
              <div className="mb-3 flex items-center gap-2">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1677F9]" />

                <p className="text-[10px] font-bold tracking-[0.2em] text-[#65A5FF]">
                  WORKSPACE / CUSTOMERS
                </p>
              </div>

              <h1 className="text-[28px] font-semibold tracking-tight text-white sm:text-[34px]">
                Customers
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-relaxed text-[#9BAAC0]">
                Manage relationships and keep your customer records organized.
              </p>
            </div>

            {view === "active" && (
              <button
                type="button"
                onClick={openAddDialog}
                className="inline-flex w-full shrink-0 items-center justify-center gap-2.5 rounded-xl bg-[#1677F9] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-[#1677F9]/15 transition-all hover:-translate-y-0.5 hover:bg-[#3189FF] hover:shadow-[#1677F9]/25 lg:w-auto"
              >
                <span className="text-xl leading-none">+</span>
                Add customer
              </button>
            )}
          </div>

          {/* Summary cards */}
          <div className="mb-6 grid min-w-0 grid-cols-1 gap-3 min-[390px]:grid-cols-2 sm:mb-7 sm:gap-4 lg:grid-cols-3">

            <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-[#1D2B40] bg-[#0B1526] p-4 transition-all hover:border-[#1677F9]/35 sm:p-5">
              <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#1677F9]/[0.08] blur-3xl transition-all group-hover:bg-[#1677F9]/[0.14]" />

              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#AAB8CC]">
                    {view === "active" ? "Active customers" : "Archived customers"}
                  </p>

                  <p className="mt-3 text-2xl font-semibold tracking-tight text-white sm:mt-4 sm:text-3xl">
                    {loading ? "—" : customers.length}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-[#77879D]">
                    {view === "active"
                      ? "Active customer records in your workspace"
                      : "Customer records preserved in your archive"}
                  </p>
                </div>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#1677F9]/20 bg-[#1677F9]/10 text-xl text-[#65A5FF] sm:h-11 sm:w-11">
                  ♙
                </div>
              </div>
            </div>

            <div className="group relative min-w-0 overflow-hidden rounded-2xl border border-[#1D2B40] bg-[#0B1526] p-4 transition-all hover:border-[#9945E8]/35 sm:p-5">
              <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#9945E8]/[0.07] blur-3xl" />

              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#AAB8CC]">
                    Current view
                  </p>

                  <p className="mt-3 text-2xl font-semibold tracking-tight text-white sm:mt-4 sm:text-3xl">
                    {loading ? "—" : filteredCount}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-[#77879D]">
                    {search
                      ? "Records matching your search"
                      : "Records in the selected view"}
                  </p>
                </div>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#9945E8]/20 bg-[#9945E8]/10 text-xl text-[#B984F1] sm:h-11 sm:w-11">
                  ◫
                </div>
              </div>
            </div>

            <div className="group relative col-span-1 min-w-0 overflow-hidden rounded-2xl border border-[#1D2B40] bg-[#0B1526] p-4 transition-all hover:border-[#16B978]/35 min-[390px]:col-span-2 lg:col-span-1 sm:p-5">
              <div className="absolute -right-8 -top-10 h-32 w-32 rounded-full bg-[#16B978]/[0.07] blur-3xl" />

              <div className="relative flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-[#AAB8CC]">
                    {view === "active" ? "Added this month" : "Archive status"}
                  </p>

                  <p className="mt-3 text-2xl font-semibold tracking-tight text-white sm:mt-4 sm:text-3xl">
                    {loading ? "—" : view === "active" ? recentlyAdded : "Safe"}
                  </p>

                  <p className="mt-2 text-xs leading-relaxed text-[#77879D]">
                    {view === "active"
                      ? "New customer records this month"
                      : "Records and historical data preserved"}
                  </p>
                </div>

                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#16B978]/20 bg-[#16B978]/10 text-xl text-[#36D99A] sm:h-11 sm:w-11">
                  {view === "active" ? "↗" : "✓"}
                </div>
              </div>
            </div>
          </div>

          {/* Customer table */}
          <div className="min-w-0 overflow-hidden rounded-2xl border border-[#1D2B40] bg-[#0B1526] shadow-xl shadow-black/20">

            {/* Table toolbar */}
            <div className="flex min-w-0 flex-col gap-4 border-b border-[#1D2B40] p-4 sm:gap-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-white">
                    {view === "active" ? "All customers" : "Archived customers"}
                  </h2>

                  <span className="rounded-md border border-[#1677F9]/20 bg-[#1677F9]/10 px-2 py-0.5 text-[10px] font-semibold text-[#65A5FF]">
                    {loading ? "..." : customers.length}
                  </span>
                </div>

                <p className="mt-1.5 text-xs leading-relaxed text-[#77879D]">
                  {view === "active"
                    ? "View, search and manage your customer database."
                    : "View archived records and restore customers whenever needed."}
                </p>
              </div>

              <div className="flex w-full min-w-0 flex-col gap-3 sm:flex-row lg:w-auto">

                {/* Active / Archived tabs */}
                <div className="flex shrink-0 rounded-xl border border-[#26364C] bg-[#080F1C] p-1">
                  <button
                    type="button"
                    onClick={() => switchView("active")}
                    disabled={loading}
                    className={`flex-1 rounded-lg px-4 py-2.5 text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                      view === "active"
                        ? "bg-[#1677F9] text-white shadow-md shadow-[#1677F9]/15"
                        : "text-[#8190A5] hover:text-white"
                    }`}
                  >
                    Active
                  </button>

                  <button
                    type="button"
                    onClick={() => switchView("archived")}
                    disabled={loading}
                    className={`flex-1 rounded-lg px-4 py-2.5 text-xs font-semibold transition-all disabled:cursor-not-allowed ${
                      view === "archived"
                        ? "bg-[#1677F9] text-white shadow-md shadow-[#1677F9]/15"
                        : "text-[#8190A5] hover:text-white"
                    }`}
                  >
                    Archived
                  </button>
                </div>

                {/* Search */}
                <div className="relative w-full min-w-0 sm:w-[230px]">
                  <svg
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#77879D]"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <circle cx="11" cy="11" r="7" />
                    <path d="m16 16 4 4" />
                  </svg>

                  <input
                    type="text"
                    value={search}
                    onChange={(event) => {
                      setSearch(event.target.value);
                      table.setPageIndex(0);
                    }}
                    placeholder={
                      view === "active"
                        ? "Search customers..."
                        : "Search archived..."
                    }
                    className="w-full rounded-xl border border-[#26364C] bg-[#080F1C] py-3 pl-10 pr-10 text-sm text-[#EDF3FC] outline-none transition-all placeholder:text-[#64748B] focus:border-[#1677F9] focus:ring-2 focus:ring-[#1677F9]/15"
                  />

                  {search && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearch("");
                        table.setPageIndex(0);
                      }}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-lg text-[#77879D] transition hover:text-white"
                      aria-label="Clear search"
                    >
                      ×
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Loading */}
            {loading ? (
              <div className="flex flex-col items-center justify-center py-20 sm:py-24">
                <div className="mb-4 h-8 w-8 animate-spin rounded-full border-2 border-[#26364C] border-t-[#1677F9]" />

                <p className="text-sm font-medium text-[#D5DFEC]">
                  Loading {view === "active" ? "customers" : "archive"}
                </p>

                <p className="mt-1 text-xs text-[#77879D]">
                  Fetching your records...
                </p>
              </div>
            ) : error && !dialogOpen ? (
              <div className="m-4 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300 sm:m-5 sm:p-5">
                {error}
              </div>
            ) : (
              <>
                {/* Table */}
                <div className="w-full overflow-x-auto overscroll-x-contain">
                  <table className="w-full min-w-[850px] text-left">
                    <thead className="bg-[#111C2D]">
                      {table.getHeaderGroups().map((headerGroup) => (
                        <tr key={headerGroup.id}>
                          {headerGroup.headers.map((header) => (
                            <th
                              key={header.id}
                              className="whitespace-nowrap px-6 py-4 text-[10px] font-bold tracking-[0.13em] text-[#8190A5]"
                            >
                              {header.isPlaceholder ? null : (
                                <button
                                  type="button"
                                  onClick={header.column.getToggleSortingHandler()}
                                  className={
                                    header.column.getCanSort()
                                      ? "inline-flex items-center gap-2 transition-colors hover:text-[#65A5FF]"
                                      : "cursor-default"
                                  }
                                >
                                  {flexRender(
                                    header.column.columnDef.header,
                                    header.getContext()
                                  )}

                                  <span className="text-[#1677F9]">
                                    {{
                                      asc: "↑",
                                      desc: "↓",
                                    }[
                                      header.column.getIsSorted() as string
                                    ] ??
                                      (header.column.getCanSort()
                                        ? "↕"
                                        : "")}
                                  </span>
                                </button>
                              )}
                            </th>
                          ))}
                        </tr>
                      ))}
                    </thead>

                    <tbody className="divide-y divide-[#1D2B40]">
                      {table.getRowModel().rows.length > 0 ? (
                        table.getRowModel().rows.map((row) => (
                          <tr
                            key={row.id}
                            className="group transition-colors hover:bg-[#111C2D]/80"
                          >
                            {row.getVisibleCells().map((cell) => (
                              <td
                                key={cell.id}
                                className="whitespace-nowrap px-6 py-4 text-sm"
                              >
                                {flexRender(
                                  cell.column.columnDef.cell,
                                  cell.getContext()
                                )}
                              </td>
                            ))}
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td
                            colSpan={columns.length}
                            className="px-4 py-20 text-center sm:px-6 sm:py-24"
                          >
                            <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-[#26364C] bg-[#111C2D] text-2xl text-[#65A5FF]">
                              {view === "active" ? "♙" : "▣"}
                            </div>

                            <p className="font-semibold text-white">
                              {search
                                ? "No matching customers found"
                                : view === "active"
                                  ? "No customers yet"
                                  : "Your archive is empty"}
                            </p>

                            <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-[#8190A5]">
                              {search
                                ? "Try adjusting your search to find what you're looking for."
                                : view === "active"
                                  ? "Your customer database is empty. Add your first customer to get started."
                                  : "Customers you archive will appear here. You can restore them at any time."}
                            </p>

                            {!search && view === "active" && (
                              <button
                                type="button"
                                onClick={openAddDialog}
                                className="mt-6 rounded-xl bg-[#1677F9] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#3189FF]"
                              >
                                + Add your first customer
                              </button>
                            )}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                <div className="flex min-w-0 flex-col items-center justify-between gap-4 border-t border-[#1D2B40] px-4 py-4 sm:flex-row sm:px-6 sm:py-5">
                  <p className="text-center text-xs text-[#8190A5] sm:text-left">
                    Showing{" "}
                    <span className="font-semibold text-[#EDF3FC]">
                      {firstItem}–{lastItem}
                    </span>{" "}
                    of{" "}
                    <span className="font-semibold text-[#EDF3FC]">
                      {filteredCount}
                    </span>{" "}
                    {view === "active" ? "customers" : "archived customers"}
                  </p>

                  <div className="flex max-w-full flex-wrap items-center justify-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => table.previousPage()}
                      disabled={!table.getCanPreviousPage()}
                      className="rounded-lg border border-[#26364C] px-2.5 py-2 text-xs font-medium text-[#AAB8CC] transition hover:border-[#1677F9]/50 hover:text-[#65A5FF] disabled:cursor-not-allowed disabled:opacity-30 sm:px-3"
                    >
                      Previous
                    </button>

                    {Array.from(
                      { length: pageCount },
                      (_, index) => (
                        <button
                          key={index}
                          type="button"
                          onClick={() => table.setPageIndex(index)}
                          className={`h-8 min-w-8 rounded-lg px-2 text-xs font-medium transition ${
                            currentPage === index
                              ? "bg-[#1677F9] text-white shadow-md shadow-[#1677F9]/15"
                              : "border border-[#26364C] text-[#AAB8CC] hover:border-[#1677F9]/50 hover:text-[#65A5FF]"
                          }`}
                        >
                          {index + 1}
                        </button>
                      )
                    )}

                    <button
                      type="button"
                      onClick={() => table.nextPage()}
                      disabled={!table.getCanNextPage()}
                      className="rounded-lg border border-[#26364C] px-2.5 py-2 text-xs font-medium text-[#AAB8CC] transition hover:border-[#1677F9]/50 hover:text-[#65A5FF] disabled:cursor-not-allowed disabled:opacity-30 sm:px-3"
                    >
                      Next
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>

          <p className="mt-6 text-center text-[10px] tracking-wide text-[#52647D] sm:mt-7">
            FLOW CRM · CUSTOMER MANAGEMENT
          </p>
        </div>

        {/* Add / Edit Customer Dialog */}
        {dialogOpen && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-[#030812]/85 p-3 backdrop-blur-md sm:p-4"
            onMouseDown={(event) => {
              if (event.target === event.currentTarget) closeDialog();
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-labelledby="customer-dialog-title"
              className="my-auto max-h-[calc(100dvh-24px)] w-full max-w-[460px] overflow-y-auto rounded-2xl border border-[#26364C] bg-[#0B1526] shadow-2xl shadow-black/50 sm:max-h-[calc(100dvh-32px)]"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#1D2B40] p-4 sm:p-6">
                <div className="min-w-0">
                  <div className="mb-2 flex items-center gap-2">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#1677F9]" />

                    <span className="text-[10px] font-bold tracking-[0.18em] text-[#65A5FF]">
                      CUSTOMER MANAGEMENT
                    </span>
                  </div>

                  <h2
                    id="customer-dialog-title"
                    className="text-lg font-semibold text-white sm:text-xl"
                  >
                    {editingCustomer
                      ? "Edit customer"
                      : "Add new customer"}
                  </h2>

                  <p className="mt-1.5 text-sm leading-relaxed text-[#9BAAC0]">
                    {editingCustomer
                      ? "Update this customer's information."
                      : "Add a new customer to your workspace."}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={closeDialog}
                  disabled={saving}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-[#26364C] text-xl text-[#8190A5] transition hover:bg-[#111C2D] hover:text-white disabled:opacity-40"
                  aria-label="Close dialog"
                >
                  ×
                </button>
              </div>

              <form onSubmit={handleSubmit} className="p-4 sm:p-6">
                <div className="space-y-4 sm:space-y-5">
                  <div>
                    <label
                      htmlFor="customer-name"
                      className="mb-2 block text-xs font-semibold text-[#C4D0E0]"
                    >
                      Customer name
                    </label>

                    <input
                      id="customer-name"
                      type="text"
                      value={form.name}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          name: event.target.value,
                        })
                      }
                      placeholder="Enter full name"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="customer-email"
                      className="mb-2 block text-xs font-semibold text-[#C4D0E0]"
                    >
                      Email address
                    </label>

                    <input
                      id="customer-email"
                      type="email"
                      value={form.email}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          email: event.target.value,
                        })
                      }
                      placeholder="name@example.com"
                      required
                      className={inputClass}
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="customer-country"
                      className="mb-2 block text-xs font-semibold text-[#C4D0E0]"
                    >
                      Country
                    </label>

                    <input
                      id="customer-country"
                      type="text"
                      value={form.country}
                      onChange={(event) =>
                        setForm({
                          ...form,
                          country: event.target.value,
                        })
                      }
                      placeholder="Enter country"
                      required
                      className={inputClass}
                    />
                  </div>
                </div>

                {error && (
                  <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/10 p-3.5 text-xs leading-relaxed text-red-300">
                    {error}
                  </div>
                )}

                <div className="mt-6 flex flex-col-reverse gap-3 border-t border-[#1D2B40] pt-5 min-[400px]:flex-row sm:mt-7">
                  <button
                    type="button"
                    onClick={closeDialog}
                    disabled={saving}
                    className="flex-1 rounded-xl border border-[#26364C] px-4 py-3 text-sm font-medium text-[#AAB8CC] transition hover:bg-[#111C2D] hover:text-white disabled:opacity-40"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving}
                    className="flex-1 rounded-xl bg-[#1677F9] px-4 py-3 text-sm font-semibold text-white shadow-md shadow-[#1677F9]/15 transition hover:bg-[#3189FF] disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {saving
                      ? "Saving..."
                      : editingCustomer
                        ? "Save changes"
                        : "Add customer"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

        {/* Archive confirmation */}
        <ConfirmDialog
          open={!!customerToDelete}
          title="Archive customer?"
          description={
            customerToDelete
              ? `Are you sure you want to archive ${customerToDelete.name}? Their orders and historical records will be preserved.`
              : ""
          }
          confirmLabel="Archive customer"
          cancelLabel="Keep customer"
          isLoading={deleting}
          error={deleteError}
          onConfirm={confirmDelete}
          onOpenChange={(open) => {
            if (!open && !deleting) {
              setCustomerToDelete(null);
              setDeleteError("");
            }
          }}
        />

        {/* Restore confirmation */}
        <ConfirmDialog
          open={!!customerToRestore}
          title="Restore customer?"
          description={
            customerToRestore
              ? `Restore ${customerToRestore.name} to your active customer list? Their existing orders and historical records will remain available.`
              : ""
          }
          confirmLabel="Restore customer"
          cancelLabel="Cancel"
          isLoading={restoring}
          error={restoreError}
          onConfirm={confirmRestore}
          onOpenChange={(open) => {
            if (!open && !restoring) {
              setCustomerToRestore(null);
              setRestoreError("");
            }
          }}
        />

        {/* Success notification */}
        {successMessage && (
          <div
            role="status"
            className="fixed bottom-5 right-5 z-[110] flex max-w-[calc(100vw-40px)] items-center gap-3 rounded-xl border border-emerald-500/20 bg-[#10251F] px-4 py-3 shadow-xl shadow-black/30 animate-in fade-in slide-in-from-bottom-2 duration-200"
          >
            <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-400">
              ✓
            </span>

            <p className="text-sm font-medium text-[#D7F5E8]">
              {successMessage}
            </p>

            <button
              type="button"
              onClick={() => setSuccessMessage("")}
              className="ml-2 text-lg text-[#8190A5] transition hover:text-white"
              aria-label="Dismiss notification"
            >
              ×
            </button>
          </div>
        )}
      </main>
    </div>
  );
}
