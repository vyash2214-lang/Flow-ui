
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

interface Supplier {
  id: string;
  user_id: string;
  name: string;
  contact_person: string | null;
  email: string | null;
  phone: string | null;
  address: string | null;
  notes: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

interface SupplierForm {
  name: string;
  contact_person: string;
  email: string;
  phone: string;
  address: string;
  notes: string;
  is_active: boolean;
}

const emptyForm: SupplierForm = {
  name: "",
  contact_person: "",
  email: "",
  phone: "",
  address: "",
  notes: "",
  is_active: true,
};

const inputClass =
  "w-full rounded-xl border border-[#26364D] bg-[#0B1220] px-4 py-3 text-sm text-[#E8EEF7] outline-none transition placeholder:text-slate-500 focus:border-blue-500 focus:ring-2 focus:ring-blue-500/10";

const labelClass = "mb-2 block text-sm font-medium text-slate-300";

const cardClass =
  "rounded-2xl border border-[#26364D] bg-[#111C2E] shadow-[0_8px_30px_rgba(0,0,0,0.12)]";

export default function SuppliersPage() {
  const supabase = createClient();

  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] =
    useState<Supplier | null>(null);

  const [form, setForm] = useState<SupplierForm>(emptyForm);

  const loadSuppliers = useCallback(async () => {
    setLoading(true);
    setError("");

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setError("Please sign in to view suppliers.");
      setLoading(false);
      return;
    }

    const { data, error: queryError } = await supabase
      .from("suppliers")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false });

    if (queryError) {
      setError(queryError.message);
    } else {
      setSuppliers((data || []) as Supplier[]);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const filteredSuppliers = useMemo(() => {
    return suppliers.filter((supplier) => {
      const query = search.toLowerCase().trim();

      const matchesSearch =
        !query ||
        supplier.name.toLowerCase().includes(query) ||
        (supplier.contact_person || "").toLowerCase().includes(query) ||
        (supplier.email || "").toLowerCase().includes(query) ||
        (supplier.phone || "").toLowerCase().includes(query);

      const matchesFilter =
        filter === "all" ||
        (filter === "active" && supplier.is_active) ||
        (filter === "inactive" && !supplier.is_active);

      return matchesSearch && matchesFilter;
    });
  }, [suppliers, search, filter]);

  const activeCount = suppliers.filter(
    (supplier) => supplier.is_active
  ).length;

  const inactiveCount = suppliers.length - activeCount;

  function openAddModal() {
    setEditingSupplier(null);
    setForm(emptyForm);
    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function openEditModal(supplier: Supplier) {
    setEditingSupplier(supplier);

    setForm({
      name: supplier.name,
      contact_person: supplier.contact_person || "",
      email: supplier.email || "",
      phone: supplier.phone || "",
      address: supplier.address || "",
      notes: supplier.notes || "",
      is_active: supplier.is_active,
    });

    setError("");
    setSuccess("");
    setModalOpen(true);
  }

  function closeModal() {
    if (saving) return;

    setModalOpen(false);
    setEditingSupplier(null);
    setForm(emptyForm);
  }

  async function handleSubmit(
    event: React.FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!form.name.trim()) {
      setError("Supplier name is required.");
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
      setError("Your session has expired. Please sign in again.");
      setSaving(false);
      return;
    }

    const supplierData = {
      name: form.name.trim(),
      contact_person: form.contact_person.trim() || null,
      email: form.email.trim() || null,
      phone: form.phone.trim() || null,
      address: form.address.trim() || null,
      notes: form.notes.trim() || null,
      is_active: form.is_active,
      updated_at: new Date().toISOString(),
    };

    let result;

    if (editingSupplier) {
      result = await supabase
        .from("suppliers")
        .update(supplierData)
        .eq("id", editingSupplier.id)
        .eq("user_id", user.id);
    } else {
      result = await supabase.from("suppliers").insert({
        ...supplierData,
        user_id: user.id,
      });
    }

    if (result.error) {
      setError(result.error.message);
      setSaving(false);
      return;
    }

    setSuccess(
      editingSupplier
        ? "Supplier updated successfully."
        : "Supplier added successfully."
    );

    setModalOpen(false);
    setEditingSupplier(null);
    setForm(emptyForm);

    await loadSuppliers();
    setSaving(false);
  }

  async function toggleStatus(supplier: Supplier) {
    setError("");
    setSuccess("");

    const { error: updateError } = await supabase
      .from("suppliers")
      .update({
        is_active: !supplier.is_active,
        updated_at: new Date().toISOString(),
      })
      .eq("id", supplier.id)
      .eq("user_id", supplier.user_id);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    setSuccess(
      supplier.is_active
        ? "Supplier deactivated."
        : "Supplier activated."
    );

    await loadSuppliers();
  }

  async function deleteSupplier(supplier: Supplier) {
    const confirmed = window.confirm(
      `Are you sure you want to delete "${supplier.name}"? This action cannot be undone.`
    );

    if (!confirmed) return;

    setError("");
    setSuccess("");

    const { error: deleteError } = await supabase
      .from("suppliers")
      .delete()
      .eq("id", supplier.id)
      .eq("user_id", supplier.user_id);

    if (deleteError) {
      setError(deleteError.message);
      return;
    }

    setSuccess("Supplier deleted successfully.");
    await loadSuppliers();
  }

  return (
    <div className="min-h-screen bg-[#0B1220] px-4 py-7 text-[#E8EEF7] sm:px-6 lg:px-8">
      <div className="mx-auto max-w-7xl space-y-7">

        {/* Header */}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-500" />
              Business management
            </div>
            <h1 className="mt-2 text-3xl font-semibold tracking-tight">
              Suppliers
            </h1>
            <p className="mt-2 text-sm text-slate-400">
              Manage supplier contacts and business relationships.
            </p>
          </div>

          <button
            onClick={openAddModal}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-blue-950/20 transition hover:bg-blue-500"
          >
            <span className="text-lg leading-none">+</span>
            Add supplier
          </button>
        </div>

        {/* Feedback */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3.5 text-sm text-red-300">
            <span>!</span>
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="flex items-start gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.07] px-4 py-3.5 text-sm text-emerald-300">
            <span>✓</span>
            <span>{success}</span>
          </div>
        )}

        {/* Summary cards */}
        <div className="grid gap-4 sm:grid-cols-3">
          <div className={`${cardClass} p-5`}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Total suppliers</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400">
                ◈
              </span>
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight">
              {suppliers.length}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Registered suppliers
            </p>
          </div>

          <div className={`${cardClass} p-5`}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Active suppliers</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400">
                ✓
              </span>
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-emerald-400">
              {activeCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Currently active relationships
            </p>
          </div>

          <div className={`${cardClass} p-5`}>
            <div className="flex items-center justify-between">
              <p className="text-sm text-slate-400">Inactive suppliers</p>
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-500/10 text-slate-400">
                ◌
              </span>
            </div>
            <p className="mt-4 text-3xl font-semibold tracking-tight text-slate-300">
              {inactiveCount}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Deactivated relationships
            </p>
          </div>
        </div>

        {/* Supplier directory */}
        <section className={`${cardClass} overflow-hidden`}>
          <div className="flex flex-col gap-4 border-b border-[#26364D] p-5 sm:p-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h2 className="text-lg font-semibold">
                Supplier directory
              </h2>
              <p className="mt-1 text-sm text-slate-400">
                {filteredSuppliers.length} supplier
                {filteredSuppliers.length === 1 ? "" : "s"} found
              </p>
            </div>

            <div className="flex flex-col gap-3 sm:flex-row">
              <div className="relative flex-1 sm:w-64">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-500">
                  ⌕
                </span>
                <input
                  type="text"
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search suppliers..."
                  className={`${inputClass} py-2.5 pl-10`}
                />
              </div>

              <select
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                className={`${inputClass} py-2.5 sm:w-40`}
              >
                <option value="all">All suppliers</option>
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-3 p-14 text-sm text-slate-400">
              <div className="h-5 w-5 animate-spin rounded-full border-2 border-blue-500/20 border-t-blue-500" />
              Loading suppliers...
            </div>
          ) : filteredSuppliers.length === 0 ? (
            <div className="p-12 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#30435E] bg-[#17243A] text-2xl text-slate-400">
                ◈
              </div>
              <h3 className="mt-4 font-semibold text-slate-200">
                No suppliers found
              </h3>
              <p className="mx-auto mt-2 max-w-sm text-sm text-slate-500">
                {suppliers.length === 0
                  ? "Add your first supplier to start managing your business relationships."
                  : "Try changing your search term or selected filter."}
              </p>

              {suppliers.length === 0 && (
                <button
                  onClick={openAddModal}
                  className="mt-5 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-500"
                >
                  Add your first supplier
                </button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-[#14233B] text-xs uppercase tracking-wider text-slate-500">
                  <tr>
                    <th className="px-5 py-4 font-medium">Supplier</th>
                    <th className="px-5 py-4 font-medium">Contact person</th>
                    <th className="px-5 py-4 font-medium">Contact details</th>
                    <th className="px-5 py-4 font-medium">Status</th>
                    <th className="px-5 py-4 text-right font-medium">Actions</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-[#26364D]">
                  {filteredSuppliers.map((supplier) => (
                    <tr
                      key={supplier.id}
                      className="transition hover:bg-[#17243A]/50"
                    >
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-3">
                          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-blue-500/15 bg-blue-500/[0.08] text-sm font-semibold text-blue-300">
                            {supplier.name.charAt(0).toUpperCase()}
                          </div>
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-200">
                              {supplier.name}
                            </p>
                            {supplier.address && (
                              <p className="mt-1 max-w-[220px] truncate text-xs text-slate-500">
                                {supplier.address}
                              </p>
                            )}
                          </div>
                        </div>
                      </td>

                      <td className="px-5 py-4 text-slate-300">
                        {supplier.contact_person || (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        {supplier.email && (
                          <p className="max-w-[220px] truncate text-slate-300">
                            {supplier.email}
                          </p>
                        )}
                        {supplier.phone && (
                          <p className="mt-1 text-xs text-slate-500">
                            {supplier.phone}
                          </p>
                        )}
                        {!supplier.email && !supplier.phone && (
                          <span className="text-slate-600">—</span>
                        )}
                      </td>

                      <td className="px-5 py-4">
                        <span
                          className={`inline-flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-medium ${
                            supplier.is_active
                              ? "bg-emerald-500/10 text-emerald-400"
                              : "bg-slate-500/10 text-slate-400"
                          }`}
                        >
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              supplier.is_active
                                ? "bg-emerald-400"
                                : "bg-slate-500"
                            }`}
                          />
                          {supplier.is_active ? "Active" : "Inactive"}
                        </span>
                      </td>

                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-2">
                          <button
                            onClick={() => openEditModal(supplier)}
                            className="rounded-lg border border-[#30435E] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-blue-500/50 hover:bg-blue-500/10 hover:text-blue-300"
                          >
                            Edit
                          </button>

                          <button
                            onClick={() => toggleStatus(supplier)}
                            className="rounded-lg border border-[#30435E] px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-[#1E3150]"
                          >
                            {supplier.is_active ? "Deactivate" : "Activate"}
                          </button>

                          <button
                            onClick={() => deleteSupplier(supplier)}
                            className="rounded-lg border border-red-500/20 px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/10"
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

          {!loading && filteredSuppliers.length > 0 && (
            <div className="border-t border-[#26364D] px-5 py-3.5 text-xs text-slate-500">
              Showing {filteredSuppliers.length} of {suppliers.length} suppliers
            </div>
          )}
        </section>
      </div>

      {/* Add / Edit Modal */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/70 p-3 backdrop-blur-sm sm:p-5"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeModal();
            }
          }}
        >
          <div className="my-auto max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#30435E] bg-[#111C2E] shadow-2xl shadow-black/40">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#26364D] bg-[#111C2E] p-5 sm:p-6">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-blue-400">
                  Supplier management
                </div>
                <h2 className="mt-1 text-xl font-semibold">
                  {editingSupplier ? "Edit supplier" : "Add supplier"}
                </h2>
                <p className="mt-1 text-sm text-slate-400">
                  Enter your supplier's business details.
                </p>
              </div>

              <button
                onClick={closeModal}
                disabled={saving}
                aria-label="Close modal"
                className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#30435E] text-slate-400 transition hover:bg-[#1E3150] hover:text-white disabled:opacity-50"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSubmit} className="p-5 sm:p-6">
              <div className="grid gap-5 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className={labelClass}>Supplier name *</label>
                  <input
                    required
                    value={form.name}
                    onChange={(event) =>
                      setForm({ ...form, name: event.target.value })
                    }
                    placeholder="Enter supplier or company name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Contact person</label>
                  <input
                    value={form.contact_person}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        contact_person: event.target.value,
                      })
                    }
                    placeholder="Contact person's name"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Email address</label>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) =>
                      setForm({ ...form, email: event.target.value })
                    }
                    placeholder="supplier@example.com"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Phone number</label>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) =>
                      setForm({ ...form, phone: event.target.value })
                    }
                    placeholder="Enter phone number"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Status</label>
                  <select
                    value={form.is_active ? "active" : "inactive"}
                    onChange={(event) =>
                      setForm({
                        ...form,
                        is_active: event.target.value === "active",
                      })
                    }
                    className={inputClass}
                  >
                    <option value="active">Active</option>
                    <option value="inactive">Inactive</option>
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Address</label>
                  <textarea
                    rows={2}
                    value={form.address}
                    onChange={(event) =>
                      setForm({ ...form, address: event.target.value })
                    }
                    placeholder="Supplier's business address"
                    className={`${inputClass} resize-none`}
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className={labelClass}>Internal notes</label>
                  <textarea
                    rows={3}
                    value={form.notes}
                    onChange={(event) =>
                      setForm({ ...form, notes: event.target.value })
                    }
                    placeholder="Additional information about this supplier..."
                    className={`${inputClass} resize-none`}
                  />
                </div>
              </div>

              {error && (
                <div className="mt-5 rounded-xl border border-red-500/20 bg-red-500/[0.07] px-4 py-3 text-sm text-red-300">
                  {error}
                </div>
              )}

              <div className="mt-7 flex flex-col-reverse gap-3 border-t border-[#26364D] pt-5 sm:flex-row sm:justify-end">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={saving}
                  className="rounded-xl border border-[#30435E] px-5 py-3 text-sm font-medium text-slate-300 transition hover:bg-[#17243A] disabled:opacity-50"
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
                    : editingSupplier
                      ? "Save changes"
                      : "Add supplier"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
