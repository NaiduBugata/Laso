import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { FastifyRequest } from 'fastify';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class ResponseEnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') {
      return next.handle();
    }
    const req = context.switchToHttp().getRequest<FastifyRequest & { requestId?: string }>();
    const res = context.switchToHttp().getResponse<{ getHeader?: (name: string) => unknown }>();
    const requestId = (req.headers['x-request-id'] as string) || req.requestId || uuidv4();
    req.requestId = requestId;

    return next.handle().pipe(
      map((data) => {
        const contentType = String(res?.getHeader?.('content-type') || '').toLowerCase();
        if (typeof data === 'string' && (contentType.includes('text/csv') || contentType.includes('text/plain'))) {
          return data;
        }
        if (data && typeof data === 'object' && 'success' in data && 'meta' in data) {
          return data;
        }
        return {
          success: true,
          data: data ?? null,
          meta: {
            requestId,
            timestamp: new Date().toISOString(),
          },
        };
      }),
    );
  }
}
