
"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../../lib/supabase";

type AuditLog = {
  id: string;
  user_id: string;
  actor_id: string | null;
  entity_type: string;
  entity_id: string | null;
  entity_label: string | null;
  action: string;
  old_values: Record<string, unknown> | null;
  new_values: Record<string, unknown> | null;
  description: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
};

type Profile = {
  id: string;
  full_name: string | null;
  avatar_url: string | null;
};

type AuditAnalyticsRow = {
  activity_date: string;
  action: string;
  entity_type: string;
  event_count: number | string;
};

type ActionFilter = "all" | "insert" | "update" | "delete";
type AnalyticsDays = 7 | 30 | 90;

const PAGE_SIZE = 25;

const panelClass =
  "rounded-2xl border border-[#26364D] bg-[#111C2E]";

const sensitiveFieldPattern =
  /password|token|secret|email|phone|address|avatar|image_url|access_key|refresh_key/i;

const moduleLabels: Record<string, string> = {
  customers: "Customers",
  products: "Products",
  orders: "Orders",
  order_items: "Order Items",
  inventory_movements: "Inventory",
  suppliers: "Suppliers",
  purchases: "Purchases",
  expenses: "Expenses",
  returns: "Returns",
  return_items: "Return Items",
  customer_followups: "Follow-ups",
  customer_activities: "Customer Activities",
  customer_notes: "Customer Notes",
};

const moduleRoutes: Record<string, string> = {
  customers: "/customers",
  products: "/products",
  orders: "/orders",
  order_items: "/orders",
  inventory_movements: "/inventory",
  suppliers: "/suppliers",
  purchases: "/purchases",
  expenses: "/expenses",
  returns: "/returns",
  return_items: "/returns",
  customer_followups: "/follow-ups",
  customer_activities: "/customers",
  customer_notes: "/customers",
};

const actionLabels: Record<string, string> = {
  insert: "Created",
  update: "Updated",
  delete: "Deleted",
};

const fieldLabels: Record<string, string> = {
  name: "name",
  price: "price",
  cost_price: "cost price",
  stock_quantity: "stock quantity",
  quantity: "quantity",
  status: "status",
  order_date: "order date",
  order_number: "order number",
  total_amount: "total amount",
  refund_amount: "refund amount",
  amount: "amount",
  category: "category",
  description: "description",
  title: "title",
  notes: "notes",
  is_active: "active status",
  low_stock_threshold: "low stock threshold",
  reference_number: "reference number",
  payment_method: "payment method",
  reason: "reason",
  expense_date: "expense date",
  purchase_date: "purchase date",
};

const formatLabel = (value: string) =>
  value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

const humanizeField = (key: string) =>
  fieldLabels[key] || key.replace(/_/g, " ");

const isSameValue = (a: unknown, b: unknown) =>
  JSON.stringify(a) === JSON.stringify(b);

const formatValue = (value: unknown): string => {
  if (value === null || value === undefined) return "—";

  if (typeof value === "boolean") {
    return value ? "Yes" : "No";
  }

  if (typeof value === "object") {
    return JSON.stringify(value, null, 2) || "—";
  }

  return String(value);
};

const formatDate = (value: string) =>
  new Date(value).toLocaleString("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });

const getIndiaDateString = (date: Date) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

const getDateRange = (days: AnalyticsDays) => {
  const end = getIndiaDateString(new Date());
  const endDate = new Date(`${end}T00:00:00Z`);

  endDate.setUTCDate(endDate.getUTCDate() - (days - 1));

  return endDate.toISOString().slice(0, 10);
};

const formatChartDate = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en-IN", {
    day: "numeric",
    month: "short",
    timeZone: "UTC",
  });

const formatActivityValue = (
  key: string,
  value: unknown,
  log: AuditLog
): string => {
  if (value === null || value === undefined || value === "") {
    return "empty";
  }

  if (typeof value === "boolean") {
    if (key === "is_active") return value ? "Active" : "Inactive";
    return value ? "Yes" : "No";
  }

  if (
    typeof value === "number" &&
    /price|amount|refund|cost/i.test(key)
  ) {
    const currencyCode = String(
      log.new_values?.currency_code ||
        log.old_values?.currency_code ||
        "INR"
    ).toUpperCase();

    try {
      return new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: currencyCode,
        maximumFractionDigits: 2,
      }).format(value);
    } catch {
      return value.toLocaleString("en-IN");
    }
  }

  if (typeof value === "number") {
    return value.toLocaleString("en-IN");
  }

  if (typeof value === "object") {
    return "updated value";
  }

  const text = String(value);

  return text.length > 60
    ? `${text.slice(0, 57)}...`
    : `"${text}"`;
};

const getActivityDescription = (log: AuditLog): string => {
  const label = log.entity_label || "record";
  const module =
    moduleLabels[log.entity_type] || formatLabel(log.entity_type);

  const oldValues = log.old_values || {};
  const newValues = log.new_values || {};

  if (log.action === "insert") {
    return `Created ${module.toLowerCase()} record "${label}".`;
  }

  if (log.action === "delete") {
    return `Deleted ${module.toLowerCase()} record "${label}".`;
  }

  if (log.action !== "update") {
    return `${formatLabel(log.action)} ${module.toLowerCase()} record "${label}".`;
  }

  const changedKeys = Array.from(
    new Set([...Object.keys(oldValues), ...Object.keys(newValues)])
  ).filter((key) => {
    if (key === "id" || key === "user_id") return false;
    if (sensitiveFieldPattern.test(key)) return false;

    return !isSameValue(oldValues[key], newValues[key]);
  });

  if (changedKeys.length === 0) {
    return `Updated ${module.toLowerCase()} record "${label}".`;
  }

  if (
    log.entity_type === "orders" &&
    changedKeys.includes("status")
  ) {
    return `Changed order status from ${formatActivityValue(
      "status",
      oldValues.status,
      log
    )} to ${formatActivityValue("status", newValues.status, log)}.`;
  }

  const descriptions = changedKeys.slice(0, 2).map((key) => {
    return `changed ${humanizeField(key)} from ${formatActivityValue(
      key,
      oldValues[key],
      log
    )} to ${formatActivityValue(key, newValues[key], log)}`;
  });

  const remaining = changedKeys.length - descriptions.length;

  return (
    `${descriptions.join("; ")}.` +
    (remaining > 0
      ? ` And ${remaining} more field${remaining === 1 ? "" : "s"} changed.`
      : "")
  );
};

const getActionStyle = (action: string) => {
  const styles: Record<
    string,
    { color: string; background: string; border: string; icon: string }
  > = {
    insert: {
      color: "text-emerald-400",
      background: "bg-emerald-500/10",
      border: "border-emerald-500/20",
      icon: "+",
    },
    update: {
      color: "text-blue-400",
      background: "bg-blue-500/10",
      border: "border-blue-500/20",
      icon: "↻",
    },
    delete: {
      color: "text-red-400",
      background: "bg-red-500/10",
      border: "border-red-500/20",
      icon: "−",
    },
  };

  return (
    styles[action] || {
      color: "text-slate-400",
      background: "bg-slate-500/10",
      border: "border-slate-500/20",
      icon: "•",
    }
  );
};

const getInitials = (name: string) => {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) return "U";

  return parts
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
};

export default function AuditLogsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [profiles, setProfiles] = useState<Record<string, Profile>>({});
  const [userId, setUserId] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState("");

  const [search, setSearch] = useState("");
  const [actionFilter, setActionFilter] =
    useState<ActionFilter>("all");
  const [moduleFilter, setModuleFilter] = useState("all");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");

  const [page, setPage] = useState(1);
  const [totalCount, setTotalCount] = useState(0);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Analytics state
  const [analyticsDays, setAnalyticsDays] =
    useState<AnalyticsDays>(30);
  const [analyticsRows, setAnalyticsRows] =
    useState<AuditAnalyticsRow[]>([]);
  const [analyticsLoading, setAnalyticsLoading] = useState(true);
  const [analyticsError, setAnalyticsError] = useState("");
  const [analyticsRetry, setAnalyticsRetry] = useState(0);

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  // Build the Supabase query using the currently selected filters.
  const buildLogsQuery = useCallback(() => {
    let query = supabase
      .from("audit_logs")
      .select(
        "id,user_id,actor_id,entity_type,entity_id,entity_label,action,old_values,new_values,description,metadata,created_at",
        { count: "exact" }
      )
      .eq("user_id", userId || "");

    if (actionFilter !== "all") {
      query = query.eq("action", actionFilter);
    }

    if (moduleFilter !== "all") {
      query = query.eq("entity_type", moduleFilter);
    }

    if (fromDate) {
      query = query.gte(
        "created_at",
        new Date(`${fromDate}T00:00:00`).toISOString()
      );
    }

    if (toDate) {
      const nextDay = new Date(`${toDate}T00:00:00`);
      nextDay.setDate(nextDay.getDate() + 1);

      query = query.lt("created_at", nextDay.toISOString());
    }

    const searchTerm = search.trim().replace(/[(),]/g, "");

    if (searchTerm) {
      const pattern = `%${searchTerm}%`;

      query = query.or(
        `entity_label.ilike.${pattern},entity_type.ilike.${pattern},description.ilike.${pattern},entity_id.ilike.${pattern},action.ilike.${pattern}`
      );
    }

    return query;
  }, [
    supabase,
    userId,
    actionFilter,
    moduleFilter,
    fromDate,
    toDate,
    search,
  ]);

  // Fetch one page of records from Supabase.
  const loadLogs = useCallback(
    async (pageNumber: number) => {
      if (!userId) return;

      const start = (pageNumber - 1) * PAGE_SIZE;
      const end = start + PAGE_SIZE - 1;

      const { data, error, count } = await buildLogsQuery()
        .order("created_at", { ascending: false })
        .range(start, end);

      if (error) {
        setError(error.message);
        setLogs([]);
        setTotalCount(0);
        return;
      }

      const fetchedLogs = (data || []) as AuditLog[];

      setLogs(fetchedLogs);
      setTotalCount(count || 0);
      setError("");
      setExpandedId(null);

      const actorIds = Array.from(
        new Set(
          fetchedLogs
            .map((log) => log.actor_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      if (actorIds.length === 0) {
        setProfiles({});
        return;
      }

      const { data: profileData, error: profileError } =
        await supabase
          .from("profiles")
          .select("id,full_name,avatar_url")
          .in("id", actorIds);

      if (profileError) {
        console.warn(
          "Could not load audit actor profiles:",
          profileError.message
        );
        setProfiles({});
        return;
      }

      const profileMap: Record<string, Profile> = {};

      (profileData || []).forEach((profile) => {
        profileMap[profile.id] = profile as Profile;
      });

      setProfiles(profileMap);
    },
    [userId, supabase, buildLogsQuery]
  );

  // Initialize authentication.
  useEffect(() => {
    let mounted = true;

    const initialize = async () => {
      const {
        data: { user },
        error,
      } = await supabase.auth.getUser();

      if (!mounted) return;

      if (error || !user) {
        setError("Please sign in to view your audit history.");
        setLoading(false);
        setAnalyticsLoading(false);
        return;
      }

      setUserId(user.id);
    };

    initialize();

    return () => {
      mounted = false;
    };
  }, [supabase]);

  // Fetch whenever the page or active filters change.
  useEffect(() => {
    if (!userId) return;

    let active = true;

    const fetchPage = async () => {
      setLoading(true);

      await loadLogs(page);

      if (active) {
        setLoading(false);
      }
    };

    fetchPage();

    return () => {
      active = false;
    };
  }, [userId, page, loadLogs]);

  // Fetch analytics for the selected period.
  useEffect(() => {
    if (!userId) return;

    let active = true;

    const loadAnalytics = async () => {
      setAnalyticsLoading(true);
      setAnalyticsError("");

      const { data, error } = await supabase.rpc(
        "get_audit_analytics",
        { p_days: analyticsDays }
      );

      if (!active) return;

      if (error) {
        setAnalyticsRows([]);
        setAnalyticsError(error.message);
        setAnalyticsLoading(false);
        return;
      }

      setAnalyticsRows(
        ((data || []) as AuditAnalyticsRow[]).map((row) => ({
          ...row,
          event_count: Number(row.event_count),
        }))
      );

      setAnalyticsLoading(false);
    };

    loadAnalytics();

    return () => {
      active = false;
    };
  }, [userId, analyticsDays, analyticsRetry, supabase]);

  // Calculate analytics summaries and chart data.
  const analyticsSummary = useMemo(() => {
    const totals = {
      total: 0,
      insert: 0,
      update: 0,
      delete: 0,
    };

    const dailyTotals: Record<string, number> = {};
    const moduleTotals: Record<string, number> = {};

    analyticsRows.forEach((row) => {
      const count = Number(row.event_count) || 0;

      totals.total += count;

      if (row.action === "insert") totals.insert += count;
      if (row.action === "update") totals.update += count;
      if (row.action === "delete") totals.delete += count;

      dailyTotals[row.activity_date] =
        (dailyTotals[row.activity_date] || 0) + count;

      moduleTotals[row.entity_type] =
        (moduleTotals[row.entity_type] || 0) + count;
    });

    const startDate = getDateRange(analyticsDays);
    const endDate = getIndiaDateString(new Date());

    const dailyActivity: { date: string; count: number }[] = [];

    const cursor = new Date(`${startDate}T00:00:00Z`);
    const lastDate = new Date(`${endDate}T00:00:00Z`);

    while (cursor <= lastDate) {
      const date = cursor.toISOString().slice(0, 10);

      dailyActivity.push({
        date,
        count: dailyTotals[date] || 0,
      });

      cursor.setUTCDate(cursor.getUTCDate() + 1);
    }

    const topModules = Object.entries(moduleTotals)
      .map(([key, count]) => ({
        key,
        label: moduleLabels[key] || formatLabel(key),
        count,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    return {
      totals,
      dailyActivity,
      topModules,
      maxDailyCount: Math.max(
        1,
        ...dailyActivity.map((item) => item.count)
      ),
      maxModuleCount: Math.max(
        1,
        ...topModules.map((item) => item.count)
      ),
    };
  }, [analyticsRows, analyticsDays]);

  // Safely derive chart labels. These remain undefined if the array is empty.
  const chartStartDate = analyticsSummary.dailyActivity[0]?.date;

  const chartMiddleDate =
    analyticsSummary.dailyActivity[
      Math.floor((analyticsSummary.dailyActivity.length - 1) / 2)
    ]?.date;

  const chartEndDate =
    analyticsSummary.dailyActivity[
      analyticsSummary.dailyActivity.length - 1
    ]?.date;

  const handleRefresh = async () => {
    if (!userId || refreshing) return;

    setRefreshing(true);
    setAnalyticsRetry((current) => current + 1);

    try {
      await loadLogs(page);
    } finally {
      setRefreshing(false);
    }
  };

  const clearFilters = () => {
    setSearch("");
    setActionFilter("all");
    setModuleFilter("all");
    setFromDate("");
    setToDate("");
    setPage(1);
  };

  const hasFilters =
    search !== "" ||
    actionFilter !== "all" ||
    moduleFilter !== "all" ||
    fromDate !== "" ||
    toDate !== "";

  const getChanges = (log: AuditLog) => {
    const oldValues = log.old_values || {};
    const newValues = log.new_values || {};

    const keys = Array.from(
      new Set([...Object.keys(oldValues), ...Object.keys(newValues)])
    );

    return keys
      .filter((key) => !sensitiveFieldPattern.test(key))
      .filter((key) => {
        if (key === "user_id" || key === "id") return false;

        if (log.action === "insert") {
          return newValues[key] !== undefined;
        }

        if (log.action === "delete") {
          return oldValues[key] !== undefined;
        }

        return !isSameValue(oldValues[key], newValues[key]);
      })
      .slice(0, 30)
      .map((key) => ({
        key,
        oldValue: oldValues[key],
        newValue: newValues[key],
      }));
  };

  const getActor = (log: AuditLog) => {
    if (!log.actor_id) {
      return {
        name: "System",
        avatar: null as string | null,
      };
    }

    const profile = profiles[log.actor_id];

    if (profile?.full_name?.trim()) {
      return {
        name: profile.full_name.trim(),
        avatar: profile.avatar_url,
      };
    }

    if (log.actor_id === userId) {
      return {
        name: "You",
        avatar: null,
      };
    }

    return {
      name: "Unknown user",
      avatar: null,
    };
  };

  const getRecordHref = (log: AuditLog) => {
    if (!log.entity_id || log.action === "delete") {
      return null;
    }

    if (log.entity_type === "customers") {
      return `/customers/${log.entity_id}`;
    }

    if (log.entity_type === "orders") {
      return `/orders/${log.entity_id}`;
    }

    return null;
  };

  const getModuleHref = (log: AuditLog) =>
    moduleRoutes[log.entity_type] || null;

  // Export every record matching the current filters.
  const handleExportCSV = async () => {
    if (!userId || exporting || totalCount === 0) return;

    setExporting(true);
    setError("");

    try {
      const allLogs: AuditLog[] = [];
      const batchSize = 1000;
      let offset = 0;

      while (true) {
        const { data, error } = await buildLogsQuery()
          .order("created_at", { ascending: false })
          .range(offset, offset + batchSize - 1);

        if (error) throw error;

        const batch = (data || []) as AuditLog[];
        allLogs.push(...batch);

        if (batch.length < batchSize) break;

        offset += batchSize;
      }

      const actorIds = Array.from(
        new Set(
          allLogs
            .map((log) => log.actor_id)
            .filter((id): id is string => Boolean(id))
        )
      );

      const actorProfiles: Record<string, Profile> = {};

      for (let i = 0; i < actorIds.length; i += 500) {
        const batchIds = actorIds.slice(i, i + 500);

        const { data: profileData, error: profileError } =
          await supabase
            .from("profiles")
            .select("id,full_name,avatar_url")
            .in("id", batchIds);

        if (profileError) {
          console.warn(
            "Could not load export actor profiles:",
            profileError.message
          );
          continue;
        }

        (profileData || []).forEach((profile) => {
          actorProfiles[profile.id] = profile as Profile;
        });
      }

      const headers = [
        "Date",
        "Actor",
        "Module",
        "Record",
        "Action",
        "Description",
        "Changed Fields",
        "Record ID",
      ];

      const escapeCSV = (value: unknown) =>
        `"${String(value ?? "").replace(/"/g, '""')}"`;

      const rows = allLogs.map((log) => {
        const actor = log.actor_id
          ? actorProfiles[log.actor_id]?.full_name ||
            (log.actor_id === userId ? "You" : "Unknown user")
          : "System";

        const changedFields = getChanges(log)
          .map((change) => change.key)
          .join(", ");

        return [
          formatDate(log.created_at),
          actor,
          moduleLabels[log.entity_type] ||
            formatLabel(log.entity_type),
          log.entity_label || "Unnamed record",
          actionLabels[log.action] || formatLabel(log.action),
          getActivityDescription(log),
          changedFields,
          log.entity_id || "",
        ].map(escapeCSV);
      });

      const csv = [
        headers.map(escapeCSV).join(","),
        ...rows.map((row) => row.join(",")),
      ].join("\r\n");

      const blob = new Blob(["\uFEFF" + csv], {
        type: "text/csv;charset=utf-8;",
      });

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      link.href = url;
      link.download = `flow-audit-trail-${new Date()
        .toISOString()
        .slice(0, 10)}.csv`;

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);
    } catch (exportError) {
      console.error("Audit CSV export failed:", exportError);

      setError(
        exportError instanceof Error
          ? exportError.message
          : "Could not export audit history."
      );
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full max-w-6xl min-w-0 space-y-6 sm:space-y-7">
        {/* Header */}
        <div className="flex min-w-0 flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.16em] text-blue-400 sm:text-xs">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Workspace / Activity
            </div>

            <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
              Audit Trail
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
              A detailed history of changes across your business workspace.
            </p>
          </div>

          <div className="flex w-full shrink-0 flex-col gap-2 sm:w-auto sm:flex-row">
            <button
              type="button"
              onClick={handleExportCSV}
              disabled={exporting || loading || totalCount === 0}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-sm text-slate-300 transition hover:border-[#40536D] hover:text-white disabled:opacity-50"
            >
              <span>↓</span>
              {exporting ? "Exporting..." : "Export CSV"}
            </button>

            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || !userId}
              className="flex min-h-11 items-center justify-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-sm text-slate-300 transition hover:border-[#40536D] hover:text-white disabled:opacity-50"
            >
              <span className={refreshing ? "animate-spin" : ""}>↻</span>
              {refreshing ? "Refreshing..." : "Refresh"}
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex min-w-0 items-start gap-3 break-words rounded-xl border border-red-500/20 bg-red-500/[0.07] p-4 text-sm text-red-300">
            <span className="shrink-0 font-semibold">!</span>
            <p className="min-w-0 break-words">{error}</p>
          </div>
        )}

        {/* Audit Analytics */}
        <section className={`${panelClass} space-y-5 p-4 sm:p-5`}>
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base font-semibold text-white">
                  Activity overview
                </h2>
                <span className="rounded-md border border-blue-500/20 bg-blue-500/10 px-2 py-1 text-[10px] font-medium text-blue-300">
                  Analytics
                </span>
              </div>
              <p className="mt-1 text-xs text-slate-500">
                Workspace activity across your selected period.
              </p>
            </div>

            <div className="grid grid-cols-3 rounded-xl border border-[#293B54] bg-[#0D1728] p-1">
              {([7, 30, 90] as AnalyticsDays[]).map((days) => (
                <button
                  key={days}
                  type="button"
                  onClick={() => setAnalyticsDays(days)}
                  className={`min-h-9 rounded-lg px-4 text-xs font-medium transition ${
                    analyticsDays === days
                      ? "bg-blue-600 text-white shadow-sm"
                      : "text-slate-400 hover:text-white"
                  }`}
                >
                  {days} days
                </button>
              ))}
            </div>
          </div>

          {analyticsError && (
            <div className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] p-4 sm:flex-row sm:items-center sm:justify-between">
              <p className="break-words text-xs text-red-300">
                Could not load analytics: {analyticsError}
              </p>
              <button
                type="button"
                onClick={() => setAnalyticsRetry((current) => current + 1)}
                className="shrink-0 text-xs font-medium text-red-300 underline"
              >
                Retry
              </button>
            </div>
          )}

          {/* Analytics summary cards */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              {
                label: "Total events",
                value: analyticsSummary.totals.total,
                color: "text-white",
                dot: "bg-blue-400",
              },
              {
                label: "Created",
                value: analyticsSummary.totals.insert,
                color: "text-emerald-400",
                dot: "bg-emerald-400",
              },
              {
                label: "Updated",
                value: analyticsSummary.totals.update,
                color: "text-blue-400",
                dot: "bg-blue-400",
              },
              {
                label: "Deleted",
                value: analyticsSummary.totals.delete,
                color: "text-red-400",
                dot: "bg-red-400",
              },
            ].map((item) => (
              <div
                key={item.label}
                className="min-w-0 rounded-xl border border-[#26364D] bg-[#0D1728] p-3.5 sm:p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-400">{item.label}</p>
                  <span className={`h-2 w-2 rounded-full ${item.dot}`} />
                </div>
                <p className={`mt-3 text-2xl font-semibold ${item.color}`}>
                  {analyticsLoading
                    ? "—"
                    : item.value.toLocaleString("en-IN")}
                </p>
              </div>
            ))}
          </div>

          {/* Daily activity chart */}
          <div className="rounded-xl border border-[#26364D] bg-[#0D1728] p-4 sm:p-5">
            <div className="mb-5 flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-white">
                  Activity trend
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  Recorded changes per day
                </p>
              </div>
              <span className="text-xs text-slate-500">
                {analyticsDays}-day view
              </span>
            </div>

            {analyticsLoading ? (
              <div className="flex h-44 items-end gap-2">
                {Array.from({ length: 14 }).map((_, index) => (
                  <div
                    key={index}
                    className="flex-1 animate-pulse rounded-t-md bg-[#26364D]"
                    style={{
                      height: `${25 + ((index * 17) % 60)}%`,
                    }}
                  />
                ))}
              </div>
            ) : analyticsSummary.totals.total === 0 ? (
              <div className="flex h-40 items-center justify-center text-center">
                <div>
                  <p className="text-sm font-medium text-slate-300">
                    No activity in this period
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Workspace changes will appear here when recorded.
                  </p>
                </div>
              </div>
            ) : (
              <>
                <div className="flex h-44 items-end gap-1.5 border-b border-[#293B54] pb-0 sm:gap-2">
                  {analyticsSummary.dailyActivity.map((item) => {
                    const height =
                      item.count === 0
                        ? 2
                        : Math.max(
                            5,
                            (item.count /
                              analyticsSummary.maxDailyCount) *
                              100
                          );

                    return (
                      <div
                        key={item.date}
                        className="group relative flex h-full min-w-0 flex-1 flex-col justify-end"
                        title={`${formatChartDate(item.date)}: ${item.count} events`}
                      >
                        <div
                          className={`w-full rounded-t-sm transition-all duration-300 ${
                            item.count > 0
                              ? "bg-blue-500/80 group-hover:bg-blue-400"
                              : "bg-[#26364D]"
                          }`}
                          style={{ height: `${height}%` }}
                        />

                        <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 hidden -translate-x-1/2 whitespace-nowrap rounded-lg border border-[#344966] bg-[#172337] px-2.5 py-1.5 text-[10px] text-white shadow-xl group-hover:block">
                          {formatChartDate(item.date)} · {item.count} events
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Safe chart date labels */}
                <div className="mt-3 flex items-center justify-between text-[10px] text-slate-500">
                  <span>
                    {chartStartDate
                      ? formatChartDate(chartStartDate)
                      : "—"}
                  </span>

                  <span>
                    {chartMiddleDate
                      ? formatChartDate(chartMiddleDate)
                      : "—"}
                  </span>

                  <span>
                    {chartEndDate
                      ? formatChartDate(chartEndDate)
                      : "—"}
                  </span>
                </div>
              </>
            )}
          </div>

          {/* Module breakdown */}
          <div className="rounded-xl border border-[#26364D] bg-[#0D1728] p-4 sm:p-5">
            <div className="mb-5">
              <h3 className="text-sm font-semibold text-white">
                Most active modules
              </h3>
              <p className="mt-1 text-[11px] text-slate-500">
                Modules with the highest number of recorded changes.
              </p>
            </div>

            {analyticsLoading ? (
              <div className="space-y-4">
                {[1, 2, 3, 4].map((item) => (
                  <div
                    key={item}
                    className="h-9 animate-pulse rounded-lg bg-[#172337]"
                  />
                ))}
              </div>
            ) : analyticsSummary.topModules.length === 0 ? (
              <p className="py-8 text-center text-xs text-slate-500">
                No module activity to display.
              </p>
            ) : (
              <div className="space-y-4">
                {analyticsSummary.topModules.map((module) => (
                  <div key={module.key}>
                    <div className="mb-2 flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate text-xs font-medium text-slate-300">
                        {module.label}
                      </span>
                      <span className="shrink-0 text-xs font-semibold tabular-nums text-white">
                        {module.count.toLocaleString("en-IN")}
                      </span>
                    </div>

                    <div className="h-2 overflow-hidden rounded-full bg-[#26364D]">
                      <div
                        className="h-full rounded-full bg-blue-500 transition-all duration-500"
                        style={{
                          width: `${
                            (module.count /
                              analyticsSummary.maxModuleCount) *
                            100
                          }%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <p className="text-[10px] text-slate-600">
            Analytics are calculated from your audit records and are independent
            of the activity-history filters below.
          </p>
        </section>

        {/* Filters */}
        <section className={`${panelClass} space-y-4 p-4 sm:p-5`}>
          <div className="flex flex-col gap-1">
            <h2 className="text-sm font-semibold text-white">
              Find an activity
            </h2>
            <p className="text-xs text-slate-500">
              Search and narrow down your recorded changes.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-2 block text-xs font-medium text-slate-400">
                Search
              </label>
              <input
                type="text"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="Search records, modules or descriptions..."
                className="min-h-11 w-full rounded-xl border border-[#293B54] bg-[#0D1728] px-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-400">
                Module
              </label>
              <select
                value={moduleFilter}
                onChange={(event) => {
                  setModuleFilter(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-full rounded-xl border border-[#293B54] bg-[#0D1728] px-3 text-sm text-slate-200 outline-none focus:border-blue-500"
              >
                <option value="all">All modules</option>
                {Object.entries(moduleLabels).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-400">
                Action
              </label>
              <select
                value={actionFilter}
                onChange={(event) => {
                  setActionFilter(event.target.value as ActionFilter);
                  setPage(1);
                }}
                className="min-h-11 w-full rounded-xl border border-[#293B54] bg-[#0D1728] px-3 text-sm text-slate-200 outline-none focus:border-blue-500"
              >
                <option value="all">All actions</option>
                <option value="insert">Created</option>
                <option value="update">Updated</option>
                <option value="delete">Deleted</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-2 block text-xs font-medium text-slate-400">
                From date
              </label>
              <input
                type="date"
                value={fromDate}
                max={toDate || undefined}
                onChange={(event) => {
                  setFromDate(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-full rounded-xl border border-[#293B54] bg-[#0D1728] px-3 text-sm text-slate-300 outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-xs font-medium text-slate-400">
                To date
              </label>
              <input
                type="date"
                value={toDate}
                min={fromDate || undefined}
                onChange={(event) => {
                  setToDate(event.target.value);
                  setPage(1);
                }}
                className="min-h-11 w-full rounded-xl border border-[#293B54] bg-[#0D1728] px-3 text-sm text-slate-300 outline-none focus:border-blue-500"
              />
            </div>
          </div>

          {hasFilters && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="min-h-9 text-xs font-medium text-blue-400 transition hover:text-blue-300"
              >
                Clear all filters
              </button>
            </div>
          )}
        </section>

        {/* Activity list */}
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-base font-semibold text-white">
                Activity history
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                {loading
                  ? "Loading recorded activity..."
                  : `Showing ${logs.length} of ${totalCount.toLocaleString("en-IN")} matching events`}
              </p>
            </div>
          </div>

          {loading ? (
            <div className={`${panelClass} space-y-3 p-4 sm:p-5`}>
              {[1, 2, 3, 4].map((item) => (
                <div
                  key={item}
                  className="h-24 animate-pulse rounded-xl bg-[#0D1728]"
                />
              ))}
            </div>
          ) : logs.length === 0 ? (
            <div
              className={`${panelClass} px-5 py-16 text-center sm:px-6 sm:py-20`}
            >
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#26364D] bg-[#0D1728] text-2xl text-slate-400">
                ◷
              </div>

              <h3 className="mt-5 text-lg font-semibold text-white">
                {totalCount === 0
                  ? "No activity recorded yet"
                  : "No matching activity"}
              </h3>

              <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
                {totalCount === 0
                  ? "Changes made across your workspace will appear here automatically."
                  : "Try changing your search or filters to find the activity you're looking for."}
              </p>

              {hasFilters && (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-5 min-h-10 text-sm font-medium text-blue-400 hover:text-blue-300"
                >
                  Clear filters
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {logs.map((log) => {
                const style = getActionStyle(log.action);
                const expanded = expandedId === log.id;
                const changes = getChanges(log);
                const actor = getActor(log);
                const recordHref = getRecordHref(log);
                const moduleHref = getModuleHref(log);

                return (
                  <article
                    key={log.id}
                    className="min-w-0 overflow-hidden rounded-2xl border border-[#26364D] bg-[#111C2E] transition-colors hover:border-[#344966]"
                  >
                    <div className="flex min-w-0 flex-col gap-4 p-4 sm:flex-row sm:items-start sm:p-5">
                      <div
                        className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg font-semibold ${style.background} ${style.border} ${style.color}`}
                      >
                        {style.icon}
                      </div>

                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {recordHref ? (
                            <Link
                              href={recordHref}
                              className="min-w-0 break-words text-sm font-semibold text-white transition hover:text-blue-400 hover:underline"
                              title="Open this record"
                            >
                              {log.entity_label || "Unnamed record"}
                              <span className="ml-1 text-xs text-blue-400">
                                ↗
                              </span>
                            </Link>
                          ) : (
                            <h3 className="min-w-0 break-words text-sm font-semibold text-white">
                              {log.entity_label || "Unnamed record"}
                            </h3>
                          )}

                          <span
                            className={`rounded-md border px-2 py-1 text-[10px] font-medium ${style.background} ${style.border} ${style.color}`}
                          >
                            {actionLabels[log.action] ||
                              formatLabel(log.action)}
                          </span>

                          <span className="rounded-md border border-[#34445D] bg-[#172337] px-2 py-1 text-[10px] font-medium text-slate-400">
                            {moduleLabels[log.entity_type] ||
                              formatLabel(log.entity_type)}
                          </span>
                        </div>

                        <p className="mt-2 break-words text-sm leading-6 text-slate-400">
                          {getActivityDescription(log)}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-[11px] text-slate-500">
                          <span>{formatDate(log.created_at)}</span>

                          <span className="inline-flex items-center gap-2">
                            {actor.avatar ? (
                              <img
                                src={actor.avatar}
                                alt=""
                                className="h-6 w-6 rounded-full border border-[#34445D] object-cover"
                              />
                            ) : (
                              <span className="flex h-6 w-6 items-center justify-center rounded-full border border-[#34445D] bg-[#1B2B42] text-[9px] font-semibold text-blue-300">
                                {getInitials(actor.name)}
                              </span>
                            )}
                            <span>
                              By{" "}
                              <span className="font-medium text-slate-300">
                                {actor.name}
                              </span>
                            </span>
                          </span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() =>
                          setExpandedId(expanded ? null : log.id)
                        }
                        aria-expanded={expanded}
                        className="flex min-h-10 w-full shrink-0 items-center justify-center gap-2 rounded-lg border border-[#293B54] px-3 py-2 text-xs font-medium text-slate-300 transition hover:bg-[#172337] hover:text-white sm:w-auto"
                      >
                        {expanded ? "Hide details" : "View details"}
                        <span>{expanded ? "↑" : "↓"}</span>
                      </button>
                    </div>

                    {expanded && (
                      <div className="border-t border-[#26364D] bg-[#0D1728]/60 p-4 sm:p-5">
                        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                          <h4 className="text-sm font-semibold text-white">
                            Change details
                          </h4>

                          <span className="text-[10px] text-slate-500">
                            {changes.length} visible fields
                          </span>
                        </div>

                        {changes.length === 0 ? (
                          <p className="rounded-xl border border-[#26364D] bg-[#111C2E] p-4 text-xs leading-5 text-slate-500">
                            No displayable field changes are available for this event.
                          </p>
                        ) : (
                          <div className="space-y-3">
                            {changes.map((change) => (
                              <div
                                key={change.key}
                                className="min-w-0 rounded-xl border border-[#26364D] bg-[#111C2E] p-3 sm:p-4"
                              >
                                <p className="mb-3 text-xs font-semibold text-slate-300">
                                  {formatLabel(change.key)}
                                </p>

                                {log.action === "update" ? (
                                  <div className="grid min-w-0 grid-cols-1 gap-3 md:grid-cols-2">
                                    <div className="min-w-0">
                                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-red-400">
                                        Previous value
                                      </p>
                                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-red-500/[0.05] p-3 text-xs leading-5 text-slate-300">
                                        {formatValue(change.oldValue).slice(
                                          0,
                                          500
                                        )}
                                      </pre>
                                    </div>

                                    <div className="min-w-0">
                                      <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-emerald-400">
                                        New value
                                      </p>
                                      <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-emerald-500/[0.05] p-3 text-xs leading-5 text-slate-300">
                                        {formatValue(change.newValue).slice(
                                          0,
                                          500
                                        )}
                                      </pre>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="min-w-0">
                                    <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                                      {log.action === "insert"
                                        ? "Recorded value"
                                        : "Previous value"}
                                    </p>
                                    <pre className="max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-lg bg-[#0D1728] p-3 text-xs leading-5 text-slate-300">
                                      {formatValue(
                                        log.action === "insert"
                                          ? change.newValue
                                          : change.oldValue
                                      ).slice(0, 500)}
                                    </pre>
                                  </div>
                                )}
                              </div>
                            ))}
                          </div>
                        )}

                        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                          {recordHref ? (
                            <Link
                              href={recordHref}
                              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-blue-500/30 bg-blue-500/10 px-3 py-2 text-xs font-medium text-blue-300 transition hover:bg-blue-500/20"
                            >
                              Open record <span>↗</span>
                            </Link>
                          ) : moduleHref ? (
                            <Link
                              href={moduleHref}
                              className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-[#34445D] bg-[#172337] px-3 py-2 text-xs font-medium text-slate-300 transition hover:border-blue-500/40 hover:text-white"
                            >
                              Open{" "}
                              {moduleLabels[log.entity_type] || "module"}
                              <span>↗</span>
                            </Link>
                          ) : (
                            <span className="text-xs text-slate-500">
                              No dedicated page available for this module.
                            </span>
                          )}

                          {log.entity_id && (
                            <p className="break-all text-[10px] text-slate-600">
                              Record ID: {log.entity_id}
                            </p>
                          )}
                        </div>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {!loading && totalCount > 0 && (
            <div
              className={`${panelClass} flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:justify-between`}
            >
              <p className="text-xs text-slate-400">
                Showing{" "}
                <span className="font-semibold text-white">
                  {(page - 1) * PAGE_SIZE + 1}
                </span>
                {" – "}
                <span className="font-semibold text-white">
                  {Math.min(page * PAGE_SIZE, totalCount)}
                </span>
                {" of "}
                <span className="font-semibold text-white">
                  {totalCount.toLocaleString("en-IN")}
                </span>
                {" events"}
              </p>

              <div className="flex items-center justify-between gap-2 sm:justify-end">
                <button
                  type="button"
                  disabled={page <= 1 || loading}
                  onClick={() =>
                    setPage((current) => Math.max(1, current - 1))
                  }
                  className="min-h-10 rounded-lg border border-[#293B54] px-3 text-xs font-medium text-slate-300 transition hover:bg-[#172337] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  ← Previous
                </button>

                <span className="px-2 text-xs text-slate-400">
                  Page{" "}
                  <span className="font-semibold text-white">{page}</span>
                  {" of "}
                  {totalPages}
                </span>

                <button
                  type="button"
                  disabled={page >= totalPages || loading}
                  onClick={() =>
                    setPage((current) =>
                      Math.min(totalPages, current + 1)
                    )
                  }
                  className="min-h-10 rounded-lg border border-[#293B54] px-3 text-xs font-medium text-slate-300 transition hover:bg-[#172337] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Next →
                </button>
              </div>
            </div>
          )}
        </section>

        {/* Footer */}
        {!loading && totalCount > 0 && (
          <div className="flex flex-col gap-1 px-1 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
            <p>
              {totalCount.toLocaleString("en-IN")} matching audit events
            </p>
            <p>{PAGE_SIZE} records per page</p>
          </div>
        )}
      </div>
    </div>
  );
}
