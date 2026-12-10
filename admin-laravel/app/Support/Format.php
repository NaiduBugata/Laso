<?php

namespace App\Support;

use Carbon\Carbon;

class Format
{
    public const RIDE_STATUS_LABELS = [
        10 => 'CANCELED_BY_USER',
        11 => 'CANCELED_BY_DRIVER',
        12 => 'REQUESTED',
        13 => 'OFFERED',
        14 => 'ACCEPTED',
        15 => 'DRIVER_ARRIVED',
        16 => 'ONGOING',
        17 => 'ARRIVED_DESTINATION',
        18 => 'COMPLETED',
        20 => 'NO_DRIVER_AVAILABLE',
    ];

    public static function money(int|float|null $minor, ?string $currency = 'BTN'): string
    {
        $code = strtoupper($currency ?: 'BTN');
        $val = ((float) ($minor ?? 0)) / 100;

        return sprintf('%s %s', $code, number_format($val, 2));
    }

    public static function date(?string $iso): string
    {
        if (!$iso) {
            return '—';
        }
        try {
            return Carbon::parse($iso)->setTimezone('Asia/Thimphu')->format('Y-m-d H:i');
        } catch (\Throwable) {
            return $iso;
        }
    }

    public static function statusClass(?string $status): string
    {
        $s = strtolower((string) $status);
        if (in_array($s, ['approved', 'active', 'online', 'completed', 'paid', 'captured', 'settled', 'delivered', 'resolved', 'published', 'supported', 'healthy', 'connected', 'accepted'], true)) {
            return 'badge-success';
        }
        if (in_array($s, ['pending', 'in_review', 'queued', 'requested', 'searching', 'offered', 'picked_up', 'in_transit', 'ongoing', 'in_progress', 'on_hold', 'draft', 'sandbox', 'unpublished', 'resubmission_required'], true)) {
            return 'badge-warning';
        }
        if (in_array($s, ['rejected', 'suspended', 'cancelled', 'canceled', 'failed', 'error', 'offline', 'degraded', 'deleted', 'inactive', 'no_driver', 'no_driver_available', 'canceled_by_user', 'canceled_by_driver'], true)) {
            return 'badge-danger';
        }

        return 'badge-info';
    }

    public static function rideStatusLabel(?int $code, ?string $fallback = null): string
    {
        if ($fallback) {
            return $fallback;
        }

        return self::RIDE_STATUS_LABELS[$code ?? -1] ?? ('CODE_' . (string) $code);
    }

    public static function displayText(mixed $value, string $fallback = ''): string
    {
        if (is_string($value)) {
            return $value;
        }
        if (is_array($value)) {
            return (string) ($value['en'] ?? reset($value) ?? $fallback);
        }

        return $fallback;
    }

    /**
     * Neutralize spreadsheet formula injection payloads (`=`, `+`, `-`, `@`, tab, CR).
     */
    public static function escapeCsvCell(?string $cell): string
    {
        $str = (string) ($cell ?? '');
        if ($str === '') {
            return '';
        }
        $first = $str[0];
        if (in_array($first, ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'" . $str;
        }

        return $str;
    }

    /**
     * Re-encode downloaded CSV text so every cell is checked against formula injection.
     */
    public static function sanitizeCsvContent(string $rawCsv): string
    {
        $lines = preg_split("/\r\n|\n|\r/", $rawCsv);
        if ($lines === false) {
            return '';
        }
        $out = [];
        foreach ($lines as $line) {
            if ($line === '') {
                continue;
            }
            $fields = str_getcsv($line, ',', '"', '');
            $safeFields = array_map(function ($field) {
                $escaped = self::escapeCsvCell((string) $field);

                return '"' . str_replace('"', '""', $escaped) . '"';
            }, $fields);
            $out[] = implode(',', $safeFields);
        }

        return implode("\r\n", $out) . ($out ? "\r\n" : '');
    }
}
