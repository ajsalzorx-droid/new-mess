# Bay & Basil — local MVP

Mobile-first cloud kitchen storefront for Business Bay, Dubai. This dependency-free Node.js app serves the public storefront, a protected kitchen order console, and customer order tracking.

## Run locally

- Node.js 18 or newer
- `npm start` then open http://localhost:3000
- Open the no-password kitchen console at http://localhost:3000/admin (local development only)

The local MVP opens the admin console without a password. The server listens on `127.0.0.1`; do not expose this development console to a public network.

## Orders

Customer checkout collects a name, phone number and Business Bay delivery address, then saves demo orders with those details to `data/orders.json`. Menu prices are integer fils and are recalculated by the server. The admin queue polls for new orders and groups line items by brand. Staff status changes appear on the customer tracking page at `/track/ORDER-ID`, which refreshes every six seconds. The UI does not claim live rider GPS.

- `GET /api/menu` — demo menu
- `POST /api/order` — validate and persist a demo order; body: `{ "items": [{ "id": 1, "qty": 2 }] }`
- `GET /api/orders/:id` — public tracking data for a single order
- `GET /api/admin/orders` — admin-key protected order queue
- `PATCH /api/admin/orders/:id` — admin-key protected status change; body: `{ "status": "Preparing your food" }`

Real-time updates use short polling in this MVP; move to WebSockets or a managed realtime service when deploying multiple instances.

## Demo limitations

Menu items and orders are demo data. The meal planner stores selections in browser local storage and shows an indicative price; it is not yet a server-backed subscription or billing system. No online payment is collected. Before accepting real customer orders, replace the local JSON store with MongoDB transactions, add account-based role authorization, implement payment/webhook integration, validate delivery addresses and zones, and add monitoring, backups, rate limiting and production secret management. The admin panel has no sign-in in this local MVP and must not be exposed publicly without adding authentication and role authorization.

PWA app shell files are included. Installability requires a secure origin (HTTPS or localhost).
