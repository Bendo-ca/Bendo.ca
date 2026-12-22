import { cn } from "@/lib/utils";
import { landingFontVariables, fontJakarta } from "@/components/landing/fonts-extra";
import { MarketingFooter, MarketingHeader } from "@/components/landing/site-chrome";
import type { CompanyPageContent } from "@/lib/public-site/content";

export function CompanyInfoPage({
  page,
}: {
  page: CompanyPageContent;
}) {
  return (
    <div
      className={cn(
        ...landingFontVariables,
        "min-h-screen w-full bg-mk-canvas text-[#101828] dark:text-[#e8ecf3]",
      )}
      style={{ fontFamily: "var(--font-inter)" }}
    >
      <MarketingHeader />
      <main className="mx-auto w-full max-w-[1120px] px-6 py-16 md:px-12 lg:py-24">
        <div className="max-w-3xl">
          <p className="text-sm font-semibold uppercase tracking-[0.14em] text-[#1a8fe3]">
            {page.eyebrow}
          </p>
          <h1 className={cn(fontJakarta, "mt-4 text-4xl font-extrabold tracking-tight sm:text-5xl")}>
            {page.heading}
          </h1>
          <p className="mt-6 text-lg leading-8 text-[#475467] dark:text-[#9aa7bd]">
            {page.description}
          </p>
        </div>
        <div className="mt-14 grid gap-5 md:grid-cols-2">
          {page.blocks.map((block, index) => (
            <section key={`${block.type}-${index}`} className="overflow-hidden rounded-2xl bg-white p-7 shadow-sm dark:bg-[#111826]">
              {block.type === "image" && block.src && <img src={block.src} alt={block.title || ""} className="mb-5 h-56 w-full rounded-xl object-cover" />}
              {block.type === "video" && block.src && <video src={block.src} controls className="mb-5 w-full rounded-xl" />}
              {block.title && <h2 className={cn(fontJakarta, "text-xl font-bold")}>{block.title}</h2>}
              {block.body && <p className="mt-3 whitespace-pre-line leading-7 text-[#475467] dark:text-[#9aa7bd]">{block.body}</p>}
              {block.type === "link" && block.href && <a href={block.href} className="mt-5 inline-flex font-semibold text-[#1a8fe3] hover:underline">{block.title || block.href}</a>}
            </section>
          ))}
        </div>
      </main>
      <MarketingFooter />
    </div>
  );
}
