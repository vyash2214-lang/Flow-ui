
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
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
type NotificationType = Notification["type"];
type BulkAction = "mark" | "clear" | null;

const panelClass =
  "rounded-2xl border border-[#26364D] bg-[#111C2E]";

const typeLabels: Record<NotificationType, string> = {
  low_stock: "Inventory",
  follow_up: "Follow-up",
  order: "Order",
  system: "System",
};

const destinations: Record<NotificationType, string> = {
  low_stock: "/inventory",
  follow_up: "/follow-ups",
  order: "/orders",
  system: "/notifications",
};

const typeStyles: Record<
  NotificationType,
  {
    icon: string;
    color: string;
    background: string;
    border: string;
  }
> = {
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

export default function NotificationsPage() {
  const supabase = useMemo(() => createClient(), []);

  const mountedRef = useRef(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const busyIdsRef = useRef<Set<string>>(new Set());

  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const [bulkAction, setBulkAction] = useState<BulkAction>(null);

  const loadNotifications = useCallback(
    async (id: string): Promise<boolean> => {
      try {
        const { data, error: fetchError } = await supabase
          .from("notifications")
          .select("*")
          .eq("user_id", id)
          .order("created_at", { ascending: false })
          .limit(200);

        if (fetchError) {
          if (mountedRef.current) {
            setError(fetchError.message);
          }
          return false;
        }

        if (mountedRef.current) {
          setNotifications((data || []) as Notification[]);
          setError("");
        }

        return true;
      } catch (err) {
        if (mountedRef.current) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to load notifications."
          );
        }

        return false;
      }
    },
    [supabase]
  );

  // Initialize authentication, notifications and Realtime subscription.
  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    mountedRef.current = true;

    async function initialize() {
      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (!active) return;

        if (authError || !user) {
          setError("Please sign in to view notifications.");
          return;
        }

        const id = user.id;
        setUserId(id);

        await loadNotifications(id);

        if (!active) return;

        // Create a fresh channel for this effect instance.
        const channelName = `notifications-${id}-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 9)}`;

        channel = supabase.channel(channelName);

        // IMPORTANT: Register all callbacks BEFORE subscribe().
        channel.on(
          "postgres_changes",
          {
            event: "*",
            schema: "public",
            table: "notifications",
            filter: `user_id=eq.${id}`,
          },
          () => {
            if (active) {
              void loadNotifications(id);
            }
          }
        );

        // Subscribe only after all handlers are registered.
        channelRef.current = channel;

        channel.subscribe((status, subscriptionError) => {
          if (!active) return;

          if (status === "CHANNEL_ERROR" || status === "TIMED_OUT") {
            console.error(
              "Notifications Realtime subscription error:",
              subscriptionError || status
            );
          }
        });
      } catch (err) {
        if (active) {
          setError(
            err instanceof Error
              ? err.message
              : "Unable to initialize notifications."
          );
        }
      } finally {
        if (active) {
          setLoading(false);
        }
      }
    }

    void initialize();

    return () => {
      active = false;
      mountedRef.current = false;

      if (channel) {
        if (channelRef.current === channel) {
          channelRef.current = null;
        }

        void supabase.removeChannel(channel);
      }
    };
  }, [loadNotifications, supabase]);

  const setNotificationBusy = (id: string, busy: boolean) => {
    const next = new Set(busyIdsRef.current);

    if (busy) {
      next.add(id);
    } else {
      next.delete(id);
    }

    busyIdsRef.current = next;
    setBusyIds(next);
  };

  const markAsRead = async (notification: Notification) => {
    if (
      notification.is_read ||
      !userId ||
      busyIdsRef.current.has(notification.id)
    ) {
      return;
    }

    setNotificationBusy(notification.id, true);

    try {
      const { error: updateError } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("id", notification.id)
        .eq("user_id", userId);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setNotifications((current) =>
        current.map((item) =>
          item.id === notification.id
            ? { ...item, is_read: true }
            : item
        )
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to mark notification as read."
      );
    } finally {
      setNotificationBusy(notification.id, false);
    }
  };

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  const readCount = notifications.length - unreadCount;

  const markAllAsRead = async () => {
    if (!userId || unreadCount === 0 || bulkAction) return;

    setBulkAction("mark");

    try {
      const { error: updateError } = await supabase
        .from("notifications")
        .update({ is_read: true })
        .eq("user_id", userId)
        .eq("is_read", false);

      if (updateError) {
        setError(updateError.message);
        return;
      }

      setNotifications((current) =>
        current.map((item) => ({ ...item, is_read: true }))
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to mark all notifications as read."
      );
    } finally {
      setBulkAction(null);
    }
  };

  const deleteNotification = async (id: string) => {
    if (!userId || busyIdsRef.current.has(id)) return;

    setNotificationBusy(id, true);

    try {
      const { error: deleteError } = await supabase
        .from("notifications")
        .delete()
        .eq("id", id)
        .eq("user_id", userId);

      if (deleteError) {
        setError(deleteError.message);
        return;
      }

      setNotifications((current) =>
        current.filter((item) => item.id !== id)
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to delete notification."
      );
    } finally {
      setNotificationBusy(id, false);
    }
  };

  const clearReadNotifications = async () => {
    if (!userId || readCount === 0 || bulkAction) return;

    setBulkAction("clear");

    try {
      const { error: deleteError } = await supabase
        .from("notifications")
        .delete()
        .eq("user_id", userId)
        .eq("is_read", true);

      if (deleteError) {
        setError(deleteError.message);
        return;
      }

      setNotifications((current) =>
        current.filter((item) => !item.is_read)
      );

      setError("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Unable to clear read notifications."
      );
    } finally {
      setBulkAction(null);
    }
  };

  const filteredNotifications = notifications.filter((item) => {
    if (filter === "unread") return !item.is_read;
    if (filter === "read") return item.is_read;
    return true;
  });

  const getTypeLabel = (type: NotificationType) =>
    typeLabels[type] || "Notification";

  const getDestination = (type: NotificationType) =>
    destinations[type] || "/notifications";

  const getTypeStyle = (type: NotificationType) =>
    typeStyles[type] || typeStyles.system;

  const formatDate = (date: string) => {
    const parsedDate = new Date(date);

    if (Number.isNaN(parsedDate.getTime())) {
      return "Date unavailable";
    }

    return parsedDate.toLocaleString("en-IN", {
      day: "numeric",
      month: "short",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const handleRefresh = async () => {
    if (!userId || refreshing) return;

    setRefreshing(true);

    try {
      await loadNotifications(userId);
    } finally {
      if (mountedRef.current) {
        setRefreshing(false);
      }
    }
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
    <div className="min-h-screen w-full min-w-0 overflow-x-hidden bg-[#0B1220] px-4 py-5 text-[#E8EEF7] sm:px-6 sm:py-7 lg:px-8 lg:py-9">
      <div className="mx-auto w-full max-w-6xl min-w-0 space-y-6 sm:space-y-7">

        {/* Header */}
        <div className="flex min-w-0 flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="min-w-0">
            <div className="mb-3 flex items-center gap-2 text-[10px] font-medium uppercase tracking-[0.16em] text-blue-400 sm:text-xs">
              <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-blue-400" />
              Workspace / Notifications
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-white sm:text-3xl">
                Notifications
              </h1>

              {unreadCount > 0 && (
                <span className="rounded-full border border-blue-500/20 bg-blue-500/10 px-2.5 py-1 text-xs font-medium text-blue-300">
                  {unreadCount} unread
                </span>
              )}
            </div>

            <p className="mt-2 max-w-xl text-sm leading-6 text-slate-400">
              Stay updated on your orders, inventory and follow-ups.
            </p>
          </div>

          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:w-auto">
            <button
              type="button"
              onClick={markAllAsRead}
              disabled={unreadCount === 0 || bulkAction !== null}
              className="min-h-11 rounded-xl border border-[#344966] bg-[#111C2E] px-4 py-2.5 text-sm font-medium text-slate-300 transition hover:bg-[#17243A] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {bulkAction === "mark" ? "Updating..." : "Mark all as read"}
            </button>

            <button
              type="button"
              onClick={clearReadNotifications}
              disabled={readCount === 0 || bulkAction !== null}
              className="min-h-11 rounded-xl border border-red-500/20 bg-red-500/[0.05] px-4 py-2.5 text-sm font-medium text-red-400 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-40"
            >
              {bulkAction === "clear" ? "Clearing..." : "Clear read"}
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div
            role="alert"
            className="flex min-w-0 items-start gap-3 break-words rounded-xl border border-red-500/20 bg-red-500/[0.07] p-4 text-sm text-red-300"
          >
            <span className="shrink-0 font-semibold">!</span>
            <p className="min-w-0 break-words">{error}</p>
          </div>
        )}

        {/* Metrics */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {metricCards.map((item) => (
            <div
              key={item.label}
              className={`min-w-0 rounded-2xl border border-[#26364D] bg-[#111C2E] p-4 transition-colors hover:border-[#344966] sm:p-5 ${
                item.label === "Read" ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <p className="min-w-0 text-xs text-slate-400 sm:text-sm">
                  {item.label}
                </p>
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${item.indicator}`}
                />
              </div>

              <p
                className={`mt-3 text-2xl font-semibold tracking-tight sm:mt-4 sm:text-3xl ${item.color}`}
              >
                {loading ? "—" : item.value.toLocaleString("en-IN")}
              </p>

              <p className="mt-2 text-[11px] leading-4 text-slate-500 sm:text-xs">
                {item.description}
              </p>
            </div>
          ))}
        </div>

        {/* Filters and refresh */}
        <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="-mx-1 flex min-w-0 gap-2 overflow-x-auto px-1 pb-1">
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
                  aria-pressed={filter === value}
                  className={`flex min-h-10 shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-sm font-medium capitalize transition sm:px-4 ${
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
            className="flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl border border-[#26364D] bg-[#111C2E] px-4 py-2.5 text-sm text-slate-300 transition hover:border-[#40536D] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
          >
            <span
              aria-hidden="true"
              className={refreshing ? "animate-spin" : ""}
            >
              ↻
            </span>
            {refreshing ? "Refreshing..." : "Refresh"}
          </button>
        </div>

        {/* Notification list */}
        {loading ? (
          <div className={`${panelClass} space-y-3 p-4 sm:p-5`}>
            {[1, 2, 3, 4].map((item) => (
              <div
                key={item}
                className="h-28 animate-pulse rounded-xl bg-[#0D1728]"
              />
            ))}
          </div>
        ) : filteredNotifications.length === 0 ? (
          <div className={`${panelClass} px-5 py-16 text-center sm:px-6 sm:py-20`}>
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
                className="mt-5 min-h-10 text-sm font-medium text-blue-400 hover:text-blue-300"
              >
                View all notifications
              </button>
            )}
          </div>
        ) : (
          <div className="min-w-0 space-y-3">
            {filteredNotifications.map((notification) => {
              const style = getTypeStyle(notification.type);
              const isBusy = busyIds.has(notification.id);

              return (
                <div
                  key={notification.id}
                  className={`min-w-0 rounded-2xl border p-4 transition-all sm:p-5 ${
                    notification.is_read
                      ? "border-[#26364D] bg-[#111C2E] hover:border-[#344966]"
                      : "border-blue-500/25 bg-[#121F33] hover:border-blue-500/40"
                  }`}
                >
                  <div className="flex min-w-0 flex-col gap-4 sm:flex-row sm:items-start">
                    {/* Category icon */}
                    <div
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border text-lg sm:h-11 sm:w-11 ${style.background} ${style.border} ${style.color}`}
                    >
                      {style.icon}
                    </div>

                    {/* Content */}
                    <div className="min-w-0 flex-1">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <h3
                          className={`min-w-0 max-w-full break-words text-sm font-semibold ${
                            notification.is_read
                              ? "text-slate-200"
                              : "text-white"
                          }`}
                        >
                          {notification.title}
                        </h3>

                        <span
                          className={`shrink-0 rounded-md border px-2 py-1 text-[10px] font-medium ${style.background} ${style.border} ${style.color}`}
                        >
                          {getTypeLabel(notification.type)}
                        </span>

                        {!notification.is_read && (
                          <span className="inline-flex shrink-0 items-center gap-1.5 text-[10px] font-medium text-blue-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                            New
                          </span>
                        )}
                      </div>

                      <p className="mt-2 break-words text-sm leading-6 text-slate-400">
                        {notification.message}
                      </p>

                      <p className="mt-3 text-xs text-slate-500">
                        {formatDate(notification.created_at)}
                      </p>
                    </div>

                    {/* Actions */}
                    <div className="flex w-full shrink-0 flex-wrap items-center gap-2 border-t border-[#26364D]/70 pt-3 sm:w-auto sm:border-0 sm:pt-0">
                      <Link
                        href={getDestination(notification.type)}
                        onClick={() => {
                          if (!notification.is_read) {
                            void markAsRead(notification);
                          }
                        }}
                        className="inline-flex min-h-10 flex-1 items-center justify-center rounded-lg border border-blue-500/20 bg-blue-500/[0.06] px-4 py-2 text-xs font-medium text-blue-300 transition hover:bg-blue-500/15 sm:flex-none"
                      >
                        View
                      </Link>

                      {!notification.is_read && (
                        <button
                          type="button"
                          onClick={() => void markAsRead(notification)}
                          disabled={isBusy}
                          className="min-h-10 flex-1 rounded-lg px-3 py-2 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                        >
                          {isBusy ? "Updating..." : "Mark read"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => void deleteNotification(notification.id)}
                        disabled={isBusy}
                        className="min-h-10 flex-1 rounded-lg px-3 py-2 text-xs font-medium text-red-400 transition hover:bg-red-500/[0.06] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50 sm:flex-none"
                      >
                        {isBusy ? "Working..." : "Delete"}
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
          <div className="flex min-w-0 flex-col gap-1 px-1 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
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
