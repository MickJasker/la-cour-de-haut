import { getTranslations } from "@/i18n/server";
import type { Locale } from "@/i18n/routing";
import { Button } from "../ui/button";
import { Link } from "@/i18n/navigation";
import { Logo } from "../ui/logo";
import heroImage from "./hero.jpg";
import Image from "next/image";
import { getContentBlocks } from "@/lib/content/content-block-queries";
import { RichTextRenderer } from "../rich-text-renderer";
import { hasEditorText } from "@/lib/content/lexical/empty-state";
import { pickLocalized } from "@/lib/translation/localized-field";

export async function Hero({ locale }: { locale: Locale }) {
  const t = await getTranslations({ locale, namespace: "sections.hero" });

  const { hero_image_url: image, hero_description: heroDescription } =
    await getContentBlocks();
  const heroImageUrl = image?.type === "imageUrl" ? image.url : null;
  const heroDescriptionState =
    heroDescription?.type === "localizedEditorState"
      ? pickLocalized(heroDescription, locale)
      : null;
  const showHeroDescription =
    heroDescriptionState !== null && hasEditorText(heroDescriptionState);

  return (
    <div
      data-testid="hero-section"
      className="grid min-h-[calc(100svh-5.5rem)] grid-cols-[24px_1fr_24px] items-end gap-4 bg-brand-forest text-olive-50 md:max-h-225 md:grid-cols-[24px_6fr_6fr_6fr_24px] md:items-center lg:grid-cols-[2fr_3fr_4fr_4fr_2fr] xl:grid-cols-[2fr_3fr_1fr_8fr_2fr]"
    >
      <div className="relative col-span-full row-start-1 row-end-2 h-full w-full bg-cream-50 md:col-start-3 md:col-end-6">
        {heroImageUrl ? (
          <Image
            src={heroImageUrl}
            alt=""
            className="h-full w-full object-cover bg-blend-multiply"
            fill
            preload
            fetchPriority="high"
            aria-hidden="true"
            sizes="(max-width: 768px) 100vw, 66vw"
          />
        ) : (
          <Image
            src={heroImage}
            alt=""
            className="h-full w-full object-cover bg-blend-multiply"
            fill
            preload
            fetchPriority="high"
            aria-hidden="true"
            sizes="(max-width: 768px) 100vw, 66vw"
            placeholder="blur"
          />
        )}
        <div className="absolute bottom-0 left-0 h-150 w-full bg-linear-to-t from-brand-forest to-brand-forest/0 md:top-0 md:h-full md:w-125 md:bg-linear-to-r"></div>
      </div>
      <div className="text-sage relative col-start-2 col-end-3 row-start-1 row-end-2 flex flex-col gap-6 py-20 md:col-end-4">
        <h1 className="contents">
          <Logo className="h-auto w-full" />
        </h1>
        {showHeroDescription && (
          <RichTextRenderer
            state={heroDescriptionState}
            className="text-style-body-large"
          />
        )}
        <Button asChild variant="secondary" size="lg" className="max-md:hidden">
          <Link href="/book">{t("callToAction")}</Link>
        </Button>
      </div>
    </div>
  );
}
