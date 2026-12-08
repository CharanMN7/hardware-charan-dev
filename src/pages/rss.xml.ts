import rss from '@astrojs/rss';
import type { APIContext } from 'astro';
import { getBlogPosts } from '@inkform/astro/blog';
import { AUTHOR, SITE } from '@/lib/site';

const escapeXml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

export async function GET(context: APIContext) {
  const posts = await getBlogPosts();
  return rss({
    title: `${SITE.name} — Blog`,
    description: 'Electronics and hardware notes from the ground up. By a builder.',
    site: context.site ?? SITE.url,
    // Item links match the pages' canonical URLs, which have no trailing slash.
    trailingSlash: false,
    xmlns: { dc: 'http://purl.org/dc/elements/1.1/' },
    items: posts.map((post) => ({
      title: post.title,
      link: `/blog/${post.slug}`,
      pubDate: post.date ? new Date(post.date) : undefined,
      description: post.description ?? post.excerpt,
      // RSS's <author> must be an email address; the name goes in dc:creator.
      customData: `<dc:creator>${escapeXml(post.author ?? AUTHOR.name)}</dc:creator>`,
      categories: post.tags,
    })),
    customData: '<language>en</language>',
  });
}
