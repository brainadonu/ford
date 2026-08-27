// ── CONFIG ──
const PAYSTACK_KEY = 'pk_live_3834b62ccf92bef87eaa384b31dd9705c295dcfb';
// Admin credentials — stored in localStorage so admin can change them
let adminCreds = JSON.parse(localStorage.getItem('df_adminCreds') || JSON.stringify({
  email: 'adonuclifford@gmail.com',
  pass:  'Emmary@Admin2025'
}));
function getAdminEmail() { return adminCreds.email; }
function getAdminPass()  { return adminCreds.pass; }
function saveAdminCreds() { localStorage.setItem('df_adminCreds', JSON.stringify(adminCreds)); }
const ADMIN_PHONE  = '0550637149';
const BASE_URL     = window.location.origin + window.location.pathname;

// Network prefix maps for validation
const NET_PREFIXES = {
  MTN:        ['024','054','055','059','025'],
  Telecel:    ['027','057','026','056'],
  AirtelTigo: ['026','056','027','057','020','050'],
};
// Definitive prefix → network map
const PREFIX_NET = {
  '024':'MTN','054':'MTN','055':'MTN','059':'MTN','025':'MTN',
  '027':'Telecel','057':'Telecel',
  '026':'AirtelTigo','056':'AirtelTigo','020':'AirtelTigo','050':'AirtelTigo',
};

// ── STATE ──
let currentUser = null;
let authMode = 'login';
let pendingPage = null;
let currentBuy = {};
let currentVoucher = '';
let currentAgentToken = null; // when viewing a customer page

let orders    = JSON.parse(localStorage.getItem('df_orders')    || '[]');
let agents    = JSON.parse(localStorage.getItem('df_agents')    || '[]');
let agentPrices = JSON.parse(localStorage.getItem('df_agentPrices') || '{}');
let afaRegs   = JSON.parse(localStorage.getItem('df_afa')       || '[]');
let withdrawals = JSON.parse(localStorage.getItem('df_withdrawals') || '[]');

// Special prices (admin-editable)
let specialPrices = JSON.parse(localStorage.getItem('df_special') || JSON.stringify({
  bece: 15, wassce: 20,
  'afa-cust': 20, 'afa-agent': 17,
  'agent-reg': 50,
}));

// Admin bundle prices stored separately so admin can override
let adminBundlePrices = JSON.parse(localStorage.getItem('df_adminPrices') || '{}'); // customer-facing (home page) prices
let adminAgentPrices  = JSON.parse(localStorage.getItem('df_adminAgentPrices') || '{}'); // cost price charged to agents (used for commission)

// Master bundle catalog
const BUNDLES = {
  MTN: [
    {data:'1 GB',  validity:'90 days', price:4.60},
    {data:'2 GB',  validity:'90 days', price:9.20},
    {data:'3 GB',  validity:'90 days', price:13.50},
    {data:'4 GB',  validity:'90 days', price:18.40},
    {data:'5 GB',  validity:'90 days', price:23.00},
    {data:'6 GB',  validity:'90 days', price:27.60},
    {data:'7 GB',  validity:'90 days', price:32.80},
    {data:'8 GB',  validity:'90 days', price:36.00},
    {data:'10 GB', validity:'90 days', price:42.50},
    {data:'12 GB', validity:'90 days', price:61.00},
    {data:'15 GB', validity:'90 days', price:63.00},
    {data:'20 GB', validity:'90 days', price:83.00},
    {data:'25 GB', validity:'90 days', price:103.00},
    {data:'30 GB', validity:'90 days', price:126.00},
    {data:'40 GB', validity:'90 days', price:165.00},
    {data:'50 GB', validity:'90 days', price:208.00},
    {data:'100 GB',validity:'90 days', price:382.00},
  ],
  Telecel: [
    {data:'5 GB',   validity:'90 days', price:22.00},
    {data:'8 GB',   validity:'90 days', price:34.00},
    {data:'10 GB',  validity:'90 days', price:44.00},
    {data:'12 GB',  validity:'90 days', price:55.00},
    {data:'15 GB',  validity:'90 days', price:64.00},
    {data:'20 GB',  validity:'90 days', price:64.00},
    {data:'25 GB',  validity:'90 days', price:110.00},
    {data:'30 GB',  validity:'90 days', price:125.00},
    {data:'40 GB',  validity:'90 days', price:165.60},
    {data:'50 GB',  validity:'90 days', price:210.00},
    {data:'100 GB', validity:'90 days', price:373.00},
    {data:'190 GB', validity:'90 days', price:420.00},
  ],
  AirtelTigo: [
    {data:'2 GB',      validity:'30 days', price:4.80},
    {data:'5 GB',      validity:'30 days', price:9.50},
    {data:'10 GB',     validity:'7 days', price:15.00},
    {data:'20 GB',     validity:'30 days', price:38.00},
    {data:'130 GB',    validity:'30 days', price:295.00},
    {data:'130 GB',    validity:'30 days', price:295.00},
  ],
};

// ── HELPERS ──
function getAdminPrice(network, data) {
  const key = `${network}_${data}`;
  if (adminBundlePrices[key] !== undefined) return adminBundlePrices[key];
  const b = BUNDLES[network].find(x => x.data === data);
  return b ? b.price : 0;
}

// Admin's cost price charged to agents for a bundle (separate from the customer/home-page price).
// Falls back to the customer price if admin hasn't set a specific agent price yet.
function getAdminAgentPrice(network, data) {
  const key = `${network}_${data}`;
  if (adminAgentPrices[key] !== undefined) return adminAgentPrices[key];
  return getAdminPrice(network, data);
}

function saveAdminAgentPrices() {
  localStorage.setItem('df_adminAgentPrices', JSON.stringify(adminAgentPrices));
}

function getAgentSellingPrice(agentEmail, network, data) {
  const key = `${network}_${data}`;
  if (agentPrices[agentEmail] && agentPrices[agentEmail][key] !== undefined) {
    return agentPrices[agentEmail][key];
  }
  return getAdminAgentPrice(network, data); // default to admin's agent (cost) price
}

function saveAgentPrices() {
  localStorage.setItem('df_agentPrices', JSON.stringify(agentPrices));
}

function saveSpecial() {
  localStorage.setItem('df_special', JSON.stringify(specialPrices));
}

function saveAdminBundlePrices() {
  localStorage.setItem('df_adminPrices', JSON.stringify(adminBundlePrices));
}

function saveAgents() {
  localStorage.setItem('df_agents', JSON.stringify(agents));
}

function saveWithdrawals() {
  localStorage.setItem('df_withdrawals', JSON.stringify(withdrawals));
}

function getAgentBalance(email) {
  const a = agents.find(x => x.email === email);
  return a ? (a.balance || 0) : 0;
}

function getNetworkFromPhone(phone) {
  if (!phone || phone.length < 3) return null;
  const prefix = phone.substring(0,3);
  return PREFIX_NET[prefix] || null;
}

// ── NAV ──
function showPage(name) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
  const pg = document.getElementById('page-' + name);
  if (pg) pg.classList.add('active');
  const map = { home:0, vouchers:1, afa:2, 'agent-shop':3, dashboard:4 };
  const btns = document.querySelectorAll('#main-nav-links .nav-btn');
  if (map[name] !== undefined && btns[map[name]]) btns[map[name]].classList.add('active');
  if (name === 'dashboard')   renderDashboard();
  if (name === 'agent-shop')  { renderShopTable('MTN'); renderAgentWallet(); }
  if (name === 'vouchers')    renderVoucherPrices();
  if (name === 'afa')         renderAfaFees();
  window.scrollTo(0,0);
}

function requireLogin(page) {
  if (currentUser) { showPage(page); }
  else { pendingPage = page; openLogin('login'); }
}

// ── HOME NETWORKS RENDER ──
function renderHomeNetworks() {
  const grid = document.getElementById('home-networks-grid');
  const networks = [
    { key:'MTN', label:'MTN Ghana', sub:'Best network coverage', logo:'MTN', cls:'mtn-logo', badge:'Popular', badgeCls:'badge-mtn' },
    { key:'Telecel', label:'Telecel Ghana', sub:'Affordable & reliable', logo:'TCL', cls:'telecel-logo', badge:'Value', badgeCls:'badge-telecel' },
    { key:'AirtelTigo', label:'AirtelTigo Ghana', sub:'Night bundles & more', logo:'AT', cls:'airteltigo-logo', badge:'Deals', badgeCls:'badge-airteltigo' },
  ];
  grid.innerHTML = networks.map(n => `
    <div class="network-card">
      <div class="network-header">
        <div class="network-logo ${n.cls}">${n.logo}</div>
        <div class="network-info"><h3>${n.label}</h3><p>${n.sub}</p></div>
        <span class="network-badge ${n.badgeCls}">${n.badge}</span>
      </div>
      <div class="bundle-list">
        ${BUNDLES[n.key].map(b => {
          const price = getAdminPrice(n.key, b.data);
          return `<div class="bundle-item" onclick="openBuy('${n.key}','${b.data}','${price}','${b.validity}',false,null)">
            <div><div class="bundle-data">${b.data}</div><div class="bundle-validity">${b.validity}</div></div>
            <div class="bundle-price">GH₵ ${price.toFixed(2)}</div>
          </div>`;
        }).join('')}
      </div>
    </div>`).join('');
}

// ── SHOP TABLE (AGENT) ──
let currentShopNetwork = 'MTN';
function switchShopTab(network, el) {
  document.querySelectorAll('#page-agent-shop .tab-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  currentShopNetwork = network;
  renderShopTable(network);
}

function renderShopTable(network) {
  if (!currentUser) return;
  const body = document.getElementById('shop-table-body');
  body.innerHTML = BUNDLES[network].map(b => {
    const adminPrice = getAdminAgentPrice(network, b.data);
    const sellPrice  = getAgentSellingPrice(currentUser.email, network, b.data);
    const commission = (sellPrice - adminPrice).toFixed(2);
    const key = `${network}_${b.data}`;
    return `<tr>
      <td><strong>${b.data}</strong></td>
      <td style="color:var(--muted)">${b.validity}</td>
      <td>GH₵ ${adminPrice.toFixed(2)}</td>
      <td style="color:var(--accent2);font-weight:600">GH₵ ${sellPrice.toFixed(2)}</td>
      <td style="color:var(--success)">GH₵ ${parseFloat(commission) >= 0 ? commission : '0.00'}</td>
      <td>
        <button class="btn-sm" onclick="openEditPrice('${network}','${b.data}')">Edit Price</button>
        <button class="btn-sm" style="margin-left:4px" onclick="openBuy('${network}','${b.data}','${sellPrice}','${b.validity}',true,'${currentUser.email}')">Buy</button>
      </td>
    </tr>`;
  }).join('');
}

// ── EDIT AGENT PRICE ──
function openEditPrice(network, bundleData) {
  if (!currentUser) return;
  const adminPrice = getAdminAgentPrice(network, bundleData);
  const maxPrice   = (adminPrice * 1.50).toFixed(2);
  const cur        = getAgentSellingPrice(currentUser.email, network, bundleData);

  // Build a nice modal instead of prompt
  const overlay = document.getElementById('buy-modal');
  const modal   = overlay.querySelector('.modal');
  modal.innerHTML = `
    <button class="modal-close" onclick="closeModal('buy-modal')">✕</button>
    <h2>Set Selling Price</h2>
    <p class="modal-sub">${network} — ${bundleData}</p>
    <div class="order-summary">
      <div class="order-row"><span class="label">Admin Price (min)</span><span class="val">GH₵ ${adminPrice.toFixed(2)}</span></div>
      <div class="order-row"><span class="label">Max allowed (+50%)</span><span class="val">GH₵ ${maxPrice}</span></div>
      <div class="order-row"><span class="label">Current selling price</span><span class="val">GH₵ ${cur.toFixed(2)}</span></div>
    </div>
    <div class="form-group">
      <label>New Selling Price (GH₵)</label>
      <input type="number" id="new-price-input" value="${cur.toFixed(2)}" step="0.01" min="${adminPrice}" max="${maxPrice}">
    </div>
    <button class="btn-full btn-buy" onclick="saveEditedPrice('${network}','${bundleData}',${adminPrice},${maxPrice})">Save Price</button>
  `;
  overlay.classList.add('open');
}

function saveEditedPrice(network, bundleData, adminPrice, maxPrice) {
  const val = parseFloat(document.getElementById('new-price-input').value);
  if (isNaN(val)) { showToast('error','Invalid','Please enter a valid price.'); return; }
  if (val < adminPrice) { showToast('error','Too Low',`Price cannot be less than GH₵ ${adminPrice.toFixed(2)} (admin price).`); return; }
  if (val > maxPrice)   { showToast('error','Too High',`Price cannot exceed GH₵ ${maxPrice.toFixed(2)} (50% above admin price).`); return; }
  if (!agentPrices[currentUser.email]) agentPrices[currentUser.email] = {};
  agentPrices[currentUser.email][`${network}_${bundleData}`] = val;
  saveAgentPrices();
  closeModal('buy-modal');
  // Restore modal HTML
  resetBuyModal();
  renderShopTable(currentShopNetwork);
  showToast('success','Price Updated',`${network} ${bundleData} now sells at GH₵ ${val.toFixed(2)}.`);
}

function resetBuyModal() {
  document.querySelector('#buy-modal .modal').innerHTML = `
    <button class="modal-close" onclick="closeModal('buy-modal')">✕</button>
    <h2 id="modal-title">Buy Bundle</h2>
    <p class="modal-sub" id="modal-sub">Enter recipient phone number</p>
    <div class="form-group">
      <label>Recipient Phone Number (must match selected network)</label>
      <input type="tel" id="buy-phone" placeholder="e.g. 0244123456" maxlength="10" oninput="validatePhoneNetwork()">
      <div id="phone-network-warn" style="color:var(--danger);font-size:0.78rem;margin-top:4px;display:none;"></div>
    </div>
    <div class="form-group">
      <label>Payment Network (who pays)</label>
      <select id="buy-payment">
        <option value="">Select payment method</option>
        <option value="MTN">MTN Mobile Money</option>
        <option value="Telecel">Telecel Cash</option>
        <option value="AirtelTigo">AirtelTigo Money</option>
      </select>
    </div>
    <div class="order-summary">
      <div class="order-row"><span class="label">Network</span><span class="val" id="sum-network">—</span></div>
      <div class="order-row"><span class="label">Bundle</span><span class="val" id="sum-bundle">—</span></div>
      <div class="order-row"><span class="label">Validity</span><span class="val" id="sum-validity">—</span></div>
      <div class="order-row total"><span class="label">Total</span><span class="val" id="sum-price">—</span></div>
    </div>
    <button class="btn-full btn-buy" onclick="submitOrder()">Confirm & Pay via Paystack</button>`;
}

// ── BUY MODAL ──
// agentEmail: null = home purchase (uses admin price), string = agent's customer store
function openBuy(network, bundle, price, validity, isAgent, agentEmail) {
  resetBuyModal();
  currentBuy = { network, bundle, price: parseFloat(price), validity, isAgent, agentEmail };
  document.getElementById('modal-title').textContent = `Buy ${bundle} — ${network}`;
  document.getElementById('modal-sub').textContent = isAgent ? 'Agent purchase — sold at your set price' : 'Enter recipient details';
  document.getElementById('sum-network').textContent = network;
  document.getElementById('sum-bundle').textContent = bundle;
  document.getElementById('sum-validity').textContent = validity;
  document.getElementById('sum-price').textContent = `GH₵ ${parseFloat(price).toFixed(2)}`;
  document.getElementById('buy-modal').classList.add('open');
}

function validatePhoneNetwork() {
  const phone = document.getElementById('buy-phone').value.trim();
  const warn  = document.getElementById('phone-network-warn');
  if (!phone || phone.length < 10) { warn.style.display='none'; return; }
  const detectedNet = getNetworkFromPhone(phone);
  const targetNet   = currentBuy.network;
  if (detectedNet && detectedNet !== targetNet) {
    warn.textContent = `⚠️ This looks like a ${detectedNet} number. You're buying ${targetNet} data. Please use a ${targetNet} number.`;
    warn.style.display = 'block';
  } else {
    warn.style.display = 'none';
  }
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function submitOrder() {
  const phone   = document.getElementById('buy-phone').value.trim();
  const payment = document.getElementById('buy-payment').value;
  if (!phone || phone.length < 10) { showToast('error','Invalid Phone','Please enter a valid 10-digit number.'); return; }
  if (!payment) { showToast('error','Payment Required','Please select a payment method.'); return; }

  // Network mismatch check
  const detectedNet = getNetworkFromPhone(phone);
  if (detectedNet && detectedNet !== currentBuy.network) {
    showToast('error','Wrong Number',`This is a ${detectedNet} number. Please enter a ${currentBuy.network} number to buy ${currentBuy.network} data.`);
    return;
  }

  const amountPesewas = Math.round(currentBuy.price * 100);
  const email = currentUser ? currentUser.email : 'guest@emmary.com';

  PaystackPop.setup({
    key: PAYSTACK_KEY,
    email: email,
    amount: amountPesewas,
    currency: 'GHS',
    ref: 'EM' + Date.now(),
    callback: function(response) {
      finalizeOrder(phone, payment, response.reference);
    },
    onClose: function() {
      showToast('info','Cancelled','Payment was cancelled.');
    }
  }).openIframe();
}

function finalizeOrder(phone, payment, ref) {
  const agentEmail = currentBuy.agentEmail || (currentUser ? currentUser.email : null);
  const isAgentSale = agentEmail && agents.find(a => a.email === agentEmail);
  // Agent-sourced sales are costed against the admin's Agent Price so commission reflects
  // the admin-set agent/customer price split. Non-agent (home page) purchases use the customer price.
  const adminPrice = isAgentSale
    ? getAdminAgentPrice(currentBuy.network, currentBuy.bundle)
    : getAdminPrice(currentBuy.network, currentBuy.bundle);
  const soldAt     = currentBuy.price;
  const commission = parseFloat((soldAt - adminPrice).toFixed(2));

  const orderId = 'EM' + Date.now().toString().slice(-6);
  const order = {
    id: orderId,
    network: currentBuy.network,
    bundle: currentBuy.bundle,
    phone, payment,
    adminPrice, soldAt, commission,
    agentEmail,
    status: 'processing',
    date: new Date().toLocaleString('en-GH'),
    paystackRef: ref,
    user: agentEmail || 'guest',
  };
  orders.unshift(order);
  localStorage.setItem('df_orders', JSON.stringify(orders));
  closeModal('buy-modal');
  showToast('success','Order Placed!',`#${orderId} is processing. Ref: ${ref}`);
  setTimeout(() => {
    const idx = orders.findIndex(o => o.id === orderId);
    if (idx !== -1) {
      orders[idx].status = Math.random() > 0.1 ? 'completed' : 'failed';
      localStorage.setItem('df_orders', JSON.stringify(orders));
      // Credit the agent's withdrawable balance once a commission-earning order completes
      if (orders[idx].status === 'completed' && orders[idx].agentEmail && orders[idx].commission > 0) {
        const aIdx = agents.findIndex(a => a.email === orders[idx].agentEmail);
        if (aIdx !== -1) {
          agents[aIdx].balance = (agents[aIdx].balance || 0) + orders[idx].commission;
          saveAgents();
          if (currentUser && currentUser.email === agents[aIdx].email) renderAgentWallet();
        }
      }
      renderDashboard();
      showToast('success','Order Updated',`#${orderId} is now ${orders[idx].status}.`);
    }
  }, 4000);
  renderDashboard();
}

// ── VOUCHERS ──
function renderVoucherPrices() {
  document.getElementById('bece-price-display').textContent  = `GH₵ ${specialPrices.bece.toFixed(2)}`;
  document.getElementById('wassce-price-display').textContent = `GH₵ ${specialPrices.wassce.toFixed(2)}`;
}

function openVoucherBuy(type) {
  currentVoucher = type;
  const price = type === 'BECE' ? specialPrices.bece : specialPrices.wassce;
  document.getElementById('voucher-modal-title').textContent = `Buy ${type} Checker`;
  document.getElementById('voucher-price-display').textContent = `GH₵ ${price.toFixed(2)}`;
  document.getElementById('voucher-name').value  = '';
  document.getElementById('voucher-phone').value = '';
  document.getElementById('voucher-modal').classList.add('open');
}

function submitVoucherPurchase() {
  const name  = document.getElementById('voucher-name').value.trim();
  const phone = document.getElementById('voucher-phone').value.trim();
  if (!name)  { showToast('error','Name Required','Please enter your full name.'); return; }
  if (!phone || phone.length < 10) { showToast('error','Invalid Phone','Please enter a valid 10-digit phone number.'); return; }
  const price = currentVoucher === 'BECE' ? specialPrices.bece : specialPrices.wassce;
  const email = currentUser ? currentUser.email : phone + '@voucher.emmary.com';
  PaystackPop.setup({
    key: PAYSTACK_KEY,
    email,
    amount: Math.round(price * 100),
    currency: 'GHS',
    ref: 'VCH' + Date.now(),
    callback: function(response) {
      closeModal('voucher-modal');
      showToast('success','Voucher Purchased!',`${currentVoucher} checker pin will be sent to ${phone}. Ref: ${response.reference}`);
    },
    onClose: () => showToast('info','Cancelled','Payment was cancelled.'),
  }).openIframe();
}

// ── AFA REGISTRATION ──
function renderAfaFees() {
  document.getElementById('afa-fee-display').textContent = `GH₵ ${specialPrices['afa-cust'].toFixed(2)}`;
  document.getElementById('afa-agent-fee-display').textContent = specialPrices['afa-agent'];
  if (document.getElementById('agent-afa-fee')) {
    document.getElementById('agent-afa-fee').textContent = specialPrices['afa-agent'];
    document.getElementById('agent-cust-afa-fee').textContent = specialPrices['afa-cust'];
    document.getElementById('agent-afa-commission').textContent = (specialPrices['afa-cust'] - specialPrices['afa-agent']).toFixed(2);
  }
}

function submitAFA() {
  const fullname   = document.getElementById('afa-fullname').value.trim();
  const dob        = document.getElementById('afa-dob').value;
  const hometown   = document.getElementById('afa-hometown').value.trim();
  const occupation = document.getElementById('afa-occupation').value.trim();
  const phone      = document.getElementById('afa-phone').value.trim();
  const idtype     = document.getElementById('afa-idtype').value;
  const cardnum    = document.getElementById('afa-cardnum').value.trim();
  if (!fullname||!dob||!hometown||!occupation||!phone||!idtype||!cardnum) {
    showToast('error','Missing Fields','Please fill in all required fields.'); return;
  }
  if (phone.length < 10) { showToast('error','Invalid Phone','Enter a valid 10-digit phone number.'); return; }
  const isAgent = !!(currentUser && agents.find(a => a.email === currentUser.email));
  const fee = isAgent ? specialPrices['afa-agent'] : specialPrices['afa-cust'];
  const email = currentUser ? currentUser.email : phone + '@afa.emmary.com';
  PaystackPop.setup({
    key: PAYSTACK_KEY,
    email,
    amount: Math.round(fee * 100),
    currency: 'GHS',
    ref: 'AFA' + Date.now(),
    callback: function(response) {
      const reg = { fullname, dob, hometown, occupation, phone, idtype, cardnum, fee, isAgent, date: new Date().toLocaleString('en-GH'), ref: response.reference };
      afaRegs.push(reg);
      localStorage.setItem('df_afa', JSON.stringify(afaRegs));
      document.getElementById('afa-fullname').value = '';
      document.getElementById('afa-dob').value = '';
      document.getElementById('afa-hometown').value = '';
      document.getElementById('afa-occupation').value = '';
      document.getElementById('afa-phone').value = '';
      document.getElementById('afa-idtype').value = '';
      document.getElementById('afa-cardnum').value = '';
      showToast('success','AFA Registration Complete!',`${fullname} has been registered. Ref: ${response.reference}`);
    },
    onClose: () => showToast('info','Cancelled','Payment was cancelled.'),
  }).openIframe();
}

// ── DASHBOARD ──
function renderDashboard() {
  const userOrders = currentUser ? orders.filter(o => o.user === currentUser.email) : orders;
  const completed  = userOrders.filter(o => o.status === 'completed').length;
  const processing = userOrders.filter(o => o.status === 'processing').length;
  const failed     = userOrders.filter(o => o.status === 'failed').length;
  const totalSales = userOrders.reduce((s,o) => s + (o.soldAt||0), 0);
  const totalComm  = userOrders.reduce((s,o) => s + (o.commission||0), 0);

  document.getElementById('stat-completed').textContent  = completed;
  document.getElementById('stat-processing').textContent = processing;
  document.getElementById('stat-failed').textContent     = failed;
  document.getElementById('stat-total').textContent      = `GH₵ ${totalSales.toFixed(2)}`;
  document.getElementById('stat-commission').textContent = `GH₵ ${totalComm.toFixed(2)}`;
  renderOrdersTable(userOrders, 'all');
}

function renderOrdersTable(data, filter) {
  const filtered = filter === 'all' ? data : data.filter(o => o.status === filter);
  const tbody = document.getElementById('orders-tbody');
  if (!filtered.length) {
    tbody.innerHTML = `<tr><td colspan="9" style="text-align:center;color:var(--muted);padding:3rem;">No orders yet.</td></tr>`;
    return;
  }
  const nc = { MTN:'dot-mtn', Telecel:'dot-telecel', AirtelTigo:'dot-airteltigo' };
  tbody.innerHTML = filtered.map(o => `
    <tr>
      <td style="font-family:monospace;font-size:0.78rem;color:var(--muted)">${o.id}</td>
      <td><span class="network-dot ${nc[o.network]||''}"></span>${o.network}</td>
      <td>${o.bundle}</td>
      <td>${o.phone}</td>
      <td style="color:var(--muted)">GH₵ ${(o.adminPrice||o.soldAt||0).toFixed(2)}</td>
      <td style="font-weight:600">GH₵ ${(o.soldAt||0).toFixed(2)}</td>
      <td style="color:var(--success)">GH₵ ${(o.commission||0).toFixed(2)}</td>
      <td><span class="status-pill status-${o.status}">${o.status}</span></td>
      <td style="color:var(--muted);font-size:0.78rem">${o.date}</td>
    </tr>`).join('');
}

function filterOrders(status, el) {
  document.querySelectorAll('.filter-tab').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  const userOrders = currentUser ? orders.filter(o => o.user === currentUser.email) : orders;
  renderOrdersTable(userOrders, status);
}

// ── AUTH ──
function toggleAuthMode() {
  authMode = authMode === 'login' ? 'register' : 'login';
  updateAuthUI();
}

function openLogin(mode) {
  authMode = mode;
  updateAuthUI();
  document.getElementById('login-overlay').classList.add('open');
}

function updateAuthUI() {
  const isReg = authMode === 'register';
  document.getElementById('login-title').textContent   = isReg ? 'Become an Agent' : 'Welcome back';
  document.getElementById('login-sub').textContent     = isReg ? 'Register and get your own store link' : 'Sign in to your account';
  document.getElementById('register-fields').style.display     = isReg ? 'block' : 'none';
  document.getElementById('confirm-password-group').style.display = isReg ? 'block' : 'none';
  document.getElementById('agents-count-bar').style.display   = isReg ? 'flex' : 'none';
  document.getElementById('reg-pay-notice').style.display      = isReg ? 'block' : 'none';
  document.getElementById('agents-count-val').textContent = `${agents.length} / 100`;
  document.getElementById('reg-fee-amount').textContent = specialPrices['agent-reg'];
  document.getElementById('auth-submit-btn').textContent  = isReg ? 'Register & Pay' : 'Sign In';
  document.getElementById('auth-toggle-text').textContent = isReg ? 'Already an agent?' : "Don't have an account?";
  document.getElementById('auth-toggle-btn').textContent  = isReg ? 'Sign In' : 'Register as Agent';
}

function submitAuth() {
  const email    = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  if (!email || !email.includes('@')) { showToast('error','Invalid Email','Please enter a valid Gmail address.'); return; }
  if (!password || password.length < 6) { showToast('error','Weak Password','Password must be at least 6 characters.'); return; }

  if (authMode === 'register') {
    const name      = document.getElementById('login-name').value.trim();
    const storeName = document.getElementById('login-storename').value.trim();
    const phone     = document.getElementById('login-phone-reg').value.trim();
    const pass2     = document.getElementById('login-password2').value;
    if (!name)      { showToast('error','Name Required','Please enter your full name.'); return; }
    if (!storeName) { showToast('error','Store Name Required','Please enter a name for your store.'); return; }
    if (password !== pass2) { showToast('error','Password Mismatch','Passwords do not match.'); return; }
    if (agents.length >= 100) { showToast('error','Slots Full','All 100 agent slots are taken.'); return; }
    if (agents.find(a => a.email === email)) { showToast('error','Already Registered','This email is already an agent.'); return; }

    // Pay registration fee via Paystack
    PaystackPop.setup({
      key: PAYSTACK_KEY,
      email,
      amount: Math.round(specialPrices['agent-reg'] * 100),
      currency: 'GHS',
      ref: 'AREG' + Date.now(),
      callback: function(response) {
        const token     = btoa(email).replace(/=/g,'').substring(0,12);
        const storeSlug = storeName.toLowerCase().replace(/\s+/g,'-').replace(/[^a-z0-9-]/g,'');
        const agent = {
          name, email, phone, storeName, storeSlug, token,
          passwordHash: btoa(password),
          joined: new Date().toLocaleDateString('en-GH'),
          regRef: response.reference,
          balance: 0,
        };
        agents.push(agent);
        localStorage.setItem('df_agents', JSON.stringify(agents));
        finishAuth(agent);
        showToast('success','Agent Registered!',`Welcome ${name}! Your store: ${storeSlug}`);
      },
      onClose: () => showToast('info','Cancelled','Registration payment was cancelled.'),
    }).openIframe();

  } else {
    // Login
    const agent = agents.find(a => a.email === email && atob(a.passwordHash||'') === password);
    if (!agent) { showToast('error','Login Failed','Email or password is incorrect.'); return; }
    finishAuth(agent);
  }
}

function finishAuth(agent) {
  currentUser = agent;
  document.getElementById('agent-avatar').textContent       = agent.name.substring(0,2).toUpperCase();
  document.getElementById('agent-name-display').textContent = agent.name;
  document.getElementById('agent-email-display').textContent = agent.email;
  // Set agent link
  const link = `${BASE_URL}?store=${agent.storeSlug || agent.token}`;
  document.getElementById('agent-link-val').textContent = link;
  updateNavForUser();
  closeModal('login-overlay');
  renderAfaFees();
  renderAgentWallet();
  if (pendingPage) { showPage(pendingPage); pendingPage = null; }
}

// ── AGENT WALLET / WITHDRAWALS ──
function renderAgentWallet() {
  if (!currentUser) return;
  const el = document.getElementById('agent-wallet-balance');
  if (el) el.textContent = getAgentBalance(currentUser.email).toFixed(2);
}

function openWithdrawModal() {
  if (!currentUser) return;
  const balance = getAgentBalance(currentUser.email);
  document.getElementById('withdraw-avail-balance').textContent = `GH₵ ${balance.toFixed(2)}`;
  document.getElementById('withdraw-amount').value = balance > 0 ? balance.toFixed(2) : '';
  document.getElementById('withdraw-amount').max = balance;
  document.getElementById('withdraw-network').value = '';
  document.getElementById('withdraw-momo-number').value = '';
  document.getElementById('withdraw-modal').classList.add('open');
}

function submitWithdrawal() {
  if (!currentUser) return;
  const balance = getAgentBalance(currentUser.email);
  const amount  = parseFloat(document.getElementById('withdraw-amount').value);
  const network = document.getElementById('withdraw-network').value;
  const momo    = document.getElementById('withdraw-momo-number').value.trim();

  if (isNaN(amount) || amount <= 0) { showToast('error','Invalid Amount','Please enter a valid amount.'); return; }
  if (amount > balance) { showToast('error','Insufficient Balance',`You can withdraw up to GH₵ ${balance.toFixed(2)}.`); return; }
  if (!network) { showToast('error','Network Required','Please select a Mobile Money network.'); return; }
  if (!momo || momo.length < 10) { showToast('error','Invalid Number','Please enter a valid 10-digit Mobile Money number.'); return; }

  const withdrawal = {
    id: 'WD' + Date.now(),
    agentEmail: currentUser.email,
    agentName: currentUser.name,
    amount,
    momoNetwork: network,
    momoNumber: momo,
    status: 'pending',
    date: new Date().toLocaleString('en-GH'),
  };
  withdrawals.unshift(withdrawal);
  saveWithdrawals();
  updateAdminWithdrawBadge();
  closeModal('withdraw-modal');
  showToast('success','Withdrawal Requested', `Your request for GH₵ ${amount.toFixed(2)} has been sent to the admin.`);
}

// Reflects pending withdrawal count as a badge on the Admin button/tab.
// Since this app has no backend, this "notification" works by reading the shared
// localStorage — it updates instantly for anyone using the admin panel in this browser,
// and live-updates other open tabs on the same device via the 'storage' event below.
function updateAdminWithdrawBadge() {
  const pending = withdrawals.filter(w => w.status === 'pending').length;
  [ 'admin-withdraw-badge', 'admin-tab-withdraw-badge' ].forEach(id => {
    const el = document.getElementById(id);
    if (!el) return;
    el.textContent = pending;
    el.style.display = pending > 0 ? 'inline-block' : 'none';
  });
}

// Live-update the badge (and notify) if a withdrawal request comes in from another tab
// on the same browser/device — e.g. the admin has the panel open while an agent requests a payout.
window.addEventListener('storage', function(e) {
  if (e.key === 'df_withdrawals') {
    const before = withdrawals.filter(w => w.status === 'pending').length;
    withdrawals = JSON.parse(localStorage.getItem('df_withdrawals') || '[]');
    updateAdminWithdrawBadge();
    const after = withdrawals.filter(w => w.status === 'pending').length;
    if (after > before && document.getElementById('page-admin').classList.contains('active')) {
      renderAdminWithdrawals();
      showToast('info','New Withdrawal Request','An agent has requested a commission withdrawal.');
    }
  }
  if (e.key === 'df_agents') {
    agents = JSON.parse(localStorage.getItem('df_agents') || '[]');
    if (currentUser) renderAgentWallet();
  }
});

function updateNavForUser() {
  if (!currentUser) return;
  const navRight = document.getElementById('nav-right');
  navRight.innerHTML = `
    <button class="btn-outline" onclick="openAdminLogin()" style="font-size:0.75rem;padding:6px 12px;">Admin<span class="nav-badge" id="admin-withdraw-badge" style="display:none;">0</span></button>
    <span style="font-size:0.83rem;color:var(--muted)">Hi, ${currentUser.name.split(' ')[0]}</span>
    <button class="btn-outline" onclick="logout()">Log out</button>`;
  updateAdminWithdrawBadge();
}

function logout() {
  currentUser = null;
  document.getElementById('nav-right').innerHTML = `
    <button class="btn-outline" onclick="openAdminLogin()" style="font-size:0.75rem;padding:6px 12px;">Admin<span class="nav-badge" id="admin-withdraw-badge" style="display:none;">0</span></button>
    <button class="btn-outline" onclick="openLogin('login')">Log in</button>
    <button class="btn-primary" onclick="openLogin('register')">Be an Agent</button>`;
  updateAdminWithdrawBadge();
  showPage('home');
}

function copyAgentLink() {
  const link = document.getElementById('agent-link-val').textContent;
  navigator.clipboard.writeText(link).then(() => showToast('success','Copied!','Store link copied to clipboard.'));
}

// ── CUSTOMER AGENT STORE (via ?store=slug) ──
let custAgentData = null;
let custNetwork = 'MTN';

function loadCustomerStore(slug) {
  const agent = agents.find(a => a.storeSlug === slug || a.token === slug);
  if (!agent) {
    showPage('home');
    showToast('error','Store Not Found','This store link is not valid.');
    return;
  }
  custAgentData = agent;
  document.getElementById('cust-store-name').textContent = agent.storeName || agent.name + "'s Store";

  // Hide main nav buy-data link for customers, show customer page
  showPage('customer');
  renderCustBundles('MTN');
  renderCustVoucherPrices();
}

function switchCustTab(network, el) {
  document.querySelectorAll('#cust-tabs .tab-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  custNetwork = network;
  renderCustBundles(network);
}

function renderCustBundles(network) {
  if (!custAgentData) return;
  const list = document.getElementById('cust-bundles-list');
  list.innerHTML = BUNDLES[network].map(b => {
    const price = getAgentSellingPrice(custAgentData.email, network, b.data);
    return `<div class="bundle-item" onclick="openBuy('${network}','${b.data}','${price}','${b.validity}',false,'${custAgentData.email}')">
      <div><div class="bundle-data">${b.data}</div><div class="bundle-validity">${b.validity}</div></div>
      <div class="bundle-price">GH₵ ${price.toFixed(2)}</div>
    </div>`;
  }).join('');
}

function renderCustVoucherPrices() {
  if (document.getElementById('cust-bece-price'))
    document.getElementById('cust-bece-price').textContent  = `GH₵ ${specialPrices.bece.toFixed(2)}`;
  if (document.getElementById('cust-wassce-price'))
    document.getElementById('cust-wassce-price').textContent = `GH₵ ${specialPrices.wassce.toFixed(2)}`;
}

// ── ADMIN ──
function openAdminLogin() {
  document.getElementById('admin-login-overlay').classList.add('open');
  document.getElementById('admin-email-input').value = '';
  document.getElementById('admin-pass-input').value  = '';
}

function submitAdminLogin() {
  const email = document.getElementById('admin-email-input').value.trim();
  const pass  = document.getElementById('admin-pass-input').value;
  if (email === getAdminEmail() && pass === getAdminPass()) {
    document.getElementById('admin-login-overlay').classList.remove('open');
    showPage('admin');
    renderAdminPriceTable('MTN');
    renderAdminSpecialPrices();
    renderAdminAgents();
    renderAdminOrders();
    renderAdminAfa();
    renderAdminWithdrawals();
    updateAdminWithdrawBadge();
    // Show current credentials in credentials tab
    const el = document.getElementById('admin-curr-email');
    if (el) el.textContent = getAdminEmail();
  } else {
    showToast('error','Access Denied','Incorrect admin credentials.');
  }
}

function adminLogout() {
  showPage('home');
}

function switchAdminTab(tab, el) {
  document.querySelectorAll('.admin-tab').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.admin-section').forEach(s => s.classList.remove('active'));
  el.classList.add('active');
  document.getElementById('admin-' + tab).classList.add('active');
  if (tab === 'withdrawals') renderAdminWithdrawals();
}

let adminPriceNetwork = 'MTN';
function switchAdminPriceTab(network, el) {
  document.querySelectorAll('#admin-prices .tab-btn').forEach(b => b.classList.remove('active'));
  el.classList.add('active');
  adminPriceNetwork = network;
  renderAdminPriceTable(network);
}

function renderAdminPriceTable(network) {
  const tbody = document.getElementById('admin-price-tbody');
  tbody.innerHTML = BUNDLES[network].map(b => {
    const custCur  = getAdminPrice(network, b.data);
    const agentCur = getAdminAgentPrice(network, b.data);
    const safeId   = b.data.replace(/\s/g,'_');
    return `<tr>
      <td><strong>${b.data}</strong></td>
      <td style="color:var(--muted)">${b.validity}</td>
      <td>
        <div class="price-input-row">
          <input type="number" id="ap-cust-${network}-${safeId}" value="${custCur.toFixed(2)}" step="0.01" min="0">
        </div>
      </td>
      <td>
        <div class="price-input-row">
          <input type="number" id="ap-agent-${network}-${safeId}" value="${agentCur.toFixed(2)}" step="0.01" min="0">
        </div>
      </td>
      <td>
        <button class="btn-sm" onclick="saveAdminBundlePrice('${network}','${b.data}')">Update</button>
      </td>
    </tr>`;
  }).join('');
}

function saveAdminBundlePrice(network, bundleData) {
  const safeId    = bundleData.replace(/\s/g,'_');
  const custVal   = parseFloat(document.getElementById(`ap-cust-${network}-${safeId}`).value);
  const agentVal  = parseFloat(document.getElementById(`ap-agent-${network}-${safeId}`).value);
  if (isNaN(custVal) || custVal <= 0)   { showToast('error','Invalid','Please enter a valid customer price.'); return; }
  if (isNaN(agentVal) || agentVal <= 0) { showToast('error','Invalid','Please enter a valid agent price.'); return; }
  adminBundlePrices[`${network}_${bundleData}`] = custVal;
  adminAgentPrices[`${network}_${bundleData}`]  = agentVal;
  saveAdminBundlePrices();
  saveAdminAgentPrices();
  renderHomeNetworks(); // refresh home page bundles (customer price)
  showToast('success','Prices Updated',`${network} ${bundleData}: Customer GH₵ ${custVal.toFixed(2)}, Agent GH₵ ${agentVal.toFixed(2)}.`);
}

function renderAdminSpecialPrices() {
  document.getElementById('admin-bece-curr').textContent     = specialPrices.bece;
  document.getElementById('admin-wassce-curr').textContent   = specialPrices.wassce;
  document.getElementById('admin-afa-cust-curr').textContent = specialPrices['afa-cust'];
  document.getElementById('admin-afa-agent-curr').textContent= specialPrices['afa-agent'];
  document.getElementById('admin-agent-reg-curr').textContent= specialPrices['agent-reg'];
}

function updateSpecialPrice(type) {
  const inputMap = {
    'bece':      'admin-bece-input',
    'wassce':    'admin-wassce-input',
    'afa-cust':  'admin-afa-cust-input',
    'afa-agent': 'admin-afa-agent-input',
    'agent-reg': 'admin-agent-reg-input',
  };
  const val = parseFloat(document.getElementById(inputMap[type]).value);
  if (isNaN(val) || val <= 0) { showToast('error','Invalid','Please enter a valid price.'); return; }
  specialPrices[type] = val;
  saveSpecial();
  renderAdminSpecialPrices();
  renderVoucherPrices();
  renderAfaFees();
  showToast('success','Updated',`Price updated to GH₵ ${val.toFixed(2)}.`);
}

// ── ADMIN: WITHDRAWALS ──
function renderAdminWithdrawals() {
  const tbody = document.getElementById('admin-withdrawals-tbody');
  if (!tbody) return;
  const pending  = withdrawals.filter(w => w.status === 'pending').length;
  const totalPaid = withdrawals.filter(w => w.status === 'paid').reduce((s,w) => s + w.amount, 0);
  document.getElementById('admin-withdraw-pending-count').textContent = pending;
  document.getElementById('admin-withdraw-total-paid').textContent    = `GH₵ ${totalPaid.toFixed(2)}`;
  updateAdminWithdrawBadge();

  if (!withdrawals.length) {
    tbody.innerHTML = '<tr><td colspan="8" style="text-align:center;color:var(--muted);padding:2rem;">No withdrawal requests yet.</td></tr>';
    return;
  }
  tbody.innerHTML = withdrawals.map(w => `
    <tr>
      <td><strong>${w.agentName}</strong></td>
      <td style="font-size:0.8rem">${w.agentEmail}</td>
      <td style="font-weight:600;color:var(--accent2)">GH₵ ${w.amount.toFixed(2)}</td>
      <td>${w.momoNetwork}</td>
      <td>${w.momoNumber}</td>
      <td><span class="status-pill status-${w.status}">${w.status}</span></td>
      <td style="color:var(--muted);font-size:0.78rem">${w.date}</td>
      <td>${w.status === 'pending'
          ? `<button class="btn-sm" onclick="markWithdrawalPaid('${w.id}')">Mark as Paid</button>`
          : `<span style="color:var(--muted);font-size:0.78rem">Paid ${w.paidDate||''}</span>`}</td>
    </tr>`).join('');
}

// Admin confirms the money has been sent to the agent's Mobile Money wallet.
// This resets that agent's withdrawable commission balance back to GH₵0.00.
function markWithdrawalPaid(id) {
  const idx = withdrawals.findIndex(w => w.id === id);
  if (idx === -1) return;
  const w = withdrawals[idx];
  if (!confirm(`Confirm you have sent GH₵ ${w.amount.toFixed(2)} to ${w.agentName} (${w.momoNumber})? This will reset their commission balance to GH₵0.00.`)) return;

  withdrawals[idx].status   = 'paid';
  withdrawals[idx].paidDate = new Date().toLocaleString('en-GH');
  saveWithdrawals();

  const aIdx = agents.findIndex(a => a.email === w.agentEmail);
  if (aIdx !== -1) {
    agents[aIdx].balance = 0;
    saveAgents();
  }

  renderAdminWithdrawals();
  renderAdminAgents();
  showToast('success','Withdrawal Paid', `${w.agentName}'s balance has been reset to GH₵0.00.`);
}

// ── AGENT STATS HELPER ──
function getAgentStats(email) {
  const agentOrders = orders.filter(o => o.agentEmail === email);
  const completed   = agentOrders.filter(o => o.status === 'completed');
  const totalSales  = agentOrders.reduce((s,o) => s + (o.soldAt||0), 0);
  const totalComm   = agentOrders.reduce((s,o) => s + (o.commission||0), 0);
  return { total: agentOrders.length, completed: completed.length, totalSales, totalComm };
}

function renderAdminAgents() {
  const allStats = agents.map(a => ({ ...a, stats: getAgentStats(a.email) }));
  const totalSales  = allStats.reduce((s,a) => s + a.stats.totalSales, 0);
  const totalComm   = allStats.reduce((s,a) => s + a.stats.totalComm, 0);
  const totalOrders = allStats.reduce((s,a) => s + a.stats.total, 0);

  document.getElementById('admin-agents-count').textContent       = agents.length;
  document.getElementById('admin-agent-total-sales').textContent  = `GH₵ ${totalSales.toFixed(2)}`;
  document.getElementById('admin-agent-total-comm').textContent   = `GH₵ ${totalComm.toFixed(2)}`;
  document.getElementById('admin-agent-total-orders').textContent = totalOrders;

  renderAgentCards(allStats);
  renderAgentTable(allStats);
}

function renderAgentCards(allStats) {
  const grid = document.getElementById('agent-cards-grid');
  if (!allStats.length) { grid.innerHTML = '<p style="color:var(--muted);grid-column:1/-1;padding:2rem;text-align:center">No agents registered yet.</p>'; return; }
  const nc = { MTN:'dot-mtn', Telecel:'dot-telecel', AirtelTigo:'dot-airteltigo' };
  grid.innerHTML = allStats.map((a,i) => {
    const s = a.stats;
    const initials = a.name.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);
    const link = `${BASE_URL}?store=${a.storeSlug||a.token}`;
    const commRate = s.totalSales > 0 ? ((s.totalComm/s.totalSales)*100).toFixed(1) : '0.0';
    return `<div style="background:var(--card);border:1px solid var(--border);border-radius:16px;padding:1.25rem;transition:all 0.2s;cursor:pointer;" onclick="openAgentDetail('${a.email}')" onmouseenter="this.style.borderColor='var(--accent2)'" onmouseleave="this.style.borderColor='var(--border)'">
      <div style="display:flex;align-items:center;gap:0.9rem;margin-bottom:1rem;">
        <div style="width:46px;height:46px;border-radius:50%;background:rgba(108,99,255,0.2);display:flex;align-items:center;justify-content:center;font-weight:700;color:var(--accent2);font-size:1rem;flex-shrink:0;">${initials}</div>
        <div style="flex:1;min-width:0;">
          <div style="font-weight:700;font-size:0.95rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${a.name}</div>
          <div style="font-size:0.75rem;color:var(--muted);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${a.email}</div>
        </div>
        <span style="background:rgba(34,197,94,0.12);color:#4ade80;font-size:0.68rem;font-weight:700;padding:3px 9px;border-radius:100px;flex-shrink:0;">Active</span>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.6rem;margin-bottom:1rem;">
        <div style="background:var(--bg3);border-radius:9px;padding:0.65rem 0.9rem;">
          <div style="font-size:0.68rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;">Orders</div>
          <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.2rem;">${s.total}</div>
          <div style="font-size:0.68rem;color:var(--success);">${s.completed} completed</div>
        </div>
        <div style="background:var(--bg3);border-radius:9px;padding:0.65rem 0.9rem;">
          <div style="font-size:0.68rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;">Commission</div>
          <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.2rem;color:var(--success);">GH₵ ${s.totalComm.toFixed(2)}</div>
          <div style="font-size:0.68rem;color:var(--muted);">${commRate}% avg margin</div>
        </div>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.4rem;">
        <span style="font-size:0.78rem;color:var(--muted);">Total Sales</span>
        <span style="font-family:'Syne',sans-serif;font-weight:700;color:var(--accent2);">GH₵ ${s.totalSales.toFixed(2)}</span>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:0.75rem;">
        <span style="font-size:0.78rem;color:var(--muted);">Withdrawable Balance</span>
        <span style="font-family:'Syne',sans-serif;font-weight:700;color:var(--warning);">GH₵ ${(a.balance||0).toFixed(2)}</span>
      </div>
      <div style="background:var(--bg3);border-radius:8px;padding:0.5rem 0.75rem;display:flex;align-items:center;gap:0.5rem;margin-bottom:0.75rem;">
        <span style="font-size:0.72rem;color:var(--muted);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${a.storeName||'Unnamed Store'}</span>
        <button onclick="event.stopPropagation();copyText('${link}')" style="background:none;border:1px solid var(--border2);color:var(--accent2);padding:3px 9px;border-radius:6px;font-size:0.7rem;cursor:pointer;white-space:nowrap;font-family:'DM Sans',sans-serif;">Copy Link</button>
      </div>
      <div style="display:flex;align-items:center;justify-content:space-between;">
        <span style="font-size:0.72rem;color:var(--muted);">📅 Joined ${a.joined||'—'}</span>
        <div style="display:flex;gap:6px;">
          <button onclick="event.stopPropagation();openAgentDetail('${a.email}')" class="btn-sm" style="font-size:0.72rem;padding:4px 10px;">View</button>
          <button onclick="event.stopPropagation();removeAgent('${a.email}')" class="btn-sm-danger" style="font-size:0.72px;padding:4px 10px;">Remove</button>
        </div>
      </div>
    </div>`;
  }).join('');
}

function renderAgentTable(allStats) {
  const tbody = document.getElementById('admin-agents-tbody');
  if (!allStats.length) {
    tbody.innerHTML = '<tr><td colspan="13" style="color:var(--muted);padding:2rem;text-align:center">No agents yet.</td></tr>';
    return;
  }
  tbody.innerHTML = allStats.map((a,i) => {
    const s = a.stats;
    const link = `${BASE_URL}?store=${a.storeSlug||a.token}`;
    return `<tr>
      <td style="color:var(--muted)">${i+1}</td>
      <td><strong>${a.name}</strong></td>
      <td style="font-size:0.8rem">${a.email}</td>
      <td>${a.phone||'—'}</td>
      <td>${a.storeName||'—'}</td>
      <td style="font-size:0.72rem;color:var(--accent2);max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;" title="${link}">${link}</td>
      <td style="text-align:center">${s.total}</td>
      <td style="color:var(--accent2);font-weight:600">GH₵ ${s.totalSales.toFixed(2)}</td>
      <td style="color:var(--success);font-weight:600">GH₵ ${s.totalComm.toFixed(2)}</td>
      <td style="color:var(--warning);font-weight:600">GH₵ ${(a.balance||0).toFixed(2)}</td>
      <td style="color:var(--muted)">GH₵ ${specialPrices['agent-reg'].toFixed ? specialPrices['agent-reg'].toFixed(2) : specialPrices['agent-reg']}</td>
      <td style="color:var(--muted);font-size:0.78rem">${a.joined||'—'}</td>
      <td style="white-space:nowrap;">
        <button class="btn-sm" onclick="openAgentDetail('${a.email}')" style="font-size:0.75rem;padding:5px 10px;">Details</button>
        <button class="btn-sm-danger" onclick="removeAgent('${a.email}')" style="font-size:0.75rem;padding:5px 10px;">Remove</button>
      </td>
    </tr>`;
  }).join('');
}

function filterAgentTable() {
  const q    = (document.getElementById('agent-search').value||'').toLowerCase();
  const sort = document.getElementById('agent-sort').value;
  let list   = agents.map(a => ({ ...a, stats: getAgentStats(a.email) }));
  if (q) list = list.filter(a =>
    a.name.toLowerCase().includes(q) ||
    a.email.toLowerCase().includes(q) ||
    (a.storeName||'').toLowerCase().includes(q) ||
    (a.phone||'').includes(q)
  );
  if (sort === 'oldest')          list.sort((a,b) => a.joined > b.joined ? 1 : -1);
  else if (sort === 'sales-high') list.sort((a,b) => b.stats.totalSales - a.stats.totalSales);
  else if (sort === 'orders-high')list.sort((a,b) => b.stats.total - a.stats.total);
  else if (sort === 'commission-high') list.sort((a,b) => b.stats.totalComm - a.stats.totalComm);
  else if (sort === 'name-az')    list.sort((a,b) => a.name.localeCompare(b.name));
  renderAgentCards(list);
  renderAgentTable(list);
}

function openAgentDetail(email) {
  const a = agents.find(x => x.email === email);
  if (!a) return;
  const s = getAgentStats(email);
  const agentOrders = orders.filter(o => o.agentEmail === email);
  const link = `${BASE_URL}?store=${a.storeSlug||a.token}`;
  const initials = a.name.split(' ').map(w=>w[0]).join('').toUpperCase().slice(0,2);
  const commRate = s.totalSales > 0 ? ((s.totalComm/s.totalSales)*100).toFixed(1) : '0.0';
  const recentOrders = agentOrders.slice(0,5);
  const nc = { MTN:'dot-mtn', Telecel:'dot-telecel', AirtelTigo:'dot-airteltigo' };

  document.getElementById('agent-detail-content').innerHTML = `
    <div style="display:flex;align-items:center;gap:1rem;margin-bottom:1.5rem;">
      <div style="width:56px;height:56px;border-radius:50%;background:rgba(108,99,255,0.2);display:flex;align-items:center;justify-content:center;font-weight:700;color:var(--accent2);font-size:1.2rem;flex-shrink:0;">${initials}</div>
      <div>
        <h2 style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.3rem;margin-bottom:0.1rem;">${a.name}</h2>
        <div style="color:var(--muted);font-size:0.82rem;">${a.email}</div>
        <div style="color:var(--muted);font-size:0.8rem;">${a.phone||'No phone'}</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.75rem;margin-bottom:1.25rem;">
      <div style="background:var(--bg3);border-radius:10px;padding:0.9rem;">
        <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;margin-bottom:0.4rem;">Total Orders</div>
        <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.5rem;">${s.total}</div>
        <div style="font-size:0.72rem;color:var(--success);">${s.completed} completed</div>
      </div>
      <div style="background:var(--bg3);border-radius:10px;padding:0.9rem;">
        <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;margin-bottom:0.4rem;">Total Sales</div>
        <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.5rem;color:var(--accent2);">GH₵ ${s.totalSales.toFixed(2)}</div>
      </div>
      <div style="background:var(--bg3);border-radius:10px;padding:0.9rem;">
        <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;margin-bottom:0.4rem;">Commission Earned</div>
        <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.5rem;color:var(--success);">GH₵ ${s.totalComm.toFixed(2)}</div>
        <div style="font-size:0.72rem;color:var(--muted);">${commRate}% avg margin</div>
      </div>
      <div style="background:var(--bg3);border-radius:10px;padding:0.9rem;">
        <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;margin-bottom:0.4rem;">Reg Fee Paid</div>
        <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.5rem;">GH₵ ${specialPrices['agent-reg']}</div>
        <div style="font-size:0.72rem;color:var(--muted);">Ref: ${a.regRef||'—'}</div>
      </div>
      <div style="background:var(--bg3);border-radius:10px;padding:0.9rem;">
        <div style="font-size:0.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:0.4px;margin-bottom:0.4rem;">Withdrawable Balance</div>
        <div style="font-family:'Syne',sans-serif;font-weight:800;font-size:1.5rem;color:var(--warning);">GH₵ ${(a.balance||0).toFixed(2)}</div>
        <div style="font-size:0.72rem;color:var(--muted);">Resets to 0 after payout</div>
      </div>
    </div>

    <div style="background:var(--bg3);border-radius:10px;padding:0.9rem;margin-bottom:1.25rem;">
      <div style="font-size:0.75rem;color:var(--muted);margin-bottom:0.3rem;">Store</div>
      <div style="font-weight:600;margin-bottom:0.4rem;">${a.storeName||'Unnamed Store'}</div>
      <div style="display:flex;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <span style="font-size:0.75rem;color:var(--accent2);font-family:monospace;word-break:break-all;flex:1;">${link}</span>
        <button onclick="copyText('${link}')" class="btn-copy">Copy</button>
      </div>
    </div>

    <div style="margin-bottom:0.75rem;font-weight:600;font-size:0.88rem;">Recent Orders (last 5)</div>
    ${recentOrders.length ? `<div style="display:flex;flex-direction:column;gap:0.4rem;">
      ${recentOrders.map(o => `<div style="background:var(--bg3);border-radius:8px;padding:0.6rem 0.9rem;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:0.5rem;">
        <div style="display:flex;align-items:center;gap:0.5rem;">
          <span class="network-dot ${nc[o.network]||''}"></span>
          <span style="font-size:0.82rem;font-weight:600;">${o.network} ${o.bundle}</span>
        </div>
        <div style="display:flex;align-items:center;gap:0.75rem;">
          <span style="font-size:0.8rem;color:var(--accent2);">GH₵ ${(o.soldAt||0).toFixed(2)}</span>
          <span style="font-size:0.78rem;color:var(--success);">+GH₵ ${(o.commission||0).toFixed(2)}</span>
          <span class="status-pill status-${o.status}">${o.status}</span>
        </div>
      </div>`).join('')}
    </div>` : '<p style="color:var(--muted);font-size:0.82rem;">No orders yet from this agent.</p>'}
    <div style="margin-top:1.25rem;padding-top:1.25rem;border-top:1px solid var(--border);text-align:right;">
      <button class="btn-sm-danger" onclick="closeAgentDetail();removeAgent('${a.email}')">Remove Agent</button>
    </div>`;

  document.getElementById('agent-detail-modal').style.display = 'flex';
}

function closeAgentDetail() {
  document.getElementById('agent-detail-modal').style.display = 'none';
}

// Close detail modal on overlay click
document.addEventListener('click', function(e) {
  const modal = document.getElementById('agent-detail-modal');
  if (e.target === modal) closeAgentDetail();
});

function copyText(text) {
  navigator.clipboard.writeText(text).then(() => showToast('success','Copied!','Link copied to clipboard.'));
}

function removeAgent(email) {
  if (!confirm('Remove this agent? This cannot be undone.')) return;
  agents = agents.filter(a => a.email !== email);
  localStorage.setItem('df_agents', JSON.stringify(agents));
  closeAgentDetail();
  renderAdminAgents();
  showToast('success','Removed','Agent has been removed.');
}

function renderAdminOrders() {
  const tbody = document.getElementById('admin-orders-tbody');
  if (!orders.length) {
    tbody.innerHTML = '<tr><td colspan="10" style="color:var(--muted);padding:2rem;text-align:center">No orders yet.</td></tr>';
    return;
  }
  const nc = { MTN:'dot-mtn', Telecel:'dot-telecel', AirtelTigo:'dot-airteltigo' };
  tbody.innerHTML = orders.map(o => `<tr>
    <td style="font-family:monospace;font-size:0.78rem">${o.id}</td>
    <td style="font-size:0.78rem">${o.agentEmail||'guest'}</td>
    <td><span class="network-dot ${nc[o.network]||''}"></span>${o.network}</td>
    <td>${o.bundle}</td>
    <td>${o.phone}</td>
    <td>GH₵ ${(o.adminPrice||0).toFixed(2)}</td>
    <td>GH₵ ${(o.soldAt||0).toFixed(2)}</td>
    <td style="color:var(--success)">GH₵ ${(o.commission||0).toFixed(2)}</td>
    <td><span class="status-pill status-${o.status}">${o.status}</span></td>
    <td style="color:var(--muted);font-size:0.78rem">${o.date}</td>
  </tr>`).join('');
}

function renderAdminAfa() {
  const tbody = document.getElementById('admin-afa-tbody');
  if (!afaRegs.length) {
    tbody.innerHTML = '<tr><td colspan="9" style="color:var(--muted);padding:2rem;text-align:center">No AFA registrations yet.</td></tr>';
    return;
  }
  tbody.innerHTML = afaRegs.map(r => `<tr>
    <td>${r.fullname}</td>
    <td>${r.dob}</td>
    <td>${r.hometown}</td>
    <td>${r.occupation}</td>
    <td>${r.phone}</td>
    <td>${r.idtype}</td>
    <td>${r.cardnum}</td>
    <td>GH₵ ${(r.fee||0).toFixed(2)}</td>
    <td style="color:var(--muted);font-size:0.78rem">${r.date}</td>
  </tr>`).join('');
}


// ── ADMIN CREDENTIAL MANAGEMENT ──
function changeAdminEmail() {
  const newEmail   = document.getElementById('new-admin-email').value.trim();
  const confirmPass = document.getElementById('confirm-pass-for-email').value;
  if (!newEmail || !newEmail.includes('@')) {
    showToast('error','Invalid Email','Please enter a valid email address.'); return;
  }
  if (confirmPass !== getAdminPass()) {
    showToast('error','Wrong Password','Current password is incorrect.'); return;
  }
  adminCreds.email = newEmail;
  saveAdminCreds();
  document.getElementById('admin-curr-email').textContent = newEmail;
  document.getElementById('new-admin-email').value = '';
  document.getElementById('confirm-pass-for-email').value = '';
  showToast('success','Email Updated',`Admin email changed to ${newEmail}.`);
}

function changeAdminPassword() {
  const currPass = document.getElementById('curr-admin-pass').value;
  const newPass  = document.getElementById('new-admin-pass').value;
  const newPass2 = document.getElementById('new-admin-pass2').value;
  if (currPass !== getAdminPass()) {
    showToast('error','Wrong Password','Your current password is incorrect.'); return;
  }
  if (!newPass || newPass.length < 8) {
    showToast('error','Too Short','New password must be at least 8 characters.'); return;
  }
  if (newPass !== newPass2) {
    showToast('error','Mismatch','New passwords do not match.'); return;
  }
  adminCreds.pass = newPass;
  saveAdminCreds();
  document.getElementById('curr-admin-pass').value = '';
  document.getElementById('new-admin-pass').value  = '';
  document.getElementById('new-admin-pass2').value = '';
  showToast('success','Password Updated','Admin password has been changed. Use it next time you log in.');
}

// ── TOAST ──
function showToast(type, title, msg) {
  const t = document.getElementById('toast');
  t.className = `toast toast-${type} show`;
  document.getElementById('toast-title').textContent = title;
  document.getElementById('toast-msg').textContent   = msg;
  setTimeout(() => t.classList.remove('show'), 5000);
}

// ── CLOSE MODALS ON OVERLAY CLICK ──
document.getElementById('buy-modal').addEventListener('click', function(e) {
  if (e.target === this) { closeModal('buy-modal'); resetBuyModal(); }
});
document.getElementById('login-overlay').addEventListener('click', function(e) {
  if (e.target === this) closeModal('login-overlay');
});
document.getElementById('voucher-modal').addEventListener('click', function(e) {
  if (e.target === this) closeModal('voucher-modal');
});
document.getElementById('admin-login-overlay').addEventListener('click', function(e) {
  if (e.target === this) e.currentTarget.classList.remove('open');
});
document.getElementById('withdraw-modal').addEventListener('click', function(e) {
  if (e.target === this) closeModal('withdraw-modal');
});

// ── INIT ──
(function init() {
  // Check if this is an agent store link
  const params = new URLSearchParams(window.location.search);
  const store  = params.get('store');
  if (store) {
    loadCustomerStore(store);
  } else {
    renderHomeNetworks();
    renderVoucherPrices();
    renderAfaFees();
  }
  updateAdminWithdrawBadge();
})();
