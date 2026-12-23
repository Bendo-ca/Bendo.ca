import Image from "next/image";
import Link from "next/link";
import { cn } from "@/lib/utils";
import { auth } from "@/lib/auth";
import {
  firstEnabledPublicPath,
  formatCopyright,
  publicSiteIcon,
  visibleNavLinks,
} from "@/lib/public-site/content";
import { getPublicSiteConfig } from "@/lib/services/public-site.service";
import { getServerT, type ServerTranslate } from "@/lib/i18n/server";
import { fontDM, fontInstrument } from "./fonts";
import { MarketingThemeToggle } from "./ThemeToggle";
import { LanguageSwitcher } from "@/components/i18n/LanguageSwitcher";
import { MobileNav } from "./MobileNav";
import { HeaderAvatar } from "./HeaderAvatar";
import { UserMenu } from "@/components/layout/user-menu";

const HEADER_LOGO_SRC = "/landing/bendo-header-logo.png";

const ACTIVE_HREF: Record<string, string> = {
  Properties: "/properties",
  Contact: "/contact",
};

// Les libellés viennent du catalogue (src/locales/*/public.json) ; seuls les chemins sont ici.
const footerCompany = (t: ServerTranslate) => [
  { label: t("public.footer.link.about"), href: "/about" },
  { label: t("public.footer.link.aiData"), href: "/ai-data" },
  { label: t("public.footer.link.esg"), href: "/esg-impact" },
  { label: t("public.footer.link.defi"), href: "/defi-world" },
  { label: t("public.footer.link.careers"), href: "/careers" },
  { label: t("public.footer.link.investors"), href: "/investors" },
  { label: t("public.footer.link.contact"), href: "/contact" },
];

const footerResources = (t: ServerTranslate) => [
  { label: t("public.footer.link.helpCentre"), href: "/help-center" },
  { label: t("public.footer.link.insights"), href: "/insights" },
  { label: t("public.footer.link.marketReports"), href: "/rental-market-reports" },
  { label: t("public.footer.link.landlordGuides"), href: "/landlord-guides" },
  { label: t("public.footer.link.agentGuides"), href: "/leasing-agent-guides" },
  { label: t("public.footer.link.tenantGuides"), href: "/tenant-guides" },
  { label: t("public.footer.link.status"), href: "/system-status" },
];

const footerLegalTrust = (t: ServerTranslate) => [
  { label: t("public.footer.link.privacy"), href: "/privacy-policy" },
  { label: t("public.footer.link.terms"), href: "/terms-of-service" },
  { label: t("public.footer.link.paymentTerms"), href: "/payment-terms" },
  { label: t("public.footer.link.cookies"), href: "/cookie-policy" },
  { label: t("public.footer.link.security"), href: "/security-trust-centre" },
  { label: t("public.footer.link.accessibility"), href: "/accessibility" },
  { label: t("public.footer.link.tal"), href: "/quebec-tal-legal-information" },
];

export function Logo({
  wordmark,
  logo,
  dark = true,
  /**
   * Drops the wordmark below `sm`. The header carries a theme toggle, a
   * sign-in pill and a menu button beside it; at 390px all four together
   * overflowed the bar, clipping the wordmark and wrapping the button onto a
   * second line. The mark alone still identifies the site.
   */
  collapseName = false,
}: {
  wordmark: string;
  logo: string;
  dark?: boolean;
  collapseName?: boolean;
}) {
  return (
    <div className="flex items-center gap-[14px]">
      <Image
        src={logo}
        alt={collapseName ? wordmark : ""}
        width={37}
        height={38}
        unoptimized
        className="h-[37.568px] w-[36.749px] shrink-0"
      />
      <span
        className={cn(
          fontInstrument,
          "whitespace-nowrap text-[20px] font-semibold tracking-[-0.6px]",
          dark ? "text-mk-ink" : "text-white",
          collapseName && "hidden sm:inline",
        )}
      >
        {wordmark}
      </span>
    </div>
  );
}

function BrandLogo({
  className,
}: {
  className?: string;
}) {
  return (
    <Image
      src={HEADER_LOGO_SRC}
      alt="Bendo.ca"
      width={212}
      height={67}
      unoptimized
      className={cn("w-auto shrink-0 object-contain", className)}
    />
  );
}

function FooterLogo() {
  return (
    <Image
      src={HEADER_LOGO_SRC}
      alt="Bendo.ca"
      width={212}
      height={67}
      unoptimized
      className="h-auto w-[172px] shrink-0 object-contain sm:w-[212px]"
    />
  );
}

/**
 * Marketing navbar, shared by every public page and pinned on all of them.
 *
 * It reads the public-site config itself rather than taking it as a prop:
 * every page that renders it has already resolved the same object, but
 * threading it through five call sites — including two nested route segments —
 * bought nothing over one more cache hit in getPublicSiteConfig().
 *
 * Three tracks: wordmark left, links centred, actions right. The links sit in
 * their own `auto` column between two equal `1fr` gutters, so they are centred
 * against the page rather than against whatever space the logo and the buttons
 * happen to leave over — and they can never overlap either one. That middle
 * element is always rendered, even with no links configured: drop it and the
 * actions slide into the centre column and stop sitting against the right edge.
 *
 * The centred list appears at `lg`, not `md`. A `1fr` track is floored at its
 * own min-content, so once the three tracks fill the bar the wider gutter stops
 * shrinking and the middle column drifts off centre — measurably by 12px at
 * 768px. Below `lg` the list drops out, the grid collapses to two tracks, and
 * `MobileNav` carries the same routes.
 *
 * Its height is `--mk-header-h`; offset from that, not from a copy of it.
 *
 * The bar itself is full-bleed and the tracks are capped at the same 1440px as
 * the page body. Render it as a sibling of that wrapper, not inside it —
 * nested, the white surface ended where the wrapper did and the canvas grey
 * showed through on either side of the bar above 1440px.
 */
export async function MarketingHeader({
  active,
  /**
   * Drops the account control — the sign-in pill, or the avatar a signed-in
   * visitor gets in its place. The chrome also renders on the sign-in screen
   * itself, where a button pointing at the page you are already looking at is
   * just noise.
   */
  showSignIn = true,
}: {
  active?: string;
  showSignIn?: boolean;
}) {
  const { t } = await getServerT();
  const config = await getPublicSiteConfig();
  const { brand } = config;
  // Only the live pages. See visibleNavLinks — linking to a switched-off page
  // bounces the visitor to sign-in, which reads as breakage.
  const links = visibleNavLinks(config);
  const homePath = firstEnabledPublicPath(config);
  // Les pages indiquent leur section par un nom fixe (« Properties », « Contact ») ; les libellés du menu,
  // eux, changent avec la langue. On retrouve donc le lien courant par son adresse.
  const activeHref = active ? ACTIVE_HREF[active] : undefined;
  const activeLabel =
    links.find((link) => link.label === active || (activeHref && link.href === activeHref))
      ?.label ?? active;

  // A signed-in visitor gets their own face — a link into the dashboard —
  // instead of a button asking them to sign in again. Resolved server-side —
  // every page carrying this header is already force-dynamic for the config
  // read above, so the session read costs no static rendering, and the bar
  // arrives right rather than flashing "Apply / Login" and swapping after
  // hydration. auth() is request-memoised, so a page body asking the same
  // question shares this lookup. Deactivated accounts get the anonymous pill:
  // the dashboard would only turn them away.
  const session = showSignIn ? await auth() : null;
  const isSignedIn = Boolean(session?.user?.isActive);
  const accountName =
    [session?.user?.firstName, session?.user?.lastName]
      .filter(Boolean)
      .join(" ") ||
    session?.user?.name ||
    session?.user?.email;

  return (
    <header
      className={cn(
        "sticky top-0 z-40 w-full",
        // No divider: the bar reads as raised because it sits on `surface`
        // while the page sits on the shade-darker `canvas`. Frosted, but
        // opaque enough that content scrolling under never ghosts through the
        // nav labels.
        "bg-mk-surface/92 backdrop-blur-[12px]",
      )}
    >
      <div className="mx-auto grid h-[var(--mk-header-h)] w-full max-w-[1440px] grid-cols-[auto_1fr] items-center gap-4 px-6 md:px-12 lg:grid-cols-[1fr_auto_1fr] lg:px-20">
        {/* Unlinked when nothing public is live — on the sign-in screen with
            the site switched off, the wordmark would otherwise be a link
            straight back to the page that redirected you here. */}
        {homePath ? (
          <Link
            href={homePath}
            aria-label={t("public.header.home", { name: brand.wordmark })}
            className="shrink-0 justify-self-start rounded-md focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mk-brand"
          >
            <BrandLogo className="h-11 sm:h-12" />
          </Link>
        ) : (
          <div className="shrink-0 justify-self-start">
            <BrandLogo className="h-11 sm:h-12" />
          </div>
        )}

        <nav aria-label={t("public.header.mainNav")} className="hidden justify-self-center lg:block">
          <ul className="flex items-center gap-10">
            {links.map((link) => {
              const current = activeLabel === link.label;
              return (
                <li key={link.label}>
                  <Link
                    href={link.href}
                    aria-current={current ? "page" : undefined}
                    className={cn(
                      fontDM,
                      "whitespace-nowrap rounded-md text-[15px] font-medium text-mk-body transition-colors hover:text-mk-ink",
                      "focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-mk-brand",
                      current && "font-semibold text-mk-ink",
                    )}
                  >
                    {link.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </nav>

        <div className="flex items-center gap-2 justify-self-end sm:gap-3">
          {/* Sur téléphone, le sélecteur passe dans le menu (MobileNav) : la barre est déjà pleine. */}
          <LanguageSwitcher className="hidden sm:inline-flex" />
          <MarketingThemeToggle />
          {showSignIn &&
            (isSignedIn ? (
              /* The photo replaces the labelled pill: on a bar whose other two
                 controls are already circles it reads as the account rather
                 than as one more call to action, and it says who is signed in
                 — which "Dashboard" never did. `size-9` matches the theme
                 toggle beside it.

                 It opens the dashboard's own account menu rather than jumping
                 straight to /dashboard: a face in a header reads as "my
                 account", so clicking it should offer the same profile,
                 settings and sign-out the app does — one control behaving one
                 way on both sides of the sign-in line. The dashboard itself is
                 the menu's first entry, so the old destination is one click
                 further along rather than gone. */
              <UserMenu dashboardLabel={config.nav.dashboardLabel}>
                <button
                  type="button"
                  aria-label={t("public.header.openUserMenu")}
                  title={accountName ?? config.nav.dashboardLabel}
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-mk-line-strong bg-mk-surface-2 text-mk-body transition-opacity hover:opacity-90",
                    "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mk-brand",
                  )}
                >
                  {/* Decorative: the button is already labelled, and repeating
                      the name here would have a screen reader read it twice. */}
                  <HeaderAvatar src={session?.user?.avatar} />
                </button>
              </UserMenu>
            ) : (
              <Link
                href="/auth/signin"
                className={cn(
                  fontDM,
                  // `h-9` matches the theme toggle's `size-9` so the two read as
                  // one control group rather than a pill next to a smaller circle.
                  "flex h-9 shrink-0 items-center whitespace-nowrap rounded-full bg-mk-invert px-4 text-[14px] font-semibold text-mk-invert-fg shadow-[0_8px_20px_rgba(31,122,255,0.22)] transition-colors hover:bg-[#0f6ef7] sm:px-5",
                  "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-mk-brand",
                )}
              >
                {/* Two labels rather than one that wraps: the full call to
                    action where there is room, the short one on a phone. */}
                <span className="sm:hidden">{config.nav.signInLabelShort}</span>
                <span className="hidden sm:inline">
                  {config.nav.signInLabel}
                </span>
              </Link>
            ))}
          {/* Below lg the link list is hidden; without this the only route out
              of the homepage on a phone was the sign-in button. Suppressed
              when there are no links, since the trigger would open an empty
              sheet. */}
          {links.length > 0 && <MobileNav links={links} active={activeLabel} />}
        </div>
      </div>
    </header>
  );
}

export async function MarketingFooter() {
  const { t } = await getServerT();
  const config = await getPublicSiteConfig();
  const { brand, footer } = config;
  // Rendered, not stored: a hard-coded year in the settings row would quietly
  // go stale on 1 January, so the template carries a {year} token instead.
  const year = new Date().getFullYear();

  return (
    <section className="w-full bg-white px-0 pb-0 pt-0">
      <footer className="mx-auto flex max-w-none flex-col justify-between gap-14 bg-white px-6 pb-12 pt-14 text-[#0d2340] md:px-12 lg:px-20 lg:pt-16">
        <div className="grid gap-12 md:grid-cols-2 lg:grid-cols-[0.7fr_1fr_1.1fr_1.5fr] md:items-start">
          <div className="flex flex-col gap-5">
            <p className={cn(fontDM, "text-[12px] font-bold uppercase tracking-[0.7px] text-[#0d2340]")}>{t("public.footer.company")}</p>
            <ul className={cn(fontDM, "flex flex-col gap-3 text-[14px]")}>
              {footerCompany(t).map((link) => <li key={link.label}><Link href={link.href} className="text-[#0d2340]/75 transition-colors hover:text-[#4caf50]">{link.label}</Link></li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-5">
            <p className={cn(fontDM, "text-[12px] font-bold uppercase tracking-[0.7px] text-[#0d2340]")}>{t("public.footer.resources")}</p>
            <ul className={cn(fontDM, "flex flex-col gap-3 text-[14px]")}>
              {footerResources(t).map((link) => <li key={link.label}><Link href={link.href} className="text-[#0d2340]/75 transition-colors hover:text-[#4caf50]">{link.label}</Link></li>)}
            </ul>
          </div>
          <div className="flex flex-col gap-5">
            <p className={cn(fontDM, "text-[12px] font-bold uppercase tracking-[0.7px] text-[#0d2340]")}>{t("public.footer.legalTrust")}</p>
            <ul className={cn(fontDM, "flex flex-col gap-3 text-[14px]")}>
              {footerLegalTrust(t).map((link) => <li key={link.label}><Link href={link.href} className="text-[#0d2340]/75 transition-colors hover:text-[#4caf50]">{link.label}</Link></li>)}
            </ul>
          </div>
          <div className="max-w-md">
            <p className={cn(fontDM, "text-lg font-medium text-[#1a8fe3]")}>{t("public.footer.newsletter.title")}</p>
            <p className={cn(fontDM, "mt-2 text-sm leading-6 text-[#0d2340]/70")}>{t("public.footer.newsletter.body")}</p>
            <form action="/contact" className="mt-6 flex overflow-hidden rounded-full border border-[#1a8fe3]/70 focus-within:border-[#1a8fe3]">
              <label className="sr-only" htmlFor="footer-email">{t("public.footer.newsletter.emailLabel")}</label>
              <input id="footer-email" name="email" type="email" required placeholder={t("public.footer.newsletter.placeholder")} className={cn(fontDM, "min-w-0 flex-1 border-0 bg-white px-4 py-3 text-xs font-bold tracking-[0.04em] text-[#0d2340] outline-none placeholder:text-[#0d2340]/45")} />
              <button type="submit" aria-label={t("public.footer.newsletter.subscribe")} className="grid w-12 place-items-center bg-[#1a8fe3] text-lg font-bold text-white transition-colors hover:bg-[#4caf50]">›</button>
            </form>
            <p className={cn(fontDM, "mt-3 text-xs leading-5 text-[#0d2340]/60")}>{t("public.footer.newsletter.consent")}</p>
          </div>
        </div>
        <div className="flex flex-col gap-7 border-t border-[#0d2340]/15 pt-8">
          <div className="flex flex-col items-start justify-between gap-6 sm:flex-row sm:items-center">
            <div>
              <FooterLogo />
            </div>
            <div className="flex self-stretch flex-col items-start justify-between gap-6 sm:items-end">
            <div className="flex items-center gap-6 sm:pt-[23px]">
            {footer.socialLinks.filter((social) => !["instagram", "facebook"].includes(social.label.toLowerCase())).map((social) => {
              const Icon = publicSiteIcon(social.icon);
              // A blank href is the shipped state: the profiles do not exist,
              // so the icon is a labelled glyph rather than a link to nowhere.
              // Filling the href in promotes it to a real anchor.
              return social.href ? (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noreferrer noopener"
                  aria-label={social.label}
                  className="rounded-sm text-[#0d2340]/70 transition-colors hover:text-[#1a8fe3] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#1a8fe3]"
                >
                  <Icon className="size-5" />
                </a>
              ) : (
                <span
                  key={social.label}
                  aria-label={social.label}
                  title={t("public.footer.comingSoon", { label: social.label })}
                >
                  <Icon className="size-5 text-[#0d2340]/45" />
                </span>
              );
            })}
            </div>
            <p className={cn(fontDM, "text-xs text-[#0d2340]/60")}>{formatCopyright(footer.copyright, year)}</p>
            </div>
          </div>
        </div>
      </footer>
    </section>
  );
}
