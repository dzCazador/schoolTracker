export interface SignedUpload {
  uploadUrl: string;
  token?: string;
  path: string;
  expiresAt: string;
}

export interface SignedDownload {
  downloadUrl: string;
  expiresAt: string;
}

export interface StorageObject {
  bytes: Buffer;
  size: number;
  contentType?: string;
}

export interface StoragePort {
  createSignedUploadUrl(path: string, expiresInSec: number): Promise<SignedUpload>;
  createSignedDownloadUrl(path: string, expiresInSec: number): Promise<SignedDownload>;
  downloadObject(path: string): Promise<StorageObject>;
  objectExists(path: string): Promise<boolean>;
}

export const STORAGE_PORT = Symbol('STORAGE_PORT');
