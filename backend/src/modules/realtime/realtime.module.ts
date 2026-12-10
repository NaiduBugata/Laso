import { Global, Injectable, Logger, Module, OnModuleInit } from '@nestjs/common';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
} from '@nestjs/websockets';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Server, Socket } from 'socket.io';
import { verifyJwtToken } from '../../common/utils/crypto.util';
import { ACTIVE_RIDE_STATUS_CODES, ADMIN_ROLES, UserRole } from '../../contracts/enums';
import { OutboxService } from '../../database/database.module';
import { Ride, RideDocument } from '../../database/schemas/rides-dispatch.schemas';
import { ParcelOrder, ParcelOrderDocument } from '../../database/schemas/parcel-logistics.schemas';
import { ChatMessage, ChatMessageDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';
import { v4 as uuidv4 } from 'uuid';

interface SocketPrincipal {
  userId: string;
  role: UserRole;
  sessionId: string;
}

@WebSocketGateway({
  cors: { origin: true, credentials: true },
  transports: ['websocket', 'polling'],
})
@Injectable()
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit {
  @WebSocketServer()
  server!: Server;

  private readonly logger = new Logger(RealtimeGateway.name);

  constructor(
    @InjectModel(Ride.name) private readonly rideModel: Model<RideDocument>,
    @InjectModel(ParcelOrder.name) private readonly parcelModel: Model<ParcelOrderDocument>,
    @InjectModel(ChatMessage.name) private readonly chatModel: Model<ChatMessageDocument>,
    private readonly outbox: OutboxService,
  ) {}

  onModuleInit(): void {
    this.outbox.registerHandler('ride.status.changed', ({ payload }) => {
      this.emitRideStatus(payload);
    });
    this.outbox.registerHandler('driver.ride.offer', ({ payload }) => {
      const driverId = String(payload.driverId || '');
      if (driverId && this.server) {
        this.server.to(`driver:${driverId}`).emit('driver:ride_offer', payload);
      }
    });
    this.outbox.registerHandler('parcel.driver.offer', ({ payload }) => {
      const driverId = String(payload.driverId || '');
      if (driverId && this.server) {
        this.server.to(`driver:${driverId}`).emit('driver:parcel_offer', payload);
      }
    });
    this.outbox.registerHandler('parcel.status.changed', ({ payload }) => {
      const parcelId = String(payload.parcelId || '');
      const userId = String(payload.userId || '');
      const driverId = String(payload.driverId || '');
      if (this.server) {
        if (parcelId) this.server.to(`parcel:${parcelId}`).emit('parcel:status', payload);
        if (userId) this.server.to(`user:${userId}`).emit('parcel:status', payload);
        if (driverId) this.server.to(`driver:${driverId}`).emit('parcel:status', payload);
        this.server.to('admin:ops').emit('admin:parcel_update', payload);
      }
    });
    this.outbox.registerHandler('sos.created', ({ payload }) => {
      if (this.server) {
        this.server.to('admin:ops').emit('admin:sos_alert', payload);
      }
    });
    this.outbox.registerHandler('driver.status.changed', ({ payload }) => {
      if (this.server) {
        this.server.to('admin:ops').emit('admin:driver_update', payload);
      }
    });
    this.outbox.registerHandler('chat.message.created', ({ payload }) => {
      const rideId = String(payload.rideId || '');
      if (rideId && this.server) {
        this.server.to(`ride:${rideId}`).emit('receiveChatMessage', payload);
      }
    });
  }

  async handleConnection(client: Socket): Promise<void> {
    try {
      const rawAuthToken =
        (client.handshake.auth?.token as string | undefined) ||
        (client.handshake.headers?.authorization as string | undefined);
      const token = rawAuthToken?.replace(/^Bearer\s+/i, '').trim();

      if (!token) {
        client.emit('error', { code: 'SOCKET_AUTH_REQUIRED', message: 'JWT token required.' });
        client.disconnect(true);
        return;
      }

      const claims = await verifyJwtToken(token);
      if (claims.type !== 'access') {
        client.disconnect(true);
        return;
      }

      const principal: SocketPrincipal = {
        userId: String(claims.sub),
        role: claims.role as UserRole,
        sessionId: String(claims.sid),
      };
      (client.data as { principal?: SocketPrincipal }).principal = principal;

      // Server-authoritative room membership
      if (principal.role === UserRole.DRIVER) {
        await client.join(`driver:${principal.userId}`);
      } else if (ADMIN_ROLES.has(principal.role)) {
        await client.join('admin:ops');
        await client.join(`user:${principal.userId}`);
      } else {
        await client.join(`user:${principal.userId}`);
      }

      // Auto-join active ride room if one exists
      const activeFilter =
        principal.role === UserRole.DRIVER
          ? { driverId: new Types.ObjectId(principal.userId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } }
          : { userId: new Types.ObjectId(principal.userId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } };
      const activeRide = await this.rideModel.findOne(activeFilter).lean().exec();
      if (activeRide) {
        await client.join(`ride:${activeRide._id.toString()}`);
      }

      this.logger.debug(`Socket connected: ${principal.role}:${principal.userId}`);
    } catch {
      client.emit('error', { code: 'SOCKET_AUTH_INVALID', message: 'Invalid or expired JWT.' });
      client.disconnect(true);
    }
  }

  handleDisconnect(_client: Socket): void {}

  @SubscribeMessage('ride:subscribe')
  async handleRideSubscribe(@ConnectedSocket() client: Socket, @MessageBody() body: { rideId?: string }) {
    const principal = (client.data as { principal?: SocketPrincipal }).principal;
    if (!principal || !body?.rideId || !Types.ObjectId.isValid(body.rideId)) {
      return { ok: false, error: 'INVALID_REQUEST' };
    }
    const ride = await this.rideModel.findById(body.rideId).lean().exec();
    if (!ride) return { ok: false, error: 'RIDE_NOT_FOUND' };

    const isOwner =
      ride.userId.toString() === principal.userId ||
      ride.driverId?.toString() === principal.userId ||
      principal.role === UserRole.SUPER_ADMIN ||
      principal.role === UserRole.OPS_DISPATCH;
    if (!isOwner) {
      return { ok: false, error: 'FORBIDDEN' };
    }

    await client.join(`ride:${ride._id.toString()}`);
    return { ok: true, rideId: ride._id.toString(), statusCode: ride.statusCode, sequenceNumber: ride.sequenceNumber };
  }

  @SubscribeMessage('getLiveRide')
  async handleGetLiveRide(@ConnectedSocket() client: Socket) {
    const principal = (client.data as { principal?: SocketPrincipal }).principal;
    if (!principal) return { ok: false };
    const filter =
      principal.role === UserRole.DRIVER
        ? { driverId: new Types.ObjectId(principal.userId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } }
        : { userId: new Types.ObjectId(principal.userId), statusCode: { $in: ACTIVE_RIDE_STATUS_CODES } };
    const ride = await this.rideModel.findOne(filter).lean().exec();
    return ride
      ? {
          ok: true,
          rideId: ride._id.toString(),
          statusCode: ride.statusCode,
          sequenceNumber: ride.sequenceNumber,
          encodedPolyline: ride.encodedPolyline || '',
          estimatedDistanceMeters: ride.estimatedDistanceMeters,
          estimatedDurationSeconds: ride.estimatedDurationSeconds,
          routeProvider: ride.routeProvider || 'unknown',
          isRoadRoute: Boolean(ride.isRoadRoute),
        }
      : { ok: true, ride: null };
  }

  @SubscribeMessage('sendChatMessage')
  async handleSendChatMessage(
    @ConnectedSocket() client: Socket,
    @MessageBody() body: { rideId?: string; message?: string; clientMsgId?: string },
  ) {
    const principal = (client.data as { principal?: SocketPrincipal }).principal;
    if (!principal || !body?.rideId || !body?.message?.trim() || !Types.ObjectId.isValid(body.rideId)) {
      return { ok: false, error: 'INVALID_CHAT_PAYLOAD' };
    }

    const ride = await this.rideModel.findById(body.rideId).lean().exec();
    if (!ride) return { ok: false, error: 'RIDE_NOT_FOUND' };

    const isRider = ride.userId.toString() === principal.userId;
    const isDriver = ride.driverId?.toString() === principal.userId;
    if (!isRider && !isDriver) {
      return { ok: false, error: 'CHAT_FORBIDDEN' };
    }

    const clientMsgId = body.clientMsgId || uuidv4();
    const senderRole = isDriver ? 'driver' : 'user';
    const doc = await this.chatModel.findOneAndUpdate(
      { rideId: ride._id, clientMsgId },
      {
        $setOnInsert: {
          senderRole,
          senderId: new Types.ObjectId(principal.userId),
          messageType: 'text',
          body: body.message.trim().slice(0, 2000),
        },
      },
      { upsert: true, new: true },
    );

    const eventPayload = {
      id: doc._id.toString(),
      rideId: ride._id.toString(),
      senderRole: doc.senderRole,
      senderId: doc.senderId.toString(),
      body: doc.body,
      message: doc.body,
      clientMsgId: doc.clientMsgId,
      createdAt: (doc as unknown as { createdAt: Date }).createdAt,
    };

    const compatibleChat = {
      ...eventPayload,
      senderType: doc.senderRole === 'driver' ? 'driver' : 'user',
      timestamp: eventPayload.createdAt,
      success: true,
      data: {
        ...eventPayload,
        senderType: doc.senderRole === 'driver' ? 'driver' : 'user',
        timestamp: eventPayload.createdAt,
      },
    };

    this.server.to(`ride:${ride._id.toString()}`).emit('receiveChatMessage', compatibleChat);
    return { ok: true, data: eventPayload };
  }

  emitRideStatus(payload: Record<string, unknown>): void {
    if (!this.server) return;
    const rideId = String(payload.rideId || '');
    const userId = String(payload.userId || '');
    const driverId = payload.driverId ? String(payload.driverId) : '';
    const statusCode = Number(payload.statusCode);
    const compatible = {
      ...payload,
      status: statusCode,
      success: statusCode !== 20,
      message:
        statusCode === 14
          ? 'Driver accepted ride'
          : statusCode === 15
            ? 'Driver arrived at pickup'
            : statusCode === 16
              ? 'Ride started'
              : statusCode === 18
                ? 'Ride completed'
                : statusCode === 10 || statusCode === 11
                  ? 'Ride cancelled'
                  : 'Ride status updated',
      data: {
        _id: rideId,
        rideId,
        status: statusCode,
        statusCode,
        driverId,
        ...(payload.finalFareMinor !== undefined
          ? { actualFare: { totalFare: Number(payload.finalFareMinor) / 100 } }
          : {}),
      },
    };

    if (rideId) {
      this.server.to(`ride:${rideId}`).emit('rideStatus', compatible);
      if (statusCode === 16) this.server.to(`ride:${rideId}`).emit('RideOtp', compatible);
      if (statusCode === 18) this.server.to(`ride:${rideId}`).emit('completeRide', compatible);
      if (statusCode === 10 || statusCode === 11) this.server.to(`ride:${rideId}`).emit('cancelRide', compatible);
    }
    if (userId) this.server.to(`user:${userId}`).emit('rideStatus', compatible);
    if (driverId) this.server.to(`driver:${driverId}`).emit('rideStatus', compatible);
    this.server.to('admin:ops').emit('admin:ride_update', payload);
  }

  emitDriverLocationToRide(rideId: string, payload: Record<string, unknown>): void {
    if (!this.server) return;
    this.server.to(`ride:${rideId}`).emit('driver_location', payload);
    this.server.to(`ride:${rideId}`).emit('getLiveRide', {
      success: true,
      data: {
        rideId,
        driverId: payload.driverId,
        location: { coordinates: [payload.latitude, payload.longitude], timestamp: Date.now() },
        eta: payload.etaSeconds
          ? {
              duration: `${Math.max(1, Math.round(Number(payload.etaSeconds) / 60))} mins`,
              distance: `${((Number(payload.distanceRemainingMeters) || 0) / 1000).toFixed(1)} km`,
            }
          : undefined,
      },
    });
    this.server.to('admin:ops').emit('admin:driver_location', payload);
  }

  emitAdminEvent(event: string, payload: Record<string, unknown>): void {
    if (!this.server) return;
    this.server.to('admin:ops').emit(event, payload);
  }
}

@Global()
@Module({
  providers: [RealtimeGateway],
  exports: [RealtimeGateway],
})
export class RealtimeModule {}
