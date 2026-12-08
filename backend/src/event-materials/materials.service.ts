import { BadRequestException, Injectable, Logger, NotFoundException, OnModuleInit, PayloadTooLargeException } from '@nestjs/common';
import { MaterialCategory, Prisma } from '@prisma/client';
import { createReadStream, promises as fs } from 'node:fs';
import path from 'node:path';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import { EventService } from '../event/event.service';
import { env } from '../common/env';
import type { AuthUser, ClientInfo } from '../common/request-context';
import { cleanText, sha256 } from '../common/util';
import { ALLOWED_TYPES, validateUpload } from './file-validation';

export interface MaterialMeta {
  title: string;
  description?: string | null;
  category?: MaterialCategory;
  isPublished?: boolean;
  showOnConfirmation?: boolean;
}

const publicSelect = {
  id: true, title: true, description: true, category: true, extension: true, sizeBytes: true, publishedAt: true,
} satisfies Prisma.EventMaterialSelect;

@Injectable()
export class MaterialsService implements OnModuleInit {
  private readonly logger = new Logger(MaterialsService.name);
  readonly dir = path.resolve(env().UPLOAD_DIR);

  constructor(private readonly prisma: PrismaService, private readonly events: EventService, private readonly audit: AuditService) {}

  async onModuleInit() {
    await fs.mkdir(this.dir, { recursive: true });
  }

  /** Effective limits: the environment cap is the hard ceiling; the system setting may lower it. */
  async limits(): Promise<{ maxBytes: number; allowed: string[] }> {
    const rows = await this.prisma.systemSetting.findMany({ where: { key: { in: ['uploads.maxSizeMb', 'uploads.allowedExtensions'] } } });
    const map = new Map(rows.map((r) => [r.key, r.value]));
    const settingMb = Number(map.get('uploads.maxSizeMb'));
    const mb = Math.min(env().UPLOAD_MAX_MB, Number.isFinite(settingMb) && settingMb > 0 ? settingMb : env().UPLOAD_MAX_MB);
    const allowedSetting = map.get('uploads.allowedExtensions');
    const allowed = Array.isArray(allowedSetting)
      ? (allowedSetting as string[]).filter((e) => e in ALLOWED_TYPES)
      : Object.keys(ALLOWED_TYPES);
    return { maxBytes: Math.floor(mb * 1024 * 1024), allowed };
  }

  async listPublic() {
    const event = await this.events.current();
    return this.prisma.eventMaterial.findMany({
      where: { eventId: event.id, isPublished: true, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: publicSelect,
    });
  }

  async listAdmin() {
    const event = await this.events.current();
    return this.prisma.eventMaterial.findMany({
      where: { eventId: event.id, deletedAt: null },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      select: {
        ...publicSelect, originalFilename: true, mimeType: true, isPublished: true, showOnConfirmation: true, sortOrder: true,
        createdAt: true, updatedAt: true, uploadedBy: { select: { id: true, fullName: true } },
      },
    });
  }

  async upload(file: Express.Multer.File | undefined, meta: MaterialMeta, user: AuthUser, client: ClientInfo) {
    if (!file) throw new BadRequestException({ code: 'VALIDATION_FAILED', message: 'Choose a file to upload.', fields: { file: 'Required' } });
    const { maxBytes, allowed } = await this.limits();
    if (file.size > maxBytes) throw new PayloadTooLargeException({ code: 'FILE_TOO_LARGE', message: `Files must be ${Math.round(maxBytes / 1048576)} MB or smaller.` });
    const originalName = cleanText(path.basename(file.originalname)).slice(0, 255) || 'document';
    const check = validateUpload(originalName, file.buffer, allowed);
    if (!check.ok) {
      await this.audit.log({ action: 'material.upload_rejected', actor: user, client, success: false, metadata: { filename: originalName, reason: check.reason } });
      throw new BadRequestException({ code: 'INVALID_FILE', message: check.reason, fields: { file: check.reason } });
    }

    const event = await this.events.current();
    const storedFilename = `${randomUUID()}.${check.extension}`;
    const target = path.join(this.dir, storedFilename);
    await fs.writeFile(target, file.buffer, { flag: 'wx', mode: 0o640 });
    try {
      const max = await this.prisma.eventMaterial.aggregate({ where: { eventId: event.id }, _max: { sortOrder: true } });
      const material = await this.prisma.eventMaterial.create({
        data: {
          eventId: event.id,
          title: meta.title,
          description: meta.description ?? null,
          category: meta.category ?? 'OTHER',
          originalFilename: originalName,
          storedFilename,
          mimeType: check.mime,
          extension: check.extension,
          sizeBytes: file.size,
          sha256: sha256(file.buffer),
          isPublished: !!meta.isPublished,
          publishedAt: meta.isPublished ? new Date() : null,
          showOnConfirmation: meta.showOnConfirmation ?? true,
          sortOrder: (max._max.sortOrder ?? -1) + 1,
          uploadedById: user.id,
        },
      });
      await this.audit.log({
        action: 'material.uploaded', actor: user, client, resourceType: 'event_material', resourceId: material.id,
        metadata: { title: material.title, filename: originalName, sizeBytes: file.size, published: material.isPublished },
      });
      return material;
    } catch (e) {
      await fs.unlink(target).catch(() => undefined);
      throw e;
    }
  }

  async update(id: string, meta: Partial<MaterialMeta>, user: AuthUser, client: ClientInfo) {
    const existing = await this.getAdmin(id);
    const data: Prisma.EventMaterialUpdateInput = { ...meta };
    if (meta.isPublished === true && !existing.isPublished) data.publishedAt = new Date();
    if (meta.isPublished === false) data.publishedAt = null;
    const updated = await this.prisma.eventMaterial.update({ where: { id }, data });
    const action =
      meta.isPublished === true && !existing.isPublished ? 'material.published'
      : meta.isPublished === false && existing.isPublished ? 'material.unpublished'
      : 'material.updated';
    await this.audit.log({ action, actor: user, client, resourceType: 'event_material', resourceId: id, metadata: { title: updated.title } });
    return updated;
  }

  async remove(id: string, user: AuthUser, client: ClientInfo) {
    const existing = await this.getAdmin(id);
    await this.prisma.eventMaterial.update({ where: { id }, data: { deletedAt: new Date(), isPublished: false, publishedAt: null } });
    await fs.unlink(path.join(this.dir, existing.storedFilename)).catch((e) => this.logger.warn(`Could not remove file for material ${id}: ${(e as Error).message}`));
    await this.audit.log({ action: 'material.deleted', actor: user, client, resourceType: 'event_material', resourceId: id, metadata: { title: existing.title, filename: existing.originalFilename } });
  }

  async reorder(ids: string[], user: AuthUser, client: ClientInfo) {
    const event = await this.events.current();
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.eventMaterial.updateMany({ where: { id, eventId: event.id }, data: { sortOrder: i } })));
    await this.audit.log({ action: 'material.reordered', actor: user, client, resourceType: 'event', resourceId: event.id });
  }

  async getAdmin(id: string) {
    const event = await this.events.current();
    const m = await this.prisma.eventMaterial.findFirst({ where: { id, eventId: event.id, deletedAt: null } });
    if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'Material not found.' });
    return m;
  }

  /** Published-only lookup for public downloads. Unpublished or deleted material returns 404. */
  async getPublished(id: string) {
    const event = await this.events.current();
    const m = await this.prisma.eventMaterial.findFirst({ where: { id, eventId: event.id, isPublished: true, deletedAt: null } });
    if (!m) throw new NotFoundException({ code: 'NOT_FOUND', message: 'This document is not available.' });
    return m;
  }

  async openStream(storedFilename: string) {
    // storedFilename is server-generated (uuid.ext); resolve defensively anyway.
    const full = path.resolve(this.dir, storedFilename);
    if (!full.startsWith(this.dir + path.sep)) throw new NotFoundException();
    await fs.access(full).catch(() => {
      throw new NotFoundException({ code: 'FILE_MISSING', message: 'The file is missing from storage.' });
    });
    return createReadStream(full);
  }
}
