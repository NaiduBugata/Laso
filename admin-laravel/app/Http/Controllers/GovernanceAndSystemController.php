<?php

namespace App\Http\Controllers;

use App\Services\Api\LasoApiClient;
use App\Services\Api\LasoApiException;
use App\Services\Auth\AdminAuthService;
use App\Support\Rbac;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\View\View;

class GovernanceAndSystemController extends Controller
{
    public function __construct(
        private readonly LasoApiClient $api,
        private readonly AdminAuthService $auth,
    ) {
    }

    public function updatePreferenceTheme(Request $request): JsonResponse|RedirectResponse
    {
        $theme = $request->input('theme', 'light');
        if (!in_array($theme, ['light', 'dark'], true)) {
            $theme = 'light';
        }
        session(['laso_theme' => $theme]);

        if ($request->expectsJson()) {
            return response()->json(['theme' => $theme])->cookie('laso_theme', $theme, 60 * 24 * 30);
        }

        return back()->cookie('laso_theme', $theme, 60 * 24 * 30);
    }

    public function supportReasons(Request $request): View
    {
        $reasonType = (string) $request->query('reasonType', '');
        $reasons = [];
        $pageError = null;

        try {
            $res = $this->api->get('/admin/support/reasons');
            $all = is_array($res) ? $res : [];
            $reasons = $reasonType !== ''
                ? array_values(array_filter($all, fn ($r) => (string) ($r['reasonType'] ?? '') === $reasonType))
                : $all;
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.support-reasons', [
            'reasons' => $reasons,
            'reasonType' => $reasonType,
            'pageError' => $pageError,
        ]);
    }

    public function upsertSupportReason(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'reasonType' => ['required', 'integer', 'min:1', 'max:12'],
            'code' => ['required', 'string', 'max:64'],
            'label' => ['required', 'string', 'max:200'],
            'sortOrder' => ['nullable', 'integer', 'min:0'],
        ]);

        try {
            $this->api->put('/admin/support/reasons', [
                'reasonType' => (int) $validated['reasonType'],
                'code' => strtoupper(trim($validated['code'])),
                'label' => trim($validated['label']),
                'sortOrder' => (int) ($validated['sortOrder'] ?? 10),
            ]);

            return back()->with('success', 'Support reason saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function supportTickets(Request $request): View
    {
        $statusFilter = (string) $request->query('status', '');
        $roleFilter = (string) $request->query('reporterRole', '');
        $inspectId = (string) $request->query('inspect', '');
        $page = max(1, (int) $request->query('page', 1));

        $items = [];
        $total = 0;
        $detail = null;
        $pageError = null;

        try {
            $res = $this->api->get('/admin/support/tickets', [
                'status' => $statusFilter ?: null,
                'reporterRole' => $roleFilter ?: null,
                'page' => $page,
                'limit' => 50,
            ]);
            $items = $res['items'] ?? [];
            $total = (int) ($res['total'] ?? count($items));
            if ($inspectId !== '') {
                $detail = $this->api->get("/admin/support/tickets/{$inspectId}");
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.support-tickets', [
            'statusFilter' => $statusFilter,
            'roleFilter' => $roleFilter,
            'page' => $page,
            'items' => $items,
            'total' => $total,
            'detail' => $detail,
            'pageError' => $pageError,
        ]);
    }

    public function replyTicket(Request $request, string $ticketId): RedirectResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1500'],
        ]);

        try {
            $this->api->post("/admin/support/tickets/{$ticketId}/reply", [
                'message' => trim($validated['message']),
            ]);

            return back()->with('success', 'Support reply posted.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function updateTicket(Request $request, string $ticketId): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:open,in_progress,resolved,closed'],
        ]);

        try {
            $this->api->patch("/admin/support/tickets/{$ticketId}", [
                'status' => $validated['status'],
            ]);

            return back()->with('success', "Ticket marked {$validated['status']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function requiredActions(): View
    {
        $items = [];
        $pageError = null;

        try {
            $items = $this->api->get('/admin/required-actions');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.required-actions', [
            'items' => is_array($items) ? $items : [],
            'pageError' => $pageError,
        ]);
    }

    public function upsertRequiredAction(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'actionKey' => ['required', 'string', 'max:80'],
            'title' => ['required', 'string', 'max:160'],
            'targetAudience' => ['required', 'in:driver,vehicle,rider'],
            'priority' => ['nullable', 'in:low,medium,high'],
        ]);

        try {
            $this->api->put('/admin/required-actions', [
                'actionKey' => trim($validated['actionKey']),
                'title' => trim($validated['title']),
                'targetAudience' => $validated['targetAudience'],
                'priority' => $validated['priority'] ?? 'high',
                'blocking' => $request->boolean('blocking'),
            ]);

            return back()->with('success', 'Required action definition saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function notifications(): View
    {
        $items = [];
        $pageError = null;

        try {
            $res = $this->api->get('/admin/notifications');
            $items = is_array($res) ? $res : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.notifications', [
            'items' => $items,
            'pageError' => $pageError,
        ]);
    }

    public function sendNotification(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'recipientRole' => ['required', 'in:user,driver'],
            'regionSlug' => ['nullable', 'string', 'max:64'],
            'title' => ['required', 'string', 'max:140'],
            'body' => ['required', 'string', 'max:600'],
        ]);

        try {
            $payload = [
                'recipientRole' => $validated['recipientRole'],
                'title' => trim($validated['title']),
                'body' => trim($validated['body']),
            ];
            if (!empty(trim((string) ($validated['regionSlug'] ?? '')))) {
                $payload['regionSlug'] = trim((string) $validated['regionSlug']);
            }
            $res = $this->api->post('/admin/notifications', $payload);
            $count = (int) ($res['sentCount'] ?? 0);

            return back()->with('success', "Dispatched {$count} targeted notifications.");
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function safety(): View
    {
        $items = [];
        $pageError = null;

        try {
            $res = $this->api->get('/admin/sos');
            $items = is_array($res) ? $res : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.safety', [
            'items' => $items,
            'pageError' => $pageError,
        ]);
    }

    public function acknowledgeSos(string $incidentId): RedirectResponse
    {
        try {
            $this->api->post("/admin/sos/{$incidentId}/acknowledge", [
                'notes' => 'Safety responder assigned',
            ]);
            $this->auth->clearSidebarCache();

            return back()->with('success', 'SOS incident acknowledged.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function resolveSos(Request $request, string $incidentId): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:resolved,false_alarm'],
            'notes' => ['nullable', 'string', 'max:300'],
        ]);

        try {
            $this->api->post("/admin/sos/{$incidentId}/resolve", [
                'status' => $validated['status'],
                'notes' => $validated['notes'] ?: 'Incident closed cleanly',
            ]);
            $this->auth->clearSidebarCache();

            return back()->with('success', "SOS marked {$validated['status']}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function content(Request $request): View
    {
        $items = [];
        $editing = null;
        $editId = (string) $request->query('edit', '');
        $pageError = null;

        try {
            $res = $this->api->get('/admin/site-content');
            $items = is_array($res) ? $res : [];
            if ($editId === 'new') {
                $editing = ['key' => 'announcement', 'locale' => 'en', 'title' => '', 'body' => '', 'status' => 'draft'];
            } elseif ($editId !== '') {
                foreach ($items as $it) {
                    if (($it['id'] ?? $it['_id'] ?? '') === $editId) {
                        $editing = $it;
                        break;
                    }
                }
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.content', [
            'items' => $items,
            'editing' => $editing,
            'pageError' => $pageError,
        ]);
    }

    public function upsertContent(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'key' => ['required', 'string', 'max:80'],
            'locale' => ['required', 'string', 'max:12'],
            'title' => ['required', 'string', 'max:200'],
            'body' => ['required', 'string', 'max:8000'],
            'status' => ['required', 'in:draft,published,archived'],
        ]);

        try {
            $this->api->put('/admin/site-content', $validated);

            return redirect()->route('content.index')->with('success', 'Site content updated.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function emailTemplates(Request $request): View
    {
        $templates = [];
        $selectedKey = (string) $request->query('key', '');
        $preview = null;
        $editing = null;
        $pageError = null;

        try {
            $res = $this->api->get('/admin/email-templates');
            $templates = is_array($res) ? $res : [];
            if ($selectedKey === '' && $templates !== []) {
                $selectedKey = (string) ($templates[0]['templateKey'] ?? '');
            }
            if ($selectedKey !== '') {
                foreach ($templates as $t) {
                    if (($t['templateKey'] ?? '') === $selectedKey) {
                        $editing = $t;
                        break;
                    }
                }
                try {
                    $preview = $this->api->get("/admin/email-templates/{$selectedKey}/preview");
                } catch (LasoApiException) {
                    $preview = null;
                }
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.email-templates', [
            'templates' => $templates,
            'selectedKey' => $selectedKey,
            'currentTpl' => $editing,
            'preview' => $preview,
            'openEdit' => $request->boolean('edit'),
            'pageError' => $pageError,
        ]);
    }

    public function upsertEmailTemplate(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'templateKey' => ['required', 'string', 'max:80'],
            'name' => ['nullable', 'string', 'max:140'],
            'subject' => ['required', 'string', 'max:240'],
            'bodyHtml' => ['required', 'string', 'max:15000'],
            'status' => ['nullable', 'in:draft,active,archived'],
        ]);

        try {
            $this->api->put('/admin/email-templates', [
                'templateKey' => $validated['templateKey'],
                'name' => $validated['name'] ?: $validated['templateKey'],
                'subject' => $validated['subject'],
                'bodyHtml' => $validated['bodyHtml'],
                'status' => $validated['status'] ?? 'active',
            ]);

            return redirect()->route('admin.email-templates', ['key' => $validated['templateKey']])
                ->with('success', 'Email template saved.');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function adminUsers(): View
    {
        $items = [];
        $pageError = null;
        try {
            $res = $this->api->get('/admin/admin-users');
            $items = is_array($res) ? $res : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.admin-users', [
            'items' => $items,
            'pageError' => $pageError,
        ]);
    }

    public function createAdminUser(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'fullName' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email'],
            'role' => ['required', 'in:ops_dispatch,kyc_reviewer,finance,support,read_only,super_admin'],
            'password' => ['required', 'string', 'min:12'],
        ]);

        try {
            $this->api->post('/admin/admin-users', $validated);

            return back()->with('success', 'Administrator account created.');
        } catch (LasoApiException $e) {
            return back()->withInput($request->except('password'))->with('error', $e->getMessage());
        }
    }

    public function updateAdminUser(Request $request, string $adminId): RedirectResponse
    {
        try {
            $this->api->patch("/admin/admin-users/{$adminId}", [
                'isActive' => $request->boolean('nextActive'),
            ]);

            return back()->with('success', 'Administrator status updated.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function roles(): View
    {
        $roles = [];
        $pageError = null;
        try {
            $res = $this->api->get('/admin/roles');
            if (is_array($res)) {
                if (array_is_list($res)) {
                    $roles = $res;
                } else {
                    foreach ($res as $roleName => $perms) {
                        $roles[] = ['role' => $roleName, 'permissions' => (array) $perms];
                    }
                }
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.roles', [
            'roles' => $roles,
            'pageError' => $pageError,
        ]);
    }

    public function auditLogs(Request $request): View
    {
        $action = (string) $request->query('action', '');
        $page = max(1, (int) $request->query('page', 1));
        $items = [];
        $total = 0;
        $pageError = null;

        try {
            $res = $this->api->get('/admin/audit-logs', [
                'action' => $action ?: null,
                'page' => $page,
                'limit' => 50,
            ]);
            $items = $res['items'] ?? [];
            $total = (int) ($res['total'] ?? count($items));
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.audit-logs', [
            'action' => $action,
            'page' => $page,
            'items' => $items,
            'total' => $total,
            'pageError' => $pageError,
        ]);
    }

    public function systemInfo(): View
    {
        $info = null;
        $pageError = null;
        try {
            $info = $this->api->get('/admin/system/info');
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.system-info', [
            'info' => $info,
            'pageError' => $pageError,
        ]);
    }

    public function cache(): View
    {
        $namespaces = [];
        $pageError = null;
        try {
            $res = $this->api->get('/admin/system/cache');
            $namespaces = is_array($res) ? $res : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.cache', [
            'namespaces' => $namespaces,
            'pageError' => $pageError,
        ]);
    }

    public function invalidateCache(Request $request, string $namespace): RedirectResponse
    {
        $reason = trim((string) $request->input('reason', 'Manual config cache refresh')) ?: 'Manual config cache refresh';

        try {
            $res = $this->api->post('/admin/system/cache/invalidate', [
                'namespace' => $namespace,
                'reason' => $reason,
            ]);
            $deleted = (int) ($res['deletedKeys'] ?? 0);

            return back()->with('success', "Invalidated {$namespace} ({$deleted} keys cleared).");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function rideGenerator(): View
    {
        $runs = [];
        $pageError = null;
        try {
            $res = $this->api->get('/admin/dev/ride-generator/runs');
            $runs = is_array($res) ? $res : [];
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.ride-generator', [
            'runs' => $runs,
            'pageError' => $pageError,
        ]);
    }

    public function generateTestRides(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'count' => ['required', 'integer', 'min:1', 'max:25'],
            'segmentSlug' => ['required', 'string', 'max:64'],
            'scenario' => ['required', 'in:completed,requested,user_cancelled,no_driver'],
            'regionSlug' => ['nullable', 'string', 'max:64'],
        ]);

        try {
            $this->api->post('/admin/dev/ride-generator/generate', [
                'count' => (int) $validated['count'],
                'segmentSlug' => $validated['segmentSlug'],
                'scenario' => $validated['scenario'],
                'regionSlug' => $validated['regionSlug'] ?: 'thimphu',
            ]);

            return back()->with('success', 'Generated isolated synthetic test rides (excluded from production totals by default).');
        } catch (LasoApiException $e) {
            return back()->withInput()->with('error', $e->getMessage());
        }
    }

    public function cleanupTestRides(string $runId): RedirectResponse
    {
        try {
            $res = $this->api->post("/admin/dev/ride-generator/{$runId}/cleanup");
            $deleted = (int) ($res['deletedCount'] ?? 0);

            return back()->with('success', "Cleaned up {$deleted} synthetic rides from {$runId}.");
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function settings(): View
    {
        $admin = $this->auth->me();
        $configs = [];
        $sessions = [];
        $pageError = null;

        try {
            $sessions = $this->auth->sessions();
            if (Rbac::hasRole($admin, ['super_admin', 'read_only', 'ops_dispatch', 'finance'])) {
                $cfgRes = $this->api->get('/admin/app-configs');
                $configs = is_array($cfgRes) ? $cfgRes : [];
            }
        } catch (LasoApiException $e) {
            $pageError = $e->getMessage();
        }

        return view('governance.settings', [
            'admin' => $admin,
            'configs' => $configs,
            'sessions' => $sessions,
            'mfaSecret' => session('laso_mfa_setup_secret'),
            'pageError' => $pageError,
        ]);
    }

    public function changePassword(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'currentPassword' => ['required', 'string'],
            'newPassword' => ['required', 'string', 'min:12'],
        ]);

        try {
            $this->auth->changePassword($validated['currentPassword'], $validated['newPassword']);

            return back()->with('success', 'Password updated cleanly.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function setupMfa(): RedirectResponse
    {
        try {
            $res = $this->auth->setupMfa();

            return back()->with('laso_mfa_setup_secret', $res['secretBase32'] ?? null);
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }

    public function verifyMfa(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'totpCode' => ['required', 'string', 'min:6', 'max:12'],
        ]);

        try {
            $this->auth->verifyMfa($validated['totpCode']);
            session()->forget('laso_mfa_setup_secret');

            return back()->with('success', 'TOTP MFA enabled on your account.');
        } catch (LasoApiException $e) {
            return back()->with('error', $e->getMessage());
        }
    }
}
