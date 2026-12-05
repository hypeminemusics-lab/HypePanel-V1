let appState = { panels: [], nodes: [], tunnels: [], logs: [] };

// Navigation tabs
document.querySelectorAll('.menu-item[data-tab]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.menu-item').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.tab-section').forEach(s => s.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById(btn.dataset.tab).classList.add('active');
  });
});

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  setTimeout(() => el.classList.add('hidden'), 3200);
}

async function fetchStats() {
  try {
    const res = await fetch('/api/stats');
    const data = await res.json();
    document.getElementById('statCpu').textContent = `${data.system.cpuCores} vCPU`;
    document.getElementById('statRam').textContent = `${data.system.usedMemGB}/${data.system.totalMemGB} GB`;
    document.getElementById('statUptime').textContent = `${data.system.uptimeHours}h`;
  } catch (e) {}
}

async function loadState() {
  const res = await fetch('/api/state');
  appState = await res.json();
  renderAll();
}

function renderAll() {
  document.getElementById('kpiPanels').textContent = appState.panels.length;
  document.getElementById('kpiNodes').textContent = appState.nodes.length;
  document.getElementById('kpiTunnels').textContent = appState.tunnels.length;

  // Populate Panel dropdowns
  const panelOptions = appState.panels.length
    ? appState.panels.map(p => `<option value="${p.id}">${p.name} (${p.domain})</option>`).join('')
    : '<option value="unassigned">-- No Panels Yet --</option>';

  document.getElementById('nPanelId').innerHTML =
    '<option value="unassigned">-- Standalone / Unassigned --</option>' +
    appState.panels.map(p => `<option value="${p.id}">${p.name} (${p.domain})</option>`).join('');

  document.getElementById('scriptPanelSelect').innerHTML = panelOptions;

  // Populate Node dropdown
  document.getElementById('scriptNodeSelect').innerHTML = appState.nodes.length
    ? appState.nodes.map(n => `<option value="${n.id}">${n.name} (${n.fqdn})</option>`).join('')
    : '<option value="">-- No Nodes Yet --</option>';

  // Render Panels List
  const panelsList = document.getElementById('panelsList');
  panelsList.innerHTML = appState.panels.length
    ? appState.panels.map(p => `
        <div class="item-card">
          <div>
            <strong>${p.name}</strong> <span class="badge">${p.software}</span>
            <div class="muted" style="margin:4px 0 0">${p.ssl ? 'https://' : 'http://'}${p.domain}</div>
          </div>
          <button class="btn btn-danger btn-sm" onclick="deletePanel('${p.id}')">Remove</button>
        </div>
      `).join('')
    : '<p class="muted">No panels deployed yet.</p>';

  // Render Nodes List
  const nodesList = document.getElementById('nodesList');
  nodesList.innerHTML = appState.nodes.length
    ? appState.nodes.map(n => `
        <div class="item-card">
          <div>
            <strong>${n.name}</strong> <span class="badge">${n.location}</span>
            <div class="muted" style="margin:4px 0 0">${n.fqdn} • ${n.ramMB}MB RAM • Ports ${n.allocationPorts}</div>
          </div>
          <button class="btn btn-danger btn-sm" onclick="deleteNode('${n.id}')">Remove</button>
        </div>
      `).join('')
    : '<p class="muted">No nodes added yet.</p>';

  // Render Tunnels List
  const tunnelList = document.getElementById('tunnelList');
  tunnelList.innerHTML = appState.tunnels.map(t => `
    <div class="item-card">
      <div>
        <strong>${t.hostname}</strong> → <code>${t.localService}</code>
        <div class="muted" style="margin:4px 0 0">Run on VPS: <code>cloudflared tunnel run --token ${t.token}</code></div>
      </div>
      <span class="badge">${t.status}</span>
    </div>
  `).join('');

  // Render Logs
  const logsList = document.getElementById('logsList');
  logsList.innerHTML = appState.logs.map(l => `
    <div class="log-line">[${l.time}] <strong style="color:#e50914">[${l.type}]</strong> ${l.message}</div>
  `).join('');

  renderScripts();
}

function renderScripts() {
  const panelId = document.getElementById('scriptPanelSelect').value;
  const nodeId = document.getElementById('scriptNodeSelect').value;

  const panel = appState.panels.find(p => p.id === panelId) || {
    name: 'HypePanel',
    domain: 'panel.example.com',
    software: 'Pterodactyl',
    adminEmail: 'admin@example.com',
    ssl: true
  };

  const node = appState.nodes.find(n => n.id === nodeId) || {
    id: 'nod_default',
    name: 'Node-01',
    fqdn: 'node1.example.com',
    ramMB: 8192,
    diskMB: 51200,
    daemonPort: 8080,
    token: 'ptla_sample_token_12345'
  };

  document.getElementById('bashOutput').textContent =
`# HypePanel-V1 JTG-Style Auto-Installer (${panel.software})
bash <(curl -s https://pterodactyl-installer.se) <<EOF
0
hypepanel
hypeuser
HypePass@2026!
Asia/Karachi
${panel.adminEmail}
${panel.adminEmail}
admin
Admin
HypePass@2026!
${panel.domain}
y
${panel.ssl ? 'y' : 'n'}
y
EOF`;

  document.getElementById('wingsOutput').textContent =
`debug: false
uuid: ${node.id}
token_id: hype_${node.id.slice(-4)}
token: ${node.token}
api:
  host: 0.0.0.0
  port: ${node.daemonPort}
  ssl:
    enabled: ${panel.ssl}
    cert: /etc/letsencrypt/live/${node.fqdn}/fullchain.pem
    key: /etc/letsencrypt/live/${node.fqdn}/privkey.pem
  upload_limit: 256
system:
  data: /var/lib/pterodactyl/volumes
  sftp:
    bind_port: 2022
remote: '${panel.ssl ? 'https' : 'http'}://${panel.domain}'`;
}

function copyText(elementId) {
  const text = document.getElementById(elementId).textContent;
  navigator.clipboard.writeText(text);
  showToast('Copied command/config to clipboard!');
}

// 1. Add Panel
document.getElementById('formAddPanel').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    name: document.getElementById('pName').value,
    domain: document.getElementById('pDomain').value,
    software: document.getElementById('pSoftware').value,
    adminEmail: document.getElementById('pEmail').value,
    ssl: document.getElementById('pSsl').checked
  };
  const res = await fetch('/api/panels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (data.error) return showToast(data.error);
  appState = data.state;
  renderAll();
  e.target.reset();
  showToast('Panel deployed successfully!');
});

// 2. Add Node
document.getElementById('formAddNode').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    panelId: document.getElementById('nPanelId').value,
    name: document.getElementById('nName').value,
    fqdn: document.getElementById('nFqdn').value,
    location: document.getElementById('nLocation').value,
    ramMB: document.getElementById('nRam').value,
    diskMB: document.getElementById('nDisk').value,
    daemonPort: document.getElementById('nDaemonPort').value,
    allocationPorts: document.getElementById('nPorts').value
  };
  const res = await fetch('/api/nodes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (data.error) return showToast(data.error);
  appState = data.state;
  renderAll();
  e.target.reset();
  showToast('Node added & Wings token generated!');
});

// 3. Combo rows
function addComboNodeRow() {
  const container = document.getElementById('comboNodesContainer');
  const idx = container.children.length + 1;
  const row = document.createElement('div');
  row.className = 'combo-node-row';
  row.innerHTML = `
    <input type="text" class="cn-name" placeholder="Node-${idx}" value="Node-${idx}" required />
    <input type="text" class="cn-fqdn" placeholder="node${idx}.domain.com" required />
    <input type="number" class="cn-ram" placeholder="RAM MB" value="16384" />
    <input type="number" class="cn-disk" placeholder="Disk MB" value="102400" />
    <button type="button" class="btn btn-danger btn-sm" onclick="this.parentElement.remove()">X</button>
  `;
  container.appendChild(row);
}

document.getElementById('formCombo').addEventListener('submit', async (e) => {
  e.preventDefault();
  const rows = Array.from(document.querySelectorAll('.combo-node-row'));
  const nodes = rows.map(r => ({
    name: r.querySelector('.cn-name').value,
    fqdn: r.querySelector('.cn-fqdn').value,
    ramMB: r.querySelector('.cn-ram').value,
    diskMB: r.querySelector('.cn-disk').value
  }));

  const payload = {
    panel: {
      name: document.getElementById('cPanelName').value,
      domain: document.getElementById('cPanelDomain').value,
      software: document.getElementById('cPanelSoftware').value,
      ssl: document.getElementById('cPanelSsl').checked
    },
    nodes
  };

  const res = await fetch('/api/panel-and-nodes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (data.error) return showToast(data.error);
  appState = data.state;
  renderAll();
  showToast(`Deployed Panel + ${nodes.length} Node(s)!`);
});

// Cloudflare Tunnel
document.getElementById('formTunnel').addEventListener('submit', async (e) => {
  e.preventDefault();
  const payload = {
    hostname: document.getElementById('tHostname').value,
    localService: document.getElementById('tLocal').value,
    token: document.getElementById('tToken').value
  };
  const res = await fetch('/api/tunnels', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await res.json();
  if (data.error) return showToast(data.error);
  appState = data.state;
  renderAll();
  e.target.reset();
  showToast('Cloudflare Tunnel configured!');
});

async function deletePanel(id) {
  const res = await fetch(`/api/panels/${id}`, { method: 'DELETE' });
  const data = await res.json();
  appState = data.state;
  renderAll();
  showToast('Panel removed.');
}

async function deleteNode(id) {
  const res = await fetch(`/api/nodes/${id}`, { method: 'DELETE' });
  const data = await res.json();
  appState = data.state;
  renderAll();
  showToast('Node removed.');
}

// 4. Delete Everything
async function deleteEverything() {
  const val = document.getElementById('wipeConfirmInput').value.trim();
  if (val !== 'DELETE') {
    return showToast('Type DELETE in capital letters to confirm!');
  }
  const res = await fetch('/api/delete-everything', { method: 'POST' });
  const data = await res.json();
  appState = data.state;
  document.getElementById('wipeConfirmInput').value = '';
  renderAll();
  showToast('Everything wiped clean!');
}

// 5. Exit Page
function exitPage() {
  document.getElementById('exitOverlay').classList.remove('hidden');
}

function resumeSession() {
  document.getElementById('exitOverlay').classList.add('hidden');
}

// Init
addComboNodeRow();
loadState();
fetchStats();
setInterval(fetchStats, 5000);
