<?php

namespace App\Http\Controllers;

use App\Models\DailyReport;
use App\Models\Project;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use PhpOffice\PhpSpreadsheet\Cell\DataType;
use PhpOffice\PhpSpreadsheet\IOFactory;
use PhpOffice\PhpSpreadsheet\Shared\Date;
use PhpOffice\PhpSpreadsheet\Spreadsheet;
use PhpOffice\PhpSpreadsheet\Style\Alignment;
use PhpOffice\PhpSpreadsheet\Style\Border;
use PhpOffice\PhpSpreadsheet\Style\Fill;
use Throwable;

// Membaca file Excel hasil ekspor laporan harian. Uraian pekerjaan sengaja dilewati.
class DailyReportImportController extends Controller
{
    private array $rows = [];

    public function store(Request $request)
    {
        $request->validate(['file' => 'required|file|mimes:xlsx|max:5120']);

        try {
            $reader = IOFactory::createReader('Xlsx');
            $reader->setReadDataOnly(true);
            $this->rows = $reader->load($request->file('file')->getRealPath())
                ->getActiveSheet()
                ->toArray(null, false, false, false);
        } catch (Throwable $e) {
            report($e);
            return $this->gagal('File Excel tidak bisa dibaca.');
        }

        $alat = $this->cari('JENIS / NAMA ALAT');
        $unit = $this->cari('JUMLAH UNIT');
        $peran = $this->cari('POSISI / JABATAN');
        $orang = $this->cari('JUMLAH ORANG');
        $cuacaJudul = $this->cari('CATATAN CUACA');
        $judulC = $this->cari('C. PERSONIL');
        $judulE = $this->cari('E. CATATAN');

        if (!$alat || !$unit || !$peran || !$orang || !$cuacaJudul || !$judulC || !$judulE) {
            return $this->gagal('Format tidak dikenali. Gunakan file Excel hasil ekspor laporan harian.');
        }

        $project = $this->cariProyek();
        if (!$project) {
            return $this->gagal('Proyek tidak ditemukan atau lebih dari satu. Cek Kode Kontrak dan nama pekerjaan.');
        }

        $tanggal = $this->bacaTanggal($this->nilai('Tanggal'));
        if (!$tanggal) {
            return $this->gagal('Tanggal tidak terbaca.');
        }

        $mingguKe = preg_replace('/\D/', '', $this->nilai('Minggu Ke'));
        if ($mingguKe === '') {
            return $this->gagal('Minggu Ke- tidak terbaca.');
        }

        if (DailyReport::where('project_id', $project->id)->whereDate('tanggal', $tanggal)->exists()) {
            return $this->gagal("Laporan proyek ini untuk tanggal {$tanggal} sudah ada.");
        }

        $peralatan = $this->bacaDaftar($alat[0] + 1, $judulC[0], $alat[1], $unit[1]);
        $personil = $this->bacaDaftar($peran[0] + 1, $judulE[0], $peran[1], $orang[1]);

        // Cuaca ada di satu sel gabungan, contoh: "Cerah (08:00-12:00) | Hujan (13:00-15:00)"
        $cuaca = $this->sel($cuacaJudul[0] + 1, $cuacaJudul[1]) ?: 'Cerah';
        $kondisiCuaca = [];
        foreach (preg_split('/\s*\|\s*|\R/', $cuaca, -1, PREG_SPLIT_NO_EMPTY) as $i => $bagian) {
            preg_match('/^(.*?)\s*(?:\((.*)\))?$/', trim($bagian), $m);
            $kondisiCuaca[] = ['id' => $i + 1, 'kondisi' => $m[1] ?? $bagian, 'keterangan' => $m[2] ?? ''];
        }

        $catatan = $this->sel($judulE[0] + 1, $judulE[1]);
        if (str_starts_with($catatan, 'Tidak ada instruksi atau kendala khusus')) {
            $catatan = null;
        }

        $report = DB::transaction(function () use ($request, $project, $tanggal, $mingguKe, $cuaca, $kondisiCuaca, $catatan, $personil, $peralatan) {
            $report = DailyReport::create([
                'project_id' => $project->id,
                'tanggal' => $tanggal,
                'minggu_ke' => (int) $mingguKe,
                'pengawas' => $this->bacaPengawas() ?: $request->user()->name,
                'lokasi' => $this->nilai('Lokasi Proyek') ?: '-',
                'cuaca' => $cuaca,
                'kondisi_cuaca' => json_encode($kondisiCuaca),
                'catatan' => $catatan ?: null,
                'status' => 'pending',
            ]);

            foreach ($personil as [$nama, $jumlah]) {
                $report->personnels()->create(['peran' => $nama, 'jumlah' => $jumlah]);
            }
            foreach ($peralatan as [$nama, $jumlah]) {
                $report->equipments()->create(['nama_alat' => $nama, 'jumlah' => $jumlah]);
            }

            return $report;
        });

        return response()->json(['status' => 'success', 'data' => ['id' => $report->id]]);
    }

    // Template kosong yang judul kolomnya sama dengan yang dibaca saat import
    public function template($projectId)
    {
        $project = Project::findOrFail($projectId);
        $book = new Spreadsheet();
        $sheet = $book->getActiveSheet();
        $sheet->setTitle('Laporan Harian');

        $gabung = function (string $range, ?string $teks = null) use ($sheet) {
            $sheet->mergeCells($range);
            if ($teks !== null) {
                $sheet->setCellValueExplicit(explode(':', $range)[0], $teks, DataType::TYPE_STRING);
            }
        };
        $judul = function (string $range) use ($sheet) {
            $sheet->getStyle($range)->getFont()->setBold(true);
            $sheet->getStyle($range)->getFill()->setFillType(Fill::FILL_SOLID)->getStartColor()->setARGB('FFD9D9D9');
        };

        $gabung('A1:L1', 'TEMPLATE LAPORAN HARIAN');
        $sheet->getStyle('A1')->getFont()->setBold(true)->setSize(14);

        $info = [
            2 => ['KEGIATAN', $project->kategori, 'Tanggal'],
            3 => ['PEKERJAAN', $project->nama_proyek, 'Minggu Ke-'],
            4 => ['KONTRAKTOR', $project->kontraktor, 'Kode Kontrak'],
            5 => ['KONSULTAN', $project->konsultan, 'Lokasi Proyek'],
        ];
        foreach ($info as $r => [$kiri, $isi, $kanan]) {
            $gabung("A{$r}:B{$r}", $kiri);
            $gabung("C{$r}:H{$r}", (string) $isi);
            $gabung("I{$r}:J{$r}", $kanan);
            $gabung("K{$r}:L{$r}");
        }
        $sheet->setCellValueExplicit('K4', (string) $project->kode_kontrak, DataType::TYPE_STRING);
        $sheet->getStyle('K2')->getNumberFormat()->setFormatCode('dd/mm/yyyy');

        $r = 6;
        $gabung("A{$r}:L{$r}", 'B. PEMAKAIAN PERALATAN KERJA');
        $judul("A{$r}:L" . ($r + 1));
        $r++;
        $sheet->setCellValue("A{$r}", 'NO');
        $gabung("B{$r}:J{$r}", 'JENIS / NAMA ALAT MESIN');
        $gabung("K{$r}:L{$r}", 'JUMLAH UNIT');
        for ($i = 1; $i <= 10; $i++) {
            $r++;
            $sheet->setCellValue("A{$r}", $i);
            $gabung("B{$r}:J{$r}");
            $gabung("K{$r}:L{$r}");
        }

        $r++;
        $gabung("A{$r}:F{$r}", 'C. PERSONIL / MANPOWER');
        $gabung("G{$r}:L{$r}", 'D. KONDISI CUACA HARIAN');
        $judul("A{$r}:L" . ($r + 1));
        $r++;
        $sheet->setCellValue("A{$r}", 'NO');
        $gabung("B{$r}:D{$r}", 'POSISI / JABATAN / PERAN');
        $gabung("E{$r}:F{$r}", 'JUMLAH ORANG');
        $gabung("G{$r}:L{$r}", 'CATATAN CUACA / KENDALA ALAM');
        $gabung('G' . ($r + 1) . ':L' . ($r + 10));
        for ($i = 1; $i <= 10; $i++) {
            $r++;
            $sheet->setCellValue("A{$r}", $i);
            $gabung("B{$r}:D{$r}");
            $gabung("E{$r}:F{$r}");
        }

        $r++;
        $gabung("A{$r}:L{$r}", 'E. CATATAN TAMBAHAN / INSTRUKSI PENGAWAS');
        $judul("A{$r}:L{$r}");
        $r++;
        $gabung("A{$r}:L{$r}");
        $sheet->getRowDimension($r)->setRowHeight(60);

        $r++;
        $gabung("A{$r}:D{$r}", 'PELAKSANA LAPANGAN (KONTRAKTOR)');
        $gabung("E{$r}:H{$r}", 'PENGAWAS LAPANGAN (KONSULTAN)');
        $gabung("I{$r}:L{$r}", 'PENGAWAS LAPANGAN (DINAS)');
        $r++;
        $sheet->getRowDimension($r)->setRowHeight(50);
        $r++; // baris nama: isi nama pengawas konsultan di kolom E
        $gabung("A{$r}:D{$r}");
        $gabung("E{$r}:H{$r}");
        $gabung("I{$r}:L{$r}");

        $sheet->getStyle("A2:L{$r}")->getBorders()->getAllBorders()->setBorderStyle(Border::BORDER_THIN);
        $sheet->getStyle("A1:L{$r}")->getAlignment()->setWrapText(true)->setVertical(Alignment::VERTICAL_TOP);
        foreach (range('A', 'L') as $kolom) {
            $sheet->getColumnDimension($kolom)->setWidth($kolom === 'A' ? 5 : 14);
        }

        // Petunjuk sengaja di kolom A supaya tidak terbaca sebagai data
        $sheet->setCellValue('A' . ($r + 2), 'Petunjuk: tanggal ditulis hari/bulan/tahun. Cuaca contoh: Cerah (08:00-12:00) | Hujan (13:00-15:00).');
        $sheet->setCellValue('A' . ($r + 3), 'Nama pengawas diisi di bawah kolom PENGAWAS LAPANGAN (KONSULTAN). Jangan mengubah judul bagian.');

        $nama = 'Template_Laporan_' . preg_replace('/[^A-Za-z0-9\-]/', '_', $project->nama_proyek) . '.xlsx';

        return response()->streamDownload(
            fn () => IOFactory::createWriter($book, 'Xlsx')->save('php://output'),
            $nama,
            ['Content-Type' => 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet']
        );
    }

    private function gagal(string $pesan)
    {
        return response()->json(['status' => 'error', 'message' => $pesan], 422);
    }

    private function sel(int $baris, int $kolom): string
    {
        return trim((string) ($this->rows[$baris][$kolom] ?? ''));
    }

    // Posisi [baris, kolom] sel pertama yang diawali teks tertentu
    private function cari(string $awalan): ?array
    {
        foreach ($this->rows as $r => $row) {
            foreach ($row as $c => $value) {
                if (stripos(trim((string) $value), $awalan) === 0) {
                    return [$r, $c];
                }
            }
        }
        return null;
    }

    // Nilai di sebelah kanan sebuah label, tanpa titik dua di depan
    private function nilai(string $label): string
    {
        $posisi = $this->cari($label);
        if (!$posisi) {
            return '';
        }

        foreach (array_slice($this->rows[$posisi[0]], $posisi[1] + 1) as $value) {
            $teks = trim((string) $value);
            if ($teks !== '') {
                return trim(ltrim($teks, ':'));
            }
        }
        return '';
    }

    private function bacaDaftar(int $mulai, int $akhir, int $kolomNama, int $kolomJumlah): array
    {
        $hasil = [];
        for ($r = $mulai; $r < $akhir; $r++) {
            $nama = $this->sel($r, $kolomNama);
            $jumlah = (int) $this->sel($r, $kolomJumlah); // "8 Unit" menjadi 8
            if ($nama !== '' && $jumlah > 0) {
                $hasil[] = [$nama, $jumlah];
            }
        }
        return $hasil;
    }

    private function cariProyek(): ?Project
    {
        $rapikan = fn ($t) => mb_strtoupper(preg_replace('/\s+/', '', (string) $t));
        $kode = $rapikan($this->nilai('Kode Kontrak'));
        $nama = $rapikan($this->nilai('PEKERJAAN'));
        $semua = Project::all();

        $cocok = $semua->filter(fn ($p) => !in_array($kode, ['', '-']) && $rapikan($p->kode_kontrak) === $kode);

        // Tanpa kode yang cocok, atau kode dipakai beberapa proyek: pakai nama pekerjaan
        if ($cocok->count() !== 1) {
            $cocok = ($cocok->isEmpty() ? $semua : $cocok)->filter(fn ($p) => $rapikan($p->nama_proyek) === $nama);
        }

        return $cocok->count() === 1 ? $cocok->first() : null;
    }

    private function bacaTanggal(string $teks): ?string
    {
        if ($teks === '') {
            return null;
        }

        try {
            if (is_numeric($teks)) {
                return Date::excelToDateTimeObject($teks)->format('Y-m-d');
            }

            if (preg_match('#^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$#', $teks, $m)) {
                return checkdate((int) $m[2], (int) $m[1], (int) $m[3])
                    ? sprintf('%04d-%02d-%02d', $m[3], $m[2], $m[1])
                    : null;
            }

            $inggris = str_ireplace(
                ['Januari', 'Februari', 'Maret', 'Mei', 'Juni', 'Juli', 'Agustus', 'Oktober', 'Desember'],
                ['January', 'February', 'March', 'May', 'June', 'July', 'August', 'October', 'December'],
                $teks
            );
            return Carbon::parse($inggris)->format('Y-m-d');
        } catch (Throwable $e) {
            return null;
        }
    }

    // Nama pengawas ada di kolom tanda tangan konsultan
    private function bacaPengawas(): ?string
    {
        foreach ($this->rows as $r => $row) {
            foreach ($row as $c => $value) {
                if (!str_contains(mb_strtoupper((string) $value), '(KONSULTAN)')) {
                    continue;
                }
                for ($i = $r + 1; $i < count($this->rows); $i++) {
                    $teks = $this->sel($i, $c);
                    if ($teks !== '' && trim($teks, '_') !== '') {
                        return $teks;
                    }
                }
            }
        }
        return null;
    }
}
