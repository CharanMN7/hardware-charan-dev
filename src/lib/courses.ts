/**
 * Courses: self-contained HTML files in content/courses/, one per course,
 * served as they are at /course-files/<slug> and shown by the Courses app in
 * a frame. At build time we read each file for the app's sidebar and the
 * static /courses pages: its <title>, masthead, accent and the sections it
 * shows one at a time (any element with data-title inside <main>).
 *
 * A new course = drop its .html file in content/courses/. Files in the
 * shape of the existing ones (a .nav-list of .nav-btn buttons built from
 * sections with data-title, a --accent colour) get lesson navigation and the
 * desktop skin for free; see content/courses/README.md.
 */

const files = import.meta.glob<string>('/content/courses/*.html', { query: '?raw', import: 'default', eager: true });

export interface Lesson {
  title: string;
  eyebrow: string;
  heading: string;
}

export interface Course {
  slug: string;
  /** Before the dash in <title>: "Embedded Systems 101". */
  title: string;
  /** After it: "a fast path through the fundamentals". */
  subtitle: string;
  /** The masthead word mark, as text ("128×64"). */
  brand: string;
  tagline: string;
  /** The course's own --accent. */
  accent: string;
  lessons: Lesson[];
  /** The original document. */
  html: string;
}

const decode = (s: string) =>
  s
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n)));

/** Inner text of the first match, tags stripped, <br> as a space. */
function text(html: string, re: RegExp): string {
  const m = html.match(re);
  if (!m) return '';
  return decode(
    m[1]
      .replace(/<br\s*\/?>/gi, ' ')
      .replace(/<[^>]+>/g, '')
      .replace(/\s+/g, ' ')
      .trim(),
  );
}

function parse(slug: string, html: string): Course {
  const full = text(html, /<title>([\s\S]*?)<\/title>/i) || slug;
  const [title, ...rest] = full.split(/\s+[—–-]\s+/);
  const main = html.match(/<main[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? html;
  const lessons: Lesson[] = [];
  const re = /<(section|article|div)\b[^>]*\bdata-title="([^"]*)"[^>]*>([\s\S]*?)(?=<(?:section|article|div)\b[^>]*\bdata-title="|<\/main>|$)/gi;
  for (const m of main.matchAll(re)) {
    lessons.push({
      title: decode(m[2]),
      eyebrow: text(m[3], /class="eyebrow"[^>]*>([\s\S]*?)<\/div>/i),
      heading: text(m[3], /<h2[^>]*>([\s\S]*?)<\/h2>/i),
    });
  }
  return {
    slug,
    title: title.trim(),
    subtitle: rest.join(' — ').trim(),
    brand: text(html, /<h1[^>]*class="brand"[^>]*>([\s\S]*?)<\/h1>/i) || title.trim(),
    tagline: text(html, /<p[^>]*class="tagline"[^>]*>([\s\S]*?)<\/p>/i),
    accent: html.match(/--accent:\s*(#[0-9a-f]{3,8})/i)?.[1] ?? '#0e6e82',
    lessons,
    html,
  };
}

let cache: Course[] | null = null;

/** Every course, by title. */
export function getCourses(): Course[] {
  cache ??= Object.entries(files)
    .map(([path, html]) => parse(path.split('/').pop()!.replace(/\.html$/, ''), html))
    .sort((a, b) => a.title.localeCompare(b.title, 'en', { numeric: true }));
  return cache;
}

/**
 * A course's readable text for its static page: <main> without scripts,
 * controls, editors or canvases (the page is for crawlers and no-JS readers;
 * the desktop shows the real thing).
 */
export function staticBody(c: Course): string {
  const main = c.html.match(/<main[^>]*>([\s\S]*)<\/main>/i)?.[1] ?? '';
  return main
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<textarea[\s\S]*?<\/textarea>/gi, '')
    .replace(/<button[\s\S]*?<\/button>/gi, '')
    .replace(/<canvas[\s\S]*?<\/canvas>/gi, '')
    .replace(/<nav[\s\S]*?<\/nav>/gi, '')
    .replace(/\s(?:class|style|id|data-[\w-]+|role|aria-[\w-]+|tabindex)="[^"]*"/gi, '');
}
