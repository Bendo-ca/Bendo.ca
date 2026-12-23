import { cn } from "@/lib/utils";
import type { Metadata } from "next";
import {
  fontJakarta,
  landingFontVariables,
} from "@/components/landing/fonts-extra";
import {
  MarketingFooter,
  MarketingHeader,
} from "@/components/landing/site-chrome";
import { ContactForm } from "@/components/landing/ContactForm";
import { demoListings } from "@/components/landing/listings-data";
import { demoListingsAllowed, marketplaceEnabled } from "@/lib/marketplace/policy";
import { publicSiteIcon } from "@/lib/public-site/content";
import { requirePublicPage } from "@/lib/public-site/guard";
import { getPublicSiteConfig } from "@/lib/services/public-site.service";

/**
 * Admin toggles the page off, admin expects it gone — not gone once whatever
 * prerender is currently cached happens to expire.
 */
export const dynamic = "force-dynamic";

/**
 * Metadata reads the config directly instead of going through the guard: a
 * redirect() thrown here aborts the metadata pass rather than the render, and
 * the page component's own requirePublicPage() is what gates the page anyway.
 */
export async function generateMetadata(): Promise<Metadata> {
  const { contact } = await getPublicSiteConfig();
  return {
    title: contact.seo.title,
    description: contact.seo.description,
    openGraph: {
      title: contact.seo.ogTitle,
      description: contact.seo.ogDescription,
      type: "website",
      images: [contact.seo.ogImage],
    },
  };
}

export default async function ContactPage() {
  const { contact } = await requirePublicPage("contact");
  const contactMethods = contact.methods;

  return (
    <div
      className={cn(
        ...landingFontVariables,
        "min-h-screen w-full bg-mk-canvas text-[#101828] dark:text-[#e8ecf3]",
      )}
      style={{ fontFamily: "var(--font-inter)" }}
    >
      <MarketingHeader active="Contact" />

      <div className="mx-auto flex max-w-[1440px] flex-col items-center">
        <div className="flex w-full flex-col items-center gap-12 px-6 md:px-10">
          {/* Hero */}
          <section className="flex w-full max-w-[1120px] flex-col items-center gap-10 pb-5 pt-16 lg:pt-24">
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center lg:gap-4">
              <h1
                className={cn(
                  fontJakarta,
                  "text-[40px] font-extrabold leading-[1.2] text-[#101828] dark:text-[#e8ecf3]",
                )}
              >
                {contact.heading}
              </h1>
              <p
                className={cn(
                  fontJakarta,
                  "max-w-[620px] text-[16px] leading-[1.5] text-[#475467] dark:text-[#9aa7bd]",
                )}
              >
                {contact.subtitle}
              </p>
            </div>
          </section>

          {/* Split content: form + info/map */}
          <section className="flex w-full max-w-[1120px] flex-col items-stretch gap-6 pb-24 lg:flex-row">
            <ContactForm
              heading={contact.form.heading}
              subheading={contact.form.subheading}
              submitLabel={contact.form.submitLabel}
              successMessage={contact.form.successMessage}
              marketplace={marketplaceEnabled()}
              propertyOptions={
                demoListingsAllowed()
                  ? demoListings.map((listing) => ({ id: listing.id, name: listing.name }))
                  : []
              }
            />

            <div className="flex w-full flex-col gap-5 lg:w-[456px]">
              {/* Info card */}
              <div className="flex flex-col rounded-[24px] bg-white px-[26px] shadow-[0_1px_2px_rgba(15,23,42,0.04),0_6px_18px_rgba(15,23,42,0.025)] dark:bg-[#111826] dark:shadow-none">
                {contactMethods.map(({ icon, title, value, href, note }, i) => {
                  // The stored icon is a name, never a component — publicSiteIcon
                  // keeps an unrecognised one from reaching JSX as `undefined`.
                  const Icon = publicSiteIcon(icon);
                  return (
                    <div
                      // Titles are admin-editable and two rows may end up
                      // sharing one; the position is what keeps them distinct.
                      key={`${title}-${i}`}
                      className={cn(
                        "flex items-center gap-4 py-6",
                        i < contactMethods.length - 1 &&
                          "border-b border-[#eaecf0] dark:border-[#232c3d]",
                      )}
                    >
                      <div className="flex size-[42px] shrink-0 items-center justify-center rounded-full bg-[#f1f3f8] text-[#101828] dark:bg-[#1a2333] dark:text-[#e8ecf3]">
                        <Icon className="size-5" strokeWidth={1.75} />
                      </div>
                      <div className="flex min-w-0 flex-col gap-1">
                        <p className={cn(fontJakarta, "text-[15px] font-semibold text-[#101828] dark:text-[#e8ecf3]")}>
                          {title}
                        </p>
                        {/* A blank href is the office row: an address is not a
                            link, and mailto:/tel: are. */}
                        {href ? (
                          <a
                            href={href}
                            className="text-[14px] text-[#475467] transition-colors hover:text-[#1a56ff] dark:text-[#9aa7bd] dark:hover:text-[#7c9bff]"
                          >
                            {value}
                          </a>
                        ) : (
                          <p className="text-[14px] text-[#475467] dark:text-[#9aa7bd]">{value}</p>
                        )}
                        <p className={cn(fontJakarta, "text-[12.5px] text-[#98a2b3] dark:text-[#7d8aa0]")}>
                          {note}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

            </div>
          </section>

        </div>

        <MarketingFooter />
      </div>
    </div>
  );
}
