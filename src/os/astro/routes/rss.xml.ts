import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getBlogPosts } from '@inkform/astro/blog';
import { site } from '../../core/site';

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The Blog's feed. */
export async function GET(context: APIContext) {
  const posts = await getBlogPosts();
  return rss({
    title: `${site.name} — ${site.blog?.title ?? 'Blog'}`,
    description: site.blog?.description ?? site.description,
    site: context.site ?? site.url,
    // Item links match the pages' canonical URLs, which have no trailing slash.
    trailingSlash: false,
    xmlns: { dc: 'http://purl.org/dc/elements/1.1/' },
    items: posts.map((post) => {
      const author = post.author ?? site.author?.name;
      return {
        title: post.title,
        link: `/blog/${post.slug}`,
        pubDate: post.date ? new Date(post.date) : undefined,
        description: post.description ?? post.excerpt,
        // RSS's <author> must be an email address; the name goes in dc:creator.
        customData: author ? `<dc:creator>${escapeXml(author)}</dc:creator>` : undefined,
        categories: post.tags,
      };
    }),
    customData: `<language>${site.lang ?? 'en'}</language>`,
  });
}
