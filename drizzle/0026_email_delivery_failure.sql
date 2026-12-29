CREATE TYPE "public"."email_failure_type" AS ENUM('bounced', 'complained', 'suppressed', 'failed');--> statement-breakpoint
CREATE TABLE "email_delivery_failure" (
	"message_id" text NOT NULL,
	"email_id" text NOT NULL,
	"recipient" text NOT NULL,
	"subject" text NOT NULL,
	"type" "email_failure_type" NOT NULL,
	"detail" text,
	"occurred_at" timestamp NOT NULL,
	CONSTRAINT "email_delivery_failure_message_id_recipient_pk" PRIMARY KEY("message_id","recipient")
);
