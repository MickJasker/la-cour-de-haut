ALTER TABLE "page" ALTER COLUMN "title_source" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "page" ALTER COLUMN "body_source" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "poi" ALTER COLUMN "title_source" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "poi" ALTER COLUMN "body_source" DROP NOT NULL;