let products = [];
let currentStocks = {};

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
  setDefaultDate();
  await loadProducts();
  await loadHistory();
});

// Auto-select zero on focus
function selectOnFocus(e) {
  setTimeout(() => e.target.select(), 0);
}

// Load products from DB
async function loadProducts() {
  try {
    const res = await fetch('/api/products');
    if (!res.ok) throw new Error('Failed to load products');
    products = await res.json();
    
    const container = document.getElementById('productRows');
    container.innerHTML = '';

    products.forEach((product, index) => {
      currentStocks[product.name] = product.currentStock;
      
      const row = document.createElement('div');
      row.className = 'table-row';
      row.innerHTML = `
        <div class="product-name">${product.name}</div>
        <div class="price">₱${product.price}</div>
        <div>
          <input type="number" 
                 class="input-field sold-input" 
                 id="sold_${index}" 
                 min="0" 
                 max="${product.currentStock}"
                 value="0" 
                 onfocus="selectOnFocus(event)"
                 onchange="handleSoldChange(${index})"
                 oninput="handleSoldChange(${index})">
        </div>
        <div>
          <input type="number" 
                 class="input-field subtotal-input" 
                 id="subtotal_${index}" 
                 readonly 
                 value="0">
        </div>
        <div>
          <input type="number" 
                 class="input-field stock-input" 
                 id="stock_${index}" 
                 readonly 
                 value="${product.currentStock}">
        </div>
      `;
      container.appendChild(row);
    });
    updateGrandTotals();
  } catch (err) {
    showNotification('❌ ' + err.message, 'error');
  }
}

// Handle sold input
function handleSoldChange(index) {
  const soldInput = document.getElementById(`sold_${index}`);
  const subtotalInput = document.getElementById(`subtotal_${index}`);
  const stockInput = document.getElementById(`stock_${index}`);
  
  let sold = parseInt(soldInput.value) || 0;
  const price = products[index].price;
  const maxStock = products[index].currentStock;

  if (sold < 0) sold = 0;
  if (sold > maxStock) {
    showNotification(`⚠️ Max stock for ${products[index].name}: ${maxStock}`, 'error');
    sold = maxStock;
    soldInput.value = maxStock;
  }

  subtotalInput.value = sold * price;
  const remaining = maxStock - sold;
  stockInput.value = remaining;
  updateStockStyling(stockInput, remaining);
  updateGrandTotals();
}

function updateStockStyling(input, value) {
  input.classList.remove('low-stock', 'out-of-stock');
  if (value === 0) input.classList.add('out-of-stock');
  else if (value <= 5) input.classList.add('low-stock');
}

function updateGrandTotals() {
  let totalSold = 0, totalStockVal = 0;
  products.forEach((p, i) => {
    const sold = parseInt(document.getElementById(`sold_${i}`).value) || 0;
    const stock = parseInt(document.getElementById(`stock_${i}`).value) || 0;
    totalSold += sold * p.price;
    totalStockVal += stock * p.price;
  });
  document.getElementById('grandTotal').textContent = '₱' + totalSold.toLocaleString();
  document.getElementById('summarySoldPrice').textContent = '₱' + totalSold.toLocaleString();
  document.getElementById('summaryStockPrice').textContent = '₱' + totalStockVal.toLocaleString();
}

function setDefaultDate() {
  document.getElementById('inventoryDate').value = new Date().toISOString().split('T')[0];
}

async function submitInventory() {
  const date = document.getElementById('inventoryDate').value;
  if (!date) return showNotification('⚠️ Select a date first!', 'error');

  const items = [];
  let hasSold = false;
  
  products.forEach((p, i) => {
    const sold = parseInt(document.getElementById(`sold_${i}`).value) || 0;
    if (sold > 0) {
      hasSold = true;
      items.push({ name: p.name, sold });
    }
  });

  if (!hasSold) return showNotification('⚠️ No items sold!', 'error');

  const btn = document.getElementById('submitBtn');
  btn.disabled = true;
  btn.textContent = '⏳ SAVING...';

  try {
    const res = await fetch('/api/submit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date, items })
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error || 'Save failed');

    showNotification('✅ Inventory saved!', 'success');
    resetForm();
    await loadProducts();
    await loadHistory();
  } catch (err) {
    showNotification('❌ ' + err.message, 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = '💾 SAVE INVENTORY';
  }
}

function resetForm() {
  products.forEach((_, i) => {
    document.getElementById(`sold_${i}`).value = 0;
    document.getElementById(`subtotal_${i}`).value = 0;
    const stockInput = document.getElementById(`stock_${i}`);
    stockInput.value = products[i].currentStock;
    updateStockStyling(stockInput, products[i].currentStock);
  });
  updateGrandTotals();
  setDefaultDate();
}

async function loadHistory() {
  try {
    const res = await fetch('/api/history');
    if (!res.ok) throw new Error('Failed to load history');
    const records = await res.json();
    
    const tbody = document.getElementById('historyBody');
    const noRec = document.getElementById('noRecords');
    tbody.innerHTML = '';

    if (records.length === 0) {
      noRec.style.display = 'block';
      return;
    }
    noRec.style.display = 'none';

    records.forEach((rec, idx) => {
      const items = rec.items.map(i => `${i.name} (×${i.sold})`).join(', ');
      const tr = document.createElement('tr');
      tr.innerHTML = `
        <td>${idx + 1}</td>
        <td>${formatDate(rec.date)}</td>
        <td style="text-align:left; max-width:250px; font-size:13px;">${items}</td>
        <td style="color:#ffd700; font-weight:bold;">₱${rec.totalSoldPrice.toLocaleString()}</td>
        <td style="color:#87ceeb;">₱${rec.totalStockValue.toLocaleString()}</td>
        <td>
          <button class="btn btn-delete" onclick="deleteRecord('${rec._id}')">🗑️</button>
        </td>
      `;
      tbody.appendChild(tr);
    });
  } catch (err) {
    showNotification('❌ ' + err.message, 'error');
  }
}

async function deleteRecord(id) {
  if (!confirm('Delete this record? Stock will NOT be restored.')) return;
  // Note: Stock rollback not implemented for simplicity. Add if needed.
  try {
    await fetch(`/api/history?id=${id}`, { method: 'DELETE' });
    showNotification('🗑️ Deleted', 'success');
    loadHistory();
  } catch (err) {
    showNotification('❌ ' + err.message, 'error');
  }
}

async function clearHistory() {
  if (!confirm('Clear ALL history? Stock remains unchanged.')) return;
  try {
    await fetch('/api/history', { method: 'DELETE' });
    showNotification('🗑️ History cleared', 'warning');
    loadHistory();
  } catch (err) {
    showNotification('❌ ' + err.message, 'error');
  }
}

function downloadCSV() {
  // Fetch history then generate CSV
  fetch('/api/history')
    .then(r => r.json())
    .then(records => {
      if (records.length === 0) return showNotification('⚠️ No data', 'error');
      let csv = 'Date,Product,Price,Sold,Subtotal,RemainingStock,TotalSales,StockValue\n';
      records.forEach(r => {
        r.items.forEach(i => {
          csv += `"${r.date}","${i.name}",${i.price},${i.sold},${i.subtotal},${i.remainingStock},${r.totalSoldPrice},${r.totalStockValue}\n`;
        });
      });
      const blob = new Blob([csv], { type: 'text/csv' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `inventory_${new Date().toISOString().split('T')[0]}.csv`;
      a.click();
      showNotification('✅ CSV downloaded', 'success');
    });
}

function formatDate(d) {
  return new Date(d + 'T00:00:00').toLocaleDateString('en-PH', { year:'numeric', month:'short', day:'numeric' });
}

function showNotification(msg, type) {
  const n = document.getElementById('notification');
  n.textContent = msg;
  n.className = `notification ${type} show`;
  setTimeout(() => n.classList.remove('show'), 3500);
}