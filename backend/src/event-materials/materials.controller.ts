import {
  Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Res, StreamableFile, UploadedFile, UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import { Authenticated } from '../auth/guards';
import { AuditService } from '../audit-logs/audit.service';
import { env } from '../common/env';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { cleanMultiline, cleanText } from '../common/util';
import { ZodPipe } from '../common/validation';
import { ReorderSchema } from '../event/event.schemas';
import { contentDisposition } from './file-validation';
import { MaterialsService } from './materials.service';

const formBool = z.preprocess((v) => (v === 'true' || v === true ? true : v === 'false' || v === false ? false : v), z.boolean());
const category = z.enum(['BROCHURE', 'PROGRAMME', 'PRESENTATION', 'TECHNICAL_PAPER', 'REPORT', 'GUIDELINE', 'OTHER']);
const description = z.preprocess((v) => (v === '' ? null : v), z.string().transform(cleanMultiline).pipe(z.string().max(1000)).nullable().optional());

const UploadSchema = z.object({
  title: z.string().transform(cleanText).pipe(z.string().min(2, 'Title is required').max(200)),
  description,
  category: category.default('OTHER'),
  isPublished: formBool.default(false),
  showOnConfirmation: formBool.default(true),
});
const UpdateSchema = z.object({
  title: z.string().transform(cleanText).pipe(z.string().min(2).max(200)).optional(),
  description,
  category: category.optional(),
  isPublished: z.boolean().optional(),
  showOnConfirmation: z.boolean().optional(),
});

function sendFile(res: Response, m: { originalFilename: string; mimeType: string; sizeBytes: number }, stream: NodeJS.ReadableStream) {
  res.setHeader('Content-Type', m.mimeType);
  res.setHeader('Content-Length', String(m.sizeBytes));
  res.setHeader('Content-Disposition', contentDisposition(m.originalFilename));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
  return new StreamableFile(stream as never);
}

@ApiTags('public')
@Controller('public/materials')
export class PublicMaterialsController {
  constructor(private readonly materials: MaterialsService) {}

  @Get()
  async list() {
    return { data: await this.materials.listPublic() };
  }

  @Get(':id/download')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  async download(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const m = await this.materials.getPublished(id);
    res.setHeader('Cache-Control', 'no-cache');
    return sendFile(res, m, await this.materials.openStream(m.storedFilename));
  }
}

@ApiTags('admin: event materials')
@Controller('admin/event-materials')
@Authenticated(P.MATERIALS_MANAGE)
export class AdminMaterialsController {
  constructor(private readonly materials: MaterialsService, private readonly audit: AuditService) {}

  @Get()
  async list() {
    const { maxBytes, allowed } = await this.materials.limits();
    return { data: await this.materials.listAdmin(), meta: { maxBytes, allowedExtensions: allowed } };
  }

  @Post()
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' }, title: { type: 'string' } } } })
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: env().UPLOAD_MAX_MB * 1024 * 1024, files: 1, fields: 10 } }))
  async upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodPipe(UploadSchema)) body: z.infer<typeof UploadSchema>,
    @CurrentUser() u: AuthUser,
    @Client() c: ClientInfo,
  ) {
    return { data: await this.materials.upload(file, body, u, c) };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(UpdateSchema)) body: z.infer<typeof UpdateSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.materials.update(id, body, u, c) };
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.materials.remove(id, u, c);
    return { data: { ok: true } };
  }

  @Post('reorder')
  @HttpCode(200)
  async reorder(@Body(new ZodPipe(ReorderSchema)) body: z.infer<typeof ReorderSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.materials.reorder(body.ids, u, c);
    return { data: { ok: true } };
  }

  /** Admin preview/download, including unpublished documents. */
  @Get(':id/download')
  async download(@Param('id', ParseUUIDPipe) id: string, @Res({ passthrough: true }) res: Response) {
    const m = await this.materials.getAdmin(id);
    res.setHeader('Cache-Control', 'no-store');
    return sendFile(res, m, await this.materials.openStream(m.storedFilename));
  }
}
