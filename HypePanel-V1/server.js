const express = require('express');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

let balance = 25.00;

const services = [
  { id: 1, category: 'Minecraft Hosting', name: 'Starter MC Server (4GB RAM)', ratePer1000: 5000.00, min: 1, max: 5 },
  { id: 2, category: 'Minecraft Hosting', name: 'Pro MC Server (8GB RAM)', ratePer1000: 10000.00, min: 1, max: 5 },
  { id: 3, category: 'VPS Hosting', name: 'KVM VPS 2 vCPU / 4GB RAM', ratePer1000: 8000.00, min: 1, max: 10 },
  { id: 4, category: 'Discord Boosts', name: 'Discord Server Boosts (1 Month)', ratePer1000: 500.00, min: 2, max: 30 },
  { id: 5, category: 'Bot Hosting', name: '24/7 Node.js / Python Bot Slot', ratePer1000: 1500.00, min: 1, max: 10 }
];

const orders = [];

app.get('/api/status', (req, res) => {
  res.json({ balance, totalOrders: orders.length });
});

app.get('/api/services', (req, res) => {
  res.json(services);
});

app.get('/api/orders', (req, res) => {
  res.json(orders);
});

app.post('/api/orders', (req, res) => {
  const { serviceId, target, quantity } = req.body;
  const service = services.find(s => s.id === Number(serviceId));

  if (!service) {
    return res.status(400).json({ error: 'Invalid service selected.' });
  }
  if (!target || !target.trim()) {
    return res.status(400).json({ error: 'Please enter a valid target link, domain, or server name.' });
  }

  const qty = Number(quantity);
  if (!qty || qty < service.min || qty > service.max) {
    return res.status(400).json({ error: `Quantity must be between ${service.min} and ${service.max}.` });
  }

  const charge = Number(((qty / 1000) * service.ratePer1000).toFixed(2));
  if (charge > balance) {
    return res.status(400).json({ error: 'Insufficient balance.' });
  }

  balance = Number((balance - charge).toFixed(2));
  const order = {
    id: 1000 + orders.length + 1,
    serviceName: service.name,
    target: target.trim(),
    quantity: qty,
    charge,
    status: 'Active',
    createdAt: new Date().toLocaleString()
  };

  orders.unshift(order);
  res.json({ order, balance });
});

app.listen(PORT, () => {
  console.log(`HypePanel-V1 running on http://localhost:${PORT}`);
});
