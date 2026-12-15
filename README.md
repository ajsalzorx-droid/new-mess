# Bay & Basil — local MVP

Mobile-first cloud kitchen storefront for Business Bay, Dubai. This repository currently uses a dependency-free Node.js server and static HTML/CSS/JavaScript so it can be started immediately.

## Run locally

- Node.js 18 or newer
- `npm start` then open http://localhost:3000

Orders are stored in `data/orders.json` on the local server. Menu prices are integer fils and are recalculated by the server. The meal planner in this MVP stores its selected week in the browser's local storage. Seed menu items are demo content.

## Routes

- `GET /api/menu` — demo menu
- `POST /api/order` — validate and persist a demo order; body: `{ "items": [{ "id": 1, "qty": 2 }] }`
- `GET /api/orders/:id` — retrieve a persisted demo order

## Production work still needed

Before taking real customer orders, replace the local JSON store with MongoDB transactions, add customer authentication and role-based authorization, server-backed subscriptions and skip credits, payment-provider/webhook integration, delivery-zone/address validation, kitchen/admin/partner/rider interfaces, and a managed real-time order service. Configure HTTPS, rate limiting, monitoring, backups and a real mail/SMS provider. The current payment message is explicitly a demo placeholder; no card data or payment is collected. Delivery coverage is presented as Business Bay only.

PWA app shell files are included. The first install requires a secure origin (HTTPS or localhost).
