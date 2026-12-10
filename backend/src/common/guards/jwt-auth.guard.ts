import {
  CanActivate,
  ExecutionContext,
  HttpStatus,
  Injectable,
  Optional,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import {
  ALLOW_ONBOARDING_TOKEN_KEY,
  AuthenticatedPrincipal,
  IS_PUBLIC_KEY,
  ROLES_KEY,
} from '../decorators/auth.decorators';
import { verifyJwtToken } from '../utils/crypto.util';
import { DomainException } from '../filters/http-exception.filter';
import { ADMIN_ROLES, UserRole } from '../../contracts/enums';
import { User, UserDocument, UserSession, UserSessionDocument } from '../../database/schemas/auth-user.schemas';
import { Driver, DriverDocument } from '../../database/schemas/fleet-geo.schemas';
import { AdminUser, AdminUserDocument } from '../../database/schemas/comms-support-admin-reliability.schemas';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @Optional() @InjectModel(UserSession.name) private readonly sessionModel?: Model<UserSessionDocument>,
    @Optional() @InjectModel(User.name) private readonly userModel?: Model<UserDocument>,
    @Optional() @InjectModel(Driver.name) private readonly driverModel?: Model<DriverDocument>,
    @Optional() @InjectModel(AdminUser.name) private readonly adminModel?: Model<AdminUserDocument>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;

    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const req = context.switchToHttp().getRequest();
    const authHeader = (req.headers?.authorization || req.headers?.Authorization) as string | undefined;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw new DomainException('AUTH_MISSING_TOKEN', 'Authorization Bearer token required.', HttpStatus.UNAUTHORIZED);
    }

    const token = authHeader.slice(7).trim();
    if (!token) {
      throw new DomainException('AUTH_EMPTY_TOKEN', 'Empty authentication token.', HttpStatus.UNAUTHORIZED);
    }

    let claims;
    try {
      claims = await verifyJwtToken(token);
    } catch {
      throw new DomainException('AUTH_INVALID_TOKEN', 'Invalid or expired access token.', HttpStatus.UNAUTHORIZED);
    }

    const allowOnboarding = this.reflector.getAllAndOverride<boolean>(ALLOW_ONBOARDING_TOKEN_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (claims.type === 'onboarding' && !allowOnboarding) {
      throw new DomainException(
        'AUTH_REGISTRATION_REQUIRED',
        'Complete user registration before accessing this resource.',
        HttpStatus.FORBIDDEN,
      );
    }

    if (claims.type === 'access' && Types.ObjectId.isValid(String(claims.sid))) {
      if (this.sessionModel) {
        const sess = await this.sessionModel
          .findById(claims.sid)
          .select('revokedAt revokeReason expiresAt')
          .lean()
          .exec();
        if (!sess || (sess.revokedAt && sess.revokeReason !== 'rotated') || sess.expiresAt.getTime() <= Date.now()) {
          throw new DomainException('AUTH_SESSION_REVOKED', 'Session expired or revoked. Please sign in again.', HttpStatus.UNAUTHORIZED);
        }
      }
      const role = claims.role as UserRole;
      const uid = String(claims.sub);
      if (Types.ObjectId.isValid(uid)) {
        if (role === UserRole.CONSUMER && this.userModel) {
          const u = await this.userModel.findById(uid).select('status').lean().exec();
          if (!u || u.status !== 'active') {
            throw new DomainException('ACCOUNT_SUSPENDED', 'Account is suspended or closed.', HttpStatus.FORBIDDEN);
          }
        } else if (role === UserRole.DRIVER && this.driverModel) {
          const d = await this.driverModel.findById(uid).select('isSuspended').lean().exec();
          if (!d || d.isSuspended) {
            throw new DomainException('ACCOUNT_SUSPENDED', 'Driver account is suspended.', HttpStatus.FORBIDDEN);
          }
        } else if (ADMIN_ROLES.has(role) && this.adminModel) {
          const a = await this.adminModel.findById(uid).select('isActive').lean().exec();
          if (!a || !a.isActive) {
            throw new DomainException('ACCOUNT_SUSPENDED', 'Administrator account is suspended.', HttpStatus.FORBIDDEN);
          }
        }
      }
    }

    const principal: AuthenticatedPrincipal = {
      userId: String(claims.sub),
      role: claims.role as UserRole,
      sessionId: String(claims.sid),
      tokenType: claims.type,
    };
    req.user = principal;
    return true;
  }
}

@Injectable()
export class RolesGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    if (context.getType() !== 'http') return true;
    const requiredRoles = this.reflector.getAllAndOverride<UserRole[]>(ROLES_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (!requiredRoles || requiredRoles.length === 0) return true;

    const req = context.switchToHttp().getRequest();
    const user = req.user as AuthenticatedPrincipal | undefined;
    if (!user || !requiredRoles.includes(user.role)) {
      throw new DomainException('AUTH_FORBIDDEN_ROLE', 'Insufficient permissions for this operation.', HttpStatus.FORBIDDEN);
    }
    return true;
  }
}
