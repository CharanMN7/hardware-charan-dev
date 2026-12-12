import type { APIContext } from 'astro';
import { getBlogPosts, renderContent, type BlogPost } from '@inkform/astro/blog';

/** One post's body for the Blog app, rendered by Inkform at build time. */
export async function getStaticPaths() {
  return (await getBlogPosts()).map((post) => ({ params: { slug: post.slug }, props: { post } }));
}

export async function GET({ props }: APIContext) {
  const { post } = props as { post: BlogPost };
  const { html, css } = await renderContent(post);
  return Response.json({ slug: post.slug, html, css });
}
