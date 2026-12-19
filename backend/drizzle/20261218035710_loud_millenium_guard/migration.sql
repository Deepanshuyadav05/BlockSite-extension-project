CREATE TABLE "blocked_site" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" uuid NOT NULL,
	"domain" varchar(253) NOT NULL,
	"path" varchar(512) DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "blocked_sites_user_domain_path_unique" UNIQUE("user_id","domain","path")
);
--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "lock_password_hash" varchar(64);--> statement-breakpoint
ALTER TABLE "blocked_site" ADD CONSTRAINT "blocked_site_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;