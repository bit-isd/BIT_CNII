import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Authenticated } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { cleanText } from '../common/util';
import { ZodPipe } from '../common/validation';
import { ReorderSchema } from '../event/event.schemas';
import { CategoriesService } from './categories.service';

const label = z.string().transform(cleanText).pipe(z.string().min(1, 'Required').max(200));
const nullableText = (max: number) =>
  z.preprocess((v) => (v === '' ? null : v), z.string().transform(cleanText).pipe(z.string().max(max)).nullable().optional());

const CategoryCreate = z.object({
  name: z.string().transform(cleanText).pipe(z.string().min(2).max(120)),
  description: nullableText(500),
  kind: z.enum(['ORGANISATION', 'DESIGNATION', 'OTHER']),
  code: z.string().trim().toUpperCase().regex(/^[A-Z][A-Z0-9_]{1,39}$/, 'Use letters, digits and underscores'),
});
const CategoryUpdate = z.object({ name: z.string().transform(cleanText).pipe(z.string().min(2).max(120)).optional(), description: nullableText(500) });
const OptionCreate = z.object({
  label,
  code: nullableText(60),
  description: nullableText(500),
  requiresDetail: z.boolean().optional(),
  isActive: z.boolean().optional(),
});
const OptionUpdate = OptionCreate.partial();
const OptionQuery = z.object({ q: z.string().trim().max(100).optional(), status: z.enum(['active', 'inactive']).optional() });

/**
 * Dynamic dropdown management. Covers every configurable list, including stakeholder sectors, LGAs,
 * organisations (MDAs, federal/security agencies, private organisations, academic institutions),
 * designations and titles. Lists are addressed by id; GET /admin/categories returns their codes.
 */
@ApiTags('admin: categories')
@Controller('admin/categories')
@Authenticated(P.CATEGORIES_MANAGE)
export class CategoriesController {
  constructor(private readonly categories: CategoriesService) {}

  @Get()
  async list() {
    return { data: await this.categories.listCategories() };
  }

  @Post()
  async create(@Body(new ZodPipe(CategoryCreate)) body: z.infer<typeof CategoryCreate>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.categories.createCategory(body, u, c) };
  }

  @Patch(':id')
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(CategoryUpdate)) body: z.infer<typeof CategoryUpdate>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.categories.updateCategory(id, body, u, c) };
  }

  @Delete(':id')
  @HttpCode(200)
  async remove(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.categories.deleteCategory(id, u, c);
    return { data: { ok: true } };
  }

  @Get(':id/options')
  async options(@Param('id', ParseUUIDPipe) id: string, @Query(new ZodPipe(OptionQuery)) q: z.infer<typeof OptionQuery>) {
    return { data: await this.categories.listOptions(id, q.q, q.status) };
  }

  @Post(':id/options')
  async createOption(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(OptionCreate)) body: z.infer<typeof OptionCreate>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.categories.createOption(id, body, u, c) };
  }

  @Post(':id/options/reorder')
  @HttpCode(200)
  async reorder(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(ReorderSchema)) body: z.infer<typeof ReorderSchema>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.categories.reorder(id, body.ids, u, c);
    return { data: { ok: true } };
  }

  @Patch('options/:optionId')
  async updateOption(@Param('optionId', ParseUUIDPipe) id: string, @Body(new ZodPipe(OptionUpdate)) body: z.infer<typeof OptionUpdate>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.categories.updateOption(id, body, u, c) };
  }

  @Delete('options/:optionId')
  @HttpCode(200)
  async deleteOption(@Param('optionId', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.categories.deleteOption(id, u, c);
    return { data: { ok: true } };
  }
}
