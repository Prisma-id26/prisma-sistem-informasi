import React, { useState, useEffect, useRef } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import api from '../../api'; 
import { 
  Search, Eye, Plus, FileSpreadsheet, Calendar, MapPin, 
  UserCheck, ListTodo, Users, 
  Wrench, X, Loader2, AlertTriangle, CheckCircle2, Clock, Filter, Edit3, Trash2, FileBox, Sparkles, ChevronLeft, ChevronRight, ArrowUpDown, Download, Upload
} from 'lucide-react';

let cachedLaporan = null;

const getCurrentUserKey = () => {
  try {
    const userDataStr = localStorage.getItem('user_data');
    if (userDataStr) {
      const u = JSON.parse(userDataStr);
      return u.id ? `user_${u.id}` : (u.email ? `email_${u.email}` : (u.role || 'guest'));
    }
  } catch {}
  return 'guest_user';
};

export default function LaporanList() {
  const navigate = useNavigate();
  
  const [laporanList, setLaporanList] = useState(() => {
    if (cachedLaporan && cachedLaporan.length > 0) return cachedLaporan;
    try {
      const saved = sessionStorage.getItem('cached_laporan_list');
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });

  const [isLoading, setIsLoading] = useState(() => {
    if (cachedLaporan && cachedLaporan.length > 0) return false;
    try {
      const saved = sessionStorage.getItem('cached_laporan_list');
      return !(saved && JSON.parse(saved).length > 0);
    } catch { return true; }
  });

  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    document.title = "Prisma Group - Daftar Laporan";
  }, []);

  const [viewedReports, setViewedReports] = useState(() => {
    try {
      const key = `viewed_reports_${getCurrentUserKey()}`;
      const saved = localStorage.getItem(key);
      return saved ? JSON.parse(saved) : [];
    } catch { return []; }
  });
  
  const [searchQuery, setSearchQuery] = useState('');
  const [showFilter, setShowFilter] = useState(false);
  
  // PERBAIKAN: Menambahkan state filter "Tahun" dan sortir "Urutan"
  const [filters, setFilters] = useState({ 
    status: 'Semua', 
    startDate: '', 
    endDate: '',
    tahun: 'Semua', 
    proyek: 'Semua',
    urutan: 'Terbaru' 
  });
  
  const filterRef = useRef(null);

  const [isEditMode, setIsEditMode] = useState(false);
  const [deleteConfig, setDeleteConfig] = useState({ show: false, id: null, name: '' });
  const [stagedDeletions, setStagedDeletions] = useState([]);
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const [userRole, setUserRole] = useState('Tamu');

  const [currentPage, setCurrentPage] = useState(1);
  const itemsPerPage = 20;

  useEffect(() => {
    const userDataStr = localStorage.getItem('user_data');
    if (userDataStr) {
      try {
        const user = JSON.parse(userDataStr);
        setUserRole(user.role || 'Tamu');
      } catch (error) {}
    }
  }, []);

  const canCreateData = ['Administrator', 'Team Leader', 'Pengawas Lapangan'].includes(userRole);
  const isGuest = userRole === 'Tamu';

  const isReportNew = (lap) => {
    const createdAt = lap.originalData?.created_at || lap.created_at;
    if (!createdAt) return false;
    const diffDays = (new Date() - new Date(createdAt)) / (1000 * 60 * 60 * 24);
    const isRecent = diffDays <= 3;
    const isAlreadyViewed = viewedReports.includes(lap.id);
    return isRecent && !isAlreadyViewed;
  };

  const handleOpenReportData = (laporan) => {
    const userKey = getCurrentUserKey();
    const updated = Array.from(new Set([...viewedReports, laporan.id]));
    setViewedReports(updated);
    try {
      localStorage.setItem(`viewed_reports_${userKey}`, JSON.stringify(updated));
    } catch {}
  };

  const fetchLaporan = async (silent = false) => {
    if (!silent) setIsLoading(true);
    setErrorMsg('');
    try {
      const response = await api.get('/daily-reports');
      
      const formattedData = response.data.data.map(l => {
        const formatTgl = l.tanggal.replace(/-/g, '');
        const formatId = l.id.toString().padStart(3, '0');
        
        // Ekstrak Tahun dari tanggal (Contoh: "2026-10-24" -> "2026")
        const tahunLaporan = l.tanggal ? l.tanggal.split('-')[0] : new Date(l.created_at).getFullYear().toString();
        
        return {
          id: l.id,
          nomorLaporan: `LAP/${formatTgl}/${formatId}`,
          status: l.status || 'pending', 
          tanggalPengawasan: l.tanggal, 
          tahun: tahunLaporan, // Data baru untuk Filter & Tag
          namaPengawas: l.pengawas,
          namaProyek: l.project ? l.project.nama_proyek : 'Proyek Tidak Diketahui',
          lokasi: l.lokasi,
          kegiatan: l.activities ? l.activities.map(a => a.uraian) : [],
          personil: l.personnels || [],
          peralatan: l.equipments || [],
          cuaca: l.cuaca || '-', 
          created_at: l.created_at,
          originalData: l 
        };
      });
      
      setLaporanList(formattedData);
      cachedLaporan = formattedData;
      try { sessionStorage.setItem('cached_laporan_list', JSON.stringify(formattedData)); } catch {}
    } catch (error) {
      console.error("Error fetching laporan:", error);
      setErrorMsg('Gagal memuat data laporan harian. Pastikan server terhubung.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const hasCache = (cachedLaporan && cachedLaporan.length > 0) || (() => {
      try {
        const saved = sessionStorage.getItem('cached_laporan_list');
        return saved && JSON.parse(saved).length > 0;
      } catch { return false; }
    })();

    fetchLaporan(hasCache);

    const handleClickOutside = (event) => {
      if (filterRef.current && !filterRef.current.contains(event.target)) setShowFilter(false);
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const confirmDelete = (e, id, name) => {
    e.stopPropagation();
    setDeleteConfig({ show: true, id, name });
  };

  const executeDraftDelete = () => {
    setStagedDeletions(prev => [...prev, deleteConfig.id]);
    setDeleteConfig({ show: false, id: null, name: '' });
  };

  const handleSelesaiEdit = async () => {
    if (stagedDeletions.length === 0) {
      setIsEditMode(false);
      return;
    }

    setIsSavingEdit(true);
    try {
      await Promise.all(stagedDeletions.map(id => api.delete(`/daily-reports/${id}`)));
      setStagedDeletions([]); 
      cachedLaporan = null;
      try { sessionStorage.removeItem('cached_laporan_list'); } catch {}
      await fetchLaporan(false); 
      setIsEditMode(false); 
    } catch (error) {
      alert('Beberapa laporan gagal dihapus. Pastikan koneksi server stabil.');
      setStagedDeletions([]);
      await fetchLaporan(false);
      setIsEditMode(false);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleBatalEdit = () => {
    setStagedDeletions([]);
    setIsEditMode(false);
  };

  const [pdfProgress, setPdfProgress] = useState('');

  const handleDownloadSemuaPdf = async () => {
    const ids = sortedLaporan.map(l => l.id);
    const ukuran = 50; // batas per file ZIP, sama dengan validasi di backend
    const totalBagian = Math.ceil(ids.length / ukuran);
    if (!window.confirm(`Download ${ids.length} laporan sebagai PDF (${totalBagian} file ZIP)?`)) return;

    try {
      for (let i = 0; i < totalBagian; i++) {
        setPdfProgress(`${i + 1}/${totalBagian}`);
        const response = await api.post(
          '/daily-reports/export/zip',
          { ids: ids.slice(i * ukuran, (i + 1) * ukuran) },
          { responseType: 'blob' }
        );
        const url = window.URL.createObjectURL(response.data);
        const link = document.createElement('a');
        link.href = url;
        link.download = totalBagian > 1 ? `Laporan_Harian_bagian_${i + 1}.zip` : 'Laporan_Harian.zip';
        document.body.appendChild(link);
        link.click();
        link.remove();
        window.URL.revokeObjectURL(url);
      }
    } catch (error) {
      alert('Gagal mengunduh PDF laporan. Coba persempit filternya.');
    } finally {
      setPdfProgress('');
    }
  };

  const [importProgress, setImportProgress] = useState('');

  const [showImportModal, setShowImportModal] = useState(false);
  const [templateProjects, setTemplateProjects] = useState([]);
  const [templateProjectId, setTemplateProjectId] = useState('');
  const [isDownloadingTemplate, setIsDownloadingTemplate] = useState(false);

  const openImportModal = () => {
    setShowImportModal(true);
    api.get('/projects-active-report')
      .then(res => setTemplateProjects(res.data?.data || []))
      .catch(() => window.alert('Gagal memuat daftar proyek.'));
  };

  const handleDownloadTemplate = async () => {
    setIsDownloadingTemplate(true);
    try {
      const response = await api.get(`/daily-reports/template/${templateProjectId}`, { responseType: 'blob' });
      const url = window.URL.createObjectURL(response.data);
      const link = document.createElement('a');
      link.href = url;
      link.download = 'Template_Laporan_Harian.xlsx';
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.URL.revokeObjectURL(url);
    } catch (error) {
      window.alert('Gagal mengunduh template.');
    } finally {
      setIsDownloadingTemplate(false);
    }
  };

  const handleImportExcel = async (e) => {
    setShowImportModal(false);
    const files = Array.from(e.target.files);
    e.target.value = ''; // agar file yang sama bisa dipilih lagi
    if (files.length === 0) return;

    const berhasil = [];
    const gagal = [];
    for (let i = 0; i < files.length; i++) {
      setImportProgress(`${i + 1}/${files.length}`);
      const formData = new FormData();
      formData.append('file', files[i]);
      try {
        const response = await api.post('/daily-reports/import', formData, { headers: { 'Content-Type': 'multipart/form-data' } });
        berhasil.push(response.data.data.id);
      } catch (error) {
        gagal.push(`${files[i].name}: ${error.response?.data?.message || 'Gagal diimpor.'}`);
      }
    }
    setImportProgress('');

    let pesan = `${berhasil.length} laporan berhasil diimpor.`;
    if (berhasil.length > 0) pesan += '\nUraian pekerjaan belum diisi, lengkapi lewat Edit sebelum diverifikasi.';
    if (gagal.length > 0) pesan += `\n\nGagal:\n${gagal.join('\n')}`;
    window.alert(pesan);

    if (files.length === 1 && berhasil.length === 1) navigate(`/laporan/${berhasil[0]}`);
    else if (berhasil.length > 0) window.location.reload();
  };

  const hitungTotal = (arrayData) => {
    return arrayData.reduce((total, item) => total + (Number(item.jumlah) || 0), 0);
  };

  const handleFilterChange = (key, value) => setFilters(prev => ({ ...prev, [key]: value }));
  const clearFilter = (key) => {
    if (key === 'tanggal') {
      setFilters(prev => ({ ...prev, startDate: '', endDate: '' }));
    } else if (key === 'Semua') {
      // Tombol Reset Semua
      setFilters({ status: 'Semua', startDate: '', endDate: '', tahun: 'Semua', proyek: 'Semua', urutan: 'Terbaru' });
    } else {
      setFilters(prev => ({ ...prev, [key]: key === 'urutan' ? 'Terbaru' : 'Semua' }));
    }
  };

  // Kumpulkan tahun yang tersedia dari daftar laporan (untuk dropdown filter)
  const availableYears = [...new Set(laporanList.map(l => l.tahun))].sort((a, b) => b - a);

  // Daftar proyek diambil dari laporan yang ada, dibedakan per ID proyek
  const availableProjects = [...new Map(
    laporanList.map(l => [String(l.originalData?.project_id), l.namaProyek])
  )].sort((a, b) => a[1].localeCompare(b[1]));

  const filteredLaporan = laporanList.filter(l => {
    const query = searchQuery.toLowerCase();
    const matchSearch = 
      l.namaProyek.toLowerCase().includes(query) ||
      l.nomorLaporan.toLowerCase().includes(query) ||
      l.namaPengawas.toLowerCase().includes(query) ||
      l.lokasi.toLowerCase().includes(query);
    
    const computedStatus = (isGuest && l.status === 'rejected') ? 'pending' : l.status;
    const matchStatus = filters.status === 'Semua' || computedStatus === filters.status;
    
    const matchTahun = filters.tahun === 'Semua' || l.tahun === filters.tahun;

    const matchProyek = filters.proyek === 'Semua' || String(l.originalData?.project_id) === filters.proyek;

    let matchTanggal = true;
    if (l.tanggalPengawasan) {
      if (filters.startDate && l.tanggalPengawasan < filters.startDate) matchTanggal = false;
      if (filters.endDate && l.tanggalPengawasan > filters.endDate) matchTanggal = false;
    }
    
    return matchSearch && matchStatus && matchTahun && matchProyek && matchTanggal;
  });

  const visibleLaporan = filteredLaporan.filter(l => !stagedDeletions.includes(l.id));

  const sortedLaporan = [...visibleLaporan].sort((a, b) => {
    const isNewA = isReportNew(a);
    const isNewB = isReportNew(b);

    // Laporan baru (NEW) selalu di atas, terlepas dari filter Terbaru/Terlama
    if (isNewA && !isNewB) return -1;
    if (!isNewA && isNewB) return 1;

    const dateA = new Date(a.tanggalPengawasan || a.created_at || 0);
    const dateB = new Date(b.tanggalPengawasan || b.created_at || 0);
    
    // Logika Pengurutan berdasarkan Filter Urutan
    if (filters.urutan === 'Terlama') {
      return dateA - dateB; // ASC (Lama ke Baru)
    }
    return dateB - dateA; // DESC (Baru ke Lama) - Default
  });

  const totalPages = Math.ceil(sortedLaporan.length / itemsPerPage) || 1;
  const startIndex = (currentPage - 1) * itemsPerPage;
  const currentItems = sortedLaporan.slice(startIndex, startIndex + itemsPerPage);

  useEffect(() => {
    setCurrentPage(1);
  }, [searchQuery, filters]);

  const getStatusStyles = (status) => {
    if (status === 'approved') return "bg-emerald-50 text-emerald-600 border-emerald-200 dark:bg-emerald-500/10 dark:text-emerald-400 dark:border-emerald-500/30";
    if (status === 'rejected') return "bg-rose-50 text-rose-600 border-rose-200 dark:bg-rose-500/10 dark:text-rose-400 dark:border-rose-500/30";
    return "bg-amber-50 text-amber-600 border-amber-200 dark:bg-amber-500/10 dark:text-amber-400 dark:border-amber-500/30"; 
  };

  const getStatusText = (status) => {
    if (status === 'approved') return "Disetujui";
    if (status === 'rejected') return "Ditolak";
    return "Pending";
  };

  const statusOptions = [
    { value: 'Semua', label: 'Semua Status' },
    { value: 'pending', label: 'Pending' },
    { value: 'approved', label: 'Disetujui' },
    ...(isGuest ? [] : [{ value: 'rejected', label: 'Ditolak' }])
  ];

  const orderOptions = [
    { value: 'Terbaru', label: 'Terbaru (Bulan Ini)' },
    { value: 'Terlama', label: 'Terlama (Awal Proyek)' }
  ];

  return (
    <div className="space-y-6 w-full relative pb-20">
      
      <style>{`
        .custom-scrollbar::-webkit-scrollbar { height: 6px; width: 6px; }
        .custom-scrollbar::-webkit-scrollbar-track { background: transparent; }
        .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #cbd5e1; border-radius: 10px; }
        .dark .custom-scrollbar::-webkit-scrollbar-thumb { background-color: #475569; }
        .custom-scrollbar::-webkit-scrollbar-thumb:hover { background-color: #f59e0b; cursor: pointer;}
      `}</style>

      {/* TOP ACTION BAR */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-extrabold text-slate-800 dark:text-white tracking-wide flex items-center gap-2">
            Daftar Laporan
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">Monitor dan kelola entri laporan pengawasan harian Anda.</p>
        </div>
        
        <div className="flex flex-wrap md:flex-nowrap items-center gap-2 sm:gap-3 w-full md:w-auto">
          
          <div className="relative flex-1 md:flex-none min-w-[140px] shadow-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input 
              type="text" 
              placeholder="Cari laporan..." 
              value={searchQuery} 
              disabled={isLoading && laporanList.length === 0}
              onChange={(e) => setSearchQuery(e.target.value)} 
              className="w-full md:w-56 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700/60 text-xs text-slate-800 dark:text-white pl-9 pr-4 py-2.5 md:py-2 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500 transition-colors disabled:opacity-50 disabled:cursor-not-allowed" 
            />
          </div>

          <div className="relative" ref={filterRef}>
            <button 
              disabled={isLoading && laporanList.length === 0}
              onClick={() => setShowFilter(!showFilter)} 
              className={`flex items-center gap-2 p-2.5 md:px-3.5 md:py-2 rounded-xl text-xs font-bold border transition-all shadow-sm disabled:opacity-50 disabled:cursor-not-allowed ${
                showFilter || filters.status !== 'Semua' || filters.tahun !== 'Semua' || filters.proyek !== 'Semua' || filters.urutan !== 'Terbaru' || filters.startDate || filters.endDate 
                  ? 'bg-purple-50 dark:bg-purple-500/10 border-purple-300 dark:border-purple-500/30 text-purple-600 dark:text-purple-400' 
                  : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700/80 text-slate-600 dark:text-slate-300 hover:bg-purple-50 dark:hover:bg-purple-500/10 hover:text-purple-600 dark:hover:text-purple-400 hover:border-purple-200 dark:hover:border-purple-500/30'
              }`}
            >
              <Filter className="w-4 h-4 text-purple-500 dark:text-purple-400" /> 
              <span className="hidden sm:inline">Filter</span>
            </button>

            {/* POPUP FILTER UPDATE */}
            {showFilter && (
              <div className="absolute right-0 top-full mt-2 w-[340px] sm:w-[380px] bg-white dark:bg-slate-800 rounded-2xl shadow-xl border border-slate-200 dark:border-slate-700 p-5 z-50 animate-fade-in">
                <h4 className="text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider mb-4 border-b border-slate-100 dark:border-slate-700/60 pb-2">Opsi Filter & Sortir</h4>
                
                <div className="space-y-4">
                  {/* Grid 2 Kolom untuk Sortir & Tahun */}
                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1"><ArrowUpDown className="w-3 h-3"/> Urutkan Berdasarkan</label>
                      <select 
                        value={filters.urutan} 
                        onChange={(e) => handleFilterChange('urutan', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                      >
                        {orderOptions.map(opt => <option key={opt.value} value={opt.value}>{opt.label}</option>)}
                      </select>
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2 flex items-center gap-1"><Calendar className="w-3 h-3"/> Tahun Laporan</label>
                      <select 
                        value={filters.tahun} 
                        onChange={(e) => handleFilterChange('tahun', e.target.value)}
                        className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                      >
                        <option value="Semua">Semua Tahun</option>
                        {availableYears.map(year => <option key={year} value={year}>{year}</option>)}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2 block">Pilih Proyek</label>
                    <select
                      value={filters.proyek}
                      onChange={(e) => handleFilterChange('proyek', e.target.value)}
                      className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 focus:ring-2 focus:ring-amber-500 outline-none"
                    >
                      <option value="Semua">Semua Proyek</option>
                      {availableProjects.map(([id, nama]) => <option key={id} value={id}>{nama}</option>)}
                    </select>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2 block">Pilih Status Laporan</label>
                    <div className="flex flex-wrap gap-2">
                      {statusOptions.map(opt => {
                        const isActive = filters.status === opt.value;
                        return (
                          <button 
                            key={opt.value}
                            onClick={() => handleFilterChange('status', opt.value)}
                            className={`px-3 py-1.5 rounded-lg text-[11px] font-bold transition-all shadow-sm border ${
                              isActive 
                                ? 'bg-amber-500 text-white border-amber-600' 
                                : 'bg-slate-50 dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-700'
                            }`}
                          >
                            {opt.label}
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div>
                    <label className="text-[10px] font-semibold text-slate-400 uppercase tracking-wider mb-2 block">Cari Rentang Tanggal Khusus</label>
                    <div className="flex items-center gap-2">
                      <input 
                        type="date" 
                        value={filters.startDate} 
                        onChange={(e) => handleFilterChange('startDate', e.target.value)} 
                        className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-800 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none [color-scheme:light_dark]" 
                      />
                      <span className="text-slate-400 text-[10px] font-bold">s/d</span>
                      <input 
                        type="date" 
                        value={filters.endDate} 
                        onChange={(e) => handleFilterChange('endDate', e.target.value)} 
                        className="flex-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] text-slate-800 dark:text-white focus:ring-2 focus:ring-amber-500 outline-none [color-scheme:light_dark]" 
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 dark:border-slate-700 flex justify-end">
                  <button onClick={() => { clearFilter('Semua'); setShowFilter(false); }} className="text-[10px] font-bold text-slate-500 hover:text-slate-700 dark:hover:text-white transition-colors">Reset Semua Filter</button>
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadSemuaPdf} aria-label="Download PDF" title="Download PDF"
            disabled={pdfProgress !== '' || isEditMode || sortedLaporan.length === 0}
            className="flex items-center justify-center gap-1.5 p-2.5 md:px-3.5 md:py-2 bg-white dark:bg-slate-800 hover:bg-emerald-50 dark:hover:bg-emerald-500/10 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all shadow-sm whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {pdfProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4 text-emerald-500" />}
            <span className="hidden sm:inline">{pdfProgress ? `Membuat PDF ${pdfProgress}` : 'Download PDF'}</span>
          </button>

          {canCreateData && (
            <button
              type="button"
              onClick={openImportModal} aria-label="Import Excel" title="Import Excel"
              disabled={importProgress !== '' || isEditMode}
              className="flex items-center justify-center gap-1.5 p-2.5 md:px-3.5 md:py-2 bg-white dark:bg-slate-800 hover:bg-sky-50 dark:hover:bg-sky-500/10 border border-slate-200 dark:border-slate-700/80 text-slate-700 dark:text-slate-300 text-xs font-bold rounded-xl transition-all shadow-sm whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {importProgress ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4 text-sky-500" />}
              <span className="hidden sm:inline">{importProgress ? `Mengimpor ${importProgress}` : 'Import Excel'}</span>
            </button>
          )}

          {canCreateData && (
            <div className="flex items-center gap-2 w-full sm:w-auto mt-2 sm:mt-0">
              {isEditMode ? (
                <>
                  <button onClick={handleBatalEdit} disabled={isSavingEdit || isLoading} className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 md:py-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 dark:hover:bg-slate-600 text-slate-700 dark:text-slate-200 text-xs font-bold rounded-xl transition-all shadow-sm whitespace-nowrap border border-slate-300 dark:border-slate-600 disabled:opacity-50 disabled:cursor-not-allowed">
                    <X className="w-4 h-4 text-slate-500" /> Batal
                  </button>
                  <button onClick={handleSelesaiEdit} disabled={isSavingEdit || isLoading} className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 md:py-2 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl transition-all shadow-sm whitespace-nowrap disabled:opacity-50 border border-rose-700 disabled:cursor-not-allowed">
                    {isSavingEdit ? <Loader2 className="w-4 h-4 animate-spin text-white" /> : <CheckCircle2 className="w-4 h-4 text-white" />} 
                    {isSavingEdit ? 'Menyimpan...' : 'Hapus'}
                  </button>
                </>
              ) : (
                <button 
                  onClick={() => setIsEditMode(true)} 
                  disabled={isLoading && laporanList.length === 0} 
                  className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 px-3.5 py-2.5 md:py-2 bg-white dark:bg-slate-800 hover:bg-blue-50 dark:hover:bg-blue-500/10 border border-slate-200 dark:border-slate-700/80 hover:border-blue-300 dark:hover:border-blue-500/40 shadow-sm text-slate-700 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 text-xs font-bold rounded-xl transition-all whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  <Edit3 className="w-4 h-4 text-blue-500 dark:text-blue-400" /> Edit
                </button>
              )}

              <button 
                onClick={() => navigate('/laporan/input')} 
                disabled={isEditMode || (isLoading && laporanList.length === 0)} 
                className="flex-1 sm:flex-none flex items-center justify-center gap-1.5 bg-amber-500 hover:bg-amber-600 text-white dark:text-slate-950 font-bold text-xs px-3.5 py-2.5 md:py-2 rounded-xl transition-all shadow-md active:scale-95 whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <Plus className="w-4 h-4" /> <span>Buat Laporan</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* FILTER ACTIVE BADGES */}
      {(filters.status !== 'Semua' || filters.tahun !== 'Semua' || filters.proyek !== 'Semua' || filters.urutan !== 'Terbaru' || filters.startDate || filters.endDate) && (
        <div className="flex flex-wrap gap-2 animate-fade-in -mt-2">
          {filters.urutan !== 'Terbaru' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 text-[10px] font-bold rounded-lg border border-slate-200 dark:border-slate-700">
              <ArrowUpDown className="w-3 h-3"/> Urut: {filters.urutan}
              <button onClick={() => clearFilter('urutan')} className="hover:bg-slate-200 dark:hover:bg-slate-700 p-0.5 rounded-full transition-colors"><X className="w-3 h-3"/></button>
            </span>
          )}
          {filters.tahun !== 'Semua' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 text-[10px] font-bold rounded-lg border border-indigo-200 dark:border-indigo-500/20">
              Tahun: {filters.tahun}
              <button onClick={() => clearFilter('tahun')} className="hover:bg-indigo-200 dark:hover:bg-indigo-500/30 p-0.5 rounded-full transition-colors"><X className="w-3 h-3"/></button>
            </span>
          )}
          {filters.proyek !== 'Semua' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-50 dark:bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-bold rounded-lg border border-emerald-200 dark:border-emerald-500/20">
              Proyek: {availableProjects.find(([id]) => id === filters.proyek)?.[1]}
              <button onClick={() => clearFilter('proyek')} className="hover:bg-emerald-200 dark:hover:bg-emerald-500/30 p-0.5 rounded-full transition-colors"><X className="w-3 h-3"/></button>
            </span>
          )}
          {filters.status !== 'Semua' && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-amber-50 dark:bg-amber-500/10 text-amber-600 dark:text-amber-500 text-[10px] font-bold rounded-lg border border-amber-200 dark:border-amber-500/20">
              {getStatusText(filters.status)}
              <button onClick={() => clearFilter('status')} className="hover:bg-amber-200 dark:hover:bg-amber-500/30 p-0.5 rounded-full transition-colors"><X className="w-3 h-3"/></button>
            </span>
          )}
          {(filters.startDate || filters.endDate) && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-blue-50 dark:bg-blue-500/10 text-blue-600 dark:text-blue-400 text-[10px] font-bold rounded-lg border border-blue-200 dark:border-blue-500/20">
              {filters.startDate || 'Awal'} s/d {filters.endDate || 'Akhir'}
              <button onClick={() => clearFilter('tanggal')} className="hover:bg-blue-200 dark:hover:bg-blue-500/30 p-0.5 rounded-full transition-colors"><X className="w-3 h-3"/></button>
            </span>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="p-4 bg-rose-50 dark:bg-rose-500/10 border border-rose-200 dark:border-rose-500/20 rounded-xl flex items-center gap-2 text-rose-600 dark:text-rose-400 text-xs font-medium animate-fade-in">
          <AlertTriangle className="w-4 h-4 shrink-0 text-rose-500" /><span>{errorMsg}</span>
        </div>
      )}

      {isLoading && laporanList.length === 0 ? (
        <div className="flex flex-col items-center justify-center min-h-[50vh] w-full bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-2xl shadow-sm animate-fade-in">
          <Loader2 className="w-10 h-10 text-amber-500 animate-spin mb-4" />
          <p className="text-sm font-medium text-slate-500 dark:text-slate-400">Memuat data laporan...</p>
        </div>
      ) : (
        <>
          {/* TAMPILAN MOBILE (KARTU) */}
          <div className="block md:hidden space-y-4">
            {currentItems.length > 0 ? (
              currentItems.map((laporan) => {
                const totalPersonil = hitungTotal(laporan.personil);
                const totalAlat = hitungTotal(laporan.peralatan);
                const finalStatus = (isGuest && laporan.status === 'rejected') ? 'pending' : laporan.status;
                const showNewBadge = isReportNew(laporan);

                return (
                  <div key={laporan.id} className="bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 p-4 rounded-2xl shadow-sm flex flex-col gap-4 relative">
                    <div className="flex items-start gap-3">
                      <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center font-bold text-slate-500 shrink-0 overflow-hidden shadow-sm relative">
                        <FileSpreadsheet className="w-6 h-6 text-amber-500" />
                        {showNewBadge && !isEditMode && (
                          <span className="absolute -top-1 -right-1 w-3 h-3 bg-rose-500 rounded-full border-2 border-white dark:border-slate-800 animate-pulse"></span>
                        )}
                      </div>
                      
                      <div className="flex-1 min-w-0 pr-2">
                        <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                          {showNewBadge && !isEditMode && (
                            <span className="px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white rounded uppercase tracking-wider animate-pulse flex items-center gap-0.5 shadow-sm">
                              <Sparkles className="w-2.5 h-2.5" /> NEW
                            </span>
                          )}
                          <span className={`px-2 py-0.5 text-[9px] font-bold rounded border inline-block ${getStatusStyles(finalStatus)}`}>
                            {getStatusText(finalStatus)}
                          </span>
                          {/* TAG TAHUN DI MOBILE */}
                          <span className="bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-1.5 py-0.5 rounded text-[9px] font-bold border border-indigo-200 dark:border-indigo-500/30">
                            {laporan.tahun}
                          </span>
                          <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded text-[9px] font-bold border border-slate-200 dark:border-slate-700">
                            {laporan.nomorLaporan}
                          </span>
                        </div>
                        <div className="font-bold text-slate-800 dark:text-white text-[13px] leading-snug line-clamp-2">{laporan.namaProyek}</div>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="flex items-center gap-1.5"><UserCheck className="w-3.5 h-3.5 text-blue-500 shrink-0"/> {laporan.namaPengawas}</span>
                      <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 text-rose-500 shrink-0"/> <span className="line-clamp-1">{laporan.lokasi}</span></span>
                      <span className="flex items-center gap-1.5"><Calendar className="w-3.5 h-3.5 text-amber-500 shrink-0" /> {laporan.tanggalPengawasan}</span>
                    </div>

                    <div className="bg-slate-50 dark:bg-slate-900/40 p-3 rounded-xl border border-slate-100 dark:border-slate-700/40 flex items-start gap-2">
                      <ListTodo className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                      <div>
                        <p className="font-medium text-slate-700 dark:text-slate-200 text-xs leading-relaxed line-clamp-2">
                          {laporan.kegiatan[0] || 'Tidak ada uraian kegiatan'}
                        </p>
                        {laporan.kegiatan.length > 1 && (
                          <p className="text-[10px] text-sky-600 dark:text-sky-400 mt-1 font-medium">
                            + {laporan.kegiatan.length - 1} Kegiatan lainnya
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 mt-2">
                      <div className="bg-emerald-50 dark:bg-emerald-900/20 p-2 rounded-lg border border-emerald-100 dark:border-emerald-800/30 flex flex-col justify-center items-center text-center">
                        <span className="text-[9px] text-emerald-600 dark:text-emerald-400 uppercase font-bold block mb-0.5 tracking-wider">Total Personil</span>
                        <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">
                          {totalPersonil} Orang
                        </span>
                      </div>
                      <div className="bg-blue-50 dark:bg-blue-900/20 p-2 rounded-lg border border-blue-100 dark:border-blue-800/30 flex flex-col justify-center items-center text-center">
                        <span className="text-[9px] text-blue-600 dark:text-blue-400 uppercase font-bold block mb-0.5 tracking-wider">Total Alat</span>
                        <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">
                          {totalAlat} Unit
                        </span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-700/50 mt-1">
                      {isEditMode ? (
                        <button onClick={(e) => confirmDelete(e, laporan.id, laporan.nomorLaporan)} className="px-3.5 py-2.5 w-full justify-center bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white dark:bg-rose-500/10 dark:hover:bg-rose-500 dark:text-rose-400 dark:border-rose-500/20 text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-sm border border-rose-200">
                          <Trash2 className="w-4 h-4 text-rose-500 hover:text-white" /> Hapus
                        </button>
                      ) : (
                        <Link 
                          to={`/laporan/${laporan.id}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => { e.stopPropagation(); handleOpenReportData(laporan); }} 
                          className="px-3.5 py-2.5 w-full justify-center bg-white dark:bg-slate-700/80 hover:bg-amber-50 dark:hover:bg-amber-500/20 text-slate-700 dark:text-slate-200 hover:text-amber-600 dark:hover:text-amber-400 text-xs font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-sm border border-slate-200 dark:border-slate-600"
                        >
                          <Eye className="w-4 h-4 text-amber-500" /> Buka Data Laporan
                        </Link>
                      )}
                    </div>
                  </div>
                );
              })
            ) : (
              <div className="p-8 text-center bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-2xl shadow-sm">
                <FileBox className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                <p className="text-sm font-medium text-slate-600 dark:text-slate-300">Data tidak ditemukan.</p>
              </div>
            )}
          </div>

          {/* TAMPILAN DESKTOP: FULL FILL TABLE */}
          <div className="hidden md:block bg-white dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-2xl overflow-hidden shadow-sm dark:shadow-lg backdrop-blur-sm animate-fade-in">
            <div className="overflow-x-auto custom-scrollbar">
              <table className="w-full text-left border-collapse table-fixed min-w-[1000px] h-full">
                <thead>
                  <tr className="bg-slate-50 dark:bg-slate-900/80 border-b border-slate-200 dark:border-slate-700/60 text-[10px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
                    <th className="p-4 w-[25%]">Info Proyek & Laporan</th>
                    <th className="p-4 w-[15%]">Pengawas & Tanggal</th>
                    <th className="p-4 w-[25%] text-center">Kegiatan Lapangan</th>
                    <th className="p-4 w-[20%] text-center">Kebutuhan Lapangan</th>
                    <th className="p-4 w-[15%] text-center">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-700/50 text-xs text-slate-700 dark:text-slate-300">
                  {currentItems.length > 0 ? (
                    currentItems.map((laporan) => {
                      const totalPersonil = hitungTotal(laporan.personil);
                      const totalAlat = hitungTotal(laporan.peralatan);
                      const finalStatus = (isGuest && laporan.status === 'rejected') ? 'pending' : laporan.status;
                      const showNewBadge = isReportNew(laporan);

                      return (
                        <tr key={laporan.id} className={`h-px transition-all group ${isEditMode ? 'hover:bg-rose-50/30 dark:hover:bg-rose-900/10' : 'hover:bg-slate-50 dark:hover:bg-slate-700/30'}`}>
                          
                          {/* KOLOM 1: Info Proyek & Laporan */}
                          <td className="p-4 align-top h-full">
                            <div className="flex items-start gap-3 h-full">
                              <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-700 border border-slate-200 dark:border-slate-600 flex items-center justify-center font-bold text-slate-500 shrink-0 overflow-hidden shadow-sm relative">
                                <FileSpreadsheet className="w-5 h-5 text-amber-500" />
                                {showNewBadge && !isEditMode && (
                                  <span className="absolute -top-1 -right-1 w-2.5 h-2.5 bg-rose-500 rounded-full border border-white dark:border-slate-800 animate-pulse"></span>
                                )}
                              </div>
                              
                              <div className="flex flex-col h-full justify-start">
                                <div className="flex items-center gap-1.5 mb-1.5 flex-wrap">
                                  {showNewBadge && !isEditMode && (
                                    <span className="px-1.5 py-0.5 text-[8px] font-black bg-rose-500 text-white rounded uppercase tracking-wider animate-pulse flex items-center gap-0.5 shadow-sm">
                                      <Sparkles className="w-2.5 h-2.5" /> NEW
                                    </span>
                                  )}
                                  <span className={`px-2 py-0.5 text-[9px] font-bold rounded border inline-block ${getStatusStyles(finalStatus)}`}>
                                    {getStatusText(finalStatus)}
                                  </span>
                                  {/* TAG TAHUN DI DESKTOP */}
                                  <span className="bg-indigo-50 dark:bg-indigo-500/10 text-indigo-600 dark:text-indigo-400 px-1.5 py-0.5 rounded text-[9px] font-bold border border-indigo-200 dark:border-indigo-500/30">
                                    {laporan.tahun}
                                  </span>
                                  <span className="bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 px-2 py-0.5 rounded text-[9px] font-bold border border-slate-200 dark:border-slate-700">
                                    {laporan.nomorLaporan}
                                  </span>
                                </div>
                                <div className="font-bold text-slate-800 dark:text-white text-[13px] leading-snug line-clamp-2 pr-4">{laporan.namaProyek}</div>
                                <div className="flex items-center mt-1 text-[10px] text-slate-500"><MapPin className="w-3 h-3 mr-0.5 text-rose-500"/><span className="line-clamp-1">{laporan.lokasi}</span></div>
                              </div>
                            </div>
                          </td>

                          {/* KOLOM 2: Pengawas & Tanggal */}
                          <td className="p-4 align-top h-full border-l border-slate-100 dark:border-slate-700/30">
                            <div className="flex flex-col justify-start h-full space-y-2">
                              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-700 dark:text-slate-300">
                                <UserCheck className="w-3.5 h-3.5 text-blue-500 shrink-0" />
                                <span className="truncate" title={laporan.namaPengawas}>{laporan.namaPengawas}</span>
                              </div>
                              <div className="flex items-center gap-1.5 text-[10px] font-medium text-slate-600 dark:text-slate-400 mt-1 border-t border-slate-100 dark:border-slate-700/60 pt-1.5">
                                <Calendar className="w-3.5 h-3.5 text-amber-500" />
                                <span>{laporan.tanggalPengawasan}</span>
                              </div>
                            </div>
                          </td>

                          {/* KOLOM 3: Kegiatan Lapangan */}
                          <td className="p-4 align-top h-full border-l border-slate-100 dark:border-slate-700/30">
                            <div className="bg-slate-50 dark:bg-slate-900/40 p-2 rounded-xl border border-slate-100 dark:border-slate-700/40 flex items-start gap-2 h-full flex-col sm:flex-row">
                              <ListTodo className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                              <div className="flex-1 w-full text-left">
                                <p className="font-medium text-slate-700 dark:text-slate-200 text-[11px] leading-relaxed line-clamp-2">
                                  {laporan.kegiatan[0] || 'Tidak ada uraian kegiatan'}
                                </p>
                                {laporan.kegiatan.length > 1 && (
                                  <p className="text-[9px] text-sky-600 dark:text-sky-400 mt-1 font-bold">
                                    + {laporan.kegiatan.length - 1} Kegiatan lainnya
                                  </p>
                                )}
                              </div>
                            </div>
                          </td>

                          {/* KOLOM 4: Kebutuhan Lapangan (Personil & Alat) */}
                          <td className="p-4 align-top h-full border-l border-slate-100 dark:border-slate-700/30">
                            <div className="grid grid-cols-2 gap-2 h-full">
                              <div className="bg-emerald-50 dark:bg-emerald-900/20 p-2 rounded-lg border border-emerald-100 dark:border-emerald-800/30 flex flex-col justify-center items-center text-center h-full">
                                <span className="text-[8px] text-emerald-600 dark:text-emerald-400 uppercase font-bold tracking-wider mb-0.5">Personil</span>
                                <span className="font-mono text-[11px] font-bold text-emerald-700 dark:text-emerald-300">{totalPersonil} <span className="text-[9px] font-sans font-normal opacity-80">Org</span></span>
                              </div>
                              <div className="bg-blue-50 dark:bg-blue-900/20 p-2 rounded-lg border border-blue-100 dark:border-blue-800/30 flex flex-col justify-center items-center text-center h-full">
                                <span className="text-[8px] text-blue-600 dark:text-blue-400 uppercase font-bold tracking-wider mb-0.5">Alat</span>
                                <span className="font-mono text-[11px] font-bold text-blue-700 dark:text-blue-300">{totalAlat} <span className="text-[9px] font-sans font-normal opacity-80">Unit</span></span>
                              </div>
                            </div>
                          </td>

                          {/* KOLOM 5: Aksi */}
                          <td className="p-4 align-middle h-full text-center border-l border-slate-100 dark:border-slate-700/30">
                            <div className="flex flex-col justify-center h-full gap-2 px-2">
                              {isEditMode ? (
                                <button 
                                  onClick={(e) => confirmDelete(e, laporan.id, laporan.nomorLaporan)} 
                                  className="px-3.5 py-2 w-full justify-center bg-rose-50 hover:bg-rose-500 text-rose-600 hover:text-white dark:bg-rose-500/10 dark:hover:bg-rose-500 dark:text-rose-400 dark:border-rose-500/20 text-[11px] font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-sm border border-rose-200 animate-fade-in"
                                >
                                  <Trash2 className="w-3.5 h-3.5 text-rose-500 group-hover:text-white" /> Hapus
                                </button>
                              ) : (
                                <Link 
                                  to={`/laporan/${laporan.id}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => { e.stopPropagation(); handleOpenReportData(laporan); }} 
                                  className="px-3.5 py-2 w-full justify-center bg-white dark:bg-slate-700/80 hover:bg-amber-50 dark:hover:bg-amber-500/20 text-slate-700 dark:text-slate-200 hover:text-amber-600 dark:hover:text-amber-400 text-[11px] font-bold rounded-xl transition-all inline-flex items-center gap-1.5 shadow-sm border border-slate-200 dark:border-slate-600 animate-fade-in"
                                >
                                  <Eye className="w-3.5 h-3.5 text-amber-500" /> Buka Data
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  ) : (
                    <tr>
                      <td colSpan="5" className="p-8 text-center text-slate-500 dark:text-slate-400">
                        <FileBox className="w-10 h-10 mx-auto text-slate-300 dark:text-slate-600 mb-2" />
                        <p className="text-sm font-medium">Data tidak ditemukan.</p>
                        <p className="text-[10px] mt-1 opacity-70">Belum ada laporan atau tidak cocok dengan filter pencarian.</p>
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* KONTROL PAGINASI */}
          {totalPages > 1 && (
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mt-4 bg-white dark:bg-slate-800/40 p-4 border border-slate-200 dark:border-slate-700/40 rounded-xl shadow-sm">
              <span className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Menampilkan <strong className="text-slate-800 dark:text-slate-200">{startIndex + 1}</strong> hingga <strong className="text-slate-800 dark:text-slate-200">{Math.min(startIndex + itemsPerPage, sortedLaporan.length)}</strong> dari <strong className="text-slate-800 dark:text-slate-200">{sortedLaporan.length}</strong> Laporan
              </span>
              <div className="flex items-center gap-2">
                <button 
                  onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
                  disabled={currentPage === 1}
                  className="flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors shadow-sm"
                >
                  <ChevronLeft className="w-4 h-4" /> Prev
                </button>
                <div className="flex items-center gap-1">
                  {Array.from({ length: totalPages }).map((_, idx) => {
                    const pageNum = idx + 1;
                    if (pageNum === 1 || pageNum === totalPages || (pageNum >= currentPage - 1 && pageNum <= currentPage + 1)) {
                      return (
                        <button 
                          key={pageNum}
                          onClick={() => setCurrentPage(pageNum)}
                          className={`w-8 h-8 flex items-center justify-center rounded-lg text-xs font-bold border transition-colors shadow-sm ${currentPage === pageNum ? 'bg-amber-500 text-white border-amber-600' : 'bg-white dark:bg-slate-700 border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-600'}`}
                        >
                          {pageNum}
                        </button>
                      );
                    } else if (pageNum === currentPage - 2 || pageNum === currentPage + 2) {
                      return <span key={pageNum} className="text-slate-400">...</span>;
                    }
                    return null;
                  })}
                </div>
                <button 
                  onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
                  disabled={currentPage === totalPages}
                  className="flex items-center gap-1 px-3 py-1.5 bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-600 dark:text-slate-300 text-xs font-bold rounded-lg hover:bg-slate-50 dark:hover:bg-slate-600 disabled:opacity-50 transition-colors shadow-sm"
                >
                  Next <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* INFO LEGEND FOOTER */}
      <div className="bg-white dark:bg-slate-800/40 border border-slate-200 dark:border-slate-700/40 rounded-xl p-4 text-xs text-slate-500 dark:text-slate-400 flex flex-col sm:flex-row sm:items-center gap-4 shadow-sm mt-2">
        <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0">Status Laporan:</span>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          <span className="flex items-center gap-1.5"><Sparkles className="w-3 h-3 text-rose-500"/> Laporan Baru</span>
          <span className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-amber-500"></div> Pending / Menunggu</span>
          <span className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-emerald-500"></div> Telah Disetujui</span>
          <span className="flex items-center gap-1.5"><div className="w-2.5 h-2.5 rounded-full bg-rose-500"></div> Ditolak / Perbaikan</span>
        </div>
      </div>

      {/* MODAL KONFIRMASI DRAFT HAPUS */}
      {deleteConfig.show && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm animate-fade-in">
           <div className="bg-white dark:bg-slate-800 w-full max-w-sm rounded-2xl shadow-2xl p-6 text-center border border-slate-200 dark:border-slate-700">
            <div className="w-14 h-14 bg-rose-100 dark:bg-rose-500/20 rounded-full flex items-center justify-center mx-auto mb-4 border border-rose-200 dark:border-rose-500/30">
              <Trash2 className="w-6 h-6 text-rose-600 dark:text-rose-400" />
            </div>
            <h3 className="text-lg font-bold text-slate-800 dark:text-white mb-2">Hapus Laporan?</h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 mb-6 leading-relaxed">
              Anda akan menandai laporan <strong>{deleteConfig.name}</strong> untuk dihapus. Tekan "Hapus" jika sudah selesai memilih.
            </p>
            <div className="flex gap-3">
              <button onClick={() => setDeleteConfig({ show: false, id: null, name: '' })} className="flex-1 py-2.5 bg-slate-100 dark:bg-slate-700 text-slate-700 dark:text-slate-300 font-bold rounded-xl hover:bg-slate-200 dark:hover:bg-slate-600 transition-colors text-xs">Batal</button>
              <button onClick={executeDraftDelete} className="flex-1 py-2.5 bg-rose-500 hover:bg-rose-600 text-white font-bold rounded-xl shadow-md flex items-center justify-center gap-2 text-xs transition-colors">
                Tandai Hapus
              </button>
            </div>
          </div>
        </div>
      )}

      {showImportModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm" onClick={() => setShowImportModal(false)}>
          <div className="w-full max-w-md bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-xl p-5 space-y-4" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-800 dark:text-white">Import Laporan Excel</h3>
              <button type="button" onClick={() => setShowImportModal(false)} aria-label="Tutup" className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"><X className="w-4 h-4" /></button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">1. Download Template</p>
              <select value={templateProjectId} onChange={(e) => setTemplateProjectId(e.target.value)} className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-2 text-[11px] font-bold text-slate-700 dark:text-slate-300 outline-none">
                <option value="">Pilih proyek...</option>
                {templateProjects.map(p => <option key={p.id} value={p.id}>{p.nama_proyek}</option>)}
              </select>
              <button type="button" onClick={handleDownloadTemplate} disabled={!templateProjectId || isDownloadingTemplate} className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-600 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700 disabled:opacity-50 disabled:cursor-not-allowed">
                {isDownloadingTemplate ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />} Download Template
              </button>
            </div>

            <div className="p-4 rounded-xl border border-slate-200 dark:border-slate-700 space-y-2">
              <p className="text-xs font-bold text-slate-700 dark:text-slate-200">2. Import File yang Sudah Diisi</p>
              <label className="w-full flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-600 text-white text-xs font-bold cursor-pointer">
                <Upload className="w-4 h-4" /> Pilih File Excel
                <input type="file" accept=".xlsx" multiple className="hidden" onChange={handleImportExcel} />
              </label>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}