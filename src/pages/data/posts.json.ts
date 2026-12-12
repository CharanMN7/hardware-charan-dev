import { getBlogPosts } from '@inkform/astro/blog';

/** The Blog app's index: every live post's metadata, newest first. */
export async function GET() {
  const posts = await getBlogPosts();
  return Response.json(
    posts.map(({ slug, title, date, author, tags, description, excerpt, coverImage, readingTime }) => ({
      slug,
      title,
      date,
      author,
      tags,
      description: description ?? excerpt,
      coverImage,
      readingTime,
    })),
  );
}
