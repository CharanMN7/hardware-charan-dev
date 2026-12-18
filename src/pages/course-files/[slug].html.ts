import type { APIRoute } from 'astro';
import { getCourses, type Course } from '@/lib/courses';
import { absoluteUrl } from '@/lib/site';
import { BRIDGE } from '@site/apps/courses/bridge';
import skin from '@site/apps/courses/skin.css?raw';

export function getStaticPaths() {
  return getCourses().map((course) => ({ params: { slug: course.slug }, props: { course } }));
}

/**
 * A course file as authored, plus the bridge script and the desktop skin in
 * its <head>, for the Courses app's frame. The page for people and search
 * engines is /courses/<slug>; this copy is noindex (public/_headers).
 */
export const GET: APIRoute = ({ props }) => {
  const { course } = props as { course: Course };
  const head = `<meta name="robots" content="noindex"><link rel="canonical" href="${absoluteUrl(`/courses/${course.slug}`)}"><script>${BRIDGE}</script><style id="os-skin">${skin}</style>`;
  const html = course.html.replace(/<head([^>]*)>/i, (m) => `${m}\n${head}`);
  return new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
};
