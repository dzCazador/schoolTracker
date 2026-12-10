import { ArgumentsHost, Catch, ExceptionFilter, NotFoundException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

@Catch(NotFoundException)
export class SpaFallbackFilter implements ExceptionFilter {
  constructor(private readonly frontendDist: string | null) {}

  catch(exception: NotFoundException, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();

    const isApiRequest = request.path.startsWith('/api');
    if (!isApiRequest && request.method === 'GET' && this.frontendDist) {
      const indexPath = join(this.frontendDist, 'index.html');
      if (existsSync(indexPath)) {
        response.status(200).sendFile(indexPath);
        return;
      }
    }

    const status = exception.getStatus();
    const body = exception.getResponse();
    response.status(status).json(body);
  }
}
