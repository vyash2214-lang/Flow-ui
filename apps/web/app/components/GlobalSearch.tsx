"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { useRouter } from "next/navigation";
import { createClient } from "../../lib/supabase";

type SearchCategory = "Customers" | "Orders" | "Products" | "Suppliers";

type SearchResult = {
  id: string;
  title: string;
  subtitle: string;
  category: SearchCategory;
  href: string;
  icon: string;
};

type SearchGroup = {
  category: SearchCategory;
  results: SearchResult[];
};

const CATEGORY_ORDER: SearchCategory[] = [
  "Customers",
  "Orders",
  "Products",
  "Suppliers",
];

const categoryStyles: Record<SearchCategory, string> = {
  Customers: "bg-blue-500/10 text-blue-400",
  Orders: "bg-violet-500/10 text-violet-400",
  Products: "bg-emerald-500/10 text-emerald-400",
  Suppliers: "bg-amber-500/10 text-amber-400",
};

function getSupplierName(supplier: Record<string, unknown>) {
  const candidates = [
    supplier.name,
    supplier.supplier_name,
    supplier.company_name,
    supplier.business_name,
  ];

  const name = candidates.find(
    (value) => typeof value === "string" && value.trim()
  );

  return typeof name === "string" ? name : "Unnamed supplier";
}

function getSupplierSubtitle(supplier: Record<string, unknown>) {
  const candidates = [
    supplier.contact_person,
    supplier.email,
    supplier.phone,
    supplier.category,
    supplier.country,
  ];

  const details = candidates.filter(
    (value): value is string =>
      typeof value === "string" && value.trim().length > 0
  );

  return details.slice(0, 2).join(" · ") || "Supplier record";
}

export default function GlobalSearch() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const inputRef = useRef<HTMLInputElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [groups, setGroups] = useState<SearchGroup[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const allResults = useMemo(
    () => groups.flatMap((group) => group.results),
    [groups]
  );

  const openSearch = useCallback(() => {
    setQuery("");
    setGroups([]);
    setError("");
    setActiveIndex(0);
    setIsOpen(true);
  }, []);

  const closeSearch = useCallback(() => {
    setIsOpen(false);
    setQuery("");
    setGroups([]);
    setError("");
    setActiveIndex(0);
  }, []);

  const navigateToResult = useCallback(
    (result: SearchResult) => {
      closeSearch();
      router.push(result.href);
    },
    [closeSearch, router]
  );

  // Keyboard shortcut: Ctrl/Cmd + K
  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      const isSearchShortcut =
        (event.ctrlKey || event.metaKey) &&
        event.key.toLowerCase() === "k";

      if (isSearchShortcut) {
        event.preventDefault();
        setIsOpen(true);
        setQuery("");
        setGroups([]);
        setError("");
        setActiveIndex(0);
      }

      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    window.addEventListener("keydown", handleGlobalKeyDown);

    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
    };
  }, []);

  // Focus the input when the search opens.
  useEffect(() => {
    if (!isOpen) return;

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    return () => window.clearTimeout(timer);
  }, [isOpen]);

  // Search the authenticated user's records.
  useEffect(() => {
    const searchTerm = query.trim();

    if (!isOpen || searchTerm.length < 2) {
      setGroups([]);
      setLoading(false);
      setError("");
      setActiveIndex(0);
      return;
    }

    let cancelled = false;

    const timer = window.setTimeout(async () => {
      setLoading(true);
      setError("");

      // Keep the Supabase OR filter safe from filter syntax characters.
      const safeTerm = searchTerm.replace(/[,%()]/g, " ").trim();

      if (!safeTerm) {
        setGroups([]);
        setLoading(false);
        return;
      }

      const pattern = `%${safeTerm}%`;

      try {
        const {
          data: { user },
          error: authError,
        } = await supabase.auth.getUser();

        if (authError || !user) {
          throw new Error("Your session has expired. Please sign in again.");
        }

        const [
          customerResponse,
          orderResponse,
          productResponse,
          supplierResponse,
        ] = await Promise.all([
          supabase
            .from("customers")
            .select("id, name, email, country")
            .eq("user_id", user.id)
            .or(
              `name.ilike.${pattern},email.ilike.${pattern},country.ilike.${pattern}`
            )
            .order("name")
            .limit(8),

          supabase
            .from("orders")
            .select("id, order_number, customer_id, order_date, status")
            .eq("user_id", user.id)
            .order("order_date", { ascending: false })
            .limit(100),

          supabase
            .from("products")
            .select("id, name, category, price, stock_quantity, is_active")
            .eq("user_id", user.id)
            .or(`name.ilike.${pattern},category.ilike.${pattern}`)
            .order("name")
            .limit(8),

          supabase
            .from("suppliers")
            .select("*")
            .eq("user_id", user.id)
            .limit(100),
        ]);

        if (cancelled) return;

        if (
          customerResponse.error ||
          orderResponse.error ||
          productResponse.error
        ) {
          throw new Error(
            customerResponse.error?.message ||
              orderResponse.error?.message ||
              productResponse.error?.message ||
              "Unable to search your workspace."
          );
        }

        const customers = customerResponse.data || [];
        const orders = orderResponse.data || [];
        const products = productResponse.data || [];
        const suppliers = (supplierResponse.data || []) as Record<
          string,
          unknown
        >[];

        const lowerTerm = searchTerm.toLowerCase();

        const customerResults: SearchResult[] = customers.map(
          (customer) => ({
            id: customer.id,
            title: customer.name,
            subtitle: [customer.email, customer.country]
              .filter(Boolean)
              .join(" · "),
            category: "Customers",
            href: `/customers/${customer.id}`,
            icon: "♙",
          })
        );

        const matchingCustomerIds = new Set(
          customers.map((customer) => customer.id)
        );

        const orderResults: SearchResult[] = orders
          .filter((order) => {
            const orderNumber = String(order.order_number ?? "");
            const status = String(order.status ?? "");

            return (
              orderNumber.toLowerCase().includes(lowerTerm) ||
              status.toLowerCase().includes(lowerTerm) ||
              matchingCustomerIds.has(order.customer_id)
            );
          })
          .slice(0, 6)
          .map((order) => {
            const customer = customers.find(
              (entry) => entry.id === order.customer_id
            );

            const orderDate = order.order_date
              ? new Date(order.order_date).toLocaleDateString("en-IN", {
                  day: "numeric",
                  month: "short",
                  year: "numeric",
                })
              : "";

            return {
              id: order.id,
              title: `Order #${order.order_number}`,
              subtitle: [
                customer?.name,
                order.status,
                orderDate,
              ]
                .filter(Boolean)
                .join(" · "),
              category: "Orders",
              href: `/orders/${order.id}`,
              icon: "▣",
            };
          });

        const productResults: SearchResult[] = products.map(
          (product) => ({
            id: product.id,
            title: product.name,
            subtitle: [
              product.category || "Uncategorized",
              `₹${Number(product.price || 0).toLocaleString("en-IN")}`,
              `${Number(product.stock_quantity || 0)} in stock`,
              product.is_active ? "Active" : "Inactive",
            ].join(" · "),
            category: "Products",
            href: "/products",
            icon: "▦",
          })
        );

        const supplierResults: SearchResult[] = suppliers
          .filter((supplier) =>
            Object.values(supplier).some(
              (value) =>
                typeof value === "string" &&
                value.toLowerCase().includes(lowerTerm)
            )
          )
          .slice(0, 6)
          .map((supplier) => ({
            id: String(supplier.id),
            title: getSupplierName(supplier),
            subtitle: getSupplierSubtitle(supplier),
            category: "Suppliers",
            href: "/suppliers",
            icon: "♧",
          }));

        const resultMap: Record<SearchCategory, SearchResult[]> = {
          Customers: customerResults,
          Orders: orderResults,
          Products: productResults,
          Suppliers: supplierResults,
        };

        const nextGroups = CATEGORY_ORDER
          .map((category) => ({
            category,
            results: resultMap[category],
          }))
          .filter((group) => group.results.length > 0);

        setGroups(nextGroups);
        setActiveIndex(0);
      } catch (err) {
        if (!cancelled) {
          setError(
            err instanceof Error
              ? err.message
              : "Something went wrong while searching."
          );
          setGroups([]);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }, 250);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [query, isOpen, supabase]);

  const handleInputKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>
  ) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();

      if (allResults.length > 0) {
        setActiveIndex((current) =>
          current >= allResults.length - 1 ? 0 : current + 1
        );
      }
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();

      if (allResults.length > 0) {
        setActiveIndex((current) =>
          current <= 0 ? allResults.length - 1 : current - 1
        );
      }
    }

    if (event.key === "Enter" && allResults.length > 0) {
  event.preventDefault();

  const selectedResult = allResults[activeIndex];

  if (selectedResult) {
    navigateToResult(selectedResult);
  }
}

    if (event.key === "Escape") {
      closeSearch();
    }
  };

  let resultIndex = 0;

  return (
    <>
      {/* Sidebar search trigger */}
      <button
        type="button"
        onClick={openSearch}
        className="mx-3 my-4 flex w-[calc(100%-24px)] items-center gap-3 rounded-xl border border-[#293950] bg-[#101D30] px-3 py-3 text-left transition hover:border-blue-500/40 hover:bg-[#14233B]"
        aria-label="Open global search"
      >
        <span className="text-lg text-[#8190A7]">⌕</span>

        <span className="flex-1 text-xs text-[#8E9DB3]">
          Search anything...
        </span>

        <kbd className="rounded-md border border-[#34445D] bg-[#0B1426] px-1.5 py-1 text-[9px] font-medium text-[#8E9DB3]">
          Ctrl K
        </kbd>
      </button>

      {/* Search dialog */}
      {isOpen && (
        <div
          className="fixed inset-0 z-[100] flex items-start justify-center bg-[#030812]/75 px-3 pt-[12vh] backdrop-blur-sm sm:px-6"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) {
              closeSearch();
            }
          }}
        >
          <section
            role="dialog"
            aria-modal="true"
            aria-label="Global search"
            className="flex max-h-[min(680px,76vh)] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-[#34445D] bg-[#101B2D] shadow-2xl shadow-black/60"
          >
            {/* Search input */}
            <div className="flex items-center gap-3 border-b border-[#263650] px-4 sm:px-5">
              <span className="text-2xl text-blue-400">⌕</span>

              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Search customers, orders, products..."
                className="h-16 min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-slate-500 sm:text-base"
                autoComplete="off"
                spellCheck={false}
              />

              {loading && (
                <div className="h-5 w-5 shrink-0 animate-spin rounded-full border-2 border-slate-600 border-t-blue-400" />
              )}

              <button
                type="button"
                onClick={closeSearch}
                className="rounded-lg border border-[#34445D] px-2 py-1 text-[10px] font-medium text-slate-400 transition hover:bg-white/5 hover:text-white"
              >
                ESC
              </button>
            </div>

            {/* Results */}
            <div className="min-h-[180px] flex-1 overflow-y-auto p-3 sm:p-4">
              {query.trim().length < 2 ? (
                <div className="flex min-h-[170px] flex-col items-center justify-center text-center">
                  <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl border border-[#293950] bg-[#17243A] text-2xl text-blue-400">
                    ⌕
                  </div>

                  <p className="text-sm font-medium text-slate-300">
                    Search your workspace
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    Find customers, orders, products and suppliers.
                  </p>
                </div>
              ) : loading && allResults.length === 0 ? (
                <div className="flex min-h-[170px] items-center justify-center">
                  <p className="text-sm text-slate-400">
                    Searching your workspace...
                  </p>
                </div>
              ) : error ? (
                <div className="flex min-h-[170px] flex-col items-center justify-center text-center">
                  <p className="text-sm font-medium text-red-400">
                    Search unavailable
                  </p>
                  <p className="mt-2 max-w-sm text-xs text-slate-500">
                    {error}
                  </p>
                </div>
              ) : allResults.length === 0 ? (
                <div className="flex min-h-[170px] flex-col items-center justify-center text-center">
                  <p className="text-sm font-medium text-slate-300">
                    No results found
                  </p>
                  <p className="mt-1 text-xs text-slate-500">
                    Try another name, email, order number or keyword.
                  </p>
                </div>
              ) : (
                <div className="space-y-5">
                  {groups.map((group) => (
                    <div key={group.category}>
                      <div className="mb-2 flex items-center justify-between px-2">
                        <h3 className="text-[10px] font-bold uppercase tracking-[1.5px] text-slate-500">
                          {group.category}
                        </h3>

                        <span className="text-[10px] text-slate-600">
                          {group.results.length}
                        </span>
                      </div>

                      <div className="space-y-1">
                        {group.results.map((result) => {
                          const currentIndex = resultIndex++;
                          const active = currentIndex === activeIndex;

                          return (
                            <button
                              type="button"
                              key={`${result.category}-${result.id}`}
                              onMouseEnter={() =>
                                setActiveIndex(currentIndex)
                              }
                              onClick={() => navigateToResult(result)}
                              className={`flex w-full min-w-0 items-center gap-3 rounded-xl border px-3 py-3 text-left transition ${
                                active
                                  ? "border-blue-500/30 bg-blue-500/[0.09]"
                                  : "border-transparent hover:bg-white/[0.035]"
                              }`}
                            >
                              <span
                                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-lg ${categoryStyles[group.category]}`}
                              >
                                {result.icon}
                              </span>

                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-slate-200">
                                  {result.title}
                                </span>

                                <span className="mt-1 block truncate text-xs text-slate-500">
                                  {result.subtitle}
                                </span>
                              </span>

                              <span className="hidden shrink-0 rounded-md border border-[#34445D] px-2 py-1 text-[9px] text-slate-500 sm:inline-flex">
                                {result.category === "Customers"
                                  ? "Open profile"
                                  : result.category === "Orders"
                                    ? "Open order"
                                    : `Go to ${result.category.toLowerCase()}`}
                              </span>

                              <span className="text-sm text-slate-600">
                                →
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Footer */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#263650] bg-[#0B1424]/70 px-4 py-3 text-[10px] text-slate-500 sm:px-5">
              <div className="flex items-center gap-3">
                <span>
                  <kbd className="rounded border border-[#34445D] px-1.5 py-0.5">
                    ↑
                  </kbd>{" "}
                  <kbd className="rounded border border-[#34445D] px-1.5 py-0.5">
                    ↓
                  </kbd>{" "}
                  Navigate
                </span>

                <span>
                  <kbd className="rounded border border-[#34445D] px-1.5 py-0.5">
                    ↵
                  </kbd>{" "}
                  Open
                </span>
              </div>

              <span>FLOW · GLOBAL SEARCH</span>
            </div>
          </section>
        </div>
      )}
    </>
  );
}