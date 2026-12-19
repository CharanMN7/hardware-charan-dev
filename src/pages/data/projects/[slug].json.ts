import type { APIContext } from 'astro';
import { writtenProjects, type Project } from '@/lib/projects';

export async function getStaticPaths() {
  return (await writtenProjects()).map((project) => ({ params: { slug: project.slug }, props: { project } }));
}

/** One project's How-to, as HTML (the Projects app loads it when the project opens). */
export function GET({ props }: APIContext) {
  const { project } = props as { project: Project };
  return Response.json({ slug: project.slug, html: project.html });
}
