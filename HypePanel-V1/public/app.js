let services = [];

const serviceSelect = document.getElementById('serviceSelect');
const quantityInput = document.getElementById('quantityInput');
const targetInput = document.getElementById('targetInput');
const chargeDisplay = document.getElementById('chargeDisplay');
const limitsText = document.getElementById('limitsText');
const balanceDisplay = document.getElementById('balanceDisplay');
const ordersCount = document.getElementById('ordersCount');
const ordersBody = document.getElementById('ordersBody');
const feedbackMsg = document.getElementById('feedbackMsg');
const orderForm = document.getElementById('orderForm');

async function init() {
  const [statusRes, servicesRes, ordersRes] = await Promise.all([
    fetch('/api/status'),
    fetch('/api/services'),
    fetch('/api/orders')
  ]);

  const status = await statusRes.json();
  services = await servicesRes.json();
  const orders = await ordersRes.json();

  balanceDisplay.textContent = `$${status.balance.toFixed(2)}`;
  ordersCount.textContent = status.totalOrders;

  serviceSelect.innerHTML = services
    .map(s => `<option value="${s.id}">[${s.category}] ${s.name} - $${(s.ratePer1000 / 1000).toFixed(2)}/unit</option>`)
    .join('');

  updateLimitsAndPrice();
  renderOrders(orders);
}

function updateLimitsAndPrice() {
  const selected = services.find(s => s.id === Number(serviceSelect.value));
  if (!selected) return;

  limitsText.textContent = `Min: ${selected.min} - Max: ${selected.max}`;
  quantityInput.min = selected.min;
  quantityInput.max = selected.max;

  const qty = Number(quantityInput.value) || 0;
  const charge = (qty / 1000) * selected.ratePer1000;
  chargeDisplay.textContent = `$${charge.toFixed(2)}`;
}

function renderOrders(orders) {
  ordersCount.textContent = orders.length;
  if (!orders.length) {
    ordersBody.innerHTML = '<tr><td colspan="6" class="empty">No orders placed yet.</td></tr>';
    return;
  }

  ordersBody.innerHTML = orders
    .map(o => `
      <tr>
        <td>#${o.id}</td>
        <td>${o.serviceName}</td>
        <td>${o.target}</td>
        <td>${o.quantity}</td>
        <td>$${o.charge.toFixed(2)}</td>
        <td><span class="badge">${o.status}</span></td>
      </tr>
    `)
    .join('');
}

serviceSelect.addEventListener('change', () => {
  const selected = services.find(s => s.id === Number(serviceSelect.value));
  if (selected) quantityInput.value = selected.min;
  updateLimitsAndPrice();
});

quantityInput.addEventListener('input', updateLimitsAndPrice);

orderForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  feedbackMsg.textContent = '';

  const payload = {
    serviceId: serviceSelect.value,
    target: targetInput.value,
    quantity: quantityInput.value
  };

  const res = await fetch('/api/orders', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  const data = await res.json();
  if (!res.ok) {
    feedbackMsg.style.color = '#ef233c';
    feedbackMsg.textContent = data.error || 'Failed to place order.';
    return;
  }

  feedbackMsg.style.color = '#4ade80';
  feedbackMsg.textContent = `Order #${data.order.id} deployed successfully!`;
  balanceDisplay.textContent = `$${data.balance.toFixed(2)}`;
  targetInput.value = '';

  const ordersRes = await fetch('/api/orders');
  renderOrders(await ordersRes.json());
});

init();
