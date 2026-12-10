<?php

namespace Tests\Unit;

use App\Support\Format;
use App\Support\Rbac;
use PHPUnit\Framework\TestCase;

class FormatAndRbacTest extends TestCase
{
    public function test_money_formats_minor_units_by_currency(): void
    {
        $this->assertSame('BTN 125.50', Format::money(12550, 'btn'));
        $this->assertSame('INR 0.00', Format::money(0, 'INR'));
    }

    public function test_csv_formula_injection_is_neutralized(): void
    {
        $this->assertSame("'=CMD|'/C calc'!A0", Format::escapeCsvCell("=CMD|'/C calc'!A0"));
        $this->assertSame("'+1234", Format::escapeCsvCell('+1234'));
        $this->assertSame("'-100", Format::escapeCsvCell('-100'));
        $this->assertSame("'@SUM(1,2)", Format::escapeCsvCell('@SUM(1,2)'));
        $this->assertSame('Normal Text', Format::escapeCsvCell('Normal Text'));

        $raw = "Ride,Rider\nLASO-1,\"=HYPERLINK(\"\"http://evil\"\")\"\n";
        $sanitized = Format::sanitizeCsvContent($raw);
        $this->assertStringContainsString("\"'=HYPERLINK", $sanitized);
    }

    public function test_rbac_role_permissions_enforce_least_privilege(): void
    {
        $finance = ['role' => 'finance', 'permissions' => []];
        $kyc = ['role' => 'kyc_reviewer', 'permissions' => []];
        $readOnly = ['role' => 'read_only', 'permissions' => []];
        $super = ['role' => 'super_admin', 'permissions' => []];

        $this->assertTrue(Rbac::canAccess($finance, 'finance'));
        $this->assertFalse(Rbac::canAccess($finance, 'super_admin'));

        $this->assertTrue(Rbac::canAccess($kyc, 'drivers_kyc_write'));
        $this->assertFalse(Rbac::canAccess($kyc, 'finance'));

        $this->assertTrue(Rbac::canAccess($readOnly, 'dashboard'));
        $this->assertFalse(Rbac::canAccess($readOnly, 'operations_write'));
        $this->assertFalse(Rbac::canAccess($readOnly, 'finance'));

        $this->assertTrue(Rbac::canAccess($super, 'super_admin'));
        $this->assertNotEmpty(Rbac::sidebarGroups());
    }
}
