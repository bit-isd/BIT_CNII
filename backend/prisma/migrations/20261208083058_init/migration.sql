-- CreateEnum
CREATE TYPE "AgendaItemKind" AS ENUM ('SESSION', 'CEREMONY', 'BREAK', 'KEYNOTE', 'NETWORKING');

-- CreateEnum
CREATE TYPE "LookupCategoryKind" AS ENUM ('TITLE', 'SECTOR', 'LGA', 'ORGANISATION', 'DESIGNATION', 'OTHER');

-- CreateEnum
CREATE TYPE "RegistrationStatus" AS ENUM ('REGISTERED', 'CANCELLED', 'DUPLICATE');

-- CreateEnum
CREATE TYPE "RegistrationSource" AS ENUM ('PUBLIC', 'ADMIN');

-- CreateEnum
CREATE TYPE "CheckInAction" AS ENUM ('CHECK_IN', 'OVERRIDE_CHECK_IN', 'UNDO');

-- CreateEnum
CREATE TYPE "CheckInMethod" AS ENUM ('QR', 'MANUAL');

-- CreateEnum
CREATE TYPE "MaterialCategory" AS ENUM ('BROCHURE', 'PROGRAMME', 'PRESENTATION', 'TECHNICAL_PAPER', 'REPORT', 'GUIDELINE', 'OTHER');

-- CreateTable
CREATE TABLE "users" (
    "id" UUID NOT NULL,
    "email" VARCHAR(254) NOT NULL,
    "full_name" VARCHAR(150) NOT NULL,
    "phone" VARCHAR(20),
    "password_hash" TEXT NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "must_change_password" BOOLEAN NOT NULL DEFAULT false,
    "failed_login_count" INTEGER NOT NULL DEFAULT 0,
    "locked_until" TIMESTAMPTZ(3),
    "last_login_at" TIMESTAMPTZ(3),
    "password_changed_at" TIMESTAMPTZ(3),
    "created_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "roles" (
    "id" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL,
    "description" VARCHAR(500),
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "is_super_admin" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "roles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissions" (
    "id" UUID NOT NULL,
    "key" VARCHAR(80) NOT NULL,
    "module" VARCHAR(50) NOT NULL,
    "description" VARCHAR(300) NOT NULL,

    CONSTRAINT "permissions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_roles" (
    "user_id" UUID NOT NULL,
    "role_id" UUID NOT NULL,
    "assigned_by_id" UUID,
    "assigned_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_roles_pkey" PRIMARY KEY ("user_id","role_id")
);

-- CreateTable
CREATE TABLE "role_permissions" (
    "role_id" UUID NOT NULL,
    "permission_id" UUID NOT NULL,

    CONSTRAINT "role_permissions_pkey" PRIMARY KEY ("role_id","permission_id")
);

-- CreateTable
CREATE TABLE "sessions" (
    "id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "csrf_token" VARCHAR(64) NOT NULL,
    "user_id" UUID NOT NULL,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(300),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_seen_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "revoked_at" TIMESTAMPTZ(3),

    CONSTRAINT "sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "password_reset_tokens" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "requested_ip" VARCHAR(64),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "events" (
    "id" UUID NOT NULL,
    "slug" VARCHAR(60) NOT NULL,
    "is_current" BOOLEAN NOT NULL DEFAULT false,
    "title" VARCHAR(300) NOT NULL,
    "short_title" VARCHAR(80) NOT NULL,
    "theme" VARCHAR(300) NOT NULL,
    "description" TEXT NOT NULL,
    "organisers" VARCHAR(300) NOT NULL,
    "host_statement" VARCHAR(300) NOT NULL,
    "participation_note" VARCHAR(200) NOT NULL,
    "venue_name" VARCHAR(200) NOT NULL,
    "venue_address" VARCHAR(300) NOT NULL,
    "venue_directions" TEXT,
    "venue_map_url" VARCHAR(500),
    "timezone" VARCHAR(60) NOT NULL DEFAULT 'Africa/Lagos',
    "arrival_at" TIMESTAMPTZ(3) NOT NULL,
    "starts_at" TIMESTAMPTZ(3) NOT NULL,
    "ends_at" TIMESTAMPTZ(3) NOT NULL,
    "countdown_target" TIMESTAMPTZ(3),
    "show_countdown" BOOLEAN NOT NULL DEFAULT true,
    "contact_name" VARCHAR(150),
    "contact_email" VARCHAR(254),
    "contact_phone" VARCHAR(40),
    "registration_prefix" VARCHAR(20) NOT NULL DEFAULT 'BITCNII26',
    "registration_seq" INTEGER NOT NULL DEFAULT 0,
    "content" JSONB NOT NULL DEFAULT '{}',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registration_settings" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "registration_enabled" BOOLEAN NOT NULL DEFAULT true,
    "opens_at" TIMESTAMPTZ(3),
    "closes_at" TIMESTAMPTZ(3),
    "closed_message" VARCHAR(1000) NOT NULL,
    "dedupe_by_email" BOOLEAN NOT NULL DEFAULT true,
    "dedupe_by_phone" BOOLEAN NOT NULL DEFAULT true,
    "confirmation_message" TEXT NOT NULL,
    "privacy_notice" TEXT NOT NULL,
    "privacy_policy" TEXT NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "registration_settings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agenda_items" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "start_time" VARCHAR(5) NOT NULL,
    "end_time" VARCHAR(5) NOT NULL,
    "title" VARCHAR(300) NOT NULL,
    "responsible" VARCHAR(300) NOT NULL,
    "description" TEXT,
    "kind" "AgendaItemKind" NOT NULL DEFAULT 'SESSION',
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "agenda_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "system_settings" (
    "key" VARCHAR(80) NOT NULL,
    "value" JSONB NOT NULL,
    "updated_by_id" UUID,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "system_settings_pkey" PRIMARY KEY ("key")
);

-- CreateTable
CREATE TABLE "lookup_categories" (
    "id" UUID NOT NULL,
    "code" VARCHAR(40) NOT NULL,
    "name" VARCHAR(120) NOT NULL,
    "description" VARCHAR(500),
    "kind" "LookupCategoryKind" NOT NULL,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lookup_categories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lookup_options" (
    "id" UUID NOT NULL,
    "category_id" UUID NOT NULL,
    "label" VARCHAR(200) NOT NULL,
    "code" VARCHAR(60),
    "description" VARCHAR(500),
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "requires_detail" BOOLEAN NOT NULL DEFAULT false,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "lookup_options_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "participants" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "registration_number" VARCHAR(30) NOT NULL,
    "registration_seq" INTEGER NOT NULL,
    "verification_token" VARCHAR(64) NOT NULL,
    "title_id" UUID,
    "title_other" VARCHAR(40),
    "first_name" VARCHAR(80) NOT NULL,
    "middle_name" VARCHAR(80),
    "last_name" VARCHAR(80) NOT NULL,
    "designation" VARCHAR(150) NOT NULL,
    "email" VARCHAR(254),
    "phone" VARCHAR(20) NOT NULL,
    "sector_id" UUID NOT NULL,
    "sector_other" VARCHAR(150),
    "organisation_id" UUID,
    "organisation_name" VARCHAR(200) NOT NULL,
    "lga_id" UUID NOT NULL,
    "status" "RegistrationStatus" NOT NULL DEFAULT 'REGISTERED',
    "source" "RegistrationSource" NOT NULL DEFAULT 'PUBLIC',
    "duplicate_of_id" UUID,
    "email_dedupe_key" VARCHAR(254),
    "phone_dedupe_key" VARCHAR(20),
    "privacy_accepted_at" TIMESTAMPTZ(3) NOT NULL,
    "admin_notes" VARCHAR(2000),
    "checked_in" BOOLEAN NOT NULL DEFAULT false,
    "checked_in_at" TIMESTAMPTZ(3),
    "checked_in_by_id" UUID,
    "created_by_id" UUID,
    "updated_by_id" UUID,
    "deleted_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "participants_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "check_ins" (
    "id" UUID NOT NULL,
    "participant_id" UUID NOT NULL,
    "action" "CheckInAction" NOT NULL,
    "method" "CheckInMethod" NOT NULL,
    "performed_by_id" UUID,
    "note" VARCHAR(500),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "check_ins_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "event_materials" (
    "id" UUID NOT NULL,
    "event_id" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(1000),
    "category" "MaterialCategory" NOT NULL DEFAULT 'OTHER',
    "original_filename" VARCHAR(255) NOT NULL,
    "stored_filename" VARCHAR(80) NOT NULL,
    "mime_type" VARCHAR(120) NOT NULL,
    "extension" VARCHAR(10) NOT NULL,
    "size_bytes" INTEGER NOT NULL,
    "sha256" CHAR(64) NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "published_at" TIMESTAMPTZ(3),
    "show_on_confirmation" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "uploaded_by_id" UUID,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "event_materials_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "audit_logs" (
    "id" BIGSERIAL NOT NULL,
    "user_id" UUID,
    "actor_email" VARCHAR(254),
    "action" VARCHAR(80) NOT NULL,
    "resource_type" VARCHAR(60),
    "resource_id" VARCHAR(80),
    "success" BOOLEAN NOT NULL DEFAULT true,
    "ip_address" VARCHAR(64),
    "user_agent" VARCHAR(300),
    "metadata" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "audit_logs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE UNIQUE INDEX "roles_name_key" ON "roles"("name");

-- CreateIndex
CREATE UNIQUE INDEX "permissions_key_key" ON "permissions"("key");

-- CreateIndex
CREATE INDEX "user_roles_role_id_idx" ON "user_roles"("role_id");

-- CreateIndex
CREATE INDEX "role_permissions_permission_id_idx" ON "role_permissions"("permission_id");

-- CreateIndex
CREATE UNIQUE INDEX "sessions_token_hash_key" ON "sessions"("token_hash");

-- CreateIndex
CREATE INDEX "sessions_user_id_idx" ON "sessions"("user_id");

-- CreateIndex
CREATE INDEX "sessions_expires_at_idx" ON "sessions"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "password_reset_tokens_token_hash_key" ON "password_reset_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "password_reset_tokens_user_id_idx" ON "password_reset_tokens"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "events_slug_key" ON "events"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "registration_settings_event_id_key" ON "registration_settings"("event_id");

-- CreateIndex
CREATE INDEX "agenda_items_event_id_sort_order_idx" ON "agenda_items"("event_id", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "lookup_categories_code_key" ON "lookup_categories"("code");

-- CreateIndex
CREATE INDEX "lookup_options_category_id_is_active_sort_order_idx" ON "lookup_options"("category_id", "is_active", "sort_order");

-- CreateIndex
CREATE UNIQUE INDEX "lookup_options_category_id_label_key" ON "lookup_options"("category_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "participants_registration_number_key" ON "participants"("registration_number");

-- CreateIndex
CREATE UNIQUE INDEX "participants_verification_token_key" ON "participants"("verification_token");

-- CreateIndex
CREATE INDEX "participants_event_id_created_at_idx" ON "participants"("event_id", "created_at");

-- CreateIndex
CREATE INDEX "participants_event_id_status_idx" ON "participants"("event_id", "status");

-- CreateIndex
CREATE INDEX "participants_event_id_checked_in_idx" ON "participants"("event_id", "checked_in");

-- CreateIndex
CREATE INDEX "participants_sector_id_idx" ON "participants"("sector_id");

-- CreateIndex
CREATE INDEX "participants_lga_id_idx" ON "participants"("lga_id");

-- CreateIndex
CREATE INDEX "participants_organisation_id_idx" ON "participants"("organisation_id");

-- CreateIndex
CREATE INDEX "participants_organisation_name_idx" ON "participants"("organisation_name");

-- CreateIndex
CREATE INDEX "participants_last_name_first_name_idx" ON "participants"("last_name", "first_name");

-- CreateIndex
CREATE INDEX "participants_phone_idx" ON "participants"("phone");

-- CreateIndex
CREATE INDEX "participants_email_idx" ON "participants"("email");

-- CreateIndex
CREATE INDEX "participants_deleted_at_idx" ON "participants"("deleted_at");

-- CreateIndex
CREATE UNIQUE INDEX "participants_event_id_registration_seq_key" ON "participants"("event_id", "registration_seq");

-- CreateIndex
CREATE INDEX "check_ins_participant_id_created_at_idx" ON "check_ins"("participant_id", "created_at");

-- CreateIndex
CREATE INDEX "check_ins_created_at_idx" ON "check_ins"("created_at");

-- CreateIndex
CREATE UNIQUE INDEX "event_materials_stored_filename_key" ON "event_materials"("stored_filename");

-- CreateIndex
CREATE INDEX "event_materials_event_id_is_published_sort_order_idx" ON "event_materials"("event_id", "is_published", "sort_order");

-- CreateIndex
CREATE INDEX "audit_logs_created_at_idx" ON "audit_logs"("created_at");

-- CreateIndex
CREATE INDEX "audit_logs_user_id_created_at_idx" ON "audit_logs"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_action_created_at_idx" ON "audit_logs"("action", "created_at");

-- CreateIndex
CREATE INDEX "audit_logs_resource_type_resource_id_idx" ON "audit_logs"("resource_type", "resource_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_roles" ADD CONSTRAINT "user_roles_assigned_by_id_fkey" FOREIGN KEY ("assigned_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_role_id_fkey" FOREIGN KEY ("role_id") REFERENCES "roles"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "role_permissions" ADD CONSTRAINT "role_permissions_permission_id_fkey" FOREIGN KEY ("permission_id") REFERENCES "permissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sessions" ADD CONSTRAINT "sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "password_reset_tokens" ADD CONSTRAINT "password_reset_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "registration_settings" ADD CONSTRAINT "registration_settings_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lookup_options" ADD CONSTRAINT "lookup_options_category_id_fkey" FOREIGN KEY ("category_id") REFERENCES "lookup_categories"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_title_id_fkey" FOREIGN KEY ("title_id") REFERENCES "lookup_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_sector_id_fkey" FOREIGN KEY ("sector_id") REFERENCES "lookup_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_organisation_id_fkey" FOREIGN KEY ("organisation_id") REFERENCES "lookup_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_lga_id_fkey" FOREIGN KEY ("lga_id") REFERENCES "lookup_options"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_duplicate_of_id_fkey" FOREIGN KEY ("duplicate_of_id") REFERENCES "participants"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_updated_by_id_fkey" FOREIGN KEY ("updated_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_deleted_by_id_fkey" FOREIGN KEY ("deleted_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "participants" ADD CONSTRAINT "participants_checked_in_by_id_fkey" FOREIGN KEY ("checked_in_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_participant_id_fkey" FOREIGN KEY ("participant_id") REFERENCES "participants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "check_ins" ADD CONSTRAINT "check_ins_performed_by_id_fkey" FOREIGN KEY ("performed_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_materials" ADD CONSTRAINT "event_materials_event_id_fkey" FOREIGN KEY ("event_id") REFERENCES "events"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "event_materials" ADD CONSTRAINT "event_materials_uploaded_by_id_fkey" FOREIGN KEY ("uploaded_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "audit_logs" ADD CONSTRAINT "audit_logs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;


-- ───────────── Hand-written additions (not expressible in Prisma schema) ─────────────

-- Trigram search for participant global search (pg_trgm is a trusted extension on PG 13+).
CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX "participants_search_trgm_idx" ON "participants"
  USING GIN ((lower("first_name" || ' ' || coalesce("middle_name", '') || ' ' || "last_name" || ' ' ||
              coalesce("email", '') || ' ' || "phone" || ' ' || "registration_number" || ' ' ||
              "organisation_name" || ' ' || "designation")) gin_trgm_ops);

-- Duplicate prevention: one active registration per (event, email) / (event, phone) when the check is enabled.
-- The application writes the dedupe key only when the matching setting is on, so the check stays configurable
-- while the database remains the authority under concurrent submissions.
CREATE UNIQUE INDEX "participants_event_email_dedupe_uq" ON "participants" ("event_id", "email_dedupe_key")
  WHERE "email_dedupe_key" IS NOT NULL AND "deleted_at" IS NULL;
CREATE UNIQUE INDEX "participants_event_phone_dedupe_uq" ON "participants" ("event_id", "phone_dedupe_key")
  WHERE "phone_dedupe_key" IS NOT NULL AND "deleted_at" IS NULL;

-- Only one event may be the current one.
CREATE UNIQUE INDEX "events_single_current_uq" ON "events" ("is_current") WHERE "is_current" = true;

-- Defensive constraints.
ALTER TABLE "participants" ADD CONSTRAINT "participants_phone_e164_chk" CHECK ("phone" ~ '^\+[1-9][0-9]{7,14}$');
ALTER TABLE "participants" ADD CONSTRAINT "participants_email_lower_chk" CHECK ("email" IS NULL OR "email" = lower("email"));
ALTER TABLE "participants" ADD CONSTRAINT "participants_seq_positive_chk" CHECK ("registration_seq" > 0);
ALTER TABLE "users" ADD CONSTRAINT "users_email_lower_chk" CHECK ("email" = lower("email"));
ALTER TABLE "agenda_items" ADD CONSTRAINT "agenda_items_time_chk"
  CHECK ("start_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' AND "end_time" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$');
ALTER TABLE "event_materials" ADD CONSTRAINT "event_materials_size_chk" CHECK ("size_bytes" > 0);

-- Audit logs are append-only: block UPDATE and DELETE for every database role used by the application.
CREATE OR REPLACE FUNCTION audit_logs_block_mutation() RETURNS trigger AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only (% blocked)', TG_OP USING ERRCODE = 'insufficient_privilege';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER audit_logs_no_update BEFORE UPDATE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_block_mutation();
CREATE TRIGGER audit_logs_no_delete BEFORE DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION audit_logs_block_mutation();
