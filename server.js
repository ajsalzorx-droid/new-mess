const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, 'public');
const ordersFile = path.join(__dirname, 'data', 'orders.json');
const subscriptionsFile = path.join(__dirname, 'data', 'subscriptions.json');
const mealAdjustmentsFile = path.join(__dirname, 'data', 'meal-adjustments.json');
const menu = [
  { id: 1, name: 'Miso salmon bowl', brand: 'Green Table', category: 'Balanced', price: 2600, desc: 'Ginger rice · greens · sesame', image: 'photo-1512621776951-a57141f2eefd' },
  { id: 2, name: 'Smash burger', brand: 'Stack House', category: 'Comfort', price: 3400, desc: 'Double patty · cheddar · house sauce', image: 'photo-1568901346375-23c9450c58cd' },
  { id: 3, name: 'Butter chicken', brand: 'Masala Room', category: 'Indian', price: 2900, desc: 'Slow simmered · basmati · naan', image: 'photo-1603894584373-5ac82b2ae398' },
  { id: 4, name: 'Roasted market bowl', brand: 'Green Table', category: 'Vegetarian', price: 2200, desc: 'Seasonal vegetables · herbed tahini', image: 'photo-1540420773420-3366772f4999' },
  { id: 5, name: 'Margherita pizza', brand: 'Dough Club', category: 'Italian', price: 3200, desc: 'San Marzano tomato · fresh basil', image: 'photo-1579751626657-72bc17010498' },
  { id: 6, name: 'Pistachio cheesecake', brand: 'Soft Serve', category: 'Dessert', price: 1800, desc: 'Creamy · toasted pistachio', image: 'photo-1578985545062-69928b1d9587' }
];
const orderStatuses = ['Order placed', 'Order confirmed', 'Preparing your food', 'Ready for dispatch', 'Out for delivery', 'Delivered', 'Cancelled'];
const mealPrices = { breakfast: 1200, lunch: 1500, dinner: 1800 };
const adminEventClients = new Set();
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
function json(res, status, payload) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(payload)); }
function readOrders() { try { return JSON.parse(fs.readFileSync(ordersFile, 'utf8')); } catch { return []; } }
function saveOrders(orders) { fs.mkdirSync(path.dirname(ordersFile), { recursive: true }); fs.writeFileSync(ordersFile, JSON.stringify(orders, null, 2)); }
function readJson(file, fallback) { try { return JSON.parse(fs.readFileSync(file, 'utf8')); } catch { return fallback; } }
function writeJson(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(value, null, 2)); }
function currentDubaiDate() { return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Dubai', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()); }
function addDays(dateKey, count) { const d = new Date(`${dateKey}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + count); return d.toISOString().slice(0, 10); }
function isMealCutoffPassed(dateKey) { const [year, month, day] = dateKey.split('-').map(Number); const cutoffUtc = Date.UTC(year, month - 1, day - 1, 18, 0); return Date.now() >= cutoffUtc; }
function notifyAdmin(event, orderId) { const payload = `event: ${event}\ndata: ${JSON.stringify({ orderId })}\n\n`; for (const client of adminEventClients) client.write(payload); }
function readBody(req) { return new Promise((resolve, reject) => { let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 100_000) reject(new Error('Request too large.')); }); req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON request.')); } }); req.on('error', reject); }); }
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {

    if (url.pathname === '/api/admin/events' && req.method === 'GET') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'Connection': 'keep-alive', 'X-Accel-Buffering': 'no' });
      res.write(': admin event stream connected\n\n'); adminEventClients.add(res);
      const heartbeat = setInterval(() => res.write(': heartbeat\n\n'), 20000);
      req.on('close', () => { clearInterval(heartbeat); adminEventClients.delete(res); });
      return;
    }

    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
    if (url.pathname === '/api/menu' && req.method === 'GET') return json(res, 200, menu);
    if (url.pathname.startsWith('/api/subscriptions')) {
      const customerId = req.headers['x-customer-id'];
      if (typeof customerId !== 'string' || !/^[A-Za-z0-9_-]{12,80}$/.test(customerId)) return json(res, 400, { error: 'Customer session is missing. Refresh the page and try again.' });
      const subscriptions = readJson(subscriptionsFile, []);
      if (url.pathname === '/api/subscriptions/current' && req.method === 'GET') {
        let plan = subscriptions.find(item => item.customerId === customerId && item.status === 'ACTIVE');
        if (plan && plan.endDate < currentDubaiDate()) { plan.status = 'EXPIRED'; writeJson(subscriptionsFile, subscriptions); plan = null; }
        const allAdjustments = readJson(mealAdjustmentsFile, []).filter(item => item.customerId === customerId);
        if (!plan) return json(res, 200, { plan: null, adjustments: allAdjustments });
        const adjustments = allAdjustments.filter(item => item.planId === plan.id);
        const reduction = adjustments.reduce((sum, item) => sum + item.amountFils, 0);
        return json(res, 200, { plan, adjustments, estimateFils: Math.max(0, plan.scheduledTotalFils - reduction), billReductionFils: reduction });
      }
      if (url.pathname === '/api/subscriptions/current' && req.method === 'POST') {
        try {
          const body = await readBody(req), meals = Array.isArray(body.meals) ? [...new Set(body.meals)] : [], weekdays = Array.isArray(body.weekdays) ? [...new Set(body.weekdays.map(Number))] : [];
          if (!meals.length || meals.some(slot => !Object.hasOwn(mealPrices, slot))) return json(res, 400, { error: 'Choose at least one valid meal time.' });
          if (!weekdays.length || weekdays.some(day => !Number.isInteger(day) || day < 0 || day > 6)) return json(res, 400, { error: 'Choose at least one day of the week.' });
          for (const item of subscriptions) if (item.customerId === customerId && item.status === 'ACTIVE' && item.endDate < currentDubaiDate()) item.status = 'EXPIRED';
          if (subscriptions.some(item => item.customerId === customerId && item.status === 'ACTIVE')) return json(res, 409, { error: 'You already have an active meal plan.' });
          const startDate = addDays(currentDubaiDate(), 1), mealsList = [];
          for (let i = 0; i < 30; i++) { const date = addDays(startDate, i), day = new Date(`${date}T00:00:00Z`).getUTCDay(); if (weekdays.includes(day)) for (const slot of meals) mealsList.push({ id: `${date}-${slot}`, date, slot, status: 'SCHEDULED', priceFils: mealPrices[slot] }); }
          const plan = { id: crypto.randomUUID(), customerId, status: 'ACTIVE', meals, weekdays, startDate, endDate: addDays(startDate, 29), scheduledTotalFils: mealsList.reduce((sum, item) => sum + item.priceFils, 0), mealSchedule: mealsList, createdAt: new Date().toISOString(), billingMode: 'demo_estimate_only' };
          subscriptions.unshift(plan); writeJson(subscriptionsFile, subscriptions);
          return json(res, 201, { plan, adjustments: [], estimateFils: plan.scheduledTotalFils, billReductionFils: 0 });
        } catch (error) { return json(res, 400, { error: error.message || 'Could not create this meal plan.' }); }
      }
      const mealAction = url.pathname.match(/^\/api\/subscriptions\/current\/meals\/(\d{4}-\d{2}-\d{2})\/(breakfast|lunch|dinner)\/(skip|undo)$/);
      if (mealAction && req.method === 'POST') {
        const [, date, slot, action] = mealAction;
        if (isMealCutoffPassed(date)) return json(res, 409, { error: 'The 10 pm Dubai time cutoff has passed for this meal.' });
        const planIndex = subscriptions.findIndex(item => item.customerId === customerId && item.status === 'ACTIVE');
        if (planIndex < 0) return json(res, 404, { error: 'No active meal plan was found.' });
        const plan = subscriptions[planIndex], meal = plan.mealSchedule.find(item => item.date === date && item.slot === slot);
        if (!meal) return json(res, 404, { error: 'No scheduled meal was found for that date.' });
        const adjustments = readJson(mealAdjustmentsFile, []), key = `${plan.id}:${meal.id}`;
        if (action === 'skip') {
          if (meal.status !== 'SCHEDULED') return json(res, 409, { error: 'This meal is no longer scheduled.' });
          meal.status = 'SKIPPED'; meal.updatedAt = new Date().toISOString();
          const cycle = adjustments.filter(item => item.planId === plan.id && item.mealId === meal.id && item.type === 'BILL_REDUCTION').length + 1;
          adjustments.push({ id: crypto.randomUUID(), idempotencyKey: `${key}:skip:${cycle}`, customerId, planId: plan.id, mealId: meal.id, date, slot, type: 'BILL_REDUCTION', amountFils: meal.priceFils, createdAt: new Date().toISOString() });
        } else {
          if (meal.status !== 'SKIPPED') return json(res, 409, { error: 'This meal is not skipped.' });
          meal.status = 'SCHEDULED'; meal.updatedAt = new Date().toISOString();
          const cycle = adjustments.filter(item => item.planId === plan.id && item.mealId === meal.id && item.type === 'REVERSE_BILL_REDUCTION').length + 1;
          adjustments.push({ id: crypto.randomUUID(), idempotencyKey: `${key}:undo:${cycle}`, customerId, planId: plan.id, mealId: meal.id, date, slot, type: 'REVERSE_BILL_REDUCTION', amountFils: -meal.priceFils, createdAt: new Date().toISOString() });
        }
        subscriptions[planIndex] = plan; writeJson(subscriptionsFile, subscriptions); writeJson(mealAdjustmentsFile, adjustments);
        const planAdjustments = adjustments.filter(item => item.planId === plan.id), reduction = planAdjustments.reduce((sum, item) => sum + item.amountFils, 0);
        return json(res, 200, { plan, adjustments: planAdjustments, estimateFils: Math.max(0, plan.scheduledTotalFils - reduction), billReductionFils: reduction });
      }
      return json(res, 404, { error: 'Subscription endpoint not found.' });
    }
    if (url.pathname.startsWith('/api/admin/')) {
      if (url.pathname === '/api/admin/orders' && req.method === 'GET') return json(res, 200, { orders: readOrders(), statuses: orderStatuses });
      const adminOrderMatch = url.pathname.match(/^\/api\/admin\/orders\/([A-Za-z0-9-]+)$/);
      if (adminOrderMatch && req.method === 'PATCH') {
        try {
          const body = await readBody(req);
          if (!orderStatuses.includes(body.status)) return json(res, 400, { error: 'Unknown order status.' });
          const orders = readOrders(), index = orders.findIndex(order => order.id === adminOrderMatch[1]);
          if (index < 0) return json(res, 404, { error: 'Order not found.' });
          orders[index] = { ...orders[index], status: body.status, updatedAt: new Date().toISOString() };
          saveOrders(orders);
          notifyAdmin('order-updated', orders[index].id);
          return json(res, 200, orders[index]);
        } catch (error) { return json(res, 400, { error: error.message || 'Unable to update order.' }); }
      }
      return json(res, 404, { error: 'Admin endpoint not found.' });
    }
    if (url.pathname === '/api/order' && req.method === 'POST') {
      try {
        const body = await readBody(req);
        if (!Array.isArray(body.items) || !body.items.length) return json(res, 400, { error: 'Your basket is empty.' });
        const raw = body.customer || {};
        const clean = (value, max) => typeof value === 'string' ? value.trim().slice(0, max) : '';
        const customer = { name: clean(raw.name, 80), phone: clean(raw.phone, 24), building: clean(raw.building, 100), unit: clean(raw.unit, 50), floor: clean(raw.floor, 30), instructions: clean(raw.instructions, 240) };
        if (!customer.name || !customer.phone || !customer.building || !customer.unit) return json(res, 400, { error: 'Please provide your name, phone, building and apartment or office number.' });
        if (!/^[+()0-9\s-]{7,24}$/.test(customer.phone)) return json(res, 400, { error: 'Please enter a valid phone number.' });
        if (raw.area !== 'Business Bay') return json(res, 400, { error: 'We currently deliver only within Business Bay, Dubai.' });
        const items = body.items.map(line => { const product = menu.find(item => item.id === Number(line.id)); const qty = Number(line.qty); if (!product || !Number.isInteger(qty) || qty < 1 || qty > 20) throw new Error('One of those items is unavailable. Please refresh your bag.'); return { id: product.id, name: product.name, brand: product.brand, qty, unitPrice: product.price, total: product.price * qty }; });
        const total = items.reduce((sum, item) => sum + item.total, 0);
        const order = { id: 'BB-' + crypto.randomBytes(12).toString('hex').toUpperCase(), items, customer, total, status: 'Order placed', createdAt: new Date().toISOString(), area: 'Business Bay, Dubai', paymentStatus: 'Demo order · pay at checkout integration' };
        const orders = readOrders(); orders.unshift(order); saveOrders(orders);
        notifyAdmin('order-created', order.id);
        return json(res, 201, order);
      } catch (error) { return json(res, 400, { error: error.message || 'Unable to place order.' }); }
    }
    const orderMatch = url.pathname.match(/^\/api\/orders\/([A-Za-z0-9-]+)$/);
    if (orderMatch && req.method === 'GET') { const order = readOrders().find(item => item.id === orderMatch[1]); if (!order) return json(res, 404, { error: 'Order not found.' }); const { id, status, updatedAt, createdAt, items, total, area, paymentStatus, customer } = order; const publicCustomer = customer ? { name: customer.name, building: customer.building, unit: customer.unit, floor: customer.floor } : undefined; return json(res, 200, { id, status, updatedAt, createdAt, items, total, area, paymentStatus, customer: publicCustomer }); }
    return json(res, 404, { error: 'API endpoint not found.' });
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') { res.writeHead(405); return res.end('Method not allowed'); }
  let pathname; try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); return res.end('Bad request'); }
  const relative = pathname === '/' ? 'index.html' : pathname === '/admin' ? 'admin.html' : pathname.startsWith('/track/') ? 'track.html' : pathname.replace(/^\/+/, '');
  const file = path.resolve(root, relative);
  if (file !== root && !file.startsWith(root + path.sep)) { res.writeHead(403); return res.end('Forbidden'); }
  fs.readFile(file, (err, data) => { if (err) { res.writeHead(404); return res.end('Not found'); } res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }); if (req.method === 'HEAD') return res.end(); res.end(data); });
});
const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => console.log(`Bay & Basil running at http://localhost:${port}`));
