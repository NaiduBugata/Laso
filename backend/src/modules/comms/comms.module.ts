import {
  Body,
  Controller,
  Get,
  HttpStatus,
  Injectable,
  Module,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { ApiBearerAuth, ApiOperation, ApiProperty, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, Length } from 'class-validator';
import { Model, Types } from 'mongoose';
import { v4 as uuidv4 } from 'uuid';
import { AuthenticatedPrincipal, CurrentUser } from '../../common/decorators/auth.decorators';
import { DomainException } from '../../common/filters/http-exception.filter';
import { ChatMessage, ChatMessageDocument, NotificationRecord, NotificationRecordDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { CallingProviderService } from '../../integrations/integrations.module';
import { RealtimeGateway } from '../realtime/realtime.module';

export class SendChatDto {
  @ApiProperty() @IsString() @Length(1, 2000) body!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() clientMsgId?: string;
}

@Injectable()
export class CommsService {
  constructor(
    @InjectModel(ChatMessage.name) private readonly chatModel: Model<ChatMessageDocument>,
    @InjectModel(NotificationRecord.name) private readonly notifModel: Model<NotificationRecordDocument>,
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    private readonly realtime: RealtimeGateway,
    private readonly calling: CallingProviderService,
  ) {}

  private async assertRideParticipant(rideId: string, userId: string): Promise<{ ride: RideDocument; senderRole: 'user' | 'driver' }> {
    const ride = await this.rideModel.findById(rideId).exec();
    if (!ride) throw new DomainException('RIDE_NOT_FOUND', 'Ride not found.', HttpStatus.NOT_FOUND);
    if (ride.userId.toString() === userId) return { ride, senderRole: 'user' };
    if (ride.driverId?.toString() === userId) return { ride, senderRole: 'driver' };
    throw new DomainException('CHAT_FORBIDDEN', 'You do not have access to this ride conversation.', HttpStatus.FORBIDDEN);
  }

  async getMessages(rideId: string, userId: string) {
    const { ride } = await this.assertRideParticipant(rideId, userId);
    const messages = await this.chatModel.find({ rideId: ride._id }).sort({ createdAt: 1 }).limit(200).lean().exec();
    return messages.map((m) => ({
      id: m._id.toString(),
      rideId: m.rideId.toString(),
      senderRole: m.senderRole,
      senderId: m.senderId.toString(),
      body: m.body,
      message: m.body,
      clientMsgId: m.clientMsgId,
      readAt: m.readAt,
      createdAt: (m as unknown as { createdAt: Date }).createdAt,
    }));
  }

  async sendMessage(rideId: string, userId: string, dto: SendChatDto) {
    const { ride, senderRole } = await this.assertRideParticipant(rideId, userId);
    const clientMsgId = dto.clientMsgId || uuidv4();
    const doc = await this.chatModel.findOneAndUpdate(
      { rideId: ride._id, clientMsgId },
      {
        $setOnInsert: {
          senderRole,
          senderId: new Types.ObjectId(userId),
          messageType: 'text',
          body: dto.body.trim(),
        },
      },
      { upsert: true, new: true },
    );

    const payload = {
      id: doc._id.toString(),
      rideId: ride._id.toString(),
      senderRole: doc.senderRole,
      senderId: doc.senderId.toString(),
      body: doc.body,
      message: doc.body,
      clientMsgId: doc.clientMsgId,
      createdAt: (doc as unknown as { createdAt: Date }).createdAt,
    };

    this.realtime.server?.to(`ride:${ride._id.toString()}`).emit('receiveChatMessage', payload);
    return payload;
  }

  async listNotifications(userId: string) {
    const docs = await this.notifModel
      .find({ recipientId: new Types.ObjectId(userId) })
      .sort({ createdAt: -1 })
      .limit(50)
      .lean()
      .exec();
    return docs.map((n) => ({
      id: n._id.toString(),
      category: n.category,
      title: n.title,
      body: n.body,
      data: n.data,
      readAt: n.readAt,
      createdAt: (n as unknown as { createdAt: Date }).createdAt,
    }));
  }

  async markRead(userId: string, notificationId: string) {
    await this.notifModel.updateOne(
      { _id: new Types.ObjectId(notificationId), recipientId: new Types.ObjectId(userId) },
      { $set: { readAt: new Date() } },
    );
    return { read: true };
  }

  async getMaskedCallInfo(rideId: string, userId: string) {
    await this.assertRideParticipant(rideId, userId);
    return this.calling.getMaskedCallCapability();
  }
}

@ApiTags('Chat, Notifications & Calling')
@ApiBearerAuth()
@Controller('api/v1')
export class CommsController {
  constructor(private readonly comms: CommsService) {}

  @Get('rides/:rideId/messages')
  @ApiOperation({ summary: 'Fetch persisted in-ride chat messages' })
  getMessages(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string) {
    return this.comms.getMessages(rideId, user.userId);
  }

  @Post('rides/:rideId/messages')
  @ApiOperation({ summary: 'Send and broadcast persistent in-ride chat message' })
  sendMessage(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string, @Body() dto: SendChatDto) {
    return this.comms.sendMessage(rideId, user.userId, dto);
  }

  @Get('rides/:rideId/call-relay')
  @ApiOperation({ summary: 'Check masked voice-call relay availability without exposing raw mobile numbers' })
  callRelay(@CurrentUser() user: AuthenticatedPrincipal, @Param('rideId') rideId: string) {
    return this.comms.getMaskedCallInfo(rideId, user.userId);
  }

  @Get('notifications')
  @ApiOperation({ summary: 'List authenticated user notifications' })
  notifications(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.comms.listNotifications(user.userId);
  }

  @Patch('notifications/:id/read')
  @ApiOperation({ summary: 'Mark notification read' })
  markRead(@CurrentUser() user: AuthenticatedPrincipal, @Param('id') id: string) {
    return this.comms.markRead(user.userId, id);
  }
}

@Module({
  controllers: [CommsController],
  providers: [CommsService],
  exports: [CommsService],
})
export class CommsModule {}
