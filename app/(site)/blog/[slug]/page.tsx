import type { Metadata } from 'next'
import Link from 'next/link'
import Image from 'next/image'
import { notFound } from 'next/navigation'
import { ArrowLeft, Phone } from 'lucide-react'
import PageRenderer from '@/components/PageRenderer'
import ArticleByline from '@/components/ArticleByline'
import { getAllPages, getSiteConfig } from '@/lib/content'
import { DEFAULT_REVIEWER, getBlogPost, getBlogPosts } from '@/lib/blog'
import { policyIsLive } from '@/lib/editorialPolicy'
import { ArticleJsonLd, BreadcrumbJsonLd, FaqJsonLd } from '@/components/JsonLd'
import { canonicalPath, canonicalUrl } from '@/lib/urls'
import { cleanCmsHtml } from '@/lib/cmsHtml'
import { h1Overrides } from '@/lib/h1-overrides'
import RelatedPosts, { pickRelated } from '@/components/RelatedPosts'

const BRAND_SUFFIX = ' | Des Moines Wellness Center'

/** Longest blog-post <title> we aim for (ClickUp 1dfjb8tm5yn). */
const BLOG_TITLE_MAX = 60

/** Title tag for a blog post (Clarion or local), also used for og:title: the
 *  SEO title when set, else the headline (the <h1>). Any brand already on it is
 *  stripped, then BRAND_SUFFIX is added only while the result stays within 60
 *  characters. Never truncated, never "…". */
function postTitle(seoTitle: string | null, headline: string): string {
  const base = (seoTitle?.trim() || headline)
    .replace(/\s*[|–—-]\s*Des Moines Wellness( Center)?\s*$/i, '')
    .trim()
  return (base + BRAND_SUFFIX).length <= BLOG_TITLE_MAX ? base + BRAND_SUFFIX : base
}

/** Every post from both sources, newest first — same merge as /blog. */
async function allPostSummaries() {
  const remote = await getBlogPosts()
  const local = getAllPages()
    .filter((p) => p.pageType === 'blog-post')
    .map((p) => ({
      slug: p.slug.replace(/^blog\//, ''),
      title: p.hero.headline,
      excerpt: p.seo.description || null,
      publishedAt: p.publishedAt ?? null,
    }))
  const localSlugs = new Set(local.map((p) => p.slug))
  return [
    ...local,
    ...remote
      .filter((p) => !localSlugs.has(p.slug))
      .map((p) => ({ slug: p.slug, title: p.title, excerpt: p.excerpt, publishedAt: p.publishedAt })),
  ].sort((a, b) => (b.publishedAt ?? '').localeCompare(a.publishedAt ?? ''))
}

// Must be a literal (Next statically analyses it); keep in step with
// BLOG_REVALIDATE_SECONDS in lib/blog.ts.
export const revalidate = 3600

// Posts published in Clarion after the last build should still resolve, so
// unknown slugs are rendered on demand rather than 404'd outright.
export const dynamicParams = true

/**
 * Posts come from two places and both live under /blog/<slug> (T-17):
 *
 *  - Migrated WordPress articles, stored as content pages with
 *    pageType 'blog-post'. Kept as full section models rather than flattened to
 *    HTML so nothing is lost in translation.
 *  - Posts authored in Clarion's CMS, fetched server-side.
 *
 * Local pages win on slug collision: they are ours and versioned in the repo.
 */
function localPost(slug: string) {
  return getAllPages().find(
    (p) => p.pageType === 'blog-post' && p.slug === `blog/${slug}`
  )
}

/** A site-relative image path (/blog-images/...) on this site's origin; other URLs untouched. */
function ownOrigin(src: string, siteUrl: string): string {
  return src.startsWith('/') ? `${siteUrl.replace(/\/+$/, '')}${src}` : src
}

/** A reviewer URL on this site's own host, as a local path, so the byline
 *  links internally and the schema @id matches the bio page's own. */
function ownPath(url: string | null, siteUrl: string): string | null {
  if (!url) return null
  try {
    const u = new URL(url)
    const own = new URL(siteUrl)
    const bare = (h: string) => h.replace(/^www\./, '')
    return bare(u.hostname) === bare(own.hostname) ? canonicalPath(u.pathname) : null
  } catch {
    return null
  }
}

export async function generateStaticParams() {
  const remote = await getBlogPosts()
  const local = getAllPages()
    .filter((p) => p.pageType === 'blog-post')
    .map((p) => p.slug.replace(/^blog\//, ''))
  return [...new Set([...local, ...remote.map((p) => p.slug)])].map((slug) => ({ slug }))
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>
}): Promise<Metadata> {
  const { slug } = await params
  const path = canonicalPath(`/blog/${slug}`)

  const local = localPost(slug)
  if (local) {
    const localTitle = postTitle(local.seo.title || null, local.hero.headline)
    return {
      title: { absolute: localTitle },
      description: local.seo.description,
      alternates: { canonical: path },
      openGraph: {
        type: 'article',
        title: localTitle,
        description: local.seo.description,
        url: path,
        // Same replace-not-merge trap as the other routes.
        images: [{ url: '/og.jpg', width: 1200, height: 630, alt: localTitle }],
      },
    }
  }

  const post = await getBlogPost(slug)
  if (!post) return {}
  const title = postTitle(post.seo.title, post.title)
  const description = post.seo.description ?? post.excerpt ?? undefined
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: {
      type: 'article',
      title,
      description,
      url: path,
      publishedTime: post.publishedAt ?? undefined,
      images: post.coverImageUrl
        ? [{ url: ownOrigin(post.coverImageUrl, getSiteConfig().site.url), alt: post.coverImageAlt }]
        : [{ url: '/og.jpg', width: 1200, height: 630, alt: title }],
    },
  }
}

export default async function BlogPostPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const config = getSiteConfig()
  const { site } = config
  const url = canonicalUrl(site.url, `/blog/${slug}`)
  const showPolicyLink = policyIsLive(config)

  // --- Migrated local article ---------------------------------------------
  const local = localPost(slug)
  if (local) {
    const faqs = (local.sections ?? []).flatMap((s) => s.faqs ?? [])
    const { writtenBy, reviewedBy, lastReviewed, modifiedAt } = local.byline ?? {}
    const modified = modifiedAt ?? local.publishedAt ?? null
    const bio = (p?: { bioPath?: string }) => (p?.bioPath ? canonicalPath(p.bioPath) : null)
    // Migrated articles get the site's default medical reviewer unless the
    // page names its own (client rule: every post shows a reviewer).
    const defaultPath = ownPath(DEFAULT_REVIEWER.url, site.url)
    const reviewer = reviewedBy
      ? { name: reviewedBy.name, credentials: reviewedBy.credentials ?? null, path: bio(reviewedBy) }
      : { name: DEFAULT_REVIEWER.name, credentials: DEFAULT_REVIEWER.credentials, path: defaultPath }
    return (
      <>
        <PageRenderer
          page={local}
          config={config}
          showReviews={false}
          afterHero={
            <div className="container-page pt-8">
              <div className="mx-auto max-w-3xl">
                <ArticleByline
                  author={writtenBy ? { name: writtenBy.name, href: bio(writtenBy) } : null}
                  reviewer={{ name: reviewer.name, href: reviewer.path, credentials: reviewer.credentials }}
                  lastReviewed={lastReviewed}
                  modifiedAt={modified}
                  showPolicyLink={showPolicyLink}
                />
              </div>
            </div>
          }
        />
        <RelatedPosts posts={pickRelated(await allPostSummaries(), slug)} />
        <ArticleJsonLd
          headline={local.hero.headline}
          description={local.seo.description}
          datePublished={local.publishedAt ?? null}
          dateModified={modified}
          author={
            writtenBy
              ? { name: writtenBy.name, bioUrl: writtenBy.bioPath ? canonicalUrl(site.url, writtenBy.bioPath) : null }
              : null
          }
          reviewer={{
            name: reviewer.name,
            credentials: reviewer.credentials,
            bioUrl: reviewer.path ? canonicalUrl(site.url, reviewer.path) : null,
          }}
          lastReviewed={lastReviewed}
          url={url}
          siteName={site.name}
          siteUrl={site.url}
        />
        <BreadcrumbJsonLd
          siteUrl={site.url}
          trail={[
            { name: 'Blog', path: '/blog' },
            { name: local.hero.headline, path: `/blog/${slug}` },
          ]}
        />
        <FaqJsonLd faqs={faqs} />
      </>
    )
  }

  // --- Clarion-authored post ----------------------------------------------
  const post = await getBlogPost(slug)
  if (!post) notFound()

  // Clarion bodies are shared across sister sites and can link to posts that
  // were never published here (e.g. /blog/what-to-expect-first-30-days-of-treatment/,
  // a 404 on this domain). Send those to the blog index instead.
  const knownSlugs = new Set((await allPostSummaries()).map((p) => p.slug))
  const isMissingPost = (path: string) => {
    const m = path.match(/^\/blog\/([^/]+)\/?$/)
    return !!m && !knownSlugs.has(m[1])
  }

  // Always set: getBlogPost fills missing Clarion fields from DEFAULT_REVIEWER.
  // An own-site bio links internally; any other URL is kept as given.
  const reviewerPath = ownPath(post.reviewer.url, site.url)
  const reviewer = {
    name: post.reviewer.name,
    credentials: post.reviewer.credentials,
    href: reviewerPath ?? post.reviewer.url,
    bioUrl: reviewerPath ? canonicalUrl(site.url, reviewerPath) : post.reviewer.url,
  }
  // Clarion has no review-date field, so no "Last reviewed" date or
  // lastReviewed schema until it does. Wire the date in here when it exists.
  const lastReviewed: string | null = null

  return (
    <>
      <article className="section">
        <div className="container-page">
          <div className="mx-auto max-w-3xl">
            <Link
              href="/blog"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-brand hover:text-brand-dark"
            >
              <ArrowLeft className="h-4 w-4" />
              All articles
            </Link>

            <h1 className="mt-5">{h1Overrides[slug] ?? post.title}</h1>

            <ArticleByline
              author={post.authorName ? { name: post.authorName } : null}
              reviewer={reviewer}
              lastReviewed={lastReviewed}
              modifiedAt={post.publishedAt}
              showPolicyLink={showPolicyLink}
            />

            {post.coverImageUrl ? (
              <div className="relative mt-8 aspect-[1200/630] w-full overflow-hidden rounded-2xl">
                <Image
                  src={post.coverImageUrl}
                  alt={post.coverImageAlt}
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 48rem"
                  className="object-cover"
                />
              </div>
            ) : null}

            {post.bodyHtml ? (
              <div
                className="prose-brand mt-8 prose-post"
                // Body HTML is authored in Clarion's CMS by the facility's own
                // team; it is trusted first-party editorial content.
                dangerouslySetInnerHTML={{
                  __html: cleanCmsHtml(post.bodyHtml, {
                    siteUrl: site.url,
                    trailingSlash: true,
                    fallbackAlt: post.title,
                    isMissing: isMissingPost,
                    fallbackPath: '/blog/',
                  }),
                }}
              />
            ) : post.excerpt ? (
              <p className="prose-brand mt-8">{post.excerpt}</p>
            ) : null}
          </div>
        </div>
      </article>

      <RelatedPosts posts={pickRelated(await allPostSummaries(), slug)} />

      <section className="section bg-brand-dark text-cream">
        <div className="container-page text-center">
          <h2 className="text-cream">Ready to talk to someone who understands?</h2>
          <p className="mx-auto mt-3 max-w-xl text-cream/80">
            Our admissions team is available 24/7. Calls are free and confidential.
          </p>
          <div className="mt-7 flex flex-wrap justify-center gap-3">
            <a href={site.phoneHref} className="btn-gold" suppressHydrationWarning>
              <Phone className="h-4 w-4" />
              {site.phone}
            </a>
            <Link href="/verify-insurance" className="btn-white">
              Verify Insurance
            </Link>
          </div>
        </div>
      </section>

      <ArticleJsonLd
        headline={post.title}
        description={post.seo.description ?? post.excerpt}
        image={post.coverImageUrl ? ownOrigin(post.coverImageUrl, site.url) : null}
        datePublished={post.publishedAt}
        author={post.authorName ? { name: post.authorName } : null}
        reviewer={reviewer}
        lastReviewed={lastReviewed}
        url={url}
        siteName={site.name}
        siteUrl={site.url}
      />
      <BreadcrumbJsonLd
        siteUrl={site.url}
        trail={[
          { name: 'Blog', path: '/blog' },
          { name: post.title, path: `/blog/${slug}` },
        ]}
      />
    </>
  )
}
