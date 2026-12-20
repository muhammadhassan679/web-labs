import {
  CallHandler,
  ExecutionContext,
  Injectable,
  NestInterceptor,
} from '@nestjs/common';
import { Observable } from 'rxjs';
import { map } from 'rxjs/operators';

export interface ApiSuccessResponse<T> {
  success: true;
  data: T;
  requestId: string;
}

/**
 * Wraps successful JSON responses as { success: true, data, requestId }.
 * Preserves the HTTP status code and lets exceptions pass through unchanged.
 */
@Injectable()
export class ResponseTransformInterceptor<T>
  implements NestInterceptor<T, ApiSuccessResponse<T>>
{
  intercept(
    context: ExecutionContext,
    next: CallHandler<T>,
  ): Observable<ApiSuccessResponse<T>> {
    const request = context.switchToHttp().getRequest();
    const requestId: string = request.requestId ?? 'unknown';

    return next.handle().pipe(
      map((data) => {
        // Avoid double-wrapping if a response is already formatted
        if (
          data &&
          typeof data === 'object' &&
          'success' in data &&
          'requestId' in data &&
          (data as Record<string, unknown>).success === true
        ) {
          return data as unknown as ApiSuccessResponse<T>;
        }

        return {
          success: true,
          data,
          requestId,
        };
      }),
    );
  }
}
