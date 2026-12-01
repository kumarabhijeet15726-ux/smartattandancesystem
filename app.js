const STORAGE_KEYS = {
  MEMBERS: 'attendiq_members_v1',
  RECORDS: 'attendiq_records_v1',
  THEME: 'attendiq_theme_v1',
};

const todayISO = () => new Date().toISOString().slice(0, 10);

function getDefaultMembers() {
  return [
    { id: 'EMP-101', name: 'Aarav Patel', dept: 'Engineering' },
    { id: 'EMP-102', name: 'Maya Lin', dept: 'Product Design' },
    { id: 'EMP-103', name: 'Liam O’Connor', dept: 'Data Science' },
    { id: 'EMP-104', name: 'Sofia Rodriguez', dept: 'Operations' },
    { id: 'EMP-105', name: 'Noah Kim', dept: 'Engineering' },
  ];
}

function getDefaultRecords(members) {
  const records = [];
  const methods = ['QR Code', 'Face Scan', 'Geofence'];
  for (let d = 6; d >= 1; d--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - d);
    const dateStr = dt.toISOString().slice(0, 10);
    members.forEach((m, idx) => {
      if ((idx + d) % 5 === 0) return; // simulate occasional absence
      const isLate = (idx + d) % 4 === 0;
      records.push({
        id: `${dateStr}-${m.id}`,
        date: dateStr,
        time: isLate ? '09:24' : '08:52',
        memberId: m.id,
        memberName: m.name,
        dept: m.dept,
        method: methods[(idx + d) % methods.length],
        status: isLate ? 'Late' : 'Present',
      });
    });
  }
  return records;
}

const state = {
  members: [],
  records: [],
  activeMethod: 'qr',
  qrToken: '',
  camStream: null,
  geoVerified: false,
};

function loadState() {
  const savedMembers = localStorage.getItem(STORAGE_KEYS.MEMBERS);
  state.members = savedMembers ? JSON.parse(savedMembers) : getDefaultMembers();
  if (!savedMembers) saveMembers();

  const savedRecords = localStorage.getItem(STORAGE_KEYS.RECORDS);
  state.records = savedRecords ? JSON.parse(savedRecords) : getDefaultRecords(state.members);
  if (!savedRecords) saveRecords();

  const savedTheme = localStorage.getItem(STORAGE_KEYS.THEME) || 'dark';
  applyTheme(savedTheme);
}

function saveMembers() {
  localStorage.setItem(STORAGE_KEYS.MEMBERS, JSON.stringify(state.members));
}

function saveRecords() {
  localStorage.setItem(STORAGE_KEYS.RECORDS, JSON.stringify(state.records));
}

function showToast(msg) {
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}

/* Theme */
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem(STORAGE_KEYS.THEME, theme);
  document.getElementById('themeIcon').textContent = theme === 'dark' ? '☀️' : '🌙';
  document.getElementById('themeLabel').textContent = theme === 'dark' ? 'Light Mode' : 'Dark Mode';
}

/* Navigation */
const VIEW_META = {
  dashboard: ['Dashboard', 'Real-time attendance overview & analytics'],
  checkin: ['Smart Check-In', 'Verify identity via QR Code, Face Scan, or Geofence'],
  records: ['Attendance Logs', 'Search, filter, and manage daily check-in records'],
  members: ['Members', 'Manage registered students or employees'],
};

function switchView(viewName) {
  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === viewName);
  });
  document.querySelectorAll('.view').forEach((v) => {
    v.classList.toggle('active', v.id === `view-${viewName}`);
  });
  const [title, sub] = VIEW_META[viewName];
  document.getElementById('pageTitle').textContent = title;
  document.getElementById('pageSubtitle').textContent = sub;
  if (viewName !== 'checkin') stopCamera();
}

/* Clock */
function updateClock() {
  const now = new Date();
  document.getElementById('liveClock').textContent = now.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
  document.getElementById('liveDate').textContent = now.toLocaleDateString([], {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

/* Dashboard */
function renderDashboard() {
  const today = todayISO();
  const todayRecords = state.records.filter((r) => r.date === today);
  const total = state.members.length;
  const present = todayRecords.length;
  const late = todayRecords.filter((r) => r.status === 'Late').length;
  const absent = Math.max(0, total - present);
  const rate = total ? Math.round((present / total) * 100) : 0;

  document.getElementById('statTotal').textContent = total;
  document.getElementById('statPresent').textContent = present;
  document.getElementById('statPresentRate').textContent = `${rate}% attendance rate`;
  document.getElementById('statLate').textContent = late;
  document.getElementById('statAbsent').textContent = absent;

  renderWeeklyChart();
  renderRecentList();
}

function renderWeeklyChart() {
  const container = document.getElementById('weeklyChart');
  container.innerHTML = '';
  const total = Math.max(1, state.members.length);

  for (let d = 6; d >= 0; d--) {
    const dt = new Date();
    dt.setDate(dt.getDate() - d);
    const iso = dt.toISOString().slice(0, 10);
    const count = state.records.filter((r) => r.date === iso).length;
    const pct = Math.min(100, Math.round((count / total) * 100));

    const wrap = document.createElement('div');
    wrap.className = 'chart-bar-wrap';
    wrap.innerHTML = `
      <span class="chart-val">${count}</span>
      <div class="chart-bar" style="height: ${Math.max(8, pct)}%" title="${iso}: ${count}/${total}"></div>
      <span class="chart-day">${dt.toLocaleDateString([], { weekday: 'short' })}</span>
    `;
    container.appendChild(wrap);
  }
}

function renderRecentList() {
  const list = document.getElementById('recentList');
  const recent = [...state.records]
    .sort((a, b) => `${b.date} ${b.time}`.localeCompare(`${a.date} ${a.time}`))
    .slice(0, 5);

  if (!recent.length) {
    list.innerHTML = '<p class="muted">No check-ins recorded yet.</p>';
    return;
  }

  list.innerHTML = recent
    .map(
      (r) => `
      <div class="recent-item">
        <div>
          <strong>${r.memberName}</strong>
          <small>${r.date} • ${r.time} • ${r.method}</small>
        </div>
        <span class="pill ${r.status === 'Late' ? 'pill-late' : 'pill-present'}">${r.status}</span>
      </div>`
    )
    .join('');
}

/* Check-In */
function renderMemberSelect() {
  const sel = document.getElementById('checkinMember');
  sel.innerHTML = state.members
    .map((m) => `<option value="${m.id}">${m.name} (${m.id} — ${m.dept})</option>`)
    .join('');
}

function generateQR() {
  const token = 'ATQ-' + Math.random().toString(36).substring(2, 8).toUpperCase();
  state.qrToken = token;
  document.getElementById('qrToken').textContent = token;

  const canvas = document.getElementById('qrCanvas');
  const ctx = canvas.getContext('2d');
  const size = 160;
  const cells = 16;
  const cellSize = size / cells;

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, size, size);
  ctx.fillStyle = '#0b0f17';

  let seed = 0;
  for (let i = 0; i < token.length; i++) seed += token.charCodeAt(i) * (i + 1);

  for (let r = 0; r < cells; r++) {
    for (let c = 0; c < cells; c++) {
      const isCorner =
        (r < 4 && c < 4) || (r < 4 && c >= cells - 4) || (r >= cells - 4 && c < 4);
      const hash = ((r * 31 + c * 17 + seed) % 7) < 3;
      if (isCorner || hash) {
        ctx.fillRect(c * cellSize + 1, r * cellSize + 1, cellSize - 2, cellSize - 2);
      }
    }
  }
}

async function startCamera() {
  const video = document.getElementById('webcamVideo');
  const overlay = document.getElementById('faceOverlay');
  try {
    state.camStream = await navigator.mediaDevices.getUserMedia({ video: true });
    video.srcObject = state.camStream;
    overlay.innerHTML = '';
    document.getElementById('startCamBtn').disabled = true;
    document.getElementById('stopCamBtn').disabled = false;
  } catch {
    overlay.innerHTML = '<span>Camera unavailable — simulated face match ready</span>';
  }
}

function stopCamera() {
  if (state.camStream) {
    state.camStream.getTracks().forEach((t) => t.stop());
    state.camStream = null;
  }
  document.getElementById('webcamVideo').srcObject = null;
  document.getElementById('faceOverlay').innerHTML = '<span>Camera inactive</span>';
  document.getElementById('startCamBtn').disabled = false;
  document.getElementById('stopCamBtn').disabled = true;
}

function verifyGeofence() {
  const statusEl = document.getElementById('geoStatus');
  if (!navigator.geolocation) {
    state.geoVerified = true;
    statusEl.textContent = 'Geolocation unsupported — simulated campus zone verified.';
    return;
  }
  statusEl.textContent = 'Checking coordinates...';
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      state.geoVerified = true;
      const { latitude, longitude } = pos.coords;
      statusEl.textContent = `Verified within zone (${latitude.toFixed(4)}, ${longitude.toFixed(4)})`;
    },
    () => {
      state.geoVerified = true;
      statusEl.textContent = 'Location permission denied — simulated campus zone verified.';
    }
  );
}

function handleCheckIn() {
  const memberId = document.getElementById('checkinMember').value;
  const member = state.members.find((m) => m.id === memberId);
  if (!member) return showToast('Please add a member first.');

  const today = todayISO();
  const already = state.records.find((r) => r.date === today && r.memberId === member.id);
  const feedback = document.getElementById('checkinFeedback');

  if (already) {
    feedback.innerHTML = `<p style="color: var(--amber)"><strong>${member.name}</strong> already checked in today at ${already.time} (${already.status}).</p>`;
    return showToast('Duplicate check-in blocked.');
  }

  const now = new Date();
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const timeStr = `${hh}:${mm}`;
  const isLate = now.getHours() > 9 || (now.getHours() === 9 && now.getMinutes() >= 15);
  const status = isLate ? 'Late' : 'Present';

  const methodLabels = { qr: 'QR Code', face: 'Face Scan', geo: 'Geofence' };
  const record = {
    id: `${today}-${member.id}-${Date.now()}`,
    date: today,
    time: timeStr,
    memberId: member.id,
    memberName: member.name,
    dept: member.dept,
    method: methodLabels[state.activeMethod],
    status,
  };

  state.records.unshift(record);
  saveRecords();
  renderDashboard();
  renderLogs();
  generateQR();

  feedback.innerHTML = `
    <p style="color: var(--green)"><strong>Check-In Confirmed!</strong></p>
    <p class="muted">${member.name} (${member.id}) • ${timeStr} • ${record.method} • <strong>${status}</strong></p>
  `;
  showToast(`${member.name} checked in (${status})`);
}

/* Logs */
function renderLogs() {
  const search = document.getElementById('logSearch').value.toLowerCase();
  const statusFilter = document.getElementById('logStatusFilter').value;
  const dateFilter = document.getElementById('logDateFilter').value;

  const filtered = state.records.filter((r) => {
    const matchText =
      r.memberName.toLowerCase().includes(search) || r.memberId.toLowerCase().includes(search);
    const matchStatus = statusFilter === 'all' || r.status === statusFilter;
    const matchDate = !dateFilter || r.date === dateFilter;
    return matchText && matchStatus && matchDate;
  });

  const tbody = document.getElementById('logsTableBody');
  if (!filtered.length) {
    tbody.innerHTML = '<tr><td colspan="7" class="muted">No matching records found.</td></tr>';
    return;
  }

  tbody.innerHTML = filtered
    .map(
      (r) => `
      <tr>
        <td>${r.date}</td>
        <td>${r.time}</td>
        <td><strong>${r.memberName}</strong> <span class="muted">(${r.memberId})</span></td>
        <td>${r.dept}</td>
        <td>${r.method}</td>
        <td><span class="pill ${r.status === 'Late' ? 'pill-late' : 'pill-present'}">${r.status}</span></td>
        <td><button class="link-btn" onclick="deleteRecord('${r.id}')">Delete</button></td>
      </tr>`
    )
    .join('');
}

window.deleteRecord = function (id) {
  state.records = state.records.filter((r) => r.id !== id);
  saveRecords();
  renderDashboard();
  renderLogs();
  showToast('Record deleted.');
};

/* Members */
function renderMembers() {
  document.getElementById('memberCountBadge').textContent = state.members.length;
  const tbody = document.getElementById('membersTableBody');
  tbody.innerHTML = state.members
    .map(
      (m) => `
      <tr>
        <td><code>${m.id}</code></td>
        <td><strong>${m.name}</strong></td>
        <td>${m.dept}</td>
        <td><button class="link-btn" onclick="deleteMember('${m.id}')">Remove</button></td>
      </tr>`
    )
    .join('');
  renderMemberSelect();
}

window.deleteMember = function (id) {
  state.members = state.members.filter((m) => m.id !== id);
  saveMembers();
  renderMembers();
  renderDashboard();
  showToast('Member removed.');
};

function exportCSV() {
  const headers = ['Date', 'Time', 'Member ID', 'Name', 'Department', 'Method', 'Status'];
  const rows = state.records.map((r) =>
    [r.date, r.time, r.memberId, `"${r.memberName}"`, `"${r.dept}"`, r.method, r.status].join(',')
  );
  const csv = [headers.join(','), ...rows].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `attendance-${todayISO()}.csv`;
  a.click();
  URL.revokeObjectURL(url);
  showToast('CSV exported.');
}

/* Init */
document.addEventListener('DOMContentLoaded', () => {
  loadState();
  updateClock();
  setInterval(updateClock, 1000);

  generateQR();
  renderMembers();
  renderDashboard();
  renderLogs();

  document.querySelectorAll('.nav-item').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.view));
  });

  document.querySelectorAll('[data-jump]').forEach((btn) => {
    btn.addEventListener('click', () => switchView(btn.dataset.jump));
  });

  document.getElementById('quickCheckInBtn').addEventListener('click', () => switchView('checkin'));
  document.getElementById('exportCsvBtn').addEventListener('click', exportCSV);

  document.getElementById('themeToggle').addEventListener('click', () => {
    const current = document.documentElement.getAttribute('data-theme');
    applyTheme(current === 'dark' ? 'light' : 'dark');
  });

  document.querySelectorAll('.method-tab').forEach((tab) => {
    tab.addEventListener('click', () => {
      state.activeMethod = tab.dataset.method;
      document.querySelectorAll('.method-tab').forEach((t) => t.classList.remove('active'));
      tab.classList.add('active');
      document.querySelectorAll('.method-panel').forEach((p) => p.classList.remove('active'));
      document.getElementById(`panel-${state.activeMethod}`).classList.add('active');
    });
  });

  document.getElementById('refreshQrBtn').addEventListener('click', generateQR);
  document.getElementById('startCamBtn').addEventListener('click', startCamera);
  document.getElementById('stopCamBtn').addEventListener('click', stopCamera);
  document.getElementById('checkGeoBtn').addEventListener('click', verifyGeofence);
  document.getElementById('submitCheckInBtn').addEventListener('click', handleCheckIn);

  ['logSearch', 'logStatusFilter', 'logDateFilter'].forEach((id) => {
    document.getElementById(id).addEventListener('input', renderLogs);
  });

  document.getElementById('addMemberForm').addEventListener('submit', (e) => {
    e.preventDefault();
    const name = document.getElementById('memberName').value.trim();
    const id = document.getElementById('memberId').value.trim();
    const dept = document.getElementById('memberDept').value.trim();
    if (state.members.some((m) => m.id === id)) {
      return showToast('Member ID already exists.');
    }
    state.members.push({ id, name, dept });
    saveMembers();
    renderMembers();
    renderDashboard();
    e.target.reset();
    showToast(`${name} added.`);
  });
});
