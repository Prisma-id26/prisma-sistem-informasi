<?php

use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ProjectController;
use App\Http\Controllers\ProjectDetailController;
use App\Http\Controllers\RabController;
use App\Http\Controllers\ProjectGisController;
use App\Http\Controllers\DailyReportController;
use App\Http\Controllers\ProjectScheduleController;
use App\Http\Controllers\CompanyProfileController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\ProjectGalleryController;

Route::get('/test-koneksi', function () {
    return response()->json(['status' => 'success']);
});

// ==============================================================
// 1. RUTE PUBLIK (Website Utama CompanyProfile.jsx)
// ==============================================================
Route::get('/public/company-profile', [CompanyProfileController::class, 'getPublicData']);

Route::post('/login', [AuthController::class, 'login'])->middleware('throttle:5,1');
Route::post('/forgot-password', [AuthController::class, 'forgotPassword'])->middleware('throttle:5,1');
Route::post('/reset-password', [AuthController::class, 'updatePassword'])->middleware('throttle:5,1'); // Rute POST untuk submit password baru

Route::get('/reset-password/{token}', function (Request $request, $token) {
    // Diarahkan langsung ke domain production
    $frontendUrl = 'https://prismagroup.id/reset-password';
    return redirect($frontendUrl . '?token=' . $token . '&email=' . $request->email);
})->name('password.reset');


// ==============================================================
// 2. RUTE SISTEM INFORMASI (Harus Login / auth:sanctum)
// ==============================================================
// Aturan peran, disamakan dengan tombol yang tampil di frontend
$admin       = 'role:Administrator';
$pengelola   = 'role:Administrator,Team Leader,Pengawas Lapangan';
$verifikator = 'role:Administrator,Direktur,Team Leader,Owner / PPK';
$pimpinan    = 'role:Administrator,Direktur';

Route::middleware('auth:sanctum')->group(function () use ($admin, $pengelola, $verifikator, $pimpinan) {

    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/user', function (Request $request) { return $request->user(); });

    // --- DASHBOARD UTAMA (RINGKASAN & KPI) ---
    Route::get('/dashboard/summary', [DashboardController::class, 'index']);

    // --- MANAJEMEN PROYEK & LAPORAN ---
    Route::get('/projects', [ProjectController::class, 'index']);
    Route::post('/projects', [ProjectController::class, 'store'])->middleware($pengelola);
    Route::get('/projects/{id}', [ProjectController::class, 'show']);
    Route::put('/projects/{id}', [ProjectController::class, 'update'])->middleware($pengelola);
    Route::delete('/projects/{id}', [ProjectController::class, 'destroy'])->middleware($pengelola);

    Route::post('/projects/{projectId}/personnels', [ProjectDetailController::class, 'storePersonnel'])->middleware($pengelola);
    Route::put('/personnels/{id}', [ProjectDetailController::class, 'updatePersonnel'])->middleware($pengelola);
    Route::delete('/personnels/{id}', [ProjectDetailController::class, 'destroyPersonnel'])->middleware($pengelola);
    Route::post('/projects/{projectId}/documents', [ProjectDetailController::class, 'storeDocument'])->middleware($pengelola);
    Route::delete('/documents/{id}', [ProjectDetailController::class, 'destroyDocument'])->middleware($pengelola);

    Route::get('/projects/{projectId}/rabs', [RabController::class, 'index']);
    Route::post('/projects/{projectId}/rabs/categories', [RabController::class, 'storeCategory'])->middleware($admin);
    Route::put('/rabs/categories/{id}', [RabController::class, 'updateCategory'])->middleware($admin);
    Route::delete('/rabs/categories/{id}', [RabController::class, 'destroyCategory'])->middleware($admin);
    Route::post('/rabs/categories/{categoryId}/items', [RabController::class, 'storeItem'])->middleware($admin);
    Route::put('/rab-items/{id}', [RabController::class, 'updateItem'])->middleware($admin);
    Route::delete('/rab-items/{id}', [RabController::class, 'destroyItem'])->middleware($admin);

    Route::get('/projects/{projectId}/gis', [ProjectGisController::class, 'index']);
    Route::post('/projects/{projectId}/gis', [ProjectGisController::class, 'store'])->middleware($pengelola);
    Route::put('/projects/{projectId}/gis/{id}', [ProjectGisController::class, 'update'])->middleware($pengelola);
    Route::delete('/projects/{projectId}/gis/{id}', [ProjectGisController::class, 'destroy'])->middleware($pengelola);
    Route::post('/projects/{projectId}/gis-documents', [ProjectGisController::class, 'storeDocument'])->middleware($pengelola);
    Route::delete('/gis-documents/{id}', [ProjectGisController::class, 'destroyDocument'])->middleware($pengelola);

    Route::get('/daily-reports', [DailyReportController::class, 'index']);
    Route::post('/projects/{projectId}/daily-reports', [DailyReportController::class, 'store'])->middleware($pengelola);
    Route::get('/projects/{projectId}/daily-reports', [DailyReportController::class, 'getByProject']);
    Route::get('/daily-reports/{id}', [DailyReportController::class, 'show']);
    Route::put('/daily-reports/{id}', [DailyReportController::class, 'update'])->middleware($pengelola);
    Route::delete('/daily-reports/{id}', [DailyReportController::class, 'destroy'])->middleware($pengelola);
    Route::put('/daily-report-activities/{id}', [DailyReportController::class, 'quickUpdateActivity'])->middleware($pengelola);

    Route::post('/daily-reports/export/zip', [DailyReportController::class, 'exportPdfZip']);
    Route::get('/daily-reports/{id}/export/pdf', [DailyReportController::class, 'exportPdf']);
    Route::get('/daily-reports/{id}/export/excel', [DailyReportController::class, 'exportExcel']);
    Route::post('/daily-reports/{id}/attachments', [DailyReportController::class, 'uploadAttachment'])->middleware($pengelola);
    Route::get('/daily-reports/{id}/attachments/zip/{tipe}', [DailyReportController::class, 'downloadAttachmentsZip'])->whereIn('tipe', ['foto', 'dokumen']);
    Route::delete('/daily-report-attachments/{id}', [DailyReportController::class, 'destroyAttachment'])->middleware($pengelola);
    Route::put('/daily-reports/{id}/verify', [DailyReportController::class, 'verifyReport'])->middleware($verifikator);
    Route::put('/daily-reports/{id}/reject', [DailyReportController::class, 'rejectReport'])->middleware($verifikator);

    Route::get('/projects/{projectId}/schedules', [ProjectScheduleController::class, 'getSchedules']);
    Route::post('/projects/{projectId}/schedules', [ProjectScheduleController::class, 'saveSchedules'])->middleware($pengelola);
    Route::delete('/projects/{projectId}/schedules', [ProjectScheduleController::class, 'destroySchedules'])->middleware($pengelola);

    Route::get('/projects/{id}/export/pdf', [ProjectController::class, 'exportPdf'])->middleware($pimpinan);
    Route::get('/projects/{id}/export/excel', [ProjectController::class, 'exportExcel'])->middleware($pimpinan);
    Route::get('/projects/{id}/export-rab/pdf', [RabController::class, 'exportRabPdf'])->middleware($pimpinan);
    Route::get('/projects/{id}/export-rab/excel', [RabController::class, 'exportRabExcel'])->middleware($pimpinan);
    Route::post('/projects/{projectId}/export-kurva/pdf', [ProjectScheduleController::class, 'exportKurvaPdf'])->middleware($pimpinan);
    Route::post('/projects/{projectId}/export-kurva/excel', [ProjectScheduleController::class, 'exportKurvaExcel'])->middleware($pimpinan);

    Route::post('/projects/import', [ProjectController::class, 'import'])->middleware($pengelola);
    Route::post('/projects/{id}/import-rab', [RabController::class, 'importRAB'])->middleware($admin);
    Route::get('/projects-active-report', [ProjectController::class, 'getActiveForReport']);

    // --- MANAJEMEN AKUN ---
    Route::post('/register', [AuthController::class, 'register'])->middleware($admin);
    Route::get('/users', [AuthController::class, 'index'])->middleware($admin);
    Route::put('/users/{id}', [AuthController::class, 'update'])->middleware($admin);
    Route::put('/users/{id}/reset-password', [AuthController::class, 'resetPassword'])->middleware($admin);
    Route::delete('/users/{id}', [AuthController::class, 'destroy'])->middleware($admin); // ROUTE DELETE

    // --- CMS PENGATURAN PERUSAHAAN (Untuk PengaturanPerusahaan.jsx) ---
    Route::post('/cms/landing-page', [CompanyProfileController::class, 'updateLandingPage'])->middleware($admin);
    Route::post('/cms/contact', [CompanyProfileController::class, 'updateContact'])->middleware($admin);

    Route::get('/cms/services', [CompanyProfileController::class, 'getServices']);
    Route::post('/cms/services', [CompanyProfileController::class, 'storeService'])->middleware($admin);
    Route::delete('/cms/services/{id}', [CompanyProfileController::class, 'destroyService'])->middleware($admin);

    Route::get('/cms/events', [CompanyProfileController::class, 'getEvents']);
    Route::post('/cms/events', [CompanyProfileController::class, 'storeEvent'])->middleware($admin);
    Route::delete('/cms/events/{id}', [CompanyProfileController::class, 'destroyEvent'])->middleware($admin);

    Route::get('/projects/{id}/gallery', [ProjectGalleryController::class, 'index']);
    Route::get('/projects/{id}/gallery-archive', [App\Http\Controllers\ProjectDetailController::class, 'downloadGalleryArchive']);
});
