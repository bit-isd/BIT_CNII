import { Logger, NotFoundException } from '@nestjs/common';
import { DeleteObjectCommand, GetObjectCommand, HeadBucketCommand, PutObjectCommand, S3Client, S3ServiceException } from '@aws-sdk/client-s3';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { env, type AppEnv } from '../common/env';

/**
 * Where event-material files live. The database row keeps the metadata and the stored file name;
 * the bytes go to a FileStore:
 *   - S3Store   when MATERIALS_BUCKET is set: any S3-compatible service (Neon Object Storage, AWS S3, MinIO);
 *   - DiskStore otherwise: UPLOAD_DIR on the local disk or a mounted volume (Docker Compose, development).
 * Downloads are always streamed through the API, so publish state and permissions are enforced there.
 */
export interface FileStore {
  readonly kind: 'disk' | 's3';
  init(): Promise<void>;
  put(name: string, body: Buffer, contentType: string): Promise<void>;
  open(name: string): Promise<Readable>;
  remove(name: string): Promise<void>;
  /** Cheap readiness probe for the health check. */
  healthy(): Promise<boolean>;
}

const missing = () => new NotFoundException({ code: 'FILE_MISSING', message: 'The file is missing from storage.' });

/** Stored names are server-generated (uuid.ext). Reject anything else before it reaches a path or key. */
function assertSafeName(name: string) {
  if (!/^[0-9a-f-]{36}\.[a-z0-9]{1,10}$/.test(name)) throw missing();
}

export class DiskStore implements FileStore {
  readonly kind = 'disk' as const;
  readonly dir: string;

  constructor(dir: string) {
    this.dir = path.resolve(dir);
  }

  async init() {
    await fs.mkdir(this.dir, { recursive: true });
  }

  async put(name: string, body: Buffer) {
    assertSafeName(name);
    await fs.writeFile(path.join(this.dir, name), body, { flag: 'wx', mode: 0o640 });
  }

  async open(name: string) {
    assertSafeName(name);
    const full = path.join(this.dir, name);
    await fs.access(full).catch(() => {
      throw missing();
    });
    return createReadStream(full);
  }

  async remove(name: string) {
    assertSafeName(name);
    await fs.unlink(path.join(this.dir, name));
  }

  async healthy() {
    return fs.access(this.dir, fs.constants.W_OK).then(() => true, () => false);
  }
}

export class S3Store implements FileStore {
  readonly kind = 's3' as const;
  private readonly logger = new Logger(S3Store.name);
  private readonly prefix = 'materials/';
  private lastProbe: { at: number; ok: boolean } | undefined;

  constructor(private readonly s3: S3Client, private readonly bucket: string) {}

  private key(name: string) {
    assertSafeName(name);
    return this.prefix + name;
  }

  async init() {
    // Do not block start-up on storage: report it, and let the health check show it.
    if (!(await this.probe())) this.logger.error(`Bucket "${this.bucket}" is not reachable with the configured credentials.`);
  }

  async put(name: string, body: Buffer, contentType: string) {
    await this.s3.send(new PutObjectCommand({ Bucket: this.bucket, Key: this.key(name), Body: body, ContentType: contentType, ContentLength: body.length }));
  }

  async open(name: string) {
    try {
      const res = await this.s3.send(new GetObjectCommand({ Bucket: this.bucket, Key: this.key(name) }));
      if (!res.Body) throw missing();
      return res.Body as Readable;
    } catch (e) {
      if (e instanceof S3ServiceException && (e.name === 'NoSuchKey' || e.$metadata?.httpStatusCode === 404)) throw missing();
      throw e;
    }
  }

  async remove(name: string) {
    await this.s3.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: this.key(name) }));
  }

  /** Cached for a minute so frequent health checks and uptime monitors don't each call the storage API. */
  async healthy() {
    if (this.lastProbe && Date.now() - this.lastProbe.at < 60_000) return this.lastProbe.ok;
    return this.probe();
  }

  private async probe() {
    let ok = true;
    try {
      await this.s3.send(new HeadBucketCommand({ Bucket: this.bucket }));
    } catch (e) {
      ok = false;
      this.logger.warn(`Storage check failed: ${(e as Error).name}`);
    }
    this.lastProbe = { at: Date.now(), ok };
    return ok;
  }
}

export function createFileStore(e: AppEnv = env()): FileStore {
  if (!e.MATERIALS_BUCKET) return new DiskStore(e.UPLOAD_DIR);
  const s3 = new S3Client({
    endpoint: e.AWS_ENDPOINT_URL_S3,
    region: e.AWS_REGION ?? 'us-east-1',
    forcePathStyle: true, // required by Neon Object Storage and MinIO
    credentials: { accessKeyId: e.AWS_ACCESS_KEY_ID!, secretAccessKey: e.AWS_SECRET_ACCESS_KEY! },
  });
  return new S3Store(s3, e.MATERIALS_BUCKET);
}

/** Nest injection token for the FileStore. */
export const FILE_STORE = Symbol('FILE_STORE');
