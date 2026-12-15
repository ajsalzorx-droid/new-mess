const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const root = path.join(__dirname, 'public');
const ordersFile = path.join(__dirname, 'data', 'orders.json');
const menu = [
  { id: 1, name: 'Miso salmon bowl', brand: 'Green Table', category: 'Balanced', price: 2600, desc: 'Ginger rice · greens · sesame', image: 'photo-1512621776951-a57141f2eefd' },
  { id: 2, name: 'Smash burger', brand: 'Stack House', category: 'Comfort', price: 3400, desc: 'Double patty · cheddar · house sauce', image: 'photo-1568901346375-23c9450c58cd' },
  { id: 3, name: 'Butter chicken', brand: 'Masala Room', category: 'Indian', price: 2900, desc: 'Slow simmered · basmati · naan', image: 'photo-1603894584373-5ac82b2ae398' },
  { id: 4, name: 'Roasted market bowl', brand: 'Green Table', category: 'Vegetarian', price: 2200, desc: 'Seasonal vegetables · herbed tahini', image: 'photo-1540420773420-3366772f4999' },
  { id: 5, name: 'Margherita pizza', brand: 'Dough Club', category: 'Italian', price: 3200, desc: 'San Marzano tomato · fresh basil', image: 'photo-1579751626657-72bc17010498' },
  { id: 6, name: 'Pistachio cheesecake', brand: 'Soft Serve', category: 'Dessert', price: 1800, desc: 'Creamy · toasted pistachio', image: 'photo-1578985545062-69928b1d9587' }
];
const orderStatuses = ['Order placed', 'Order confirmed', 'Preparing your food', 'Ready for dispatch', 'Out for delivery', 'Delivered', 'Cancelled'];
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8' };
function json(res, status, payload) { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }); res.end(JSON.stringify(payload)); }
function readOrders() { try { return JSON.parse(fs.readFileSync(ordersFile, 'utf8')); } catch { return []; } }
function saveOrders(orders) { fs.mkdirSync(path.dirname(ordersFile), { recursive: true }); fs.writeFileSync(ordersFile, JSON.stringify(orders, null, 2)); }
function readBody(req) { return new Promise((resolve, reject) => { let body = ''; req.on('data', chunk => { body += chunk; if (body.length > 100_000) reject(new Error('Request too large.')); }); req.on('end', () => { try { resolve(JSON.parse(body || '{}')); } catch { reject(new Error('Invalid JSON request.')); } }); req.on('error', reject); }); }
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname.startsWith('/api/')) {

    if (req.method === 'OPTIONS') { res.writeHead(204, { 'Access-Control-Allow-Methods': 'GET,POST,PATCH,OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type' }); return res.end(); }
    if (url.pathname === '/api/menu' && req.method === 'GET') return json(res, 200, menu);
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
