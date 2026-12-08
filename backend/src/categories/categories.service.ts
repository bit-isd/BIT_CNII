import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { LookupCategoryKind, LookupOption, Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit-logs/audit.service';
import type { AuthUser, ClientInfo } from '../common/request-context';

export interface PublicOption {
  id: string;
  label: string;
  requiresDetail: boolean;
  group?: string;
}

@Injectable()
export class CategoriesService {
  constructor(private readonly prisma: PrismaService, private readonly audit: AuditService) {}

  /** Active options for the public registration form, grouped by purpose. */
  async publicOptions() {
    const categories = await this.prisma.lookupCategory.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { options: { where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }] } },
    });
    const pick = (kind: LookupCategoryKind) =>
      categories
        .filter((c) => c.kind === kind)
        .flatMap((c) => c.options.map((o) => ({ id: o.id, label: o.label, requiresDetail: o.requiresDetail, group: c.name })));
    const strip = (list: PublicOption[]) => list.map(({ group: _g, ...rest }) => rest);
    return {
      titles: strip(pick('TITLE')),
      sectors: strip(pick('SECTOR')),
      lgas: strip(pick('LGA')),
      organisations: pick('ORGANISATION'),
      designations: pick('DESIGNATION').map((o) => o.label),
    };
  }

  /** Fetch an option and assert it belongs to a category of the given kind (and is active, unless allowInactiveId matches). */
  async requireOption(id: string, kind: LookupCategoryKind, field: string, allowInactiveId?: string | null): Promise<LookupOption> {
    const option = await this.prisma.lookupOption.findUnique({ where: { id }, include: { category: true } });
    if (!option || option.category.kind !== kind || (!option.isActive && option.id !== allowInactiveId)) {
      throw new BadRequestException({
        code: 'VALIDATION_FAILED',
        message: 'Some fields are invalid.',
        fields: { [field]: 'Please choose an option from the list.' },
      });
    }
    return option;
  }

  // ───────── Admin ─────────

  async listCategories() {
    const cats = await this.prisma.lookupCategory.findMany({
      orderBy: { sortOrder: 'asc' },
      include: { _count: { select: { options: true } } },
    });
    const active = await this.prisma.lookupOption.groupBy({ by: ['categoryId'], where: { isActive: true }, _count: true });
    const activeMap = new Map(active.map((a) => [a.categoryId, a._count]));
    return cats.map(({ _count, ...c }) => ({ ...c, optionCount: _count.options, activeCount: activeMap.get(c.id) ?? 0 }));
  }

  async createCategory(data: { name: string; description?: string | null; kind: LookupCategoryKind; code: string }, actor: AuthUser, client: ClientInfo) {
    if (['TITLE', 'SECTOR', 'LGA'].includes(data.kind)) {
      throw new BadRequestException({ code: 'INVALID_KIND', message: 'Only one Titles, Sectors and LGA list is supported.' });
    }
    const max = await this.prisma.lookupCategory.aggregate({ _max: { sortOrder: true } });
    const cat = await this.prisma.lookupCategory.create({ data: { ...data, sortOrder: (max._max.sortOrder ?? 0) + 1 } });
    await this.audit.log({ action: 'category.created', actor, client, resourceType: 'lookup_category', resourceId: cat.id, metadata: { name: cat.name, kind: cat.kind } });
    return cat;
  }

  async updateCategory(id: string, data: { name?: string; description?: string | null }, actor: AuthUser, client: ClientInfo) {
    const cat = await this.prisma.lookupCategory.update({ where: { id }, data });
    await this.audit.log({ action: 'category.updated', actor, client, resourceType: 'lookup_category', resourceId: id, metadata: { name: cat.name } });
    return cat;
  }

  async deleteCategory(id: string, actor: AuthUser, client: ClientInfo) {
    const cat = await this.prisma.lookupCategory.findUnique({ where: { id }, include: { _count: { select: { options: true } } } });
    if (!cat) throw new NotFoundException();
    if (cat.isSystem) throw new ConflictException({ code: 'SYSTEM_CATEGORY', message: 'This list is required by the registration form and cannot be deleted.' });
    if (cat._count.options > 0) throw new ConflictException({ code: 'IN_USE', message: 'Remove or move all options before deleting this list.' });
    await this.prisma.lookupCategory.delete({ where: { id } });
    await this.audit.log({ action: 'category.deleted', actor, client, resourceType: 'lookup_category', resourceId: id, metadata: { name: cat.name } });
  }

  async listOptions(categoryId: string, q?: string, status?: 'active' | 'inactive') {
    const category = await this.prisma.lookupCategory.findUnique({ where: { id: categoryId } });
    if (!category) throw new NotFoundException();
    const where: Prisma.LookupOptionWhereInput = {
      categoryId,
      ...(q ? { label: { contains: q, mode: 'insensitive' } } : {}),
      ...(status ? { isActive: status === 'active' } : {}),
    };
    const options = await this.prisma.lookupOption.findMany({ where, orderBy: [{ sortOrder: 'asc' }, { label: 'asc' }] });
    const usage = await this.usageCounts(options.map((o) => o.id));
    return { category, options: options.map((o) => ({ ...o, usageCount: usage.get(o.id) ?? 0 })) };
  }

  /** Number of (non-archived) participant records referencing each option, across every reference column. */
  async usageCounts(ids: string[]): Promise<Map<string, number>> {
    if (ids.length === 0) return new Map();
    const rows = await this.prisma.$queryRaw<{ id: string; n: bigint }[]>`
      SELECT id, count(*)::bigint AS n FROM (
        SELECT title_id AS id FROM participants WHERE title_id = ANY(${ids}::uuid[]) AND deleted_at IS NULL
        UNION ALL SELECT sector_id FROM participants WHERE sector_id = ANY(${ids}::uuid[]) AND deleted_at IS NULL
        UNION ALL SELECT lga_id FROM participants WHERE lga_id = ANY(${ids}::uuid[]) AND deleted_at IS NULL
        UNION ALL SELECT organisation_id FROM participants WHERE organisation_id = ANY(${ids}::uuid[]) AND deleted_at IS NULL
      ) refs GROUP BY id`;
    return new Map(rows.map((r) => [r.id, Number(r.n)]));
  }

  async createOption(
    categoryId: string,
    data: { label: string; code?: string | null; description?: string | null; requiresDetail?: boolean; isActive?: boolean },
    actor: AuthUser,
    client: ClientInfo,
  ) {
    const category = await this.prisma.lookupCategory.findUnique({ where: { id: categoryId } });
    if (!category) throw new NotFoundException();
    await this.assertUniqueLabel(categoryId, data.label);
    const max = await this.prisma.lookupOption.aggregate({ where: { categoryId }, _max: { sortOrder: true } });
    const option = await this.prisma.lookupOption.create({
      data: { ...data, categoryId, sortOrder: (max._max.sortOrder ?? -1) + 1, createdById: actor.id, updatedById: actor.id },
    });
    await this.audit.log({ action: 'category.option_created', actor, client, resourceType: 'lookup_option', resourceId: option.id, metadata: { category: category.code, label: option.label } });
    return option;
  }

  async updateOption(
    id: string,
    data: { label?: string; code?: string | null; description?: string | null; requiresDetail?: boolean; isActive?: boolean },
    actor: AuthUser,
    client: ClientInfo,
  ) {
    const existing = await this.prisma.lookupOption.findUnique({ where: { id }, include: { category: true } });
    if (!existing) throw new NotFoundException();
    if (data.label && data.label.toLowerCase() !== existing.label.toLowerCase()) await this.assertUniqueLabel(existing.categoryId, data.label, id);
    const option = await this.prisma.lookupOption.update({ where: { id }, data: { ...data, updatedById: actor.id } });
    const action =
      data.isActive === false && existing.isActive ? 'category.option_deactivated'
      : data.isActive === true && !existing.isActive ? 'category.option_activated'
      : 'category.option_updated';
    await this.audit.log({
      action, actor, client, resourceType: 'lookup_option', resourceId: id,
      metadata: { category: existing.category.code, label: option.label, previousLabel: existing.label !== option.label ? existing.label : undefined },
    });
    return option;
  }

  /** Hard delete only when no participant record references the option; otherwise deactivate instead. */
  async deleteOption(id: string, actor: AuthUser, client: ClientInfo) {
    const existing = await this.prisma.lookupOption.findUnique({ where: { id }, include: { category: true } });
    if (!existing) throw new NotFoundException();
    const refs = await this.prisma.participant.count({
      where: { OR: [{ titleId: id }, { sectorId: id }, { lgaId: id }, { organisationId: id }] },
    });
    if (refs > 0) {
      throw new ConflictException({
        code: 'IN_USE',
        message: `This option is used by ${refs} participant record${refs === 1 ? '' : 's'} (including archived). Deactivate it instead.`,
      });
    }
    await this.prisma.lookupOption.delete({ where: { id } });
    await this.audit.log({ action: 'category.option_deleted', actor, client, resourceType: 'lookup_option', resourceId: id, metadata: { category: existing.category.code, label: existing.label } });
  }

  async reorder(categoryId: string, ids: string[], actor: AuthUser, client: ClientInfo) {
    await this.prisma.$transaction(ids.map((id, i) => this.prisma.lookupOption.updateMany({ where: { id, categoryId }, data: { sortOrder: i } })));
    await this.audit.log({ action: 'category.options_reordered', actor, client, resourceType: 'lookup_category', resourceId: categoryId });
  }

  private async assertUniqueLabel(categoryId: string, label: string, exceptId?: string) {
    const dup = await this.prisma.lookupOption.findFirst({
      where: { categoryId, label: { equals: label, mode: 'insensitive' }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    });
    if (dup) throw new ConflictException({ code: 'DUPLICATE_OPTION', message: 'An option with this label already exists in the list.', fields: { label: 'Already exists' } });
  }
}
