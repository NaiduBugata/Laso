import {
  Body,
  Controller,
  Get,
  Header,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AuthenticatedPrincipal, CurrentUser, Roles } from '../../common/decorators/auth.decorators';
import { KycStatus, UserRole } from '../../contracts/enums';
import { AdminReportsService } from './admin-reports.service';
import { AdminFleetGrowthService } from './admin-fleet-growth.service';
import { AdminSystemService } from './admin-system.service';

const ALL_ADMIN = [
  UserRole.SUPER_ADMIN,
  UserRole.OPS_DISPATCH,
  UserRole.KYC_REVIEWER,
  UserRole.FINANCE,
  UserRole.SUPPORT,
  UserRole.READ_ONLY,
];

@ApiTags('Admin Extended Platform')
@ApiBearerAuth()
@Controller('api/v1/admin')
export class AdminExtendedController {
  constructor(
    private readonly reports: AdminReportsService,
    private readonly fleet: AdminFleetGrowthService,
    private readonly system: AdminSystemService,
  ) {}

  @Get('dashboard/overview')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Expanded KTS-parity dashboard metrics (rides, riders, drivers, logistics, multi-currency finance, trends)' })
  dashboardOverview(@Query() q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    return this.reports.getExpandedDashboard(q);
  }

  // Reports
  @Get('reports/daily-rides')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.FINANCE, UserRole.SUPPORT, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Paginated Daily Ride Reports with full filter suite & matching status summaries' })
  dailyRideReports(@Query() q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    return this.reports.listDailyRideReports(q);
  }

  @Get('reports/daily-rides/export')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.FINANCE)
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @ApiOperation({ summary: 'Export filtered Daily Ride Reports CSV with formula-injection protection & phone masking' })
  exportDailyRides(@Query() q: Record<string, string | undefined>): Promise<string> {
    return this.reports.exportDailyRidesCsv(q);
  }

  @Get('reports/pool-rides')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Pool ride reports distinguishing shared trips vs passenger bookings' })
  poolRideReports(@Query() q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    return this.reports.listPoolRideReports(q);
  }

  // Outstation & Bidding
  @Get('outstation/requests')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'List Outstation trip requests with driver bids and summary totals' })
  listOutstation(@Query() q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    return this.reports.listOutstationRequests(q);
  }

  @Post('outstation/requests')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create Outstation trip request for dispatch & bidding board' })
  createOutstation(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.reports.createOutstationRequest(admin, body);
  }

  @Post('outstation/requests/:requestId/bids')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Record Outstation bid from Outstation-KYC approved driver' })
  bidOutstation(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('requestId') requestId: string,
    @Body() body: Record<string, unknown>,
  ): Promise<Record<string, unknown>> {
    return this.reports.createOutstationBid(admin, requestId, body);
  }

  @Post('outstation/requests/:requestId/bids/:bidId/accept')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Atomically accept single Outstation bid using MongoDB ACID transaction' })
  acceptOutstationBid(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('requestId') requestId: string,
    @Param('bidId') bidId: string,
  ): Promise<Record<string, unknown>> {
    return this.reports.acceptOutstationBid(admin, requestId, bidId);
  }

  // Analytics & Payment Gateway Logs
  @Get('analytics/system')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'System analytics reconciling ride rates, segment shares & recognized platform revenue' })
  systemAnalytics(@Query('from') from?: string, @Query('to') to?: string, @Query('includeTest') includeTest?: string): Promise<Record<string, unknown>> {
    return this.reports.getSystemAnalytics({ from, to, includeTest });
  }

  @Get('analytics/retention')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Customer retention analytics with repeat rate formulas, top corridors & hourly demand' })
  retentionAnalytics(@Query() q: { preset?: string; from?: string; to?: string }): Promise<Record<string, unknown>> {
    return this.reports.getCustomerRetentionAnalytics(q);
  }

  @Get('analytics/revenue')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Currency-separated revenue analytics and transparent month-end projections' })
  revenueAnalytics(@Query('includeSandbox') includeSandbox?: string): Promise<Record<string, unknown>> {
    return this.reports.getRevenueAnalytics({ includeSandbox });
  }

  @Get('payments/logs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Sanitized payment gateway logs (tokens/secrets stripped, sandbox flagged)' })
  paymentLogs(@Query() q: Record<string, string | undefined>): Promise<Record<string, unknown>> {
    return this.reports.listPaymentLogs(q);
  }

  // Fleet, Segments, Vehicle Models, Subscriptions & Ads
  @Patch('vehicle-categories/reorder')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Persist ordered vehicle segment display positions' })
  reorderSegments(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: { orderedSlugs: string[] }): Promise<Record<string, unknown>> {
    return this.fleet.reorderVehicleCategories(admin, body.orderedSlugs || []);
  }

  @Get('vehicle-groups')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List vehicle segment groupings' })
  listGroups(): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listVehicleGroups();
  }

  @Put('vehicle-groups')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create or update vehicle segment group with circular parent protection' })
  upsertGroup(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.upsertVehicleGroup(admin, body);
  }

  @Get('vehicle-models')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List vehicle model catalog & Outstation vehicle configurations' })
  listModels(@Query('isOutstation') isOutstation?: string): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listVehicleModels(isOutstation);
  }

  @Post('vehicle-models')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create vehicle model catalog entry' })
  createModel(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.createVehicleModel(admin, body);
  }

  @Patch('vehicle-models/:id/status')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Activate, deactivate or archive vehicle model (no destructive deletion)' })
  modelStatus(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('id') id: string,
    @Body() body: { status: 'active' | 'inactive' | 'archived' },
  ): Promise<Record<string, unknown>> {
    return this.fleet.updateVehicleModelStatus(admin, id, body.status);
  }

  @Get('pricing-rules/preview')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Preview deterministic pricing hierarchy resolution' })
  previewPricing(
    @Query('regionSlug') regionSlug = 'thimphu',
    @Query('vehicleCategorySlug') vehicleCategorySlug = 'laso-sedan',
    @Query('rideType') rideType = '10',
  ): Promise<Record<string, unknown>> {
    return this.fleet.previewPricingRule(regionSlug, vehicleCategorySlug, Number(rideType));
  }

  @Get('subscriptions/plans')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List Driver daily segment, Outstation & Advertisement subscription plans' })
  listPlans(@Query('category') category?: string): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listSubscriptionPlans(category);
  }

  @Put('subscriptions/plans')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create or update backend-computed Driver or Ads subscription plan' })
  upsertPlan(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.upsertSubscriptionPlan(admin, body);
  }

  @Post('subscriptions/sandbox-purchase')
  @Roles(UserRole.SUPER_ADMIN, UserRole.FINANCE)
  @ApiOperation({ summary: 'Issue sandbox driver subscription with immutable plan snapshot' })
  purchasePlan(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: { driverId: string; planId: string }): Promise<Record<string, unknown>> {
    return this.fleet.sandboxPurchaseSubscription(admin, body.driverId, body.planId);
  }

  @Get('subscriptions/records')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List purchased driver subscriptions with live expiration check' })
  listSubRecords(): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listDriverSubscriptions();
  }

  @Get('ads')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List Outstation advertisements and agency placements' })
  listAds(@Query('approvalStatus') approvalStatus?: string): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listAds(approvalStatus);
  }

  @Post('ads')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create advertisement record (pending approval; unavailable placements flagged)' })
  createAd(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.createOrUpdateAd(admin, body);
  }

  @Post('ads/:adId/review')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Approve or reject Outstation advertisement' })
  reviewAd(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('adId') adId: string,
    @Body() body: { approvalStatus: 'approved' | 'rejected'; isActive?: boolean },
  ): Promise<Record<string, unknown>> {
    return this.fleet.reviewAd(admin, adId, body.approvalStatus, body.isActive);
  }

  // KYC Scopes, Bulk Approvals, Locations, Reasons, Required Actions
  @Post('drivers/:driverId/scoped-kyc-review')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER)
  @ApiOperation({ summary: 'Independently approve or reject Daily Ride KYC vs Outstation KYC' })
  scopedKyc(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Param('driverId') driverId: string,
    @Body() body: { kycScope: 'daily' | 'outstation' | 'all'; decision: KycStatus; reason?: string },
  ): Promise<Record<string, unknown>> {
    return this.fleet.reviewScopedKyc(admin, driverId, body);
  }

  @Post('vehicles/bulk-review')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN, UserRole.KYC_REVIEWER, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Controlled bulk vehicle review enforcing per-vehicle expiry & compliance checks' })
  bulkVehicles(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Body() body: { vehicleIds: string[]; decision: 'approved' | 'rejected'; reason?: string },
  ): Promise<Record<string, unknown>> {
    return this.fleet.bulkVehicleReview(admin, body);
  }

  @Get('locations/subdivisions')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List country-aware State/District and City subdivisions' })
  listSubdivisions(@Query('countryCode') countryCode?: string): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listSubdivisions(countryCode);
  }

  @Put('locations/subdivisions')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create or update administrative District/State/City subdivision' })
  upsertSubdivision(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.upsertSubdivision(admin, body);
  }

  @Put('support/reasons')
  @Roles(UserRole.SUPER_ADMIN, UserRole.SUPPORT)
  @ApiOperation({ summary: 'Create, update or archive localized Support & Cancellation Reasons' })
  upsertSupportReason(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.upsertSupportReason(admin, body);
  }

  @Get('required-actions')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List configured Required Actions for drivers, vehicles and riders' })
  listRequiredActions(): Promise<Array<Record<string, unknown>>> {
    return this.fleet.listRequiredActions();
  }

  @Put('required-actions')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Create or update whitelisted Required Action definition' })
  upsertRequiredAction(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.fleet.upsertRequiredAction(admin, body);
  }

  // Site Content, Email Templates, System Info, Logs, Cache, Dev Generator
  @Get('site-content')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List draft and published Site Content pages & policies' })
  listContent(): Promise<Array<Record<string, unknown>>> {
    return this.system.listSiteContent();
  }

  @Put('site-content')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Save or publish versioned Site Content (drafts/policies)' })
  upsertContent(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.system.upsertSiteContent(admin, body);
  }

  @Get('email-templates')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'List LaSO Email Templates' })
  listEmailTemplates(): Promise<Array<Record<string, unknown>>> {
    return this.system.listEmailTemplates();
  }

  @Put('email-templates')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Save or publish sanitized Email Template with version snapshot' })
  upsertEmailTemplate(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: Record<string, unknown>): Promise<Record<string, unknown>> {
    return this.system.upsertEmailTemplate(admin, body);
  }

  @Get('email-templates/:templateKey/preview')
  @Roles(...ALL_ADMIN)
  @ApiOperation({ summary: 'Render sanitized LaSO-branded email preview with synthetic placeholder values' })
  previewEmail(@Param('templateKey') templateKey: string, @Query('locale') locale?: string): Promise<Record<string, unknown>> {
    return this.system.previewEmailTemplate(templateKey, locale);
  }

  @Get('system/logs/summary')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Fetch 17-category operational log summary counters & health status' })
  logsSummary(): Promise<Array<Record<string, unknown>>> {
    return this.system.getLogsSummary();
  }

  @Get('system/logs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH, UserRole.READ_ONLY)
  @ApiOperation({ summary: 'Query sanitized structured operational logs (no raw secrets or filesystem access)' })
  queryLogs(@Query() q: { category?: string; level?: string; search?: string; page?: string; limit?: string }): Promise<Record<string, unknown>> {
    return this.system.queryLogs(q);
  }

  @Get('system/info')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'Inspect real Node.js runtime, RAM, CPU, disk & service health metrics' })
  systemInfo(): Promise<Record<string, unknown>> {
    return this.system.getSystemInfo();
  }

  @Get('system/cache')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'List safe Redis cache namespaces (sessions/OTP/locks/BullMQ excluded)' })
  listCache(): Promise<Array<Record<string, unknown>>> {
    return this.system.listCacheNamespaces();
  }

  @Post('system/cache/invalidate')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Safely invalidate a whitelisted Redis cache prefix with audit reason' })
  invalidateCache(@CurrentUser() admin: AuthenticatedPrincipal, @Body() body: { namespace: string; reason: string }): Promise<Record<string, unknown>> {
    return this.system.invalidateCacheNamespace(admin, body.namespace, body.reason);
  }

  @Get('dev/ride-generator/runs')
  @Roles(UserRole.SUPER_ADMIN, UserRole.OPS_DISPATCH)
  @ApiOperation({ summary: 'List isolated synthetic ride generation test runs' })
  listGenRuns(): Promise<Array<Record<string, unknown>>> {
    return this.system.listGeneratorRuns();
  }

  @Post('dev/ride-generator/generate')
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Generate strictly isolated synthetic test rides (disabled in staging/production)' })
  genTestRides(
    @CurrentUser() admin: AuthenticatedPrincipal,
    @Body() body: { count?: number; segmentSlug?: string; rideType?: number; regionSlug?: string; scenario?: string },
  ): Promise<Record<string, unknown>> {
    return this.system.generateSyntheticRides(admin, body);
  }

  @Post('dev/ride-generator/:runId/cleanup')
  @HttpCode(HttpStatus.OK)
  @Roles(UserRole.SUPER_ADMIN)
  @ApiOperation({ summary: 'Clean up synthetic test rides belonging to a single test runId' })
  cleanupGenRun(@CurrentUser() admin: AuthenticatedPrincipal, @Param('runId') runId: string): Promise<Record<string, unknown>> {
    return this.system.cleanupSyntheticRun(admin, runId);
  }
}
