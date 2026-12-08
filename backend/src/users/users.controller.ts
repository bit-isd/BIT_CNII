import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { z } from 'zod';
import { Authenticated, RequirePermissions } from '../auth/guards';
import { PERMISSIONS as P } from '../common/permissions';
import { Client, CurrentUser, type AuthUser, type ClientInfo } from '../common/request-context';
import { cleanText } from '../common/util';
import { ZodPipe } from '../common/validation';
import { UsersService } from './users.service';

const fullNameField = z.string().transform(cleanText).pipe(z.string().min(2, 'Name is too short').max(150));
const phone = z.preprocess((v) => (v === '' ? null : v), z.string().trim().max(20).nullable().optional());

const CreateUser = z.object({
  email: z.string().trim().toLowerCase().email('Enter a valid email').max(254),
  fullName: fullNameField,
  phone,
  roleIds: z.array(z.string().uuid()).min(1, 'Assign at least one role').max(20),
  password: z.preprocess((v) => (v === '' ? undefined : v), z.string().max(128).optional()),
});
const UpdateUser = z.object({
  fullName: fullNameField.optional(),
  phone,
  isActive: z.boolean().optional(),
  roleIds: z.array(z.string().uuid()).max(20).optional(),
});

@ApiTags('admin: users')
@Controller('admin/users')
@Authenticated()
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @RequirePermissions(P.USERS_READ)
  async list() {
    return { data: await this.users.list() };
  }

  @Post()
  @RequirePermissions(P.USERS_MANAGE)
  async create(@Body(new ZodPipe(CreateUser)) body: z.infer<typeof CreateUser>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.users.create(body, u, c) };
  }

  @Patch(':id')
  @RequirePermissions(P.USERS_MANAGE)
  async update(@Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(UpdateUser)) body: z.infer<typeof UpdateUser>, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.users.update(id, body, u, c) };
  }

  /** Generates a single-use reset link (emailed when SMTP is configured, otherwise shown to the administrator). */
  @Post(':id/reset-password')
  @HttpCode(200)
  @RequirePermissions(P.USERS_MANAGE)
  async resetPassword(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    return { data: await this.users.resetPassword(id, u, c) };
  }

  @Post(':id/unlock')
  @HttpCode(200)
  @RequirePermissions(P.USERS_MANAGE)
  async unlock(@Param('id', ParseUUIDPipe) id: string, @CurrentUser() u: AuthUser, @Client() c: ClientInfo) {
    await this.users.unlock(id, u, c);
    return { data: { ok: true } };
  }
}
