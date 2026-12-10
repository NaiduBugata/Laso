import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { FastifyReply, FastifyRequest } from 'fastify';

export class DomainException extends HttpException {
  constructor(
    public readonly errorCode: string,
    message: string,
    status: HttpStatus = HttpStatus.BAD_REQUEST,
    public readonly details?: unknown,
  ) {
    super({ code: errorCode, message, details }, status);
  }
}

@Catch()
export class GlobalHttpExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(GlobalHttpExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const reply = ctx.getResponse<FastifyReply>();
    const request = ctx.getRequest<FastifyRequest & { requestId?: string }>();
    const requestId = request?.requestId || 'unknown';
    const isProduction = process.env.NODE_ENV === 'production';

    let status = HttpStatus.INTERNAL_SERVER_ERROR;
    let code = 'INTERNAL_SERVER_ERROR';
    let message = 'An unexpected server error occurred.';
    let details: unknown = undefined;

    if (exception instanceof DomainException) {
      status = exception.getStatus();
      code = exception.errorCode;
      message = exception.message;
      details = exception.details;
    } else if (exception instanceof HttpException) {
      status = exception.getStatus();
      const resp = exception.getResponse();
      if (typeof resp === 'string') {
        message = resp;
        code = `HTTP_${status}`;
      } else if (typeof resp === 'object' && resp !== null) {
        const obj = resp as Record<string, unknown>;
        code = typeof obj.code === 'string' ? obj.code : `HTTP_${status}`;
        if (Array.isArray(obj.message)) {
          code = 'VALIDATION_ERROR';
          message = 'Request validation failed.';
          details = obj.message;
        } else {
          message = typeof obj.message === 'string' ? obj.message : exception.message;
          details = obj.details;
        }
      }
    } else if (exception instanceof Error) {
      const errObj = exception as Error & { code?: number; keyPattern?: Record<string, unknown> };
      if (errObj.code === 11000) {
        status = HttpStatus.CONFLICT;
        code = 'DUPLICATE_RESOURCE';
        message = 'Resource conflict detected.';
      } else {
        this.logger.error(
          `[${requestId}] Unhandled error: ${exception.message}`,
          isProduction ? undefined : exception.stack,
        );
        if (!isProduction) {
          message = exception.message;
        }
      }
    }

    reply.status(status).send({
      success: false,
      error: {
        code,
        message,
        ...(details !== undefined ? { details } : {}),
      },
      meta: {
        requestId,
        timestamp: new Date().toISOString(),
      },
    });
  }
}
