import { ArgumentsHost, Catch, ExceptionFilter, NotFoundException } from '@nestjs/common';
import type { Request, Response } from 'express';
import { existsSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';

@Catch(NotFoundException)
export class SpaFallbackFilter implements ExceptionFilter {
  constructor(private readonly frontendDist: string | null) {}

  catch(exception: NotFoundException, host: ArgumentsHost): void {
    const context = host.switchToHttp();
    const request = context.getRequest<Request>();
    const response = context.getResponse<Response>();

    const isApiRequest = request.path.startsWith('/api');
    if (!isApiRequest && request.method === 'GET' && this.frontendDist) {
      const htmlPath = this.resolverHtml(request.path);
      if (htmlPath) {
        response.status(200).sendFile(htmlPath);
        return;
      }
    }

    const status = exception.getStatus();
    const body = exception.getResponse();
    response.status(status).json(body);
  }

  /**
   * Static export emits `/ruta.html` plus a `/ruta/` directory without an
   * `index.html`, so `express.static` misses `/ruta` and falls through here.
   * Serve the matching `.html` before falling back to the app shell so deep
   * links and refreshes hydrate the right route.
   */
  private resolverHtml(pathname: string): string | null {
    if (!this.frontendDist) return null;
    const root = resolve(this.frontendDist);
    const indexPath = join(root, 'index.html');

    let decoded: string;
    try {
      decoded = decodeURIComponent(pathname.split('?')[0] ?? '');
    } catch {
      return existsSync(indexPath) ? indexPath : null;
    }

    const limpio = decoded.replace(/\/+$/, '');
    if (!limpio || limpio === '/' || limpio.includes('\0')) {
      return existsSync(indexPath) ? indexPath : null;
    }

    const candidato = resolve(root, `.${limpio}.html`);
    const dentroDelRoot = candidato === root || candidato.startsWith(`${root}${sep}`);
    if (dentroDelRoot && existsSync(candidato)) return candidato;

    return existsSync(indexPath) ? indexPath : null;
  }
}
