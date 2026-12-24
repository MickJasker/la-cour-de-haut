import type { Metadata } from "next";
import { getTranslations, requireLocale } from "@/i18n/server";
import { languageAlternates } from "@/lib/seo/language-alternates";
import { getBaseUrl } from "@/lib/base-url";

const BASE_URL = getBaseUrl();
import { BookForm } from "@/components/sections/book-form";
import { BookFormSkeleton } from "@/components/sections/book-form-skeleton";
import { SiteHeader } from "@/components/sections/site-header";
import { Button } from "@/components/ui/button";
import { Link } from "@/i18n/navigation";
import {
  getBookedDatesAction,
  getPricePerNightAction,
  getPaymentScheduleConfigAction,
} from "./action";
import { Suspense } from "react";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({
    locale: requireLocale(locale),
    namespace: "metadata.book",
  });
  return {
    title: t("title"),
    description: t("description"),
    alternates: {
      canonical: `${BASE_URL}/${locale}/book`,
      languages: languageAlternates("/book"),
    },
    openGraph: { url: `${BASE_URL}/${locale}/book` },
  };
}

export default async function BookPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const t = await getTranslations({
    locale: requireLocale((await params).locale),
    namespace: "booking",
  });
  const bookedDates = getBookedDatesAction();
  const pricePerNight = getPricePerNightAction();
  const paymentConfig = getPaymentScheduleConfigAction();

  return (
    <>
      <SiteHeader
        action={
          <Button
            asChild
            className="w-full md:col-start-10 lg:col-start-11 md:col-end-14"
            size="lg"
          >
            <Link href={`/`}>{t("aboutAction")}</Link>
          </Button>
        }
      />
      <main className="flex flex-col flex-1 items-center justify-center p-6">
        <Suspense fallback={<BookFormSkeleton />}>
          <BookForm
            bookedDates={bookedDates}
            pricePerNight={pricePerNight}
            paymentConfig={paymentConfig}
          />
        </Suspense>
        <div className="h-22" />
      </main>
    </>
  );
}
