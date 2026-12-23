import Link from "next/link";
import { Sun } from "lucide-react";
import { NewsletterForm } from "./newsletter-form";
import { RatingTrigger } from "./rating-popup";
import { getDictionary } from "@/lib/i18n/get-dictionary";
import Image from "next/image";

export async function SiteFooter() {
  const { dict } = await getDictionary();

  return (
    <footer className="mt-16 bg-secondary text-white/85">
      {/* Newsletter band */}
      {/* <div className="border-b border-white/10">
        <div className="mx-auto grid max-w-7xl gap-6 px-4 py-10 sm:px-6 md:grid-cols-2 md:items-center">
          <div>
            <p className="font-heading text-lg font-bold text-white">{dict.footer.newsletterTitle}</p>
            <p className="mt-1 text-sm text-white/70">{dict.footer.newsletterSub}</p>
          </div>
          <NewsletterForm compact />
        </div>
      </div> */}

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-12 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <div>
          <Image
            src="/images/mentari_logo_navbar_spaced.png"
            alt="Mentari Smart Parent"
            width={720}
            height={266}
            className="h-10 w-auto"
          />
          <p className="mt-3 text-sm leading-6 text-white/65">{dict.footer.tagline}</p>
        </div>
        <nav aria-label={dict.footer.exploreCol}>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-on-dark">{dict.footer.exploreCol}</p>
          <FooterLinks links={[
            ["/contents", dict.footer.articles],
            ["/learning-paths", dict.nav.learningPath],
            ["/development", dict.footer.developmentMilestones],
            ["/community", dict.footer.communityParents],
            ["/products", dict.footer.productsRecommendation],
          ]} />
        </nav>
        <nav aria-label={dict.footer.helpCol}>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-on-dark">{dict.footer.helpCol}</p>
          <FooterLinks links={[
            ["/about", dict.footer.aboutUs],
            ["/help", dict.footer.helpFaq],
            ["/privacy", dict.footer.privacy],
            // ["/terms", dict.footer.terms],
          ]} />
        </nav>
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-primary-on-dark">{dict.footer.parentsCol}</p>
          <FooterLinks links={[
            ["/register", dict.footer.createAccount],
            ["/login", dict.nav.login],
            ["/profile", dict.footer.profileBookmarks],
            ["/products", dict.footer.teacherAcademy],
          ]} />
        </div>
      </div>

      <div className="border-t border-white/10">
        <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-4 text-xs text-white/70 sm:flex-row sm:items-center sm:justify-center sm:px-6">
          <p>© {new Date().getFullYear()} Mentari Smart Parent · Mentari Group. {dict.footer.rights}</p>
          {/* Tombol rating kecil — hanya tampil untuk user yang belum mengisi
              rating. Ditaruh di baris copyright supaya ada tapi tidak mengganggu. */}
          <RatingTrigger />
        </div>
      </div>
    </footer>
  );
}

function FooterLinks({ links }: { links: Array<[string, string]> }) {
  return (
    <ul className="mt-3 space-y-2 text-sm">
      {links.map(([href, label]) => (
        <li key={href}>
          <Link href={href} className="transition hover:text-white hover:underline underline-offset-4">
            {label}
          </Link>
        </li>
      ))}
    </ul>
  );
}
