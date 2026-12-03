import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import PageRenderer from '@/components/PageRenderer'
import CollectionGrid from '@/components/CollectionGrid'
import FacilityGallery from '@/components/FacilityGallery'
import FacilityVideo from '@/components/FacilityVideo'
import TeamFaces from '@/components/TeamFaces'
import CorrespondenceDisclaimer from '@/components/CorrespondenceDisclaimer'
import {
  BreadcrumbJsonLd,
  FaqJsonLd,
  MedicalPageJsonLd,
  PersonJsonLd,
} from '@/components/JsonLd'
import Link from 'next/link'
import { getAllPages, getPage, getSiteConfig } from '@/lib/content'
import { EDITORIAL_POLICY_PATH, policyIsLive } from '@/lib/editorialPolicy'
import { canonicalPath, canonicalUrl } from '@/lib/urls'
import { resolveImage, orientation } from '@/lib/images'
import type { Faq, PageModel } from '@/lib/types'

export const dynamicParams = false

// `/` and everything under `/blog/` have dedicated routes — the blog reads from
// Clarion's feed and revalidates, and migrated articles are served by
// app/blog/[slug]. Everything here stays fully static.
function hasOwnRoute(slug: string) {
  return slug === 'home' || slug === 'blog' || slug.startsWith('blog/')
}

export function generateStaticParams() {
  return getAllPages()
    .filter((p) => !hasOwnRoute(p.slug))
    .map((p) => ({ slug: p.slug.split('/') }))
}

function loadPage(slugArr: string[]): PageModel | null {
  return getPage(slugArr.join('/'))
}


export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string[] }>
}): Promise<Metadata> {
  const { slug } = await params
  const page = loadPage(slug)
  if (!page) return {}
  // Slash-canonical, matching what the server actually serves (T-03).
  const path = canonicalPath('/' + slug.join('/'))
  // Every page is self-canonical, the network bio for Dr. Tambini included
  // (Semrush audit, Oct 2026: a cross-domain canonical handed her bio's E-E-A-T to QHG).
  return {
    title: { absolute: page.seo.title },
    description: page.seo.description,
    alternates: { canonical: path },
    openGraph: {
      title: page.seo.title,
      description: page.seo.description,
      url: path,
      // Next REPLACES the parent openGraph object rather than deep-merging it,
      // so omitting `images` here silently dropped the layout's default on every
      // catch-all page — 45 of 47 pages shared with no preview image at all.
      // Production had one on 33 of 34, so this was a regression. Always emit one.
      images: ogImages(page),
    },
  }
}

/** Social preview image for a page.
 *
 *  Prefers the page's own hero when it is landscape, so a share of the detox
 *  page shows the detox photo rather than a generic card. Portrait heroes (the
 *  team portraits) are skipped: cropped to 1.91:1 they show a slice of forehead.
 *  Everything else falls back to the site card. */
function ogImages(page: PageModel) {
  const src = page.hero?.image?.src
  if (src && orientation(src) === 'landscape') {
    const img = resolveImage(src)
    if (img) {
      return [{ url: img.out, width: img.width, height: img.height, alt: page.hero.image!.alt || page.hero.headline }]
    }
  }
  return [{ url: '/og.jpg', width: 1200, height: 630, alt: page.hero?.headline ?? page.seo.title }]
}

/** Every FAQ on the page, in render order, for FAQPage markup. */
function collectFaqs(page: PageModel): Faq[] {
  return (page.sections ?? []).flatMap((s) => s.faqs ?? [])
}

/** Breadcrumb trail (excluding Home) built from the slug's ancestors, labelled
 *  with each ancestor's own headline so the crumb text matches the page. */
function buildTrail(page: PageModel, all: PageModel[]) {
  const parts = page.slug.split('/')
  return parts.map((_, i) => {
    const slug = parts.slice(0, i + 1).join('/')
    const match = all.find((p) => p.slug === slug)
    return {
      name: match?.hero?.headline ?? parts[i].replace(/-/g, ' '),
      path: `/${slug}`,
    }
  })
}

/** Team pages store the job title only in the portrait's alt text, formatted
 *  "Name, CREDS - Job Title". */
function jobTitleFrom(alt: string | undefined, headline: string) {
  if (!alt) return null
  const tail = alt.slice(headline.length).replace(/^\s*[-–—,]\s*/, '').trim()
  return tail || null
}

/** Team headlines carry post-nominals after the name, as the staff bios doc
 *  prints them: "Lacey Stielow, MSN, RN". Split for Person schema. */
function splitCredentials(headline: string) {
  const i = headline.indexOf(',')
  return i === -1
    ? { name: headline, credentials: null }
    : { name: headline.slice(0, i).trim(), credentials: headline.slice(i + 1).trim() || null }
}

export default async function CatchAllPage({
  params,
}: {
  params: Promise<{ slug: string[] }>
}) {
  const { slug } = await params
  const page = loadPage(slug)
  if (!page) notFound()

  const config = getSiteConfig()
  const { site } = config
  const all = getAllPages()
  const byType = (t: string) => all.filter((p) => p.pageType === t)
  // Pages load in filename order. Team members carry an explicit `order` so the
  // grid reads by seniority rather than alphabetically by first name.
  const team = byType('team').sort(
    (a, b) => (a.order ?? Infinity) - (b.order ?? Infinity),
  )
  const url = canonicalUrl(site.url, '/' + slug.join('/'))

  // T-18(c) rows 486/495: hub collection grids render BELOW the page's own
  // opening section, not above it.
  let collection: React.ReactNode = null
  if (page.pageType === 'hub-programs') {
    collection = (
      <CollectionGrid
        heading="Our Levels of Care"
        subheading="A full continuum of addiction treatment, tailored to where you are in recovery."
        pages={byType('program')}
        alt
      />
    )
  } else if (page.pageType === 'hub-conditions') {
    collection = (
      <CollectionGrid
        heading="Conditions We Treat"
        subheading="Specialized, evidence-based care for substance use and co-occurring disorders."
        pages={byType('condition')}
        alt
      />
    )
  } else if (page.pageType === 'hub-areas') {
    collection = (
      <CollectionGrid
        heading="Communities We Serve"
        subheading="Accredited detox and rehab within reach of Central Iowa."
        pages={byType('area')}
        alt
      />
    )
  }

  // Individual therapy pages were reachable only from the /therapies hub (one
  // internal link each, flagged in the site audit). Each now links to its
  // sibling therapies, which also helps a reader comparing approaches.
  if (page.slug.startsWith('therapies/')) {
    collection = (
      <CollectionGrid
        heading="Other Therapies We Offer"
        subheading="Evidence-based approaches our clinicians combine in every treatment plan."
        pages={all.filter((p) => p.slug.startsWith('therapies/') && p.slug !== page.slug)}
        alt
      />
    )
  }

  // T-21/T-22: the virtual tour. Video first (it answers "what is this place
  // like" fastest), then the room-by-room photo tour.
  if (page.slug === 'tour') {
    collection = (
      <>
        <FacilityVideo phone={site.phone} phoneHref={site.phoneHref} />
        <FacilityGallery />
      </>
    )
  }

  // T-21 row 409: real staff portraits on /about, linking to each bio.
  // The editorial policy is linked from About (policy package, "Site links"),
  // under the team who stand behind it — once the policy is live.
  if (page.slug === 'about') {
    collection = (
      <>
        <TeamFaces team={team} />
        {policyIsLive(config) ? (
          // Continues TeamFaces' white band rather than starting a new one.
          <div className="-mt-8 bg-white pb-16 sm:-mt-12">
            <div className="container-page text-center">
            <p className="text-[15px] text-muted">
              How we research, write, clinically review and update the health information on
              this site:{' '}
              <Link
                href={EDITORIAL_POLICY_PATH}
                className="font-medium text-brand underline hover:text-brand-dark"
              >
                read our editorial policy
              </Link>
              .
            </p>
            </div>
          </div>
        ) : null}
      </>
    )
  }

  // /contact: the disclaimer sits directly under the phone / email / address
  // cards (the page's first section), continuing that section's cream band.
  if (page.slug === 'contact') {
    collection = (
      <div className="-mt-8 bg-cream pb-16 sm:-mt-12 sm:pb-24">
        <div className="container-page">
          <CorrespondenceDisclaimer variant="full" className="mx-auto max-w-4xl" />
        </div>
      </div>
    )
  }

  // On /team the people ARE the page, so the grid goes directly under the hero —
  // ahead of the "Our Leadership" prose, which is supporting detail. Passed as
  // afterHero rather than afterFirstSection for that reason.
  const afterHero =
    page.pageType === 'hub-team' ? (
      <TeamFaces
        team={team}
        eyebrow="Our Leadership"
        heading="The people guiding your care"
        intro="Every profile covers their background, credentials, and role in your treatment."
      />
    ) : null

  const reviewsTypes = [
    'program', 'condition', 'area', 'page',
    'hub-programs', 'hub-conditions', 'hub-team', 'hub-areas',
  ]

  const faqs = collectFaqs(page)
  const trail = buildTrail(page, all)
  const portrait = resolveImage(page.hero?.image?.src)

  return (
    <>
      <PageRenderer
        page={page}
        config={config}
        showAccreditations={['program', 'condition', 'area', 'page'].includes(page.pageType)}
        showReviews={reviewsTypes.includes(page.pageType)}
        // T-12: the location map belongs on every page a prospective patient
        // might use to work out where we are. Excludes legal and blog pages.
        showMap={['program', 'condition', 'area', 'page', 'hub-programs', 'hub-conditions', 'hub-areas'].includes(page.pageType)}
        afterHero={afterHero}
        afterFirstSection={collection}
      />

      <FaqJsonLd faqs={faqs} />
      {/* Only nested pages get breadcrumbs; a single crumb adds nothing. */}
      {trail.length > 1 ? <BreadcrumbJsonLd siteUrl={site.url} trail={trail} /> : null}

      {page.pageType === 'team' ? (
        <PersonJsonLd
          {...splitCredentials(page.hero.headline)}
          jobTitle={jobTitleFrom(page.hero.image?.alt, page.hero.headline)}
          image={portrait ? `${site.url}${portrait.out}` : null}
          description={page.hero.subhead || null}
          url={url}
          siteUrl={site.url}
          siteName={site.name}
        />
      ) : null}

      {page.pageType === 'condition' || page.pageType === 'program' ? (
        <MedicalPageJsonLd
          kind={page.pageType}
          name={page.hero.headline}
          description={page.seo.description}
          url={url}
          siteUrl={site.url}
          siteName={site.name}
        />
      ) : null}
    </>
  )
}
