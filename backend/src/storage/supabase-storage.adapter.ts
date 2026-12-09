import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { SignedDownload, SignedUpload, StorageObject, StoragePort } from './storage-port.js';

interface SupabaseSignedUploadResponse {
  url?: string;
  signedUrl?: string;
  token?: string;
}

interface SupabaseSignedDownloadResponse {
  signedURL?: string;
  signedUrl?: string;
}

@Injectable()
export class SupabaseStorageAdapter implements StoragePort {
  private readonly supabaseUrl: string;
  private readonly serviceRoleKey: string;
  private readonly bucket: string;

  constructor(private readonly config: ConfigService) {
    this.supabaseUrl = this.required('SUPABASE_URL').replace(/\/$/, '');
    this.serviceRoleKey = this.required('SUPABASE_SERVICE_ROLE_KEY');
    this.bucket = this.required('STORAGE_BUCKET');
  }

  async createSignedUploadUrl(path: string, expiresInSec: number): Promise<SignedUpload> {
    // expiresInSec accepted for interface symmetry; Supabase signed upload URLs have a fixed short TTL.
    void expiresInSec;
    const cleanPath = this.cleanPath(path);
    const endpoint = `${this.supabaseUrl}/storage/v1/object/upload/sign/${this.encodeBucketPath(cleanPath)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: this.authHeaders({ 'content-type': 'application/json' }),
      body: JSON.stringify({}),
    });

    const payload = (await this.readJson(response)) as SupabaseSignedUploadResponse;
    if (!response.ok) {
      throw new Error(`No se pudo generar la URL de subida: ${this.errorMessage(payload, response.status)}`);
    }

    const rawUrl = payload.url ?? payload.signedUrl;
    if (!rawUrl) {
      throw new Error('La respuesta de Supabase no incluyó la URL de subida firmada');
    }

    const uploadUrl = this.toAbsoluteStorageUrl(rawUrl);
    const token = payload.token ?? this.extractToken(uploadUrl);

    return {
      uploadUrl,
      token,
      path: cleanPath,
      expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
    };
  }

  async createSignedDownloadUrl(path: string, expiresInSec: number): Promise<SignedDownload> {
    const cleanPath = this.cleanPath(path);
    const endpoint = `${this.supabaseUrl}/storage/v1/object/sign/${this.encodeBucketPath(cleanPath)}`;
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: this.authHeaders({ 'content-type': 'application/json' }),
      body: JSON.stringify({ expiresIn: expiresInSec }),
    });

    const payload = (await this.readJson(response)) as SupabaseSignedDownloadResponse;
    if (!response.ok) {
      throw new Error(`No se pudo generar la URL de descarga: ${this.errorMessage(payload, response.status)}`);
    }

    const rawUrl = payload.signedURL ?? payload.signedUrl;
    if (!rawUrl) {
      throw new Error('La respuesta de Supabase no incluyó la URL de descarga firmada');
    }

    return {
      downloadUrl: this.toAbsoluteStorageUrl(rawUrl),
      expiresAt: new Date(Date.now() + expiresInSec * 1000).toISOString(),
    };
  }

  async downloadObject(path: string): Promise<StorageObject> {
    const cleanPath = this.cleanPath(path);
    const endpoint = `${this.supabaseUrl}/storage/v1/object/${this.encodeBucketPath(cleanPath)}`;
    const response = await fetch(endpoint, {
      method: 'GET',
      headers: this.authHeaders(),
    });

    if (response.status === 404) {
      throw new Error('El archivo no existe en el almacenamiento');
    }
    if (!response.ok) {
      const payload = await this.readJson(response);
      throw new Error(`No se pudo descargar el archivo: ${this.errorMessage(payload, response.status)}`);
    }

    const arrayBuffer = await response.arrayBuffer();
    const contentType = response.headers.get('content-type') ?? undefined;
    return {
      bytes: Buffer.from(arrayBuffer),
      size: arrayBuffer.byteLength,
      contentType,
    };
  }

  async objectExists(path: string): Promise<boolean> {
    const cleanPath = this.cleanPath(path);
    const endpoint = `${this.supabaseUrl}/storage/v1/object/${this.encodeBucketPath(cleanPath)}`;
    const response = await fetch(endpoint, {
      method: 'HEAD',
      headers: this.authHeaders(),
    });
    if (response.status === 404) return false;
    if (response.ok) return true;

    // Some deployments may not support HEAD; fall back to a small ranged GET.
    if (response.status === 405) {
      const getResponse = await fetch(endpoint, {
        method: 'GET',
        headers: this.authHeaders({ Range: 'bytes=0-0' }),
      });
      if (getResponse.status === 404) return false;
      if (getResponse.ok || getResponse.status === 206) {
        // Drain body to avoid dangling connection issues in some runtimes.
        await getResponse.arrayBuffer();
        return true;
      }
    }
    return false;
  }

  private required(key: string): string {
    const value = this.config.get<string>(key);
    if (!value || !value.trim()) {
      throw new Error(`Falta la configuración de almacenamiento: ${key}`);
    }
    return value.trim();
  }

  private authHeaders(extra: Record<string, string> = {}): Record<string, string> {
    return {
      Authorization: `Bearer ${this.serviceRoleKey}`,
      apikey: this.serviceRoleKey,
      ...extra,
    };
  }

  private cleanPath(path: string): string {
    return path.replace(/^\/+/, '');
  }

  private encodeBucketPath(path: string): string {
    const encodedPath = path
      .split('/')
      .filter((segment) => segment.length > 0)
      .map((segment) => encodeURIComponent(segment))
      .join('/');
    return `${encodeURIComponent(this.bucket)}/${encodedPath}`;
  }

  private toAbsoluteStorageUrl(url: string): string {
    if (/^https?:\/\//i.test(url)) return url;
    const normalized = url.startsWith('/') ? url : `/${url}`;
    if (normalized.startsWith('/storage/v1/')) {
      return `${this.supabaseUrl}${normalized}`;
    }
    return `${this.supabaseUrl}/storage/v1${normalized}`;
  }

  private extractToken(url: string): string | undefined {
    try {
      const parsed = new URL(url);
      return parsed.searchParams.get('token') ?? undefined;
    } catch {
      return undefined;
    }
  }

  private async readJson(response: Response): Promise<unknown> {
    const text = await response.text();
    if (!text) return {};
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return { message: text };
    }
  }

  private errorMessage(payload: unknown, status: number): string {
    if (payload && typeof payload === 'object') {
      const record = payload as Record<string, unknown>;
      const message = record.message ?? record.error ?? record.msg;
      if (typeof message === 'string' && message.trim()) return message;
    }
    return `estado HTTP ${status}`;
  }
}
