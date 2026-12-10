import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Post,
  Query,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsArray, IsNumber, IsOptional, IsString } from 'class-validator';
import { Model, Types } from 'mongoose';
import { AuthenticatedPrincipal, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { generateNumericOtp, generateOpaqueToken, sha256Hex } from '../../common/utils/crypto.util';
import { fromGeoJsonPoint, toGeoJsonPoint } from '../../contracts/geo.types';
import { EmergencyContact, EmergencyContactDocument } from '../../database/schemas/auth-user.schemas';
import {
  SosIncident,
  SosIncidentDocument,
  SupportMessage,
  SupportMessageDocument,
  SupportReason,
  SupportReasonDocument,
  SupportTicket,
  SupportTicketDocument,
  TripShareToken,
  TripShareTokenDocument,
} from '../../database/schemas/comms-support-admin-reliability.schemas';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { OutboxService } from '../../database/database.module';

export class CreateTicketDto {
  @ApiPropertyOptional() @IsOptional() @IsString() rideId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() parcelId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() category?: string;
  @ApiProperty() @IsString() subject!: string;
  @ApiProperty() @IsString() description!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() attachmentKeys?: string[];
}

export class ReplyTicketDto {
  @ApiProperty() @IsString() body!: string;
  @ApiPropertyOptional() @IsOptional() @IsArray() attachmentKeys?: string[];
}

export class TriggerSosDto {
  @ApiProperty() @IsNumber() latitude!: number;
  @ApiProperty() @IsNumber() longitude!: number;
}

@Injectable()
export class SupportSafetyService {
  constructor(
    @InjectModel(SupportReason.name) private readonly reasonModel: Model<SupportReasonDocument>,
    @InjectModel(SupportTicket.name) private readonly ticketModel: Model<SupportTicketDocument>,
    @InjectModel(SupportMessage.name) private readonly msgModel: Model<SupportMessageDocument>,
    @InjectModel(SosIncident.name) private readonly sosModel: Model<SosIncidentDocument>,
    @InjectModel(TripShareToken.name) private readonly shareModel: Model<TripShareTokenDocument>,
    @InjectModel(EmergencyContact.name) private readonly contactModel: Model<EmergencyContactDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    private readonly outbox: OutboxService,
  ) {}

  async listReasons(reasonType?: number, locale = 'en') {
    const filter: Record<string, unknown> = { isActive: true };
    if (reasonType) filter.reasonType = reasonType;
    const reasons = await this.reasonModel.find(filter).sort({ reasonType: 1, sortOrder: 1 }).lean().exec();
    return reasons.map((r) => {
      const mapObj = r.labelsI18n as unknown as Record<string, string>;
      return {
        id: r._id.toString(),
        reasonType: r.reasonType,
        code: r.code,
        label: mapObj?.[locale] || mapObj?.en || r.code,
        requiresComment: r.requiresComment,
      };
    });
  }

  async createTicket(userId: string, role: string, dto: CreateTicketDto) {
    return this.ticketModel.create({
      ticketNumber: `TKT-${generateNumericOtp(6)}`,
      reporterRole: role === 'driver' ? 'driver' : 'user',
      reporterId: new Types.ObjectId(userId),
      rideId: dto.rideId && Types.ObjectId.isValid(dto.rideId) ? new Types.ObjectId(dto.rideId) : null,
      parcelId: dto.parcelId && Types.ObjectId.isValid(dto.parcelId) ? new Types.ObjectId(dto.parcelId) : null,
      category: dto.category || 'general',
      subject: dto.subject,
      description: dto.description,
      attachmentKeys: dto.attachmentKeys || [],
      status: 'open',
    });
  }

  async listMyTickets(userId: string) {
    return this.ticketModel.find({ reporterId: new Types.ObjectId(userId) }).sort({ createdAt: -1 }).limit(50).lean().exec();
  }

  async getTicketDetail(ticketId: string, userId: string, role: string): Promise<Record<string, unknown>> {
    if (!Types.ObjectId.isValid(ticketId)) {
      throw new DomainException('INVALID_TICKET_ID', 'Invalid ticket identifier.', HttpStatus.BAD_REQUEST);
    }
    const ticket = await this.ticketModel.findById(ticketId).lean().exec();
    if (!ticket) throw new DomainException('TICKET_NOT_FOUND', 'Support ticket not found.', HttpStatus.NOT_FOUND);
    const isAdmin = !['consumer', 'driver'].includes(role);
    if (!isAdmin && ticket.reporterId.toString() !== userId) {
      throw new DomainException('TICKET_FORBIDDEN', 'Unauthorized access to support ticket.', HttpStatus.FORBIDDEN);
    }
    const messages = await this.msgModel.find({ ticketId: ticket._id }).sort({ createdAt: 1 }).lean().exec();
    return { ...ticket, id: ticket._id.toString(), messages };
  }

  async replyTicket(ticketId: string, userId: string, role: string, dto: ReplyTicketDto) {
    if (!Types.ObjectId.isValid(ticketId)) {
      throw new DomainException('INVALID_TICKET_ID', 'Invalid ticket identifier.', HttpStatus.BAD_REQUEST);
    }
    const ticket = await this.ticketModel.findById(ticketId).exec();
    if (!ticket) throw new DomainException('TICKET_NOT_FOUND', 'Support ticket not found.', HttpStatus.NOT_FOUND);
    const isAdmin = !['consumer', 'driver'].includes(role);
    if (!isAdmin && ticket.reporterId.toString() !== userId) {
      throw new DomainException('TICKET_FORBIDDEN', 'Unauthorized access to support ticket.', HttpStatus.FORBIDDEN);
    }
    const senderRole = isAdmin ? 'admin' : role === 'driver' ? 'driver' : 'user';
    const msg = await this.msgModel.create({
      ticketId: ticket._id,
      senderRole,
      senderId: new Types.ObjectId(userId),
      body: dto.body.trim(),
      attachmentKeys: dto.attachmentKeys || [],
    });
    if (senderRole === 'admin' && ticket.status === 'open') {
      await this.ticketModel.updateOne({ _id: ticket._id }, { $set: { status: 'in_progress' } });
    }
    return msg;
  }

  async triggerSos(rideId: string, userId: string, role: string, dto: TriggerSosDto) {
    const ride = await this.rideModel.findById(rideId).lean().exec();
    if (!ride || (ride.userId.toString() !== userId && ride.driverId?.toString() !== userId)) {
      throw new DomainException('RIDE_NOT_FOUND', 'Ride not found or unauthorized.', HttpStatus.NOT_FOUND);
    }

    const contactsCount = await this.contactModel.countDocuments({ userId: ride.userId, notifyOnSos: true });
    const sharePlain = generateOpaqueToken(24);
    const incident = await this.sosModel.create({
      rideId: ride._id,
      triggeredByRole: role === 'driver' ? 'driver' : 'user',
      triggeredById: new Types.ObjectId(userId),
      location: toGeoJsonPoint({ latitude: dto.latitude, longitude: dto.longitude }),
      contactsNotifiedCount: contactsCount,
      status: 'active',
    });

    await this.shareModel.create({
      rideId: ride._id,
      userId: ride.userId,
      tokenHash: sha256Hex(sharePlain),
      expiresAt: new Date(Date.now() + 12 * 3600 * 1000),
    });

    await this.outbox.enqueue(null, 'sos', incident._id.toString(), 'sos.created', {
      incidentId: incident._id.toString(),
      rideId: ride._id.toString(),
      triggeredByRole: incident.triggeredByRole,
      latitude: dto.latitude,
      longitude: dto.longitude,
      status: incident.status,
      createdAt: new Date().toISOString(),
    });
    await this.outbox.flushPending();

    return {
      incidentId: incident._id.toString(),
      status: incident.status,
      emergencyDispatchNote: 'Operations team alerted. External emergency gateway integration required for automated PSAP dialing.',
      shareToken: sharePlain,
    };
  }

  async getSharedTrip(shareToken: string) {
    const record = await this.shareModel
      .findOne({ tokenHash: sha256Hex(shareToken), revokedAt: null, expiresAt: { $gt: new Date() } })
      .lean()
      .exec();
    if (!record) throw new DomainException('SHARE_LINK_INVALID', 'Trip share link expired or invalid.', HttpStatus.NOT_FOUND);

    const ride = await this.rideModel.findById(record.rideId).lean().exec();
    if (!ride) throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);

    return {
      rideNumber: ride.rideNumber,
      statusCode: ride.statusCode,
      statusName: ride.statusName,
      pickup: { address: ride.pickup.address, ...fromGeoJsonPoint(ride.pickup.location) },
      destination: { address: ride.destination.address, ...fromGeoJsonPoint(ride.destination.location) },
    };
  }
}

@ApiTags('Support & Safety')
@Controller('api/v1')
export class SupportSafetyController {
  constructor(private readonly support: SupportSafetyService) {}

  @Get('support/reasons')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List localized support/cancellation/review reasons by type (1..8)' })
  reasons(@Query('type') type?: string, @Query('locale') locale?: string) {
    return this.support.listReasons(type ? Number(type) : undefined, locale || 'en');
  }

  @Post('support/tickets')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Submit customer or driver support ticket' })
  createTicket(@CurrentUser() user: AuthenticatedPrincipal, @Body() dto: CreateTicketDto) {
    return this.support.createTicket(user.userId, user.role, dto);
  }

  @Get('support/tickets')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'List user submitted support tickets' })
  myTickets(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.support.listMyTickets(user.userId);
  }

  @Get('support/tickets/:ticketId')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Get support ticket detail & message thread' })
  ticketDetail(@CurrentUser() user: AuthenticatedPrincipal, @Param('ticketId') ticketId: string): Promise<Record<string, unknown>> {
    return this.support.getTicketDetail(ticketId, user.userId, user.role);
  }

  @Post('support/tickets/:ticketId/messages')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Reply on a support ticket' })
  replyTicket(@CurrentUser() user: AuthenticatedPrincipal, @Param('ticketId') ticketId: string, @Body() dto: ReplyTicketDto) {
    return this.support.replyTicket(ticketId, user.userId, user.role, dto);
  }

  @Post('rides/:rideId/sos')
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Trigger SOS safety incident and mint short-lived trip share token' })
  sos(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: TriggerSosDto) {
    return this.support.triggerSos(rideId, user.userId, user.role, dto);
  }

  @Public()
  @Get('safety/share/:token')
  @ApiOperation({ summary: 'Public token-gated live trip share view' })
  sharedTrip(@Param('token') token: string) {
    return this.support.getSharedTrip(token);
  }
}

@Module({
  controllers: [SupportSafetyController],
  providers: [SupportSafetyService],
  exports: [SupportSafetyService],
})
export class SupportModule {}
