import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { UserRole } from '../../contracts/enums';

export interface AuthenticatedPrincipal {
  userId: string;
  role: UserRole;
  sessionId: string;
  tokenType: 'access' | 'onboarding';
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrincipal => {
    const req = ctx.switchToHttp().getRequest();
    return req.user as AuthenticatedPrincipal;
  },
);

export const ROLES_KEY = 'roles';
export const Roles = (...roles: UserRole[]) => SetMetadata(ROLES_KEY, roles);

export const IS_PUBLIC_KEY = 'isPublic';
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);

export const ALLOW_ONBOARDING_TOKEN_KEY = 'allowOnboardingToken';
export const AllowOnboardingToken = () => SetMetadata(ALLOW_ONBOARDING_TOKEN_KEY, true);
