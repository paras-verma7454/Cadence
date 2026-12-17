CREATE TABLE "insights" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kind" text NOT NULL,
	"cache_key" text NOT NULL,
	"payload" jsonb NOT NULL,
	"provider" text NOT NULL,
	"model" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "insights_cache_key_unique" UNIQUE("cache_key"),
	CONSTRAINT "insights_kind_check" CHECK ("insights"."kind" in ('team_pulse', 'comment_draft')),
	CONSTRAINT "insights_provider_check" CHECK ("insights"."provider" in ('gemini', 'groq', 'computed'))
);
--> statement-breakpoint
ALTER TABLE "insights" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "reviews" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"employee_id" uuid NOT NULL,
	"period" text NOT NULL,
	"output_quality" integer NOT NULL,
	"attendance" integer NOT NULL,
	"teamwork" integer NOT NULL,
	"comment" text NOT NULL,
	"created_by" uuid NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone,
	CONSTRAINT "reviews_employee_period_unique" UNIQUE("employee_id","period"),
	CONSTRAINT "reviews_period_check" CHECK ("reviews"."period" ~ '^\d{4}-(0[1-9]|1[0-2])$'),
	CONSTRAINT "reviews_output_quality_check" CHECK ("reviews"."output_quality" between 1 and 5),
	CONSTRAINT "reviews_attendance_check" CHECK ("reviews"."attendance" between 1 and 5),
	CONSTRAINT "reviews_teamwork_check" CHECK ("reviews"."teamwork" between 1 and 5),
	CONSTRAINT "reviews_comment_check" CHECK (length(trim("reviews"."comment")) > 0 and length("reviews"."comment") <= 1000)
);
--> statement-breakpoint
ALTER TABLE "reviews" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"name" text NOT NULL,
	"role" text NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_role_check" CHECK ("users"."role" in ('manager', 'employee'))
);
--> statement-breakpoint
ALTER TABLE "users" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_employee_id_users_id_fk" FOREIGN KEY ("employee_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reviews" ADD CONSTRAINT "reviews_created_by_users_id_fk" FOREIGN KEY ("created_by") REFERENCES "public"."users"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "reviews_employee_period_idx" ON "reviews" USING btree ("employee_id","period");