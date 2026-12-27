---
name: storefront-ui-performance
description: Use when building customer-facing Next.js storefront pages, Tailwind CSS/Framer Motion components, search/pagination, loading/empty/error states, or accessibility checks.
---

# Storefront UI & Performance

Source of truth: [docs/REQUIREMENTS.md](../../../docs/REQUIREMENTS.md), [docs/COMPLIANCE.md](../../../docs/COMPLIANCE.md), [docs/TESTING.md](../../../docs/TESTING.md).

## When to Use
- Designing or implementing storefront pages (home, category, product detail, search, cart, checkout, My Orders, legal/complaint pages).
- Building reusable Tailwind CSS and Framer Motion UI components.
- Optimizing LCP, CLS, image loading, debounced search, or pagination.

## Hard Rules
- **Mobile-first Tailwind CSS** across phone, tablet, and desktop breakpoints.
- **Framer Motion:** Always respect `prefers-reduced-motion` (`MotionConfig reducedMotion="user"` or equivalent).
- **Zero layout shift (CLS):** Set explicit dimensions / aspect ratios on images, cards, and skeleton placeholders.
- **Resilient UI states:** Provide skeleton loaders, helpful empty states, and recoverable error states for every async view.
- **Optimistic UI with rollback:** For safe interactions (e.g. cart quantity changes), update optimistically and roll back cleanly with user feedback on server error.
- **Catalog efficiency:** Debounced search input, server-side pagination, lazy-loaded WebP images (eager/priority only for above-the-fold hero/LCP image), backed by indexed MongoDB queries and Valkey cache.
- **Accessibility:** Semantic HTML, proper labels, keyboard navigation, visible focus states, sufficient color contrast, descriptive alt text.
- **Compliance on screen:**
  - Display **lowest price in previous 30 days** alongside any reduced price.
  - Show country of origin, expiry / best-before, return & refund terms, delivery details, and payment modes before purchase.
  - Show mandatory 18+ confirmation at checkout.
  - **No dark patterns** (no fake countdown timers, hidden fees, pre-ticked consent boxes, or misleading urgency).
  - **No product names in analytics events.**
  - Include no prohibited Ayurvedic/health claims (see `india-compliance`).

## Anti-Patterns
- Pre-ticking analytics consent checkboxes or adding surprise fees at the final payment step.
- Loading unoptimized PNG/JPEG/SVG hero images without explicit `width`/`height` or aspect ratio.
- Triggering a backend search request on every keystroke without debounce.
- Ignoring `prefers-reduced-motion` or hiding focus outlines.

## Verification Checklist
- [ ] Mobile, tablet, and desktop layouts verified with Playwright.
- [ ] Keyboard navigation and accessibility assertions pass.
- [ ] Reduced-motion preference disables non-essential animation.
- [ ] Reduced prices display the 30-day lowest prior price.
- [ ] Skeleton, empty, and error states exist for catalog, search, cart, and order views.
- [ ] Zero layout shift on initial load and image render.
