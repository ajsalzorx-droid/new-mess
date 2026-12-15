# Bay & Basil — local MVP

Mobile-first Dubai cloud kitchen demo. The app preserves storefront ordering and customer order tracking, and adds a server-backed meal calendar with an Asia/Dubai skip cutoff.

## Run locally

- Node.js 18 or newer
- `npm start` and open http://localhost:3000
- Admin order queue: http://localhost:3000/admin

The admin console has no sign-in and the local server binds to `127.0.0.1`. Keep it on your development machine; add authentication before exposing it to a network.

## Order and tracking API

- `GET /api/menu` — demo menu
- `POST /api/order` — validate and persist an order; body includes `items` and required `customer` fields (`name`, `phone`, `building`, `unit`, `area`)
- `GET /api/orders/:id` — tracking state and limited delivery details
- `GET /api/admin/orders` — local admin order queue
- `GET /api/admin/events` — server-sent events for newly created and updated orders
- `PATCH /api/admin/orders/:id` — set order status; body `{ "status": "Preparing your food" }`

Order files are written to `data/orders.json`. The admin queue receives server-pushed events immediately and polls as a fallback. Customer tracking polls every six seconds. Rider GPS is not simulated.

## Meal plan API

Customer requests use the `X-Customer-Id` header. The browser creates a local identifier for this demo; it is not authentication.

- `GET /api/subscriptions/current` — current 30-day plan and bill adjustments
- `POST /api/subscriptions/current` — create a plan with `meals` (`breakfast`, `lunch`, `dinner`) and `weekdays` (`0` to `6`)
- `POST /api/subscriptions/current/meals/:date/:slot/skip` — skip an individual scheduled meal
- `POST /api/subscriptions/current/meals/:date/:slot/undo` — restore a skipped meal

The backend calculates the default previous-day 10 pm cutoff in Asia/Dubai and rejects late changes. Meal prices are stored in integer fils. Skips append bill-reduction ledger records and update the estimated plan amount. Data is stored in `data/subscriptions.json` and `data/meal-adjustments.json`.

## Current limits

Plans and billing totals are demo estimates. Payment collection, prepaid wallet balances, actual wallet credits, secure accounts, MongoDB transactions, pause/resume, meal swaps, corporate/group ordering, kitchen production, inventory, delivery-slot capacity, real-time sockets, push/SMS/WhatsApp notifications, loyalty, AI recommendations, nutrition data, and analytics are not integrated. Local JSON files do not provide multi-process transaction guarantees. Do not use this MVP for real payments or customer personal data until authentication, durable storage, access control, backups and operational integrations are added.

Seed dishes are demo items. `.env.example` is a placeholder for future services. PWA installation requires HTTPS or localhost.
