// Satu-satunya sumber rentang tanggal minggu di laporan: jadwal proyek (Kurva S)
const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Ags', 'Sep', 'Okt', 'Nov', 'Des'];

const formatTanggal = (tanggal) => {
  const [tahun, bulan, hari] = String(tanggal).slice(0, 10).split('-');
  return `${hari} ${BULAN[Number(bulan) - 1]} ${tahun}`;
};

export const getRentangMinggu = (schedules, weekNum) => {
  const jadwal = Object.values(schedules || {}).find(
    (s) => Number(s.minggu_ke) === Number(weekNum) && s.tanggal_awal && s.tanggal_akhir
  );
  return jadwal ? `(${formatTanggal(jadwal.tanggal_awal)} - ${formatTanggal(jadwal.tanggal_akhir)})` : '';
};
