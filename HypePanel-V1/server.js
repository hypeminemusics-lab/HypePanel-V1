const express = require('express');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

function defaultState() {
  return {
    panels: [],
    nodes: [],
    tunnels: [],
    logs: [
      {
        id: crypto.randomUUID(),
        time: new Date().toLocaleTimeString(),
        type: 'SYSTEM',
        message: 'HypePanel-V1 (JTG Edition) initialized and ready.'
      }
    ]
  };
}

function loadState() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      return { ...defaultState(), ...JSON.parse(raw) };
    }
  } catch (err) {
    console.error('Failed to read data.json, using fresh state:', err.message);
  }
  return defaultState();
}

function saveState(state) {
  try {
    fs.writeFileSync(DATA_FILE, JSON.stringify(state, null, 2), 'utf8');
  } catch (err) {
    console.error('Failed to save data.json:', err.message);
  }
}

let state = loadState();

function addLog(type, message) {
  state.logs.unshift({
    id: crypto.randomUUID(),
    time: new Date().toLocaleTimeString(),
    type,
    message
  });
  if (state.logs.length > 50) state.logs.pop();
  saveState(state);
}

// Live VPS / Host Telemetry
app.get('/api/stats', (req, res) => {
  const totalMemGB = (os.totalmem() / (1024 ** 3)).toFixed(2);
  const freeMemGB = (os.freemem() / (1024 ** 3)).toFixed(2);
  const usedMemGB = (totalMemGB - freeMemGB).toFixed(2);
  const uptimeHours = (os.uptime() / 3600).toFixed(1);

  res.json({
    panelsCount: state.panels.length,
    nodesCount: state.nodes.length,
    tunnelsCount: state.tunnels.length,
    system: {
      platform: `${os.type()} ${os.arch()}`,
      cpuCores: os.cpus().length,
      usedMemGB,
      totalMemGB,
      uptimeHours
    }
  });
});

// Get full state
app.get('/api/state', (req, res) => {
  res.json(state);
});

// 1. Add Panel
app.post('/api/panels', (req, res) => {
  const { name, domain, software, ssl, adminEmail, port } = req.body;
  if (!name || !domain) {
    return res.status(400).json({ error: 'Panel name and domain/IP are required.' });
  }

  const panel = {
    id: 'pnl_' + crypto.randomBytes(4).toString('hex'),
    name: name.trim(),
    domain: domain.trim(),
    software: software || 'Pterodactyl',
    ssl: Boolean(ssl),
    adminEmail: adminEmail || 'admin@hypepanel.local',
    port: port || (ssl ? '443' : '80'),
    status: 'Online',
    createdAt: new Date().toISOString()
  };

  state.panels.push(panel);
  addLog('PANEL', `Deployed Panel "${panel.name}" (${panel.software}) at ${panel.domain}`);
  res.json({ panel, state });
});

// 2. Add Nodes
app.post('/api/nodes', (req, res) => {
  const { panelId, name, fqdn, location, ramMB, diskMB, daemonPort, allocationPorts } = req.body;
  if (!name || !fqdn) {
    return res.status(400).json({ error: 'Node name and FQDN/IP are required.' });
  }

  const node = {
    id: 'nod_' + crypto.randomBytes(4).toString('hex'),
    panelId: panelId || 'unassigned',
    name: name.trim(),
    fqdn: fqdn.trim(),
    location: location || 'PK-ISB-01',
    ramMB: Number(ramMB) || 8192,
    diskMB: Number(diskMB) || 51200,
    daemonPort: Number(daemonPort) || 8080,
    allocationPorts: allocationPorts || '25565-25600',
    token: 'ptla_' + crypto.randomBytes(12).toString('hex'),
    status: 'Wings Connected',
    createdAt: new Date().toISOString()
  };

  state.nodes.push(node);
  addLog('NODE', `Added Node "${node.name}" (${node.fqdn}) [${node.ramMB}MB RAM]`);
  res.json({ node, state });
});

// 3. Add Panel AND Nodes together
app.post('/api/panel-and-nodes', (req, res) => {
  const { panel: panelData, nodes: nodesData } = req.body;
  if (!panelData || !panelData.name || !panelData.domain) {
    return res.status(400).json({ error: 'Panel name and domain/IP are required.' });
  }
  if (!Array.isArray(nodesData) || nodesData.length === 0) {
    return res.status(400).json({ error: 'At least one node is required.' });
  }

  const panel = {
    id: 'pnl_' + crypto.randomBytes(4).toString('hex'),
    name: panelData.name.trim(),
    domain: panelData.domain.trim(),
    software: panelData.software || 'Pterodactyl',
    ssl: Boolean(panelData.ssl),
    adminEmail: panelData.adminEmail || 'admin@hypepanel.local',
    port: panelData.ssl ? '443' : '80',
    status: 'Online',
    createdAt: new Date().toISOString()
  };

  state.panels.push(panel);

  const createdNodes = nodesData.map((n, idx) => ({
    id: 'nod_' + crypto.randomBytes(4).toString('hex'),
    panelId: panel.id,
    name: (n.name || `Node-${idx + 1}`).trim(),
    fqdn: (n.fqdn || panel.domain).trim(),
    location: n.location || 'PK-ISB-01',
    ramMB: Number(n.ramMB) || 8192,
    diskMB: Number(n.diskMB) || 51200,
    daemonPort: Number(n.daemonPort) || 8080,
    allocationPorts: n.allocationPorts || '25565-25600',
    token: 'ptla_' + crypto.randomBytes(12).toString('hex'),
    status: 'Wings Connected',
    createdAt: new Date().toISOString()
  }));

  state.nodes.push(...createdNodes);
  addLog('COMBO', `Deployed Panel "${panel.name}" with ${createdNodes.length} linked node(s).`);
  res.json({ panel, nodes: createdNodes, state });
});

// JTG Feature: Cloudflare Tunnel / No-Port-Forwarding Setup
app.post('/api/tunnels', (req, res) => {
  const { hostname, localService, token } = req.body;
  if (!hostname || !localService) {
    return res.status(400).json({ error: 'Hostname and local service URL are required.' });
  }

  const tunnel = {
    id: 'tun_' + crypto.randomBytes(4).toString('hex'),
    hostname: hostname.trim(),
    localService: localService.trim(),
    token: token ? token.trim() : 'eyJhIjoi' + crypto.randomBytes(16).toString('hex'),
    status: 'Active',
    createdAt: new Date().toISOString()
  };

  state.tunnels.push(tunnel);
  addLog('TUNNEL', `Configured Cloudflare Tunnel: ${tunnel.hostname} -> ${tunnel.localService}`);
  res.json({ tunnel, state });
});

// Delete single panel or node
app.delete('/api/panels/:id', (req, res) => {
  const target = state.panels.find(p => p.id === req.params.id);
  state.panels = state.panels.filter(p => p.id !== req.params.id);
  if (target) addLog('DELETE', `Removed Panel "${target.name}"`);
  res.json({ state });
});

app.delete('/api/nodes/:id', (req, res) => {
  const target = state.nodes.find(n => n.id === req.params.id);
  state.nodes = state.nodes.filter(n => n.id !== req.params.id);
  if (target) addLog('DELETE', `Removed Node "${target.name}"`);
  res.json({ state });
});

// 4. Delete Everything
app.post('/api/delete-everything', (req, res) => {
  state = {
    panels: [],
    nodes: [],
    tunnels: [],
    logs: [
      {
        id: crypto.randomUUID(),
        time: new Date().toLocaleTimeString(),
        type: 'WIPE',
        message: 'All panels, nodes, tunnels, and configs were wiped clean.'
      }
    ]
  };
  saveState(state);
  res.json({ state });
});

app.listen(PORT, () => {
  console.log(`HypePanel-V1 (JTG Edition) running on http://localhost:${PORT}`);
});
