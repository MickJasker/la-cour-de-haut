import "server-only";
import { getBaseUrl } from "@/lib/base-url";
import { escapeHtml, sendEmail } from "@/lib/email";
import { hasLocale, type Locale } from "@/i18n/routing";
import type { PaymentSchedule } from "./payment-schedule";

type Stay = {
  guest: { name: string; email: string };
  startDate: string;
  endDate: string;
  locale: string;
};

/**
 * IBAN etc. — the only piece of an email that legitimately comes from live
 * settings; unlike the price, bank details have no "as of submit time"
 * snapshot on the booking request.
 */
export type BankDetails = {
  iban: string;
  bankName: string;
  accountHolder: string;
};

type BankTransferEmail = Stay & {
  type: "bank_transfer";
  guestCount: number;
  /** Frozen as of the booking's `shownPriceAtBooking`, not live settings. */
  price: { nights: number; discount: number; totalPrice: number };
  schedule: PaymentSchedule;
  /** The borg, always charged with the final payment. */
  securityDeposit: number;
  bankDetails: BankDetails;
};

type DepositReceivedEmail = Stay & {
  type: "deposit_received";
  /** Only a two-stage schedule (ADR-0021) ever has a separate deposit. */
  schedule: Pick<
    Extract<PaymentSchedule, { collapsed: false }>,
    "balanceAmount" | "balanceDeadline"
  >;
  /** The borg, included in the balance amount. */
  securityDeposit: number;
  bankDetails: BankDetails;
};

type BalanceReceivedEmail = Stay & {
  type: "balance_received";
  /** The full amount received: rental plus borg. */
  totalPaid: number;
  /** The borg, included in `totalPaid`. */
  securityDeposit: number;
};

type CancellationEmail = Stay & { type: "cancellation" };

type DeclineEmail = Stay & { type: "decline" };

export type GuestEmail =
  | BankTransferEmail
  | DepositReceivedEmail
  | BalanceReceivedEmail
  | CancellationEmail
  | DeclineEmail;

type MessageCopy = { subject: string; intro: string };

type Copy = {
  intl: string;
  greeting: (name: string) => string;
  signoff: string;
  checkIn: string;
  checkOut: string;
  accountHolder: string;
  iban: string;
  bank: string;
  reference: string;
  amount: string;
  dueBy: string;
  balanceHeading: string;
  /** Payment-reference suffix for the balance transfer. */
  balanceRef: string;
  borgNote: (borg: string) => string;
  termsNote: (url: string) => string;
  bankTransfer: MessageCopy & {
    guests: string;
    nights: string;
    discount: string;
    totalPrice: string;
    twoStageIntro: string;
    collapsedIntro: string;
    depositHeading: string;
    singleHeading: string;
    /** Payment-reference suffix for the deposit transfer. */
    depositRef: string;
    /** Warns that a missed first-payment deadline releases the dates. */
    releaseNote: string;
    balanceNote: string;
  };
  depositReceived: MessageCopy & { balanceInstructions: string };
  balanceReceived: MessageCopy & {
    totalPaid: string;
    seeYou: (date: string) => string;
  };
  /** States the fact only: refunds are settled off-platform. */
  cancellation: MessageCopy;
  decline: MessageCopy;
};

const COPY: Record<Locale, Copy> = {
  nl: {
    intl: "nl-NL",
    greeting: (name) => `Beste ${name},`,
    signoff: "Met vriendelijke groeten,<br/>La Cour de Haut",
    checkIn: "Aankomst",
    checkOut: "Vertrek",
    accountHolder: "Rekeninghouder",
    iban: "IBAN",
    bank: "Bank",
    reference: "Betalingskenmerk",
    amount: "Bedrag",
    dueBy: "Te voldoen vóór",
    balanceHeading: "Restbetaling (incl. borg)",
    balanceRef: "restbetaling",
    borgNote: (borg) => `waarvan ${borg} borg (na het verblijf terugbetaald)`,
    termsNote: (url) =>
      `Op uw reservering zijn onze <a href="${url}">algemene voorwaarden</a> van toepassing.`,
    bankTransfer: {
      subject: "Uw reservering bij La Cour de Haut",
      intro:
        "Bedankt voor uw boeking bij <strong>La Cour de Haut</strong>. Wij hebben de volgende datums voor u gereserveerd:",
      guests: "Gasten",
      nights: "Aantal nachten",
      discount: "10% korting (7+ nachten)",
      totalPrice: "Totale prijs",
      twoStageIntro:
        "De betaling verloopt in twee termijnen. Gelieve elk bedrag over te maken naar onderstaande rekening, met het vermelde betalingskenmerk:",
      collapsedIntro:
        "Gelieve het onderstaande bedrag over te maken naar onderstaande rekening, met het vermelde betalingskenmerk:",
      depositHeading: "Aanbetaling",
      singleHeading: "Volledige betaling (incl. borg)",
      depositRef: "aanbetaling",
      releaseNote:
        "Als wij de aanbetaling niet vóór de vervaldatum ontvangen, vervalt de reservering automatisch.",
      balanceNote:
        "De restbetaling maakt uw reservering definitief; de borg ontvangt u na afloop van uw verblijf terug.",
    },
    depositReceived: {
      subject: "Aanbetaling ontvangen — uw boeking bij La Cour de Haut",
      intro:
        "Wij hebben uw aanbetaling ontvangen. Uw datums bij <strong>La Cour de Haut</strong> zijn hiermee definitief gereserveerd:",
      balanceInstructions:
        "Gelieve de restbetaling over te maken naar onderstaande rekening, met het vermelde betalingskenmerk, zodat u dit ook vanuit deze e-mail kunt regelen.",
    },
    balanceReceived: {
      subject: "Betaling ontvangen — uw boeking is compleet",
      intro:
        "Wij hebben uw volledige betaling ontvangen. Uw boeking bij <strong>La Cour de Haut</strong> is nu helemaal in orde.",
      totalPaid: "Totaal ontvangen",
      seeYou: (date) => `Tot ziens op ${date}!`,
    },
    cancellation: {
      subject: "Uw boeking bij La Cour de Haut is geannuleerd",
      intro:
        "Wij bevestigen dat uw boeking bij <strong>La Cour de Haut</strong> is geannuleerd. Onderstaande datums zijn weer vrijgegeven:",
    },
    decline: {
      subject: "Uw aanvraag bij La Cour de Haut — datums niet beschikbaar",
      intro:
        "Bedankt voor uw aanvraag bij <strong>La Cour de Haut</strong>. Helaas zijn onderstaande datums niet beschikbaar:",
    },
  },
  en: {
    intl: "en-GB",
    greeting: (name) => `Dear ${name},`,
    signoff: "Kind regards,<br/>La Cour de Haut",
    checkIn: "Check-in",
    checkOut: "Check-out",
    accountHolder: "Account holder",
    iban: "IBAN",
    bank: "Bank",
    reference: "Reference",
    amount: "Amount",
    dueBy: "Due by",
    balanceHeading: "Balance (incl. security deposit)",
    balanceRef: "balance",
    borgNote: (borg) =>
      `of which ${borg} is a refundable security deposit (returned after your stay)`,
    termsNote: (url) =>
      `Your reservation is subject to our <a href="${url}">terms and conditions</a>.`,
    bankTransfer: {
      subject: "Your reservation at La Cour de Haut",
      intro:
        "Thank you for your booking at <strong>La Cour de Haut</strong>. We have reserved the following dates for you:",
      guests: "Guests",
      nights: "Total nights",
      discount: "10% long-stay discount (7+ nights)",
      totalPrice: "Total price",
      twoStageIntro:
        "Payment is made in two instalments. Please transfer each amount to the account below, quoting the reference shown:",
      collapsedIntro:
        "Please transfer the amount below to the account below, quoting the reference shown:",
      depositHeading: "Deposit",
      singleHeading: "Full payment (incl. security deposit)",
      depositRef: "deposit",
      releaseNote:
        "If we do not receive the deposit before the due date, your reservation will be released automatically.",
      balanceNote:
        "The balance confirms your reservation; the security deposit is returned to you after your stay.",
    },
    depositReceived: {
      subject: "Deposit received — your stay at La Cour de Haut",
      intro:
        "We've received your deposit. Your dates at <strong>La Cour de Haut</strong> are now secured:",
      balanceInstructions:
        "Please transfer the balance to the account below, quoting the reference shown, so you can settle it straight from this email.",
    },
    balanceReceived: {
      subject: "Payment received — your booking is all set",
      intro:
        "We've received your full payment. Your booking at <strong>La Cour de Haut</strong> is now completely settled.",
      totalPaid: "Total received",
      seeYou: (date) => `See you on ${date}!`,
    },
    cancellation: {
      subject: "Your booking at La Cour de Haut has been cancelled",
      intro:
        "This confirms that your booking at <strong>La Cour de Haut</strong> has been cancelled. The dates below have been released:",
    },
    decline: {
      subject: "Your request at La Cour de Haut — dates not available",
      intro:
        "Thank you for your request at <strong>La Cour de Haut</strong>. Unfortunately, we are not available for the following dates:",
    },
  },
  fr: {
    intl: "fr-FR",
    greeting: (name) => `Cher(e) ${name},`,
    signoff: "Cordialement,<br/>La Cour de Haut",
    checkIn: "Arrivée",
    checkOut: "Départ",
    accountHolder: "Titulaire du compte",
    iban: "IBAN",
    bank: "Banque",
    reference: "Référence",
    amount: "Montant",
    dueBy: "À régler avant le",
    balanceHeading: "Solde (caution incluse)",
    balanceRef: "solde",
    borgNote: (borg) =>
      `dont ${borg} de caution (restituée après votre séjour)`,
    termsNote: (url) =>
      `Votre réservation est soumise à nos <a href="${url}">conditions générales</a>.`,
    bankTransfer: {
      subject: "Votre réservation à La Cour de Haut",
      intro:
        "Merci pour votre réservation à <strong>La Cour de Haut</strong>. Nous avons réservé les dates suivantes pour vous :",
      guests: "Voyageurs",
      nights: "Nombre de nuits",
      discount: "Réduction long séjour 10% (7+ nuits)",
      totalPrice: "Prix total",
      twoStageIntro:
        "Le paiement s'effectue en deux versements. Veuillez virer chaque montant sur le compte ci-dessous, en indiquant la référence indiquée :",
      collapsedIntro:
        "Veuillez virer le montant ci-dessous sur le compte ci-dessous, en indiquant la référence indiquée :",
      depositHeading: "Acompte",
      singleHeading: "Paiement intégral (caution incluse)",
      depositRef: "acompte",
      releaseNote:
        "Si nous ne recevons pas l'acompte avant la date limite, la réservation sera automatiquement annulée.",
      balanceNote:
        "Le solde confirme votre réservation ; la caution vous est restituée après votre séjour.",
    },
    depositReceived: {
      subject: "Acompte reçu — votre séjour à La Cour de Haut",
      intro:
        "Nous avons bien reçu votre acompte. Vos dates à <strong>La Cour de Haut</strong> sont désormais confirmées :",
      balanceInstructions:
        "Veuillez virer le solde sur le compte ci-dessous, en indiquant la référence indiquée, afin de le régler directement depuis cet e-mail.",
    },
    balanceReceived: {
      subject: "Paiement reçu — votre réservation est complète",
      intro:
        "Nous avons bien reçu votre paiement intégral. Votre réservation à <strong>La Cour de Haut</strong> est désormais complète.",
      totalPaid: "Total reçu",
      seeYou: (date) => `À bientôt, le ${date} !`,
    },
    cancellation: {
      subject: "Votre réservation à La Cour de Haut a été annulée",
      intro:
        "Nous vous confirmons que votre réservation à <strong>La Cour de Haut</strong> a été annulée. Les dates suivantes ont été libérées :",
    },
    decline: {
      subject: "Votre demande à La Cour de Haut — dates non disponibles",
      intro:
        "Merci pour votre demande à <strong>La Cour de Haut</strong>. Malheureusement, nous ne sommes pas disponibles aux dates suivantes :",
    },
  },
  de: {
    intl: "de-DE",
    greeting: (name) => `Liebe(r) ${name},`,
    signoff: "Mit freundlichen Grüßen,<br/>La Cour de Haut",
    checkIn: "Anreise",
    checkOut: "Abreise",
    accountHolder: "Kontoinhaber",
    iban: "IBAN",
    bank: "Bank",
    reference: "Verwendungszweck",
    amount: "Betrag",
    dueBy: "Zu zahlen bis",
    balanceHeading: "Restzahlung (inkl. Kaution)",
    balanceRef: "Restzahlung",
    borgNote: (borg) =>
      `davon ${borg} Kaution (nach Ihrem Aufenthalt zurückerstattet)`,
    termsNote: (url) =>
      `Für Ihre Reservierung gelten unsere <a href="${url}">Allgemeinen Geschäftsbedingungen</a>.`,
    bankTransfer: {
      subject: "Ihre Reservierung bei La Cour de Haut",
      intro:
        "Vielen Dank für Ihre Buchung bei <strong>La Cour de Haut</strong>. Wir haben die folgenden Daten für Sie reserviert:",
      guests: "Gäste",
      nights: "Gesamtnächte",
      discount: "10% Langzeitrabatt (7+ Nächte)",
      totalPrice: "Gesamtpreis",
      twoStageIntro:
        "Die Zahlung erfolgt in zwei Raten. Bitte überweisen Sie jeden Betrag auf das untenstehende Konto unter Angabe des genannten Verwendungszwecks:",
      collapsedIntro:
        "Bitte überweisen Sie den untenstehenden Betrag auf das untenstehende Konto unter Angabe des genannten Verwendungszwecks:",
      depositHeading: "Anzahlung",
      singleHeading: "Vollständige Zahlung (inkl. Kaution)",
      depositRef: "Anzahlung",
      releaseNote:
        "Wenn die Anzahlung nicht vor dem Fälligkeitsdatum eingeht, wird die Reservierung automatisch storniert.",
      balanceNote:
        "Die Restzahlung bestätigt Ihre Reservierung; die Kaution erhalten Sie nach Ihrem Aufenthalt zurück.",
    },
    depositReceived: {
      subject: "Anzahlung erhalten — Ihre Reservierung bei La Cour de Haut",
      intro:
        "Wir haben Ihre Anzahlung erhalten. Ihre Daten bei <strong>La Cour de Haut</strong> sind nun gesichert:",
      balanceInstructions:
        "Bitte überweisen Sie die Restzahlung auf das untenstehende Konto unter Angabe des genannten Verwendungszwecks — Sie können dies direkt anhand dieser E-Mail erledigen.",
    },
    balanceReceived: {
      subject: "Zahlung erhalten — Ihre Buchung ist vollständig",
      intro:
        "Wir haben Ihre vollständige Zahlung erhalten. Ihre Buchung bei <strong>La Cour de Haut</strong> ist nun vollständig abgeschlossen.",
      totalPaid: "Insgesamt erhalten",
      seeYou: (date) => `Wir freuen uns auf Sie am ${date}!`,
    },
    cancellation: {
      subject: "Ihre Buchung bei La Cour de Haut wurde storniert",
      intro:
        "Hiermit bestätigen wir, dass Ihre Buchung bei <strong>La Cour de Haut</strong> storniert wurde. Die folgenden Daten wurden wieder freigegeben:",
    },
    decline: {
      subject: "Ihre Anfrage bei La Cour de Haut — Termine nicht verfügbar",
      intro:
        "Vielen Dank für Ihre Anfrage bei <strong>La Cour de Haut</strong>. Leider sind wir für die folgenden Daten nicht verfügbar:",
    },
  },
};

const lines = (...parts: string[]) =>
  parts.map((part) => `\n      ${part}`).join("");

const row = (label: string, value: string) =>
  `<tr><th align="left">${label}</th><td>${value}</td></tr>`;

const table = (...rows: string[]) =>
  lines(
    `<table cellpadding="6" style="border-collapse:collapse">${rows
      .map((r) => `\n        ${r}`)
      .join("")}`,
    `</table>`,
  );

function renderGuestEmail(email: GuestEmail): {
  subject: string;
  html: string;
} {
  const locale: Locale = hasLocale(email.locale) ? email.locale : "en";
  const c = COPY[locale];

  const dateFormatter = new Intl.DateTimeFormat(c.intl, {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
  const currencyFormatter = new Intl.NumberFormat(c.intl, {
    style: "currency",
    currency: "EUR",
  });
  const fmtDate = (iso: string) => dateFormatter.format(new Date(iso));
  const fmtCurrency = (n: number) => currencyFormatter.format(n);

  const layout = (
    copy: MessageCopy,
    { stayRows = [], body = [] }: { stayRows?: string[]; body?: string[] } = {},
  ) => ({
    subject: copy.subject,
    html: lines(
      `<h2>${escapeHtml(c.greeting(email.guest.name))}</h2>`,
      `<p>${copy.intro}</p>`,
      table(
        row(c.checkIn, fmtDate(email.startDate)),
        row(c.checkOut, fmtDate(email.endDate)),
        ...stayRows,
      ),
      ...body,
      `<p>${c.signoff}</p>`,
    ),
  });

  const amountWithBorg = (amount: number, borg: number) =>
    `<strong>${fmtCurrency(amount)}</strong>${
      borg > 0 ? ` <em>— ${escapeHtml(c.borgNote(fmtCurrency(borg)))}</em>` : ""
    }`;

  const instalment = (
    bank: BankDetails,
    p: {
      heading: string;
      amount: number;
      deadline: string;
      borg: number;
      refSuffix?: string;
    },
  ) => {
    const reference =
      `${email.guest.name} - ${email.startDate}` +
      (p.refSuffix ? ` - ${p.refSuffix}` : "");
    return (
      lines(`<h3 style="margin-bottom:4px">${p.heading}</h3>`) +
      table(
        row(c.amount, amountWithBorg(p.amount, p.borg)),
        row(c.dueBy, `<strong>${fmtDate(p.deadline)}</strong>`),
        row(c.accountHolder, escapeHtml(bank.accountHolder)),
        row(c.iban, escapeHtml(bank.iban)),
        row(c.bank, escapeHtml(bank.bankName)),
        row(c.reference, escapeHtml(reference)),
      )
    );
  };

  const terms = `<p>${c.termsNote(`${getBaseUrl()}/${locale}/terms`)}</p>`;

  switch (email.type) {
    case "bank_transfer": {
      const { price, schedule, securityDeposit, bankDetails } = email;
      const copy = c.bankTransfer;
      const payment = schedule.collapsed
        ? lines(
            `<p>${copy.collapsedIntro}</p>`,
            instalment(bankDetails, {
              heading: copy.singleHeading,
              amount: schedule.totalAmount,
              deadline: schedule.deadline,
              borg: securityDeposit,
            }),
            `<p>${copy.releaseNote}</p>`,
          )
        : lines(
            `<p>${copy.twoStageIntro}</p>`,
            instalment(bankDetails, {
              heading: `1. ${copy.depositHeading}`,
              amount: schedule.depositAmount,
              deadline: schedule.depositDeadline,
              borg: 0,
              refSuffix: copy.depositRef,
            }),
            instalment(bankDetails, {
              heading: `2. ${c.balanceHeading}`,
              amount: schedule.balanceAmount,
              deadline: schedule.balanceDeadline,
              borg: securityDeposit,
              refSuffix: c.balanceRef,
            }),
            `<p>${copy.releaseNote}</p>`,
            `<p>${copy.balanceNote}</p>`,
          );
      return layout(copy, {
        stayRows: [
          row(copy.guests, String(email.guestCount)),
          row(copy.nights, String(price.nights)),
          price.discount > 0
            ? row(copy.discount, `−${fmtCurrency(price.discount)}`)
            : "",
          row(copy.totalPrice, fmtCurrency(price.totalPrice)),
        ],
        body: [payment, terms],
      });
    }
    case "deposit_received":
      return layout(c.depositReceived, {
        body: [
          instalment(email.bankDetails, {
            heading: c.balanceHeading,
            amount: email.schedule.balanceAmount,
            deadline: email.schedule.balanceDeadline,
            borg: email.securityDeposit,
            refSuffix: c.balanceRef,
          }),
          `<p>${c.depositReceived.balanceInstructions}</p>`,
          terms,
        ],
      });
    case "balance_received":
      return layout(c.balanceReceived, {
        stayRows: [
          row(
            c.balanceReceived.totalPaid,
            amountWithBorg(email.totalPaid, email.securityDeposit),
          ),
        ],
        body: [
          `<p>${escapeHtml(c.balanceReceived.seeYou(fmtDate(email.startDate)))}</p>`,
        ],
      });
    case "cancellation":
      return layout(c.cancellation);
    case "decline":
      return layout(c.decline);
  }
}

/**
 * Sends one of the booking lifecycle's guest emails in the guest's locale
 * (English when unknown). Rejects when delivery fails: `applyTransition`
 * relies on that to roll the transition back.
 */
export async function sendGuestEmail(email: GuestEmail): Promise<void> {
  const { subject, html } = renderGuestEmail(email);
  await sendEmail({ to: email.guest.email, subject, html });
}
