import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { Observable, throwError } from 'rxjs';
import { catchError, tap } from 'rxjs/operators';

/**
 * Instrumentation interceptor for demonstrating the NestJS request lifecycle
 * on a protected route: logs interceptor entry, normal return, and error path.
 */
@Injectable()
export class LifecycleTraceInterceptor implements NestInterceptor {
  private readonly logger = new Logger('LifecycleTrace');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const request = context.switchToHttp().getRequest();
    const requestId: string = request.requestId ?? 'unknown';

    this.logger.log(
      `[Interceptor:Entry] ${request.method} ${request.originalUrl} requestId=${requestId}`,
    );

    return next.handle().pipe(
      tap(() => {
        this.logger.log(
          `[Interceptor:Return] ${request.method} ${request.originalUrl} requestId=${requestId}`,
        );
      }),
      catchError((err) => {
        this.logger.warn(
          `[Interceptor:Error] ${request.method} ${request.originalUrl} error=${err?.name ?? 'Error'} requestId=${requestId}`,
        );
        return throwError(() => err);
      }),
    );
  }
}
