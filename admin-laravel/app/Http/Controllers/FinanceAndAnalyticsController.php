<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use App\Services\Auth\AdminAuthService;
use App\Support\Format;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\View\View;

class FinanceAndAnalyticsController extends Controller
{
    public function __construct(
        private readonly LasoApiClient $api,
        private readonly AdminAuthService $auth,
    ) {
    }

    public function payments(): View
    {
        $items = [];
        $refunds = [];
        $pageError = null;

        try {
            $p = $this->api->get('/admin/payments', ['page' => 1, 'limit' => 50]);
            $items = $p['items'] ?? [];
            $rf = $this->api->get('/admin/refunds');
            $refunds = is_array($rf) ? $rf : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('finance.payments', [
            'items' => $items,
            'refunds' => $refunds,
            'pageError' => $pageError,
        ]);
    }

    public function createRefund(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'paymentId' => ['required', 'string'],
            'amountMinor' => ['required', 'integer', 'min:1'],
            'reason' => ['required', 'string', 'max:300'],
        ]);

        try {
            $this->api->post('/admin/refunds', [
                'paymentId' => $validated['paymentId'],
                'amountMinor' => (int) $validated['amountMinor'],
                'reason' => trim($validated['reason']),
            ]);

            return back()->with('success', 'Refund credited atomically to wallet ledger.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function wallets(): View
    {
        $wallets = [];
        $txns = [];
        $pageError = null;

        try {
            $w = $this->api->get('/admin/wallets', ['page' => 1, 'limit' => 50]);
            $wallets = $w['items'] ?? [];
            $t = $this->api->get('/admin/ledger/transactions', ['page' => 1, 'limit' => 50]);
            $txns = $t['items'] ?? [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('finance.wallets', [
            'wallets' => $wallets,
            'txns' => $txns,
            'pageError' => $pageError,
        ]);
    }

    public function adjustWallet(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'ownerType' => ['required', 'in:user,driver'],
            'ownerId' => ['required', 'string'],
            'amountMinor' => ['required', 'integer', 'not_in:0'],
            'currencyCode' => ['required', 'string', 'max:6'],
            'reason' => ['required', 'string', 'max:300'],
        ]);

        try {
            $this->api->post('/admin/wallet/adjustments', [
                'ownerType' => $validated['ownerType'],
                'ownerId' => $validated['ownerId'],
                'amountMinor' => (int) $validated['amountMinor'],
                'currencyCode' => strtoupper(trim($validated['currencyCode'])),
                'reason' => trim($validated['reason']),
                'idempotencyKey' => 'laravel-adj-' . bin2hex(random_bytes(8)),
            ]);

            return back()->with('success', 'Balanced double-entry wallet adjustment posted.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function driverEarnings(): View
    {
        $drivers = [];
        $pageError = null;

        try {
            $res = $this->api->get('/admin/drivers', ['kycStatus' => 'approved', 'page' => 1, 'limit' => 50]);
            $drivers = $res['items'] ?? [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('finance.driver-earnings', [
            'drivers' => $drivers,
            'pageError' => $pageError,
        ]);
    }

    public function payouts(Request $request): View
    {
        $status = (string) $request->query('status', '');
        $items = [];
        $pageError = null;

        try {
            $res = $this->api->get('/admin/payouts', ['status' => $status ?: null]);
            $items = is_array($res) ? $res : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('finance.payouts', [
            'status' => $status,
            'items' => $items,
            'pageError' => $pageError,
        ]);
    }

    public function batchPayouts(): RedirectResponse
    {
        try {
            $res = $this->api->post('/admin/payouts/batch');
            $this->auth->clearSidebarCache();
            $count = (int) ($res['approvedCount'] ?? $res['processed'] ?? 0);

            return back()->with('success', "Processed {$count} queued payouts.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function approvePayout(string $payoutId): RedirectResponse
    {
        try {
            $this->api->post("/admin/payouts/{$payoutId}/approve");
            $this->auth->clearSidebarCache();

            return back()->with('success', 'Payout marked paid.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function rejectPayout(Request $request, string $payoutId): RedirectResponse
    {
        $reason = trim((string) $request->input('reason', 'Rejected by Finance officer')) ?: 'Rejected by Finance officer';

        try {
            $this->api->post("/admin/payouts/{$payoutId}/reject", ['reason' => $reason]);
            $this->auth->clearSidebarCache();

            return back()->with('success', 'Payout rejected and driver wallet hold reversed atomically.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function reports(): View
    {
        $report = null;
        $pageError = null;

        try {
            $report = $this->api->get('/admin/reports/summary');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('finance.reports', [
            'report' => $report,
            'pageError' => $pageError,
        ]);
    }

    public function exportDatasetCsv(string $dataset): Response
    {
        if (!in_array($dataset, ['rides', 'parcels', 'payments', 'audit_logs'], true)) {
            abort(400, 'Invalid export dataset.');
        }

        $raw = $this->api->rawText('/admin/reports/export', ['dataset' => $dataset]);
        $safe = Format::sanitizeCsvContent($raw);
        $date = now()->format('Y-m-d');

        return response($safe, 200, [
            'Content-Type' => 'text/csv; charset=UTF-8',
            'Content-Disposition' => "attachment; filename=\"laso-{$dataset}-{$date}.csv\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function systemAnalytics(Request $request): View
    {
        $includeTest = $request->boolean('includeTest');
        $data = null;
        $pageError = null;

        try {
            $data = $this->api->get('/admin/analytics/system', [
                'includeTest' => $includeTest ? 'true' : null,
            ]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('analytics.system', [
            'includeTest' => $includeTest,
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function retentionAnalytics(Request $request): View
    {
        $preset = (string) $request->query('preset', '30d');
        $data = null;
        $pageError = null;

        try {
            $data = $this->api->get('/admin/analytics/retention', ['preset' => $preset]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('analytics.retention', [
            'preset' => $preset,
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function revenueAnalytics(Request $request): View
    {
        $includeSandbox = $request->boolean('includeSandbox');
        $data = null;
        $pageError = null;

        try {
            $data = $this->api->get('/admin/analytics/revenue', [
                'includeSandbox' => $includeSandbox ? 'true' : null,
            ]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('analytics.revenue', [
            'includeSandbox' => $includeSandbox,
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function paymentLogs(): View
    {
        $data = null;
        $pageError = null;

        try {
            $data = $this->api->get('/admin/payments/logs', ['limit' => 50]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('analytics.payment-logs', [
            'data' => $data,
            'pageError' => $pageError,
        ]);
    }

    public function systemLogs(Request $request): View
    {
        $selectedCat = (string) $request->query('category', '');
        $level = (string) $request->query('level', '');
        $summary = [];
        $logs = null;
        $pageError = null;

        try {
            $s = $this->api->get('/admin/system/logs/summary');
            $summary = is_array($s) ? $s : [];
            $logs = $this->api->get('/admin/system/logs', [
                'category' => $selectedCat ?: null,
                'level' => $level ?: null,
                'limit' => 50,
            ]);
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('analytics.system-logs', [
            'summary' => $summary,
            'selectedCat' => $selectedCat,
            'level' => $level,
            'logs' => $logs,
            'pageError' => $pageError,
        ]);
    }
}
