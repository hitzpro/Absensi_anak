// --- KONFIGURASI DATA ---
const STORAGE_KEY = 'absensi_app_data_v1';
const STUDENTS_KEY = 'absensi_students_config';
const INFAQ_STATE_KEY = 'absensi_infaq_global_state';

// Data Default (Hanya dipakai saat pertama kali dijalankan)
const DEFAULT_STUDENTS = [
    "Nadifah", "Nabila", "Wawa", "Putri", "Dira",
    "Haidar", "Yasmin", "Sabira", "Zidan", "Ara"
];

// --- STATE MANAGEMENT ---
let currentData = {};
let currentInfaq = {};
let isEditMode = false;
let studentList = []; // Akan diisi dari LocalStorage
let globalInfaqState = {};

// --- INIT ---
document.addEventListener('DOMContentLoaded', () => {
    initStudents();     // Load/Init Data Siswa
    initDatePicker();   // Setup Date Picker
    initInfaqState();
    // Load data hari ini
    const today = new Date().toISOString().split('T')[0];
    loadDataByDate(today);

    // Event Listener Modal (Update list saat modal dibuka)
    const modal = document.getElementById('studentModal');
    modal.addEventListener('show.bs.modal', renderStudentSettings);
});

// FUNGSI BARU: Load Status Kaleng Global
function initInfaqState() {
    const stored = localStorage.getItem(INFAQ_STATE_KEY);
    if (stored) {
        globalInfaqState = JSON.parse(stored);
    } else {
        globalInfaqState = {};
    }
}

// 1. MANAJEMEN SISWA (BARU)
function initStudents() {
    const stored = localStorage.getItem(STUDENTS_KEY);
    if (stored) {
        studentList = JSON.parse(stored);
    } else {
        // Init pertama kali: Convert Array String jadi Object
        studentList = DEFAULT_STUDENTS.map(name => ({ name: name, active: true }));
        saveStudentConfig();
    }
}

function saveStudentConfig() {
    localStorage.setItem(STUDENTS_KEY, JSON.stringify(studentList));
    // Refresh tampilan jika sedang buka halaman input
    const datePicker = document.getElementById('date-picker');
    if(datePicker) loadDataByDate(datePicker.value); 
}

// Render List di Modal Settings dengan tombol Hapus
function renderStudentSettings() {
    const list = document.getElementById('student-settings-list');
    list.innerHTML = '';
    
    if (studentList.length === 0) {
        list.innerHTML = '<div class="text-center text-muted small py-3">Belum ada data siswa.</div>';
        return;
    }

    studentList.forEach((s, index) => {
        // Kita pakai Flexbox: Nama (kiri), Toggle & Hapus (Kanan)
        const item = `
            <div class="list-group-item d-flex justify-content-between align-items-center px-0">
                <span class="fw-bold text-truncate me-2" style="max-width: 180px;">${s.name}</span>
                
                <div class="d-flex align-items-center gap-2">
                    <div class="form-check form-switch m-0">
                        <input class="form-check-input" type="checkbox" 
                               ${s.active ? 'checked' : ''} 
                               onchange="toggleStudentActive(${index})">
                    </div>
                    
                    <button class="btn btn-sm btn-outline-danger border-0 rounded-circle" 
                            onclick="confirmDeleteStudent(${index})">
                        <i class="bi bi-trash"></i>
                    </button>
                </div>
            </div>
        `;
        list.innerHTML += item;
    });
}

// Variabel sementara untuk menyimpan index siswa yang mau dihapus
let pendingDeleteIndex = -1; 

// --- FUNGSI TAMBAH SISWA ---
function addStudent() {
    const input = document.getElementById('new-student-name');
    const name = input.value.trim();
    
    // Validasi sederhana
    if (!name) {
        alert("Nama tidak boleh kosong!");
        return;
    }
    
    // Cek duplikat (opsional)
    const exists = studentList.some(s => s.name.toLowerCase() === name.toLowerCase());
    if (exists) {
        alert("Nama siswa sudah ada!");
        return;
    }

    // Tambahkan ke array
    studentList.push({ name: name, active: true });
    
    // Simpan & Refresh
    saveStudentConfig();
    renderStudentSettings();
    input.value = ''; // Kosongkan input
    input.focus(); // Balikin kursor ke input biar bisa nambah lagi cepet
}

// --- FUNGSI HAPUS SISWA ---

// 1. Munculkan Modal Konfirmasi
function confirmDeleteStudent(index) {
    pendingDeleteIndex = index; // Simpan index siapa yang mau dihapus
    const name = studentList[index].name;
    
    // Set teks di modal
    document.getElementById('del-name-display').innerText = name;
    
    // Tampilkan Modal Bootstrap
    const deleteModal = new bootstrap.Modal(document.getElementById('deleteConfirmModal'));
    deleteModal.show();
}

// 2. Eksekusi Hapus (Dipanggil saat tombol "Hapus" di modal diklik)
function executeDelete() {
    if (pendingDeleteIndex > -1) {
        studentList.splice(pendingDeleteIndex, 1); // Hapus dari array
        saveStudentConfig(); // Simpan ke Local Storage
        renderStudentSettings(); // Refresh list di modal pengaturan
        
        // Sembunyikan Modal
        // (Kita ambil instance modal yang sedang aktif lalu hide)
        const modalEl = document.getElementById('deleteConfirmModal');
        const modalInstance = bootstrap.Modal.getInstance(modalEl);
        modalInstance.hide();
        
        pendingDeleteIndex = -1; // Reset
    }
}

function toggleStudentActive(index) {
    studentList[index].active = !studentList[index].active;
    saveStudentConfig();
}

// 2. LOGIKA TANGGAL & FORM ABSENSI
function initDatePicker() {
    const picker = document.getElementById('date-picker');
    const today = new Date().toISOString().split('T')[0];
    picker.value = today;
    picker.max = today; 

    picker.addEventListener('change', (e) => {
        loadDataByDate(e.target.value);
    });
}

function loadDataByDate(dateString) {
    const history = getHistory();
    const record = history.find(item => item.date === dateString);
    const btnSave = document.getElementById('btn-save');
    const tbody = document.getElementById('attendance-list');
    
    tbody.innerHTML = '';
    unlockForm();
    document.getElementById('locked-message').classList.add('d-none');
    
    currentData = {};

    if (record) {
        // MODE EDIT
        isEditMode = true;
        btnSave.innerHTML = '<i class="bi bi-pencil-square me-2"></i>Update Data';
        document.getElementById('mapel-select').value = record.mapel;
        currentData = record.attendance;
    } else {
        // MODE BARU
        isEditMode = false;
        btnSave.innerHTML = '<i class="bi bi-save me-2"></i>Simpan Data';
        document.getElementById('mapel-select').value = "Tajwid";
        currentData = {};
    }

    // RENDER LOOP
    studentList.forEach((s, index) => {
        // Logika tampilkan siswa (sama seperti sebelumnya)
        if (s.active || currentData.hasOwnProperty(s.name)) {
            const status = currentData[s.name] !== undefined ? currentData[s.name] : 0;
            currentData[s.name] = status;

            // AMBIL DATA INFAQ DARI STATE GLOBAL (Bukan dari history harian)
            // Format data: { "NamaAnak": "2024-01-14" } -> Tanggal ambil
            const takenDate = globalInfaqState[s.name] || null;

            renderRow(tbody, s.name, index, status, takenDate); 
        }
    });
}

// Update Render Row untuk menampilkan Tanggal Ambil
function renderRow(container, name, originalIndex, status, takenDate) {
    // Jika ada takenDate, berarti tombol aktif
    const isActive = takenDate !== null;
    const infaqClass = isActive ? 'active' : '';
    
    // Format tanggal ambil biar cantik (Misal: "12 Jan")
    let dateDisplay = '';
    if (isActive) {
        const d = new Date(takenDate);
        dateDisplay = `<small class="infaq-date-info fw-bold"><i class="bi bi-clock-history me-1"></i>${d.getDate()}/${d.getMonth()+1}</small>`;
    }

    const row = `
        <tr>
            <td class="student-name-col">
                ${name}
                ${dateDisplay} </td>
            
            <td class="text-center align-middle">
                <button type="button" 
                        id="btn-infaq-${name}"
                        class="btn btn-sm btn-infaq rounded-circle ${infaqClass}" 
                        onclick="handleInfaqClick('${name}')">
                    <i class="bi bi-box2-heart-fill"></i>
                </button>
            </td>

            <td class="text-end align-middle">
                <button type="button" 
                        class="btn btn-sm status-btn state-${status}" 
                        onclick="toggleStatus('${name}', this)">
                </button>
            </td>
        </tr>
    `;
    container.innerHTML += row;
}

// Tambahkan fungsi ini di script.js (bisa di bawah toggleStatus)
function toggleInfaq(name) {
    // Kunci jika form disabled
    if (document.getElementById('mapel-select').disabled && !isEditMode) return;

    // Toggle True/False
    currentInfaq[name] = !currentInfaq[name];

    // Update Visual Tombol
    const btn = document.getElementById(`btn-infaq-${name}`);
    if (currentInfaq[name]) {
        btn.classList.add('active');
    } else {
        btn.classList.remove('active');
    }
}

// Ganti fungsi toggleInfaq yang lama dengan ini
function handleInfaqClick(name) {
    // 1. Cek apakah dia sedang bawa kaleng?
    const isHolding = globalInfaqState[name] !== undefined && globalInfaqState[name] !== null;

    if (isHolding) {
        // KASUS A: SUDAH BAWA -> MAU BALIKKIN
        // Munculkan Modal Konfirmasi
        pendingReturnName = name;
        document.getElementById('return-name-display').innerText = name;
        const modal = new bootstrap.Modal(document.getElementById('returnInfaqModal'));
        modal.show();

    } else {
        // KASUS B: BELUM BAWA -> MAU AMBIL
        // Langsung aktifkan (Toggle ON)
        const todayStr = document.getElementById('date-picker').value; // Pakai tanggal yg dipilih
        
        globalInfaqState[name] = todayStr; // Simpan tanggal ambil
        localStorage.setItem(INFAQ_STATE_KEY, JSON.stringify(globalInfaqState));
        
        // Refresh baris ini saja biar UI berubah (atau reload semua)
        loadDataByDate(document.getElementById('date-picker').value);
    }
}

// Fungsi Eksekusi Pengembalian (Dipanggil tombol "Ya" di Modal)
function executeReturnInfaq() {
    if (!pendingReturnName) return;

    const name = pendingReturnName;
    const returnDate = document.getElementById('date-picker').value;

    // 1. Hapus dari State Global (Toggle OFF)
    delete globalInfaqState[name];
    localStorage.setItem(INFAQ_STATE_KEY, JSON.stringify(globalInfaqState));

    // 2. (Opsional) Catat di History hari ini bahwa dia mengembalikan
    // Kita bisa menyimpannya secara "hidden" di object history agar tercatat
    saveReturnHistory(name, returnDate);

    // 3. Tutup Modal & Refresh UI
    const modalEl = document.getElementById('returnInfaqModal');
    const modal = bootstrap.Modal.getInstance(modalEl);
    modal.hide();

    loadDataByDate(returnDate);
    pendingReturnName = "";
}

// Helper untuk mencatat pengembalian di history (agar terekam abadi)
function saveReturnHistory(name, dateString) {
    let history = getHistory();
    let index = history.findIndex(item => item.date === dateString);
    
    // Kita buat struktur baru di history: "returns"
    if (index === -1) {
        // Jika hari ini belum ada data absen, buat baru
        const newData = {
            date: dateString,
            mapel: document.getElementById('mapel-select').value,
            attendance: {}, 
            returns: [name], // <--- Array nama yg balikkin hari ini
            timestamp: new Date().getTime()
        };
        history.push(newData);
    } else {
        // Jika sudah ada, update
        if (!history[index].returns) history[index].returns = [];
        // Cek duplikat biar gak double
        if (!history[index].returns.includes(name)) {
            history[index].returns.push(name);
        }
    }
    
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}


// 3. LOGIKA BUTTON 3-STATE
function toggleStatus(name, btnElement) {
    if (document.getElementById('mapel-select').disabled && !isEditMode) return;

    let currentState = currentData[name];
    let nextState = (currentState + 1) > 2 ? 0 : (currentState + 1);
    
    currentData[name] = nextState;

    btnElement.classList.remove('state-0', 'state-1', 'state-2');
    btnElement.classList.add(`state-${nextState}`);
}

// 4. SIMPAN DATA
function saveAttendance() {
    const mapel = document.getElementById('mapel-select').value;
    const selectedDate = document.getElementById('date-picker').value;
    
    if(!selectedDate) { alert("Pilih tanggal dulu!"); return; }

    let history = getHistory();
    const existingIndex = history.findIndex(item => item.date === selectedDate);

    const newData = {
        date: selectedDate,
        mapel: mapel,
        attendance: { ...currentData },
        infaq: { ...currentInfaq }, // <--- SIMPAN DATA INFAQ DISINI
        timestamp: new Date().getTime()
    };

    if (existingIndex > -1) {
        history[existingIndex] = newData;
    } else {
        history.push(newData);
    }

    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
    showToast();
    
    document.getElementById('btn-save').innerHTML = '<i class="bi bi-pencil-square me-2"></i>Update Data';
}

function getHistory() {
    const data = localStorage.getItem(STORAGE_KEY);
    return data ? JSON.parse(data) : [];
}

// 5. HELPER UI
function lockForm() {
    document.getElementById('mapel-select').disabled = true;
    document.getElementById('btn-save').disabled = true;
    document.getElementById('locked-message').classList.remove('d-none');
    document.querySelectorAll('.status-btn').forEach(b => b.disabled = true);
    // Kunci tombol infaq juga
    document.querySelectorAll('.btn-infaq').forEach(b => b.disabled = true);
}

function unlockForm() {
    document.getElementById('mapel-select').disabled = false;
    document.getElementById('btn-save').disabled = false;
    document.getElementById('locked-message').classList.add('d-none');
    document.querySelectorAll('.status-btn').forEach(b => b.disabled = false);
    // Buka kunci tombol infaq
    document.querySelectorAll('.btn-infaq').forEach(b => b.disabled = false);
}

function showToast() {
    const toastEl = document.getElementById('liveToast');
    const toast = new bootstrap.Toast(toastEl);
    toast.show();
}

// 6. NAVIGASI
function switchTab(tabName) {
    document.querySelectorAll('.nav-btn').forEach(btn => btn.classList.remove('active'));
    event.currentTarget.classList.add('active');

    document.querySelectorAll('section').forEach(sec => sec.classList.add('d-none'));
    const target = document.getElementById(`view-${tabName}`);
    target.classList.remove('d-none');

    if (tabName === 'absensi') {
        const picker = document.getElementById('date-picker');
        loadDataByDate(picker.value);
    } else if (tabName === 'edit') {
        loadEditList();
    } else if (tabName === 'rangkuman') {
        updateFilterOptions();
        loadSummary();
    }
}

// 7. HALAMAN EDIT & SUMMARY (LOGIKA LAMA DISESUAIKAN)
// ... (Bagian Pagination dan PDF sama seperti sebelumnya, tapi loadSummary perlu update dikit)

// --- BAGIAN EDIT LIST (Sama, Copy Paste Function loadEditList dll dr sebelumnya) ---
let currentPage = 1;
const itemsPerPage = 5;

// --- LOGIKA FILTER RIWAYAT ---

function resetHistoryFilter() {
    document.getElementById('history-filter-month').value = '';
    document.getElementById('history-search').value = '';
    loadEditList();
}

function loadEditList() {
    const listContainer = document.getElementById('history-list');
    const paginationContainer = document.getElementById('pagination-container');
    
    // Ambil Filter Values
    const filterMonth = document.getElementById('history-filter-month').value; // Format: "2024-01"
    const searchText = document.getElementById('history-search').value.toLowerCase();

    let history = getHistory();
    
    // 1. FILTERING
    let filteredHistory = history.filter(item => {
        const itemDate = item.date; // "2024-01-20"
        
        // Cek Filter Bulan (Jika ada)
        // startsWith "2024-01" cocok dengan "2024-01-20"
        const matchMonth = filterMonth ? itemDate.startsWith(filterMonth) : true;
        
        // Cek Search Text (Bisa cari tanggal "20", atau cari bulan "Jan")
        // Kita format dulu tanggalnya ke string yg mudah dibaca user
        const displayDate = new Date(itemDate).toLocaleDateString('id-ID', { day: 'numeric', month: 'long', year: 'numeric' }).toLowerCase();
        // Gabungkan juga tanggal mentah "2024-01-20" agar user bisa ketik angka saja
        const searchableString = `${displayDate} ${itemDate}`;
        
        const matchSearch = searchText ? searchableString.includes(searchText) : true;

        return matchMonth && matchSearch;
    });

    // Sort Terbaru
    filteredHistory.sort((a, b) => new Date(b.date) - new Date(a.date));

    // Reset Paginasi jika hasil filter berubah
    // (Agar tidak stuck di page 2 padahal hasil filter cuma 1 page)
    const totalPages = Math.ceil(filteredHistory.length / itemsPerPage);
    if (currentPage > totalPages) currentPage = 1; 

    // 2. RENDER (Sama seperti sebelumnya, tapi pakai filteredHistory)
    if (filteredHistory.length === 0) {
        listContainer.innerHTML = '<div class="text-center text-muted py-5">Data tidak ditemukan.</div>';
        paginationContainer.classList.add('d-none');
        return;
    }

    paginationContainer.classList.toggle('d-none', totalPages <= 1);
    document.getElementById('page-indicator').innerText = `${currentPage} / ${totalPages}`;

    const start = (currentPage - 1) * itemsPerPage;
    const pageItems = filteredHistory.slice(start, start + itemsPerPage);

    listContainer.innerHTML = '';
    pageItems.forEach(item => {
        const dateObj = new Date(item.date);
        const displayDate = dateObj.toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'short' });
        
        let hadir = Object.values(item.attendance).filter(v => v === 1).length;
        let totalSiswaSaatItu = Object.keys(item.attendance).length;

        const itemHtml = `
            <button class="list-group-item list-group-item-action d-flex justify-content-between align-items-center"
                onclick="openEditMode('${item.date}')">
                <div>
                    <div class="fw-bold text-primary">${displayDate}</div>
                    <small class="text-muted">${item.mapel} &bull; Hadir: ${hadir}/${totalSiswaSaatItu}</small>
                </div>
                <i class="bi bi-chevron-right"></i>
            </button>
        `;
        listContainer.innerHTML += itemHtml;
    });
}

function changePage(d) { /* Logika sama seperti sebelumnya */ 
    const history = getHistory();
    const totalPages = Math.ceil(history.length / itemsPerPage);
    let newPage = currentPage + d;
    if (newPage > 0 && newPage <= totalPages) { currentPage = newPage; loadEditList(); }
}

function openEditMode(dateString) {
    switchTab('absensi');
    // Cari tombol nav absensi dan set active manual karena kita loncat tab via JS
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    document.querySelector('.nav-btn[onclick*="absensi"]').classList.add('active');

    const picker = document.getElementById('date-picker');
    picker.value = dateString;
    loadDataByDate(dateString);
}

// --- BAGIAN SUMMARY (Perlu Update agar siswa non-aktif tetap muncul jika punya data) ---
function updateFilterOptions() {
    /* Logika sama seperti sebelumnya, Copy Paste saja */
    const history = getHistory();
    const filterSelect = document.getElementById('filter-month');
    const currentVal = filterSelect.value;
    filterSelect.innerHTML = '<option value="all">Semua Bulan</option>';
    if (history.length === 0) return;
    const uniqueMonths = new Set();
    history.forEach(item => uniqueMonths.add(item.date.substring(0, 7)));
    Array.from(uniqueMonths).sort().reverse().forEach(monthKey => {
        const [year, month] = monthKey.split('-');
        const dateObj = new Date(year, month - 1); 
        filterSelect.innerHTML += `<option value="${monthKey}">${dateObj.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' })}</option>`;
    });
    if ([...filterSelect.options].some(o => o.value === currentVal)) filterSelect.value = currentVal;
}

function loadSummary() {
    const history = getHistory();
    const filterValue = document.getElementById('filter-month').value;
    const tbody = document.getElementById('summary-list');
    const titlePrint = document.getElementById('summary-title-print');
    
    tbody.innerHTML = '';

    const filteredHistory = history.filter(item => {
        if (filterValue === 'all') return true;
        return item.date.startsWith(filterValue);
    });

    if (filterValue === 'all') titlePrint.innerText = "Laporan Absensi (Semua Periode)";
    else {
        const selText = document.getElementById('filter-month').options[document.getElementById('filter-month').selectedIndex].text;
        titlePrint.innerText = `Laporan Absensi - ${selText}`;
    }

    // LOGIKA REKAP PINTAR:
    // Kita harus menampilkan semua siswa yang PERNAH ada di filteredHistory,
    // ATAU yang sedang aktif sekarang.
    
    let summary = {};
    
    // 1. Masukkan siswa aktif saat ini sebagai base
    studentList.forEach(s => {
        summary[s.name] = { H: 0, I: 0, A: 0, isActive: s.active };
    });

    // 2. Loop history untuk hitung, sekaligus nambahin siswa "hantu" (yg udah dihapus/nonaktif tapi punya data)
    filteredHistory.forEach(record => {
        Object.keys(record.attendance).forEach(name => {
            // Jika nama ini belum ada di summary (misal siswa lama yg udah dinonaktifkan di menu settings)
            if (!summary[name]) {
                summary[name] = { H: 0, I: 0, A: 0, isActive: false }; // Default inactive
            }
            
            const status = record.attendance[name];
            if (status === 1) summary[name].H++;
            else if (status === 2) summary[name].I++;
            else summary[name].A++; 
        });
    });

    // Render Table
    // Kita filter: Hanya tampilkan jika dia Active ATAU (kalau tidak active) dia punya data H/I/A > 0
    Object.keys(summary).sort().forEach(name => {
        const data = summary[name];
        const hasData = (data.H + data.I + data.A) > 0;

        if (data.isActive || hasData) {
            // Tanda visual untuk siswa non-aktif
            const nameDisplay = data.isActive ? name : `${name} <span class="badge bg-secondary" style="font-size:0.6em">Non-Aktif</span>`;
            
            const row = `
                <tr>
                    <td class="text-start fw-bold">${nameDisplay}</td>
                    <td>${data.H}</td>
                    <td>${data.I}</td>
                    <td>${data.A}</td>
                </tr>
            `;
            tbody.innerHTML += row;
        }
    });
}

// --- LOGIKA DOWNLOAD & HAPUS ---

function confirmDownloadPDF() {
    const filterVal = document.getElementById('filter-month').value;
    
    // Validasi: Tidak boleh "Semua Bulan" jika ingin fitur hapus
    // Karena bahaya kalau hapus semua data sekaligus
    if (filterVal === 'all') {
        alert("Silakan pilih Bulan spesifik terlebih dahulu untuk mendownload dan mereset data.");
        return;
    }

    // Set Text di Modal
    const selText = document.getElementById('filter-month').options[document.getElementById('filter-month').selectedIndex].text;
    document.getElementById('download-month-name').innerText = selText;
    
    // Uncheck checkbox delete by default (Safety First)
    document.getElementById('check-delete-data').checked = false;

    // Show Modal
    const modal = new bootstrap.Modal(document.getElementById('downloadConfirmModal'));
    modal.show();
}

function executeDownloadProcess() {
    const element = document.getElementById('summary-table-container');
    const titleEl = document.getElementById('summary-title-print');
    const filterVal = document.getElementById('filter-month').value;
    const shouldDelete = document.getElementById('check-delete-data').checked;

    // 1. Generate PDF
    titleEl.classList.remove('d-none'); // Munculkan judul
    
    const opt = {
        margin: 0.5,
        filename: `Rekap_${filterVal}.pdf`,
        image: { type: 'jpeg', quality: 0.98 },
        html2canvas: { scale: 2 },
        jsPDF: { unit: 'in', format: 'letter', orientation: 'portrait' }
    };

    // Gunakan Promise chain agar Hapus data dilakukan SETELAH PDF jadi
    html2pdf().set(opt).from(element).save()
        .then(() => {
            titleEl.classList.add('d-none'); // Sembunyikan judul
            
            // 2. Cek apakah user mau hapus data?
            if (shouldDelete) {
                deleteDataByMonth(filterVal);
            }

            // Tutup Modal
            const modalEl = document.getElementById('downloadConfirmModal');
            const modalInstance = bootstrap.Modal.getInstance(modalEl);
            modalInstance.hide();
        })
        .catch(err => {
            console.error("Gagal download PDF", err);
            alert("Terjadi kesalahan saat membuat PDF. Data TIDAK dihapus.");
            titleEl.classList.add('d-none');
        });
}

function deleteDataByMonth(monthKey) {
    let history = getHistory();
    const initialCount = history.length;
    
    // Filter: Simpan data yang TIDAK diawali bulan yang dipilih
    // (Alias: Hapus data yang diawali bulan tsb)
    const newHistory = history.filter(item => !item.date.startsWith(monthKey));
    
    const deletedCount = initialCount - newHistory.length;

    if (deletedCount > 0) {
        // Simpan Data Baru
        localStorage.setItem(STORAGE_KEY, JSON.stringify(newHistory));
        
        // Refresh UI
        updateFilterOptions(); // Update dropdown bulan (bulan yg dihapus bakal ilang)
        loadSummary(); // Tabel jadi kosong
        
        // Pindah ke tab Edit/Riwayat (Opsional, biar keliatan datanya ilang)
        // Atau cukup kasih notif
        alert(`Berhasil! PDF tersimpan.\n${deletedCount} data absensi bulan ini telah dihapus dari memori.`);
    } else {
        alert("PDF tersimpan. Tidak ada data yang dihapus (Data bulan ini mungkin sudah kosong).");
    }
}