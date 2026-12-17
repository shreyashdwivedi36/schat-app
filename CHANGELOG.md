# Changelog

All notable changes to this project will be documented in this file.

## [v2.3.0] - 2026-12-17

- Open Chats first on mobile with four navigation choices and a shortcut to find contacts.
- Compose multiline messages and preview images or documents before sending.
- Keep your place when new messages arrive and jump to the latest message on demand.
- Group preferences and policies, improve keyboard navigation, and display UTC history in local time.

## [v2.2.0] - 2026-12-17

- Start each theme wipe at the tap or button. Dark mode sweeps down-left and light mode sweeps up-right.

- Restore text drafts per conversation on this device and clear them on sign-out.
- Retry or discard individual failed sends during the current session.
- Confirm delivery by message ID and mark visible messages read only in a focused conversation.

## [v2.1.1] - 2026-12-17

- Keep attachments tied to their original conversation and retry unacknowledged sends on reconnect.
- Revoke the current session on sign-out and limit public profile fields.
- Correct timer cleanup, search visibility and private expiry notifications. Preserve removed contacts across restarts.
- Clarify message storage and translation, refresh cached assets and provide an offline retry page.

## [v2.1.0] - 2026-12-17

### 🎨 Professional UI System & 2-Column Desktop Workspace
- **2-Column Desktop Split Layout (`>= 860px`)**: Added a persistent `320px` left conversations rail (pinned Global Channel row, search bar, Direct Messages list, user bar, and quick rail icons for Contacts/Requests, Theme, and Settings) paired with the active thread view, hiding the mobile bottom navigation bar on wide viewports while keeping single-pane navigation on mobile (`< 860px`).
- **Stepped Neutral Zinc & Paper Palette**: Replaced midnight-blue tints and multi-hue gradients with stepped neutral dark surfaces (`#09090b`, `#111113`, `#141417`, `#18181b`) and crisp light surfaces (`#f4f4f5`, `#ffffff`) using solid single-hue accents (`#2563eb`) and `1px` hairline borders.
- **Removed Neon Glows & Decorative Loops**: Stripped radial background washes, logo/avatar aura halos, outer neon shadows, text-shimmer gradients, infinite pulsing badges/receipts, particle/shockwave canvas loops, cursor spotlights, and hover icon rotations.
- **Unified Stroke Iconography**: Standardized navigation, Auth inputs, Home Hub cards, and Settings controls onto `1.75`-stroke SVG icons and fixed malformed eye icon SVG paths in `public/index.html`.

### ⚡ High-Craft UX Transitions & Optimistic Messaging
- **Optimistic Text Messaging**: Added immediate local message rendering on send paired with WebSocket `client_temp_id` echo reconciliation for sub-400ms perceived latency without duplicate bubbles.
- **Animated SVG Checkmarks & Confirmation Pulses**: Replaced static Unicode receipt symbols with animated SVG single/double checkmarks (`stroke-dashoffset` draw-in) and added brief confirmation pulses for Copy, Pin, Save Profile, and Read transitions.
- **View Transitions, Blur Crossfades & Lightbox FLIP**: Added circular `clip-path` theme switching via the View Transitions API, blurred icon crossfades for theme/audio/mute switches, FLIP morphing from source thumbnails/avatars into lightboxes, height-agnostic smooth collapse on message deletion/expiry, CSS scroll edge fade masks, odometer counter updates on badges/reactions, and `44×44px` accessible hit targets on compact controls.
- **Android & Narrow-Screen Native Ergonomics**: Added `interactive-widget=resizes-content` viewport sizing for Android virtual keyboards, `min-width: 0` composer flex shrinking on `360px` viewports, unified `16px` hairline composer styling, `< 860px` landscape keyboard tucking sync, and touch-visible message option triggers (`@media (hover: none)`).

---

## [v2.0.4] - 2026-10-11

### 🌐 Production Hygiene, Crawler Discovery & Legal Pages
- **Branded 404 & Catch-All Routing**: Added `public/404.html` and Express catch-all middleware returning HTTP 404 HTML for unmatched web paths and JSON `{ error: 'Endpoint not found' }` for unmatched `/api/*` routes.
- **Search Engine Discovery**: Added `public/robots.txt` and `public/sitemap.xml`.
- **Legal & Trust Pages**: Added `/privacy` and `/terms` routes (`public/privacy.html`, `public/terms.html`) linked from the Auth footer, About dialog, and Settings.
- **Expanded 18-Suite Test Coverage**: Added `Test 18` in `test.js` verifying `robots.txt`, `sitemap.xml`, `/privacy`, `/terms`, and 404 fallback behavior.

---

## [v2.0.3] - 2026-10-11

### 🛠️ Infrastructure & Service Health Optimization
- **Uptime Monitor & Keep-Alive Interceptor**: Added lightweight bot detection middleware to automatically serve 2-byte responses to scheduled uptime monitors hitting the root endpoint, preventing payload buffer overflows on external cron services while keeping the platform and database connection active.
- **Health Route Aliases**: Added explicit `/ping` and `/health` route aliases supporting both `GET` and `HEAD` requests.

---

## [v2.0.2] - 2026-09-17

### ⚡ Navigation, Interaction & Platform Refinements
- **Mobile Swipe-to-Reply Gesture**: Added horizontal swipe gesture to message cards on touch devices with spring physics and subtle 8ms haptic tick (`navigator.vibrate`) to quickly quote and reply.
- **Universal Keyboard Escape Controller**: Implemented top-down hierarchical `Escape` key dismissal for lightboxes, context menus, attachment dropdowns, emoji picker, active reply quotes, and modals.
- **Double-Submit Prevention & Button Feedback**: Added instant visual loading state and button disablement across sign-in, registration, and password change flows.
- **Real-Time Profile Broadcast**: Added real-time WebSocket broadcast for avatar and bio updates so changes reflect across connected peer clients immediately.
- **Rich Link Previews & Metadata**: Added Open Graph and Twitter Card metadata alongside WebApplication JSON-LD schema for link previews across messaging platforms.
- **CSS Syntax Balance Repair**: Resolved orphaned closing brace in core stylesheets to ensure strict standards compliance.

---

## [v2.0.1] - 2026-09-16

### 🚀 Performance & UI Improvements
- **Full Message Clearance**: Raised chat feed bottom clearance and refined message spacing so the latest messages are fully visible and never obscured by floating input controls or keyboards.
- **Ultra-Smooth 60–120 FPS Chat Scrolling**: Eliminated forced layout recalculations from view-timeline scroll animations, enabled GPU-backed off-screen message culling, and aligned scroll pins with browser animation frames for buttery smooth scrolling.
- **Core Platform & Engine Optimizations**: Enhanced viewport event responsiveness, memory efficiency during fast scrolling, and real-time state synchronization across all client sessions.

---

## [v2.0.0] - 2026-09-16

### ✨ What's New
- **Pure Full-Screen Experience (No More Sidebars)**: Removed all sidebars and overlapping slide-in drawers. Every section (Home Hub, Conversations, Active Chat, Requests, and Settings) now opens cleanly in its own dedicated full screen with nothing bleeding behind it.
- **Modern Floating Bottom Navigation**: Added an animated, pill-shaped navigation bar at the bottom with smooth spring tab transitions, subtle tap sounds, and automatic tucking when typing on mobile keyboards.
- **Polished Home Hub**: Designed a fresh welcome screen with a dynamic greeting, live connection status, quick-jump contact chips, and clean glassmorphic action cards.
- **Fast & Reliable Startup**: Resolved startup loading hangs by streamlining script loading and adding automatic failsafe timers so the app always opens smoothly in under a second.

---

## [v1.9.0] - 2026-09-05

### 🛡️ Private Messaging Isolation & Privacy Boundary Enforcement
- **Scoped DM Edits & Deletions**: Restricted real-time `edit_message` and `delete_message` WebSocket notifications strictly to sender and recipient for 1-on-1 private chats, eliminating unintended global platform-wide broadcasts.
- **Reaction Authorization & Scoping**: Enforced strict authorization on `toggle_reaction`—preventing unauthorized third parties from reacting to private direct messages, and scoping reaction updates exclusively to message participants.
- **Direct Message Pin Scoping**: Scoped `update_pinned` events to DM participants, preventing private pinned message contents from being broadcast to non-participating clients.

### 🔔 Stateless HMAC Push Delivery ACK Protocol
- **Service Worker Background Delivery ACKs**: Resolved background Service Worker HTTP 401 Unauthorized failures by introducing a cryptographically signed HMAC delivery token in the Web Push payload. The `/api/messages/mark-delivered` endpoint verifies either Bearer JWT sessions or valid HMAC delivery tokens statelessly.

### 🗄️ Database Dialect Alignment & History Retrieval
- **Latest 100 Message Query**: Updated `GET /api/messages` to query `ORDER BY id DESC LIMIT 100` and reverse to ascending order before sending, ensuring that chats with over 100 messages return the 100 most recent messages instead of the oldest historical messages.
- **Engine Parity**: Aligned SQLite/Turso, PostgreSQL, and local in-memory fallback to identical pagination and ordering semantics.

### 🌐 Frontend Security & HTML5 DOM Standardization
- **Eliminated Stored XSS**: Replaced inline `onclick` string interpolation for media cards and lightbox image triggers in `renderMessage` with safe DOM event listeners and strict URL protocol validation (`https://`, `http://`, `data:`).
- **HTML5 `<head>` Normalization**: Relocated context menus (`#msgContextMenu`, `#channelContextMenu`) from `<head>` into `<body>` to conform strictly to the HTML5 specification and prevent premature head termination.
- **Asset Cache Busting Normalization**: Standardized query strings across `manifest.json`, `style.css`, and `app.js` (`?v=159`).

### 🧪 Expanded 15-Suite Automated Regression & Integration Test Suite
- **Privacy Boundary Verification**: Added Test 13 (REST DM edit/delete authorization), Test 14 (Stateless HMAC delivery ACK verification), and Test 15 (Message history ordering and pagination verification).

---

## [v1.8.0] - 2026-09-04

### ⚡ True Delivery ACK Protocol & Real-Time Lifecycle
- **Deterministic Delivery Lifecycle**: Standardized initial message persistence strictly to `'sent'`. The status transitions to `'delivered'` only after the recipient client explicitly transmits a validated `client_ack_delivered` receipt.
- **Delivery ACK Authorization Boundary**: Enforced that only the legitimate message recipient can transition delivery status; third-party attempts to acknowledge or forge ACKs are rejected.
- **Live WebSocket Session Termination**: Integrated instant remote session disconnection into `/api/sessions/:sessionId` and `/api/sessions`—revoking a session via HTTP now actively closes corresponding TCP WebSocket connections with close code `4401 ('Session revoked')`.
- **Session Privacy Hardening**: Removed internal session identifiers from global WebSocket broadcasts, restricting revocation notices strictly to the target user's authenticated sockets.

### 🛡️ Non-Blocking Asynchronous Cryptography & Security Headers
- **Async Non-Blocking Password Hashing**: Converted password hashing (`hashPassword`) and verification (`comparePassword`) to `async/await` using `bcrypt.hash` and `bcrypt.compare`, eliminating event-loop stalls under concurrent authentication traffic.
- **In-Band WebSocket Authentication**: Removed sensitive JWT tokens from WebSocket URL query parameters (`ws://...?token=`), standardizing exclusively on secure in-band `{ type: 'auth', token }` message handshakes to prevent tokens from appearing in reverse-proxy access logs.
- **Dotfile & Header Hardening**: Disabled global dotfile serving in `express.static` (explicitly mounting `/.well-known`), and disabled `x-powered-by` header.
- **Readiness-Gated Boot & Graceful Process Shutdown**: Server startup now explicitly awaits database readiness before binding `server.listen()`. Added `SIGTERM` and `SIGINT` handlers to gracefully terminate active WebSocket connections and close HTTP/DB listeners on deployment rollouts.

### 🧪 Advanced End-to-End Test Suite Synchronization
- **Event-Driven Integration Testing**: Upgraded Test 12 with promise-based event listeners (`waitForMessage`, `waitForClose`), replacing fixed sleep delays with deterministic event triggers and validating actual HTTP `DELETE /api/sessions/:sessionId` invocation against live WebSockets.

---

## [v1.7.0] - 2026-08-30

### 🚀 Turso Cloud Database Integration & Edge Scaling
- **Turso libSQL Engine**: Integrated `@libsql/client` into `db.js`, establishing a high-performance distributed edge persistence tier with multi-gigabyte storage capacity and low-latency query performance.

### 🔒 Enterprise Security & Relational Integrity
- **Super-Admin Relational Principal**: Re-architected Super-Admin authentication to operate as a first-class user row within the relational `users` table, eliminating synthetic `user_id = 0` and resolving foreign-key constraint violations on Turso libSQL and PostgreSQL.
- **Strict Message Persistence Guard**: Enforced strict abort-on-error message processing in WebSocket handlers to ensure unpersisted messages are never broadcast to recipients if database writes fail.
- **Authenticated Message Delivery ACK Route**: Protected `/api/messages/mark-delivered` with `authMiddleware` and strict `msg.recipient_id === req.user.id` verification.
- **Proxy-Aware Rate Limiting**: Enabled `trust proxy` in Express and mapped `authRateLimiter` directly to `req.ip` to prevent header spoofing.
- **Fail-Closed Authentication Engine**: Unified `verifyUserSession` to enforce session validation across all user roles.
- **WebSocket Traffic & Abuse Controls**: Added per-socket rate limiting for message dispatch (max 45/min) and typing events (max 10/5s).

### 🐳 Infrastructure Modernization & CI/CD
- **Node.js 24 Active LTS Standard**: Standardized Node 24 across Docker (`node:24-alpine`), package engines (`"engines": { "node": ">=24" }`), CI workflow, and documentation.
- **Deterministic Lockfile Builds**: Updated Docker build to use `npm ci --omit=dev`.

### 🧪 12-Suite True Server Integration Coverage
- **Production Server & WebSocket Integration Test**: Re-architected Test 12 to import and execute against the real production `server.js` and native WebSocket server instance, validating multi-client handshakes, real-time message delivery ACKs, and live server-side DM authorization rejections with 100% pass rate.

---

## [v1.6.0] - 2026-08-25

### 🎨 Real Profile Photos & Handcrafted Vector Graphic Avatars
- **Real Photo Upload Engine**: Integrated client-side 256x256 HTML5 Canvas WebP compression (~20KB), Cloudinary CDN offloading with local data URL fallback, instant live preview rendering, and anti-download protection.
- **8 Handcrafted Graphic SVG Avatars (Zero Emojis)**: Created a suite of standalone, high-resolution vector illustrations:
  - 🌌 *Cosmic Astronaut*: 3D Space Explorer with golden reflective visor and starfield nebula (`/avatars/cosmic-astronaut.svg`).
  - ⚡ *Cyber Samurai*: Cyberpunk warrior with neon purple mask and glowing battle crest (`/avatars/cyber-samurai.svg`).
  - 🤖 *Mecha Robot*: Titanium AI Droid with glowing cyan optics and circuit detailing (`/avatars/mecha-robot.svg`).
  - 🦊 *Neon Wolf*: Geometric low-poly wolf with neon cyan and violet facets (`/avatars/neon-wolf.svg`).
  - 🔮 *Liquid Chrome*: 3D iridescent mercury sphere with fluid reflections (`/avatars/liquid-chrome.svg`).
  - 🥷 *Phantom Ninja*: Tactical shinobi in dark hood with emerald ocular visor (`/avatars/phantom-ninja.svg`).
  - 🌅 *Synthwave Sun*: 80s retro neon sunset with wireframe horizon (`/avatars/synthwave-sun.svg`).
  - 🔥 *Phoenix Flame*: Incandescent fire phoenix crest with golden-amber feathers (`/avatars/phoenix-flame.svg`).
- **Profile Settings Preset Avatar Gallery**: Interactive 4x2 visual card grid in Profile Settings featuring 1-tap live equipping, active checkmark badges, and automatic preset deselection when uploading custom gallery photos.
- **Clean Auth Registration**: Streamlined the **Create Account** form by removing the outdated emoji selector and defaulting new accounts to the Cosmic Astronaut avatar.

### 🔍 Cinematic Avatar Maximize Lightbox
- **Fullscreen Glassmorphism Viewer**: 35px backdrop blur and ambient neon back-glow.
- **Root Layering**: Relocated lightbox dialog directly to `<body>` root (`z-index: 999999`) to escape CSS parent stacking contexts.
- **Precision Click Targets**: Separated avatar click (opens high-res lightbox) from username/bio click (opens Profile Settings).

### 🌟 Full 1,800+ Unicode Emoji Suite
- **Complete Unicode Library**: Integrated all 1,800+ official emojis across 9 categories (`Smileys`, `People`, `Animals`, `Food`, `Travel`, `Activities`, `Objects`, `Symbols`, `Flags`).
- **Instant Keyword Search**: Live fuzzy search bar indexing emoji aliases in milliseconds.
- **Skin Tone Modifiers & Recents Tab**: Select custom skin tones and access frequently used emojis instantly.
- **Cursor-Aware Insertion**: Inserts emojis at the exact cursor position in the message bar without losing input focus.

### ⚙️ Modern Tabbed Profile Settings Modal
- **Expansive Glassmorphism Layout**: Redesigned modal with a 580px wide frosted card and top Hero Avatar banner.
- **Segmented Tabs**: Smooth switching between `👤 Profile`, `🔒 Security`, and `💻 Active Devices`.
- **Session Deduplication**: Optimized session telemetry so each physical browser instance appears once with `[THIS DEVICE]`.

### 📎 Modern Attachment Popover Menu
- **Sleek Action Sheet**: Replaced the plain dropdown with vibrant Cyan & Indigo gradient icon badges and clean two-line typography (`Photos & Videos`, `Documents & Files`).

### ⚡ Zero-Refresh Contact Actions & Database Engine Integrity
- **Instant Real-Time UI Toggles**: Real-time state toggling between **Send Request**, **Cancel Request**, and **Remove Contact** with 0-refresh instantaneous button updates.
- **Database Query Matchers**: Added 3-param and 4-param `DELETE FROM contacts WHERE` handlers in `db.js` so cancellations and contact removals permanently delete from the database without bouncing back.

### 🛡️ PWA Precache & Complete Integration Test Suite
- **Offline PWA Precache**: Precached all 8 SVG vector graphic avatars and `motion-fx.js` in Service Worker (`v=117`).
- **Automated Integration Testing**: 5/5 passed with 0 errors across sessions, avatars, contacts, and messaging APIs.

---

## [v1.5.0] - 2026-08-23

### 📱 Active Multi-Device Sessions & Device Security
- **Multi-Device Login Telemetry**: Added database-backed active session tracking (`user_sessions`) capturing OS (Windows, macOS, iOS, Android, Linux), browser engine, IP address, and last-active timestamps.
- **Current Device Safety**: Highlighted the active viewing device as `This Device (Active Now)` with protection against accidental self-revocation.
- **Remote Session Revocation**: Users can terminate any remote login individually or execute **"Log Out All Other Devices"** with real-time WebSocket disconnection.
- **JWT Session Binding**: Embedded unique session tokens in JWT payloads with automatic sliding session renewal.

### 🤝 Privacy-First Contact Request System
- **Mutual Permission Model**: Replaced unrestricted user listings with a mutual contact request architecture (`contacts`). Only accepted contacts appear in the Direct Messages sidebar.
- **Find & Add Contacts**: Added a search modal to discover users by `@username` and dispatch private chat requests.
- **Dynamic Request Lifecycle**:
  - Tapping **"Send Request"** immediately transforms into an active **"Cancel Request"** button with visual toast confirmation.
  - Tapping **"Cancel Request"** takes back the request and removes the notification from the recipient's screen in real time.
  - If the recipient declines, the button automatically resets to **"Send Request"**.
  - If accepted, the button transforms into **"Chat"** and adds the contact to the active DM list.
- **High-Visibility Notification Surfaces**:
  - Interactive toast chime: `📩 @username sent you a chat request!`.
  - Prominent glowing animated banner above the Direct Messages list: `📩 1 pending chat request [Review]`.
  - Pulsing `📥 Requests (N)` pill badge next to section header.
- **Revoke Connection**: Added **"Remove Contact"** in the context menu to un-link and remove contacts from both users' screens.

### 🎨 Spatial UI Physics & Vector Iconography Overhaul
- **1:1 Interactive Cursor Spotlight**: Zero-idle-CPU dynamic radial spotlight tracking mouse coordinates across the standby screen.
- **Magnetic Snap Hover & 3D Tilt**: Magnetic attraction on action buttons with mathematical CSS `linear()` spring elasticity and 3D parallax tilt hover physics.
- **Universal SVG Vector System**: Replaced all raw Unicode emojis with unified, pixel-perfect 1.85px stroke SVG line vector icons.
- **Clean Standby Privacy Shield**: Borderless floating SChat emblem with ambient backlight drop shadow and isolated message stream transitions.

### 🛡️ Core Reliability & Brand Protection
- **SChat™ Trademark Branding**: Branded metadata, headers, and copyright notices with official `™` notation.
- **Cryptographic SHA-256 Ownership Proof**: Generated `proof_of_ownership.json` and captured immutable public snapshots on the Wayback Machine.

---

## [v1.2.0] - 2026-08-19

### ✨ Added
- **Optimistic Media Rendering**: Implemented a seamless optimistic UI system that instantly displays local image and document previews with a sweeping glow animation while Cloudinary uploads process in the background.
- **Dynamic Welcome Greeting**: The home screen now features a personalized, time-sensitive greeting (Good morning/afternoon/evening, [User]) based on the user's local timezone.
- **Quick Close Chat Navigation**: Added a convenient '✖' button to the active chat header for one-click navigation back to the welcome screen.
- **Lightbox Image Viewer**: Added a native, responsive full-screen lightbox for viewing high-resolution image attachments.

### 🐛 Fixed
- Patched a fatal ReferenceError ('White Screen of Death') caused by global scope leakage in the app.js closure.
- Fixed an issue where the context menu 'Download' and 'Copy' event listeners were improperly nested, rendering them inactive.
- Fixed a bug where Read Receipts (Blue Ticks) wouldn't map to the correct message cards in the DOM due to missing recipient ID bindings.
- Fixed Cloudinary direct downloads opening in a new blank browser tab.
- Adjusted the mobile font size and line-height of the welcome greeting to prevent awkward multiline wrapping.
- Disabled the sidebar from automatically opening on mobile devices when closing an active chat.

### ✨ Added (continued)
- **Media Deduplication**: Implemented a SHA-256 file hashing system to create a registry of uploaded files. Duplicate uploads are caught locally and bypass the network, resulting in instant broadcasts and significant storage savings.
- **Client-Side Media Compression**: Built an HTML5 Canvas engine that intercepts large images and compresses them into lightweight WebP payloads before uploading.
- **Progressive Image Loading**: The UI dynamically constructs Cloudinary URLs to deliver instant 20px blurred placeholders that smoothly transition into high-resolution images as they load.
- **Uncompressed Document Uploads**: Added a WhatsApp-style dropdown menu allowing users to choose between compressed Photos or full-resolution Documents.
- **Automated Storage Management**: Added a Node.js background loop that uses the Cloudinary Admin API to automatically delete media older than 30 days, keeping the app within free-tier limits.
- **Native Context Menu Media Downloads**: Added an option in the right-click context menu to fetch and save original-quality Voice Notes and Images directly to device storage.
- **Global Channel Media Moderation**: Disabled media uploading in the Global Chat to prevent spam, restricting heavy Cloudinary uploads strictly to 1-on-1 private messaging.

---

## [v1.1.0] - 2026-08-18

### ✨ Added
- **Premium UI Polish**: Standardized shape radiuses and shadow tints, introduced tactile button physics, and removed heavy graphical filters to ensure a buttery smooth 60fps scrolling experience.
- **Date Dividers**: Implemented dynamically rendered chat date categorization dividers.
- **Read Receipts & Delivery Status**: Implemented a complete pipeline for message statuses. Messages now progress from Sent to Delivered and Read, mirroring WhatsApp.
- **Privacy-Focused Contacts**: The sidebar now defaults to showing only users you have previously chatted with, preventing strangers from cluttering your view.
- **Global Search**: The search bar instantly queries the global user registry. Searching and messaging a new user automatically permanently adds them to your recent chats list.
- **Real-Time Typing Indicators**: Added real-time indicators scoped accurately to active 1-on-1 conversations.

### 🐛 Fixed
- Phantom typing indicators appearing across all active clients.
- Status synchronisation issues across active tabs.

---

## [v1.0.1] - 2026-08-15

### ✨ Added
- **Live Inline Translation**: Integrated Google Translate API for one-click message translation.
- **Progressive Web App (PWA)**: Added service worker, manifest, and offline caching allowing the app to be installed to mobile home screens.
- **Audio Waveform Visualizer**: Added dynamic real-time visualization to the voice message recorder.

---

## [v1.0.0] - 2026-08-10

### 🎉 Initial Release
- **Core Architecture**: Node.js, Express, WebSockets, JWT Authentication, and SQLite/PostgreSQL.
- **Real-Time Messaging**: Built a persistent WebSocket server for instant 1-on-1 direct messages and a global channel.
- **Voice Messages**: Native MediaRecorder implementation with Cloudinary offloaded storage and Opus compression.
- **Glassmorphism UI**: Beautiful, frosted responsive layout for mobile and desktop.
- **Message Interactions**: Implemented context menus for Edit, Delete, Pin, and Reply.
- **Privacy Features**: Added toggleable Gaussian privacy blur and customizable self-destruct timers.
- **Security**: Full signup/login flows secured by Bcrypt password hashing.
