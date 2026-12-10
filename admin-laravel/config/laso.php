<?php

return [
    'api_base_url' => rtrim((string) env('LASO_API_BASE_URL', 'http://127.0.0.1:3000/api/v1'), '/'),
    'socket_url' => rtrim((string) env('LASO_SOCKET_URL', 'http://127.0.0.1:3000'), '/'),
    'timeout' => (int) env('LASO_API_TIMEOUT', 30),

    'roles' => [
        'super_admin' => [
            'label' => 'Super Admin',
            'description' => 'Full platform governance, administrators, RBAC, and system utilities.',
        ],
        'ops_dispatch' => [
            'label' => 'Operations & Dispatch',
            'description' => 'Live rides, dispatch intervention, drivers, vehicles, parcels, outstation, and safety.',
        ],
        'kyc_reviewer' => [
            'label' => 'KYC Reviewer',
            'description' => 'Daily and outstation KYC queues, document inspection, and vehicle approvals.',
        ],
        'finance' => [
            'label' => 'Finance',
            'description' => 'Payments, refunds, double-entry wallet ledger, driver earnings, payouts, and reports.',
        ],
        'support' => [
            'label' => 'Support',
            'description' => 'Support tickets, cancellation reasons, announcements, and rider assistance.',
        ],
        'read_only' => [
            'label' => 'Read Only',
            'description' => 'Non-mutating visibility into operational dashboards and logs.',
        ],
    ],
];
