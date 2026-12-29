import { verifySession } from "@/lib/auth/session";
import { getDb } from "@/db";
import {
  bookingRequest,
  emailDeliveryFailure,
  icalSource,
  ownerBlock,
} from "@/db/schema";
import { notInArray, eq } from "drizzle-orm";
import {
  computeDashboard,
  type BookingRow,
  type DeliveryAlert,
  type IcalSourceRow,
  type UpcomingEntry,
} from "@/lib/booking/dashboard";
import { computeOccupancyEntries } from "@/lib/booking/occupancy-calendar";
import { refreshIcalSourcesIfStale } from "@/lib/booking/availability";
import { DismissDeliveryAlert } from "./dismiss-delivery-alert";
import { OccupancyCalendar } from "./occupancy-calendar";
import { toUtcDayString } from "@/lib/booking/calendar-day";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  TriangleAlert,
  CheckCircle,
  CalendarDays,
  CalendarRange,
  Clock,
  AlertCircle,
} from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function daysUntil(iso: string, today: string): number {
  const ms = new Date(iso).getTime() - new Date(today).getTime();
  return Math.ceil(ms / 86_400_000);
}

type GuestActionType = "requested" | "overdue" | "approaching";

const GUEST_ACTION_CONFIG: Record<
  GuestActionType,
  { label: string; badgeClass: string; description: string; href: string }
> = {
  requested: {
    label: "Nieuw verzoek",
    badgeClass: "bg-blue-100 text-blue-800",
    description: "Wacht op uw reactie",
    href: "/admin/bookings?status=requested",
  },
  overdue: {
    label: "Betaling verlopen",
    badgeClass: "bg-red-100 text-red-700",
    // Covers a missed deposit deadline (on_hold) or balance deadline
    // (deposit_paid), so link to the full inbox rather than one status filter.
    description: "Betalingstermijn verstreken",
    href: "/admin/bookings",
  },
  approaching: {
    label: "Betaling nadert",
    badgeClass: "bg-orange-100 text-orange-700",
    description: "Betalingstermijn binnen 3 dagen",
    href: "/admin/bookings",
  },
};

function GuestActionItem({
  booking,
  type,
}: {
  booking: BookingRow;
  type: GuestActionType;
}) {
  const config = GUEST_ACTION_CONFIG[type];
  return (
    <Link
      href={config.href}
      className="block rounded-lg border border-stone-200 bg-white p-4 transition-colors hover:border-stone-300 hover:bg-stone-50"
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="text-sm font-medium">{booking.name}</span>
            <span
              className={cn(
                "rounded-full px-2 py-0.5 text-xs font-medium",
                config.badgeClass,
              )}
            >
              {config.label}
            </span>
          </div>
          <p className="text-xs text-stone-500">{config.description}</p>
        </div>
        <div className="shrink-0 text-right text-xs text-stone-500">
          <p>
            {formatDate(booking.startDate)} → {formatDate(booking.endDate)}
          </p>
          <p>
            {booking.guestCount} gast{booking.guestCount !== 1 ? "en" : ""}
          </p>
        </div>
      </div>
    </Link>
  );
}

function SystemAlertItem({ source }: { source: IcalSourceRow }) {
  return (
    <Alert variant="warning">
      <TriangleAlert className="size-4" />
      <AlertTitle>iCal synchronisatiefout — {source.name}</AlertTitle>
      <AlertDescription>
        {source.lastError}{" "}
        <Link
          href="/admin/ical/import"
          className="underline hover:text-stone-600"
        >
          Bekijk importinstellingen
        </Link>
      </AlertDescription>
    </Alert>
  );
}

const DELIVERY_FAILURE_REASON: Record<DeliveryAlert["type"], string> = {
  bounced: "De mailserver van de ontvanger heeft de e-mail geweigerd.",
  complained: "De e-mail is als spam gemarkeerd.",
  suppressed:
    "Het adres is geblokkeerd na een eerdere weigering of spammelding.",
  failed: "Het versturen is mislukt.",
};

function formatDateTime(date: Date) {
  return date.toLocaleString("nl-NL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Amsterdam",
  });
}

function DeliveryAlertItem({ alert }: { alert: DeliveryAlert }) {
  return (
    <Alert variant={alert.isOwner ? "destructive" : "warning"}>
      <TriangleAlert className="size-4" />
      <AlertTitle className="leading-tight break-words">
        {alert.isOwner
          ? "E-mail aan uw eigen adres niet afgeleverd"
          : "E-mail niet afgeleverd"}{" "}
        — {alert.recipient}
      </AlertTitle>
      <AlertDescription className="break-words">
        {alert.isOwner && (
          <p className="font-medium">
            Meldingen van nieuwe boekingsaanvragen komen mogelijk niet aan.
          </p>
        )}
        <p>
          “{alert.subject}”, {formatDateTime(alert.occurredAt)}.{" "}
          {DELIVERY_FAILURE_REASON[alert.type]}{" "}
          <Link
            href="/admin/bookings"
            className="underline hover:text-stone-600"
          >
            Bekijk boekingen
          </Link>
        </p>
        <DismissDeliveryAlert recipient={alert.recipient} />
      </AlertDescription>
    </Alert>
  );
}

function UpcomingEntryRow({
  entry,
  today,
}: {
  entry: UpcomingEntry;
  today: string;
}) {
  const days = daysUntil(entry.startDate, today);
  const subtitle =
    entry.type === "booking"
      ? `${formatDate(entry.startDate)} → ${formatDate(entry.endDate)} · ${entry.guestCount} gast${entry.guestCount !== 1 ? "en" : ""}`
      : `${formatDate(entry.startDate)} → ${formatDate(entry.endDate)}`;

  return (
    <div className="flex items-center justify-between border-b border-stone-100 py-3 last:border-0">
      <div className="space-y-0.5">
        <div className="flex items-center gap-2">
          <p className="text-sm font-medium">
            {entry.type === "booking" ? entry.name : entry.sourceName}
          </p>
          {entry.type === "ical" && (
            <span className="rounded-full bg-stone-100 px-2 py-0.5 text-xs font-medium text-stone-500">
              extern
            </span>
          )}
        </div>
        <p className="text-xs text-stone-500">{subtitle}</p>
      </div>
      <span className="shrink-0 text-xs text-stone-400">
        {days < 0
          ? "Nu te gast"
          : days === 0
            ? "Vandaag"
            : days === 1
              ? "Morgen"
              : `over ${days} dagen`}
      </span>
    </div>
  );
}

export default async function AdminPage() {
  await verifySession();

  const today = toUtcDayString();
  const db = getDb();

  // Dashboard reads ical_source directly (it needs name/lastError, which the
  // availability store doesn't carry), so it must trigger the ADR-0005 lazy
  // refresh itself — before the select — or it renders whatever cache the
  // booking form last wrote.
  await refreshIcalSourcesIfStale();

  // Deliberately broader than "active" (on_hold-non-expired or confirmed,
  // per ADR-0004): expired holds must still be fetched so computeDashboard
  // can surface them as an overdue guest action. computeDashboard is the
  // single place that applies the shared isExpiredHold predicate to decide
  // what counts as active/upcoming vs. overdue — this query only excludes
  // the terminal statuses that can never need a guest action.
  const [bookings, sources, blocks, deliveryFailures] = await Promise.all([
    db
      .select()
      .from(bookingRequest)
      .where(notInArray(bookingRequest.status, ["declined", "cancelled"])),
    db.select().from(icalSource).where(eq(icalSource.enabled, true)),
    db.select().from(ownerBlock),
    db.select().from(emailDeliveryFailure),
  ]);

  const {
    newRequests,
    overdue,
    approaching,
    brokenFeeds,
    deliveryAlerts,
    upcoming,
  } = computeDashboard(
    bookings,
    sources,
    deliveryFailures,
    process.env.OWNER_EMAIL,
    today,
  );

  // Everything that occupies dates (active direct bookings + iCal
  // intervals), for the month-grid calendar. Expired holds are excluded by
  // the shared ADR-0004 predicate inside computeOccupancyEntries.
  const occupancyEntries = computeOccupancyEntries(
    bookings,
    sources,
    blocks,
    today,
  );

  // Pending inquiries, for the create-block overlap warning (ADR-0022): a new
  // block over a `requested` range means the confirm guard can never clear it.
  const pendingRequests = (bookings as BookingRow[])
    .filter((b) => b.status === "requested")
    .map((b) => ({
      id: b.id,
      name: b.name,
      start: b.startDate,
      end: b.endDate,
    }));

  const hasGuestActions =
    newRequests.length > 0 || overdue.length > 0 || approaching.length > 0;
  const hasSystemAlerts = deliveryAlerts.length > 0 || brokenFeeds.length > 0;

  return (
    <main className="min-h-screen p-8">
      <div className="mx-auto max-w-3xl space-y-8">
        <h1 className="text-2xl font-semibold">Beheer</h1>

        {/* Occupancy calendar */}
        <section className="space-y-3">
          <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-stone-500 uppercase">
            <CalendarRange className="size-3.5" />
            Bezetting
          </h2>
          <OccupancyCalendar
            entries={occupancyEntries}
            initialMonth={today.slice(0, 7)}
            pendingRequests={pendingRequests}
          />
        </section>

        {/* Guest actions */}
        {hasGuestActions && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-stone-500 uppercase">
              <AlertCircle className="size-3.5" />
              Openstaande acties
            </h2>
            <div className="space-y-2">
              {newRequests.map((b) => (
                <GuestActionItem key={b.id} booking={b} type="requested" />
              ))}
              {overdue.map((b) => (
                <GuestActionItem key={b.id} booking={b} type="overdue" />
              ))}
              {approaching.map((b) => (
                <GuestActionItem key={b.id} booking={b} type="approaching" />
              ))}
            </div>
          </section>
        )}

        {/* System alerts */}
        {hasSystemAlerts && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-stone-500 uppercase">
              <Clock className="size-3.5" />
              Systeemmeldingen
            </h2>
            <div className="space-y-2">
              {deliveryAlerts.map((a) => (
                <DeliveryAlertItem key={a.recipient} alert={a} />
              ))}
              {brokenFeeds.map((f) => (
                <SystemAlertItem key={f.id} source={f} />
              ))}
            </div>
          </section>
        )}

        {/* Empty state */}
        {!hasGuestActions && !hasSystemAlerts && (
          <div className="flex items-center gap-3 rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">
            <CheckCircle className="size-4 shrink-0" />
            <span>Alles in orde — geen openstaande acties.</span>
          </div>
        )}

        {/* Upcoming stays */}
        {upcoming.length > 0 && (
          <section className="space-y-3">
            <h2 className="flex items-center gap-2 text-sm font-medium tracking-wide text-stone-500 uppercase">
              <CalendarDays className="size-3.5" />
              Aankomende verblijven
            </h2>
            <div className="divide-y divide-stone-100 rounded-lg border border-stone-200 bg-white px-4">
              {upcoming.slice(0, 3).map((entry, i) => (
                <UpcomingEntryRow key={i} entry={entry} today={today} />
              ))}
            </div>
          </section>
        )}
      </div>
    </main>
  );
}
