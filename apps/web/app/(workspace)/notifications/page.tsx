
"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "../../../lib/supabase";

type Notification = {
  id: string;
  title: string;
  message: string;
  type: "low_stock" | "follow_up" | "order" | "system";
  related_id: string | null;
  is_read: boolean;
  created_at: string;
};

type Filter = "all" | "unread" | "read";

const panelClass =
  "rounded-2xl border border-[#26364D] bg-[#111C2E]";

export default function NotificationsPage() {
  const supabase = createClient();

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const loadNotifications = useCallback(async (id: string) => {
    const { data, error } = await supabase
      .from("notifications")
      .select("*")
      .eq("user_id", id)
      .order("created_at", { ascending: false })
      .limit(200);

    if (error) {
      setError(error.message);
      return;
    }

    setNotifications((data || []) as Notification[]);
    setError("");
  }, [supabase]);

  useEffect(() => {
    let channel: ReturnType<typeof supabase.channel> | null = null;
    let mounted = true;

    async function initialize() {
      const { data, error } = await supabase.auth.getUser();

      if (!mounted) return;

      if (error || !data.user) {
        setError("Please sign in to view notifications.");
        setLoading(false);
        return;
      }

      const id = data.user.id;
      setUserId(id);

      await loadNotifications(id);

      if (!mounted) return;

      channel = supabase
        .channel(`notifications-${id}`)
        .on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${id}`,
          },
          () => {
            loadNotifications(id);
          }
        )
        .subscribe();

      setLoading(false);
    }

    initialize();

    return () => {
      mounted = false;

      if (channel) {
        supabase.removeChannel(channel);
      }
    };
  }, [loadNotifications, supabase]);

  const markAsRead = async (notification: Notification) => {
    if (notification.is_read) return;

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notification.id)
      .eq("user_id", userId);

    if (error) {
      setError(error.message);
      return;
    }

    setNotifications((current) =>
      current.map((item) =>
        item.id === notification.id
          ? { ...item, is_read: true }
          : item
      )
    );
  };

  const markAllAsRead = async () => {
    if (!userId) return;

    const { error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("user_id", userId)
      .eq("is_read", false);

    if (error) {
      setError(error.message);
      return;
    }

    setNotifications((current) =>
      current.map((item) => ({ ...item, is_read: true }))
    );
  };

  const deleteNotification = async (id: string) => {
    if (!userId) return;

    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("id", id)
      .eq("user_id", userId);

    if (error) {
      setError(error.message);
      return;
    }

    setNotifications((current) =>
      current.filter((item) => item.id !== id)
    );
  };

  const clearReadNotifications = async () => {
    if (!userId) return;

    const { error } = await supabase
      .from("notifications")
      .delete()
      .eq("user_id", userId)
      .eq("is_read", true);

    if (error) {
      setError(error.message);
      return;
    }

    setNotifications((current) =>
      current.filter((item) => !item.is_read)
    );
  };

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  const readCount = notifications.length - unreadCount;

  const filteredNotifications = notifications.filter((item) => {
    if (filter === "unread") return !item.is_read;
    if (filter === "read") return item.is_read;
    return true;
  });

  const getTypeLabel = (type: Notification["type"]) => {
    const labels = {
      low_stock: "Inventory",
      follow_up: "Follow-up",
      order: "Order",
      system: "System",
    };

    return labels[type] || "Notification";
  };

  const getDestination = (type: Notification["type"]) => {
    const destinations = {
      low_stock: "/inventory",
      follow_up: "/follow-ups",
      order: "/orders",
      system: "/notifications",
    };

    return destinations[type];
  };

  const getTypeStyle = (type: Notification["type"]) => {
    const styles = {
      low_stock: {
        icon: "▦",
        color: "text-amber-400",
        background: "bg-amber-500/10",
        border: "border-amber-500/20",
      },
      follow_up: {
        icon: "↗",
        color: "text-violet-400",
        background: "bg-violet-500/10",
        border: "border-violet-500/20",
      },
      order: {
        icon: "▤",
        color: "text-blue-400",
        background: "bg-blue-500/10",
        border: "border-blue-500/20",
      },
      system: {
        icon: "⚙",
        color: "text-slate-400",
        background: "bg-slate-500/10",
        border: "border-slate-500/20",
      },
    };

    return styles[type] || styles.system;
  };

  const formatDate = (date: string) =>
    new Date(date).toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });

  const handleRefresh = async () => {
    if (!userId || refreshing) return;

    setRefreshing(true);
    await loadNotifications(userId);
    setRefreshing(false);
  };

  const metricCards = [
    {
      label: "Total notifications",
      value: notifications.length,
      description: "All recent activity",
      color: "text-white",
      indicator: "bg-blue-400",
    },
    {
      label: "Unread",
      value: unreadCount,
      description: "Require your attention",
      color: "text-blue-400",
      indicator: "bg-blue-400",
    },
    {
      label: "Read",
      value: readCount,
      description: "Already reviewed",
      color: "text-emerald-400",
      indicator: "bg-emerald-400",
    },
  ];

  return (
    <div className="min-h-screen bg-[#0B1220] px-5 py-7 text-[#E8EEF7] sm:px-8 md:py-9">
      <div className="mx-auto max-w-6xl space-y-7">

        {/* Header */}
        <div className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="mb-3 flex items-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-blue-400">
              <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
              Workspace / Notifications
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-semibold tracking-tight text-white">
                Notifications
              </h1>

              {unreadCount > 0 && (
                <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-300">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <p className="mt-2 text-sm text-slate-400">
              Stay updated on your orders, inventory and follow-ups.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadCount === 0}
              className="rounded-xl border border-[#344966] bg-[#111C2E] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-[#17243A] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Mark all as read
            </button>

            <button
              type="button"
              onClick={clearReadNotifications}
              disabled={readCount === 0}
              className="rounded-xl border border-red-500/20 bg-red-500/[0.05] px-4 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              Clear read
            </button>
          </div>
        </div>

        {/* Metrics */}
        <div className="grid gap-4 sm:grid-cols-3">
          {metricCards.map((item) => (
            <div
              key={item.label}
              className="rounded-2xl border border-[#26364D] bg-[#111C2E] p-5 transition-colors hover:border-[#344966]"
            >
              <div className="flex items-center justify-between">
                <p className="text-sm text-slate-400">{item.label}</p>
                <span className={`h-2 w-2 rounded-full ${item.indicator}`} />
              </div>

              <p className={`mt-4 text-3xl font-semibold tracking-tight ${item.color}`}>
                {loading ? "—" : item.value}
              </p>

              <p className="mt-2 text-xs text-slate-500">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* Filters and refresh */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2">
            {(["all", "unread", "read"] as Filter[]).map((value) => {
              const count =
                value === "all"
                  ? notifications.length
                  : value === "unread"
                    ? unreadCount
                    : readCount;

              return (
                <button
                  key={value}
                  type="button"
                  onClick={() => setFilter(value)}
                  className={`flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-medium capitalize transition ${
                    filter === value
                      ? "border border-blue-500/30 bg-blue-500/10 text-blue-300"
                      : "border border-[#26364D] bg-[#111C2E] text-slate-400 hover:border-[#40536D] hover:text-slate-200"
                  }`}
                >
                  {value}
                  <span
                    className={`rounded-md px-1.5 py-0.5 text-[10px] ${
                      filter === value
                        ? "bg-blue-500/15 text-blue-300"
                        : "bg-[#0D1728] text-slate-500"
                    }`}
                  >
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || !userId}
            className="flex items-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-sm text-slate-300 transition hover:border-[#40536D] hover:text-white disabled:opacity-50"
          >
            <span className={refreshing ? "animate-spin" : ""}>↻</span>
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/[0.07] p-4 text-sm text-red-300">
            <span className="font-semibold">!</span>
            <p>{error}</p>
          </div>
        )}

        {/* Notification list */}
        {loading ? (
          <div className={`${panelClass} space-y-3 p-5`}>
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-xl bg-[#0D1728]"
              />
            ))}
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className={`${panelClass} px-6 py-20 text-center`}>
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border border-[#26364D] bg-[#0D1728] text-2xl text-slate-400">
              ♧
            </div>

            <h2 className="mt-5 text-lg font-semibold text-white">
              {filter === "unread"
                ? "You're all caught up"
                : filter === "read"
                  ? "No read notifications"
                  : "No notifications yet"}
            </h2>

            <p className="mx-auto mt-2 max-w-sm text-sm leading-6 text-slate-500">
              {filter === "unread"
                ? "There are no unread notifications requiring your attention."
                : filter === "read"
                  ? "Notifications you have reviewed will appear here."
                  : "Notifications will appear here when something happens in your workspace."}
            </p>

            {filter !== "all" && (
              <button
                type="button"
                onClick={() => setFilter("all")}
                className="mt-5 text-sm font-medium text-blue-400 hover:text-blue-300"
              >
                View all notifications
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredNotifications.map((notification) => {
              const style = getTypeStyle(notification.type);

              return (
                <div
                  key={notification.id}
                  className={`group rounded-2xl border p-5 transition-all ${
                    notification.is_read
                      ? "border-[#26364D] bg-[#111C2E] hover:border-[#344966]"
                      : "border-blue-500/25 bg-[#121F33] hover:border-blue-500/40"
                  }`}
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
                    {/* Category icon */}
                    <div
                      className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border text-lg ${style.background} ${style.border} ${style.color}`}
                    >
                      {style.icon}
                    </div>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-sm font-semibold ${
                            notification.is_read
                              ? "text-slate-200"
                              : "text-white"
                          }`}
                        >
                          {notification.title}
                        </h3>

                        <span
                          className={`rounded-md border px-2 py-1 text-[10px] font-medium ${style.background} ${style.border} ${style.color}`}
                        >
                          {getTypeLabel(notification.type)}
                        </span>

                        {!notification.is_read && (
                          <span className="inline-flex items-center gap-1.5 text-[10px] font-medium text-blue-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                            New
                          </span>
                        )}
                      </div>

                      <p className="mt-2 text-sm leading-6 text-slate-400">
                        {notification.message}
                      </p>

                      <p className="mt-3 text-xs text-slate-500">
                        {formatDate(notification.created_at)}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-[#26364D]/70 pt-3 sm:border-0 sm:pt-0 sm:opacity-80 sm:transition group-hover:opacity-100">
                      <Link
                        href={getDestination(notification.type)}
                        onClick={() => markAsRead(notification)}
                        className="rounded-lg border border-blue-500/20 bg-blue-500/[0.06] px-3 py-2 text-xs font-medium text-blue-300 transition hover:bg-blue-500/15"
                      >
                        View
                      </Link>

                      {!notification.is_read && (
                        <button
                          type="button"
                          onClick={() => markAsRead(notification)}
                          className="text-xs font-medium text-slate-400 transition hover:text-white"
                        >
                          Mark read
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => deleteNotification(notification.id)}
                        className="text-xs font-medium text-red-400 transition hover:text-red-300"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Footer */}
        {!loading && notifications.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-500">
            <p>
              Showing {filteredNotifications.length} of{" "}
              {notifications.length} notifications
            </p>
            <p>Maximum 200 recent notifications</p>
          </div>
        )}
      </div>
    </div>
  );
}
