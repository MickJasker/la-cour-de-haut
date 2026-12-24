import type { Metadata } from "next";
import { getTranslations, requireLocale } from "@/i18n/server";
import { Link } from "@/i18n/navigation";
import { SiteHeader } from "@/components/sections/site-header";
import { Button } from "@/components/ui/button";
import { PoiDetailLoader } from "@/components/poi-detail-loader";
import {
  getPublishedPoiBySlug,
  poiDetailStaticParams,
} from "@/lib/content/poi-queries";
import { pickLocalized } from "@/lib/translation/localized-field";
import { truncateForMeta } from "@/lib/seo/meta-text";
import { buildPoiJsonLd } from "@/lib/seo/poi-jsonld";
import { languageAlternates } from "@/lib/seo/language-alternates";
import { getBaseUrl } from "@/lib/base-url";
import { PoiSection } from "@/components/sections/poi";

const BASE_URL = getBaseUrl();

// Enumerate published slugs so each detail page prerenders (await params is
// static for known slugs); new slugs render on-demand. Returns a placeholder
// when there are no published POIs (Cache Components forbids an empty array).
export const generateStaticParams = poiDetailStaticParams;

// Render unlisted slugs in full before responding. Otherwise Partial
// Prefetching sends the App Shell first and `notFound()` can only be a 200.
export const ensureStatic = "navigation";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}): Promise<Metadata> {
  const { locale, slug } = await params;
  const item = await getPublishedPoiBySlug(slug);
  if (!item) return {};

  const loc = requireLocale(locale);
  const title = pickLocalized(item.title, loc);
  const description = truncateForMeta(pickLocalized(item.body, loc));

  return {
    title,
    description,
    alternates: {
      canonical: `${BASE_URL}/${locale}/poi/${slug}`,
      languages: languageAlternates(`/poi/${slug}`),
    },
    // og:image comes from the poi opengraph-image route file.
    openGraph: {
      url: `${BASE_URL}/${locale}/poi/${slug}`,
      title,
      description,
    },
  };
}

export default async function PoiPage({
  params,
}: {
  params: Promise<{ locale: string; slug: string }>;
}) {
  const { locale, slug } = await params;
  const loc = requireLocale(locale);
  const t = await getTranslations({
    locale: loc,
    namespace: "booking",
  });

  // Cached read (dedupes with generateMetadata); null for the placeholder slug
  // or an unpublished POI, in which case PoiDetailLoader renders notFound().
  const item = await getPublishedPoiBySlug(slug);
  const jsonLd = item
    ? buildPoiJsonLd({
        locale,
        name: pickLocalized(item.title, loc),
        description: truncateForMeta(pickLocalized(item.body, loc)),
        image: item.imageUrl,
        url: `${BASE_URL}/${locale}/poi/${slug}`,
        homeUrl: `${BASE_URL}/${locale}`,
        homeLabel: "La Cour de Haut",
      })
    : null;

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c"),
          }}
        />
      )}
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
      <main>
        <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col p-10">
          <PoiDetailLoader slug={slug} locale={loc} />
        </div>
        <PoiSection locale={loc} />
      </main>
    </>
  );
}
