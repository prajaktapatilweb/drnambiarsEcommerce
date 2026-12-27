"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

interface SearchPreviewItem {
  id: string;
  slug: string;
  name: string;
  categoryName: string;
}

export function StoreHeader() {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [menuOpen, setMenuOpen] = useState(false);
  const [suggestions, setSuggestions] = useState<SearchPreviewItem[]>([]);
  const [searching, setSearching] = useState(false);
  const [dropdownOpen, setDropdownOpen] = useState(false);

  // Debounced search (350ms) against cached public catalog API.
  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      return;
    }

    const controller = new AbortController();
    const timer = window.setTimeout(() => {
      setSearching(true);
      fetch(`/api/catalog/products?q=${encodeURIComponent(trimmed)}&limit=5`, {
        signal: controller.signal,
      })
        .then(async (res) => {
          if (!res.ok) return;
          const json = (await res.json()) as { items?: SearchPreviewItem[] };
          setSuggestions(json.items ?? []);
          setDropdownOpen(true);
        })
        .catch(() => {
          // Ignore abort errors or transient preview failures.
        })
        .finally(() => {
          setSearching(false);
        });
    }, 350);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setDropdownOpen(false);
    const trimmed = query.trim();
    if (trimmed.length > 0) {
      router.push(`/catalog?q=${encodeURIComponent(trimmed)}`);
    } else {
      router.push("/catalog");
    }
  }

  return (
    <header className="sticky top-0 z-40 border-b border-stone-200 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMenuOpen((prev) => !prev)}
            className="rounded-md p-2 text-stone-700 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-700 md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={menuOpen}
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              {menuOpen ? (
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              ) : (
                <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
              )}
            </svg>
          </button>
          <Link href="/" className="text-lg font-semibold tracking-tight text-emerald-950">
            Dr. Nambiar&apos;s
          </Link>
        </div>

        <nav className="hidden items-center gap-6 text-sm font-medium text-stone-700 md:flex" aria-label="Primary">
          <Link href="/" className="hover:text-emerald-800">Home</Link>
          <Link href="/catalog" className="hover:text-emerald-800">Catalog</Link>
          <Link href="/about" className="hover:text-emerald-800">About</Link>
          <Link href="/contact" className="hover:text-emerald-800">Contact</Link>
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="relative hidden sm:block">
            <form onSubmit={handleSubmit} role="search">
              <label htmlFor="header-search" className="sr-only">
                Search products
              </label>
              <input
                id="header-search"
                type="search"
                value={query}
                onChange={(e) => {
                  const val = e.target.value;
                  setQuery(val);
                  if (val.trim().length < 2) {
                    setSuggestions([]);
                    setDropdownOpen(false);
                  }
                }}
                onFocus={() => {
                  if (suggestions.length > 0) setDropdownOpen(true);
                }}
                onBlur={() => {
                  window.setTimeout(() => setDropdownOpen(false), 180);
                }}
                placeholder="Search products..."
                className="w-48 rounded-full border border-stone-300 bg-stone-50 px-3.5 py-1.5 text-sm text-stone-900 placeholder:text-stone-500 focus:border-emerald-700 focus:bg-white focus:outline-none lg:w-64"
              />
            </form>

            {dropdownOpen && query.trim().length >= 2 && (
              <div className="absolute right-0 mt-1.5 w-72 overflow-hidden rounded-xl border border-stone-200 bg-white shadow-lg">
                {searching ? (
                  <p className="px-4 py-3 text-xs text-stone-500">Searching...</p>
                ) : suggestions.length === 0 ? (
                  <p className="px-4 py-3 text-xs text-stone-500">No published products found.</p>
                ) : (
                  <ul className="divide-y divide-stone-100">
                    {suggestions.map((item) => (
                      <li key={item.id}>
                        <Link
                          href={`/products/${item.slug}`}
                          onClick={() => setDropdownOpen(false)}
                          className="block px-4 py-2.5 text-sm hover:bg-stone-50"
                        >
                          <div className="font-medium text-stone-900">{item.name}</div>
                          <div className="text-xs text-stone-500">{item.categoryName}</div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          <Link
            href="/login"
            className="hidden rounded-full border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-700 sm:inline-flex"
          >
            Sign in
          </Link>

          <Link
            href="/catalog"
            aria-label="Cart (sign-in & checkout enabled in Phase 4)"
            className="relative inline-flex items-center gap-1 rounded-full border border-stone-200 px-3 py-1.5 text-sm font-medium text-stone-800 hover:bg-stone-100 focus-visible:outline-2 focus-visible:outline-emerald-700"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <path strokeLinecap="round" strokeLinejoin="round" d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.3 2.3c-.6.6-.2 1.7.7 1.7H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z" />
            </svg>
            <span className="hidden sm:inline">Cart</span>
          </Link>
        </div>
      </div>

      {menuOpen && (
        <div className="border-t border-stone-200 bg-white px-4 pb-4 pt-3 md:hidden">
          <form onSubmit={handleSubmit} role="search" className="mb-3">
            <label htmlFor="mobile-search" className="sr-only">
              Search products
            </label>
            <input
              id="mobile-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search products..."
              className="w-full rounded-full border border-stone-300 bg-stone-50 px-3.5 py-2 text-sm focus:border-emerald-700 focus:bg-white focus:outline-none"
            />
          </form>
          <nav className="flex flex-col gap-2 text-sm font-medium text-stone-800" aria-label="Mobile">
            <Link href="/" onClick={() => setMenuOpen(false)} className="rounded-md px-2 py-1.5 hover:bg-stone-100">Home</Link>
            <Link href="/catalog" onClick={() => setMenuOpen(false)} className="rounded-md px-2 py-1.5 hover:bg-stone-100">Catalog</Link>
            <Link href="/about" onClick={() => setMenuOpen(false)} className="rounded-md px-2 py-1.5 hover:bg-stone-100">About</Link>
            <Link href="/contact" onClick={() => setMenuOpen(false)} className="rounded-md px-2 py-1.5 hover:bg-stone-100">Contact</Link>
            <Link href="/login" onClick={() => setMenuOpen(false)} className="rounded-md px-2 py-1.5 font-semibold text-emerald-800 hover:bg-emerald-50">Sign in</Link>
          </nav>
        </div>
      )}
    </header>
  );
}
