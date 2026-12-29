import { Locale } from "@/i18n/routing";
import AboutUsImage from "./about-us.jpg";
import Image from "next/image";
import { getTranslations } from "@/i18n/server";
import { getContentBlocks } from "@/lib/content/content-block-queries";
import { pickLocalized } from "@/lib/translation/localized-field";
import { hasEditorText } from "@/lib/content/lexical/empty-state";
import { RichTextRenderer } from "../rich-text-renderer";

export async function AboutUsSection({ locale }: { locale: Locale }) {
  const { about_us_description: block } = await getContentBlocks();
  const descriptionState =
    block?.type === "localizedEditorState"
      ? pickLocalized(block, locale)
      : null;
  const description =
    descriptionState !== null && hasEditorText(descriptionState)
      ? descriptionState
      : null;

  if (!description) return null;

  const t = await getTranslations({ locale, namespace: "sections.aboutUs" });
  return (
    <section
      data-testid="about-us-section"
      className="flex flex-col items-center gap-4 bg-sage-400 py-20 text-teal-800 max-md:px-4 md:grid md:grid-cols-[24px_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_24px] md:gap-6 lg:grid-cols-[2fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_1fr_2fr]"
    >
      <div className="flex flex-col gap-4 md:col-span-6 md:col-start-2 lg:col-span-5 lg:col-start-2">
        <h2 className="text-style-display-large text-balance">{t("title")}</h2>
        {description && (
          <RichTextRenderer
            state={description}
            className="text-style-body-large"
          />
        )}
      </div>
      <Image
        src={AboutUsImage}
        alt="René en Yvonne"
        className="rounded-lg object-cover md:col-span-6 md:col-start-8 lg:col-span-5 lg:col-start-9"
        sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
      />
    </section>
  );
}
