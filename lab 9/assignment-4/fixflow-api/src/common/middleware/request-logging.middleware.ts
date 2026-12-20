import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { randomUUID } from 'crypto';
import { NextFunction, Request, Response } from 'express';

export interface RequestWithId extends Request {
  requestId?: string;
}

/**
 * Assigns a unique request ID to every incoming request, sets the X-Request-Id
 * response header, and logs method, path, status code, and duration on finish.
 * Never logs passwords, tokens, or Authorization headers.
 */
@Injectable()
export class RequestLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger('HTTP');

  use(req: RequestWithId, res: Response, next: NextFunction): void {
    const startTime = Date.now();
    const requestId = randomUUID();

    req.requestId = requestId;
    res.setHeader('X-Request-Id', requestId);

    res.on('finish', () => {
      const durationMs = Date.now() - startTime;
      this.logger.log(
        `[Middleware:Finish] ${req.method} ${req.originalUrl} status=${res.statusCode} duration=${durationMs}ms requestId=${requestId}`,
      );
    });

    next();
  }
}
