---
name: app-architect-liquid-glass
description: All-rounder skill to architect and code full-stack web apps, native apps, and games styled with Liquid Glass UI design. Covers major archetypes including YouTube (video streaming), Fawzora (festival and competition management), GitHub (code hosting and dev tools), Reddit (community forums), Minecraft (3D voxel games), Amazon (e-commerce), WhatsApp (real-time chat), X (social feeds), Google (search engines), and general SaaS dashboards or custom web apps. Use whenever building, prototyping, cloning, scaffolding, or designing modern interactive apps with glassmorphism, translucent depth, specular highlights, feeds, video, messaging, marketplaces, search, forums, event platforms, or developer tools.
---
# app-architect-liquid-glass

Design and implement production-structured, all-rounder applications across web, mobile, and 3D/game domains paired with a cohesive Liquid Glass UI system.

## When to Use

- Building or cloning platforms modeled on YouTube, Fawzora, GitHub, Reddit, Minecraft, Amazon, WhatsApp, X (Twitter), Google, or similar full-stack web apps.
- Scaffolding custom SaaS dashboards, event/festival management portals, CRUD tools, portfolios, analytics suites, or productivity apps.
- Designing interfaces using Liquid Glass visuals (translucent depth layers, backdrop blur, specular edge highlights, floating chrome, and adaptive contrast).
- Architecting front-end state, back-end APIs, role-based access, real-time flows, or playable browser prototypes.

## Steps

1. **Select the archetype and define the core loop**
   Scope the MVP user loop first so architecture stays focused, clean, and fully interactive.

   - **YouTube-style (video platform):** Responsive video grid, custom player controls (play/pause, seek, speed, volume, theater/fullscreen), chapter markers, channel pages, subscribe/like toggles, playlists, watch history, and threaded comments.
   - **Fawzora-style (festival & competition management):** Event/competition setup, team and participant registration, stage scheduling, judge assignment with role-based permissions, rubric scoring sheets, live leaderboard/tie-breaking math, result publishing, and certificate/summary exports.
   - **GitHub-style (code hosting & collaboration):** Repository file tree, syntax-highlighted code viewer, side-by-side/unified diffs, branch switcher, commit history, Markdown README renderer, issue tracker with labels/filters, and pull request review states.
   - **Reddit-style (community forums):** Sub-communities, post composer (text, link, media, flair), nested collapsible comment trees, upvote/downvote scoring with sorting (hot, top, new), moderation actions, and search within communities.
   - **Minecraft-style (3D voxel game):** Chunk-based world grid (e.g. 16x16x16), face-culled/merged chunk meshes, raycast block picking, AABB player physics/collision, hotbar inventory, and procedural terrain noise (default to Three.js/WebGL in browser).
   - **Amazon-style (e-commerce marketplace):** Faceted catalog search, variant SKUs, optimistic cart state, checkout flow, order lifecycle tracking, reviews/ratings, and idempotent payment hooks.
   - **WhatsApp-style (real-time messaging):** Conversation list, virtualized message timeline, WebSocket/realtime transport, delivery ticks (sent/delivered/read), typing indicators, optimistic send queue, and offline caching.
   - **X-style (social feed):** Ranked/chronological feed, media/character-limited composer, likes/reposts/replies, follow graph, cursor-based infinite pagination, and real-time updates.
   - **Google-style (search engine):** Instant query bar, full-text/inverted-index ranking (BM25/TF-IDF or hybrid), debounced autocomplete, categorized tabs, highlighted snippets, and keyboard navigation.
   - **General all-rounder (dashboards, SaaS, portals):** Auth and RBAC, responsive sidebar/top-nav shell, data tables with sort/filter/pagination, KPI cards and charts, command palette, multi-step forms with validation, and light/dark themes.

2. **Establish the Liquid Glass UI system**
   Define reusable design tokens before building screens so every control shares consistent depth and readability.

   - **Layered surfaces:** Separate ambient background canvas, translucent content cards, and elevated floating chrome (headers, floating nav pills, sidebars, drawers, modals).
   - **Optical styling (CSS reference):**

     ```css
     :root {
       --glass-bg: rgba(255, 255, 255, 0.14);
       --glass-bg-elevated: rgba(255, 255, 255, 0.22);
       --glass-border: rgba(255, 255, 255, 0.34);
       --glass-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.55);
       --glass-shadow: 0 12px 32px rgba(0, 0, 0, 0.22);
       --glass-blur: blur(22px) saturate(160%);
     }

     .liquid-glass {
       background: var(--glass-bg);
       backdrop-filter: var(--glass-blur);
       -webkit-backdrop-filter: var(--glass-blur);
       border: 1px solid var(--glass-border);
       box-shadow: var(--glass-highlight), var(--glass-shadow);
       border-radius: 22px;
     }
     ```

   - **Adaptive contrast:** Place softly blurred ambient gradients or imagery behind glass surfaces so translucency reads naturally. Keep body text at WCAG AA contrast (at least 4.5:1) using adaptive light/dark scrim tints.
   - **Motion and accessibility:** Use spring-like easing (`cubic-bezier(0.22, 1, 0.36, 1)`) for sheet expansion, hover specular shifts, and tab indicators. Respect `prefers-reduced-motion`, provide solid translucent fallbacks when `backdrop-filter` is unsupported or `prefers-reduced-transparency` is active, and support keyboard navigation (focus rings, Escape to close, Enter to submit).

3. **Design clean architecture and data contracts**
   Separate UI components, domain state, and data/transport adapters so features scale cleanly.

   - Model normalized entities and explicit UI states (loading, empty, error, optimistic, synced).
   - Use cursor pagination for live feeds and threads, chunk loading for 3D worlds, role guards for admin/judge views, and debounced queries for search/autocomplete.
   - Use realistic seeded mock data behind a swappable repository/API layer when building standalone prototypes so real backends can plug in cleanly.

4. **Implement iteratively with real interactivity**
   Build the primary workspace and core user journey end-to-end before secondary tabs.

   - Wire working controls (play/seek, score/publish, filter/diff, upvote/reply, mine/place, cart/checkout, send/react, search/open) with immediate feedback and persistence (localStorage/state store or backend API).
   - Ensure responsive layouts across desktop, tablet, and mobile with safe spacing around floating glass navigation bars.

5. **Verify functionality and polish**
   Run available build, type, or lint checks and audit the finished code.

   - Confirm zero syntax errors, broken imports, or dead buttons.
   - Check contrast of glass cards over both bright and dark background regions.
   - Keep frame rates smooth by avoiding heavy blur inside large scrolling lists.

## Gotchas

- **Over-blurring scrolling lists:** Applying `backdrop-filter: blur()` to dozens of video cards, feed rows, comments, or messages degrades GPU smoothness. Reserve heavy blur for fixed headers, floating bars, sidebars, and modals, and use lightweight tinted cards inside long lists.
- **Low-contrast glass:** Pure low-opacity white over bright backgrounds makes text unreadable. Always pair glass layers with adaptive scrim overlays and verify text contrast.
- **Fragile scoring and RBAC:** In festival/competition tools (Fawzora-style), never trust client-only role flags or unvalidated totals in production; define explicit rubric weights, tie-breaker rules, and locked result states.
- **Naive deep trees and diffs:** Deeply nested Reddit-style comment threads and large GitHub-style code diffs need indentation caps, collapse controls, and lazy rendering to stay usable on mobile.
- **Naive voxel rendering:** In Minecraft-style apps, never render every block as a separate mesh. Cull hidden interior faces and merge geometry per chunk.
- **Offset pagination bugs:** Offset pagination skips or duplicates items in live feeds. Use cursor-based pagination keyed by timestamp and ID.
- **Fake interactivity:** Do not leave dead buttons or empty placeholder tabs; either wire the working state transition or omit unbuilt controls.
