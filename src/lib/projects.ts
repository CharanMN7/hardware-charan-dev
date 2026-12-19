/**
 * Projects: the things Charan built, one Markdown file each in
 * content/projects/<slug>.md (see content/projects/README.md). The front matter
 * holds the project card and its pictures; the body is the How-to, rendered to
 * HTML here at build time. The Projects app reads it as JSON
 * (/data/projects.json, /data/projects/<slug>.json); /projects and
 * /projects/<slug> are the static pages.
 *
 * Photos live in the photo library (R2, photos.charan.dev): a picture is named
 * by its library id (`photo:`), or by a URL (`src:`) for anything else.
 *
 * Every Checklist idea (src/data/checklist.ts) is a project too: until its file
 * is written it is listed as a skeleton (`skeleton: true`, only a title), which
 * the app draws as the outline of the page to come.
 */
import { ideas, ideaSlug } from '@/data/checklist';
import { PARTS } from '@/data/parts';

interface MarkdownModule {
  frontmatter: Record<string, unknown>;
  compiledContent(): string | Promise<string>;
}

const files = import.meta.glob<MarkdownModule>(['/content/projects/*.md', '!/content/projects/README.md'], { eager: true });
const modelFiles = Object.keys(import.meta.glob('/src/site/models/files/*.glb'));
const partIds = new Set(PARTS.map((p) => p.id));

export const PHOTOS_URL = 'https://photos.charan.dev';

export interface ProjectPhoto {
  /** A photo library id (npm run photos -- add …). */
  photo?: string;
  /** Or any image URL. */
  src?: string;
  /** What the picture shows, in plain words: the alt text and the caption. */
  alt: string;
}

export interface ProjectMeta {
  slug: string;
  title: string;
  /** One line: the card, the page description. */
  summary: string;
  /** YYYY-MM-DD: when it was finished (or started, while building). Empty for a skeleton. */
  date: string;
  /** `planned`: a Checklist idea not built yet. */
  status: 'done' | 'building' | 'planned';
  /** A Checklist idea without its file yet: only slug, title and status are real. */
  skeleton?: true;
  hero: ProjectPhoto | null;
  /** A take-apart model id (src/site/models/files/<id>.glb). */
  model: string | null;
  /** The YouTube video id, when there's a video. */
  video: string | null;
  /** Parts Cabinet ids. */
  parts: string[];
  gallery: ProjectPhoto[];
}

export interface Project extends ProjectMeta {
  /** The How-to, as HTML. */
  html: string;
}

/** The video id of a YouTube link (watch, youtu.be, shorts, embed, live). */
export function youtubeId(url: string): string | null {
  const m = url.match(/(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:.*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([\w-]{11})/);
  return m ? m[1] : /^[\w-]{11}$/.test(url) ? url : null;
}

/** A picture's URL at about `width` pixels: library photos come in 400, 800, 1200, 1800 and 2560 wide. */
export const photoUrl = (p: ProjectPhoto, width = 1200) => p.src ?? `${PHOTOS_URL}/${p.photo}/${width}.webp`;

function fail(slug: string, msg: string): never {
  throw new Error(`content/projects/${slug}.md: ${msg}`);
}

function photo(slug: string, v: unknown, where: string): ProjectPhoto {
  if (!v || typeof v !== 'object') fail(slug, `${where} needs photo: (a library id) or src: (a URL), and alt:`);
  const p = v as Record<string, unknown>;
  const id = typeof p.photo === 'string' ? p.photo.trim() : '';
  const src = typeof p.src === 'string' ? p.src.trim() : '';
  const alt = typeof p.alt === 'string' ? p.alt.trim() : '';
  if (!id && !src) fail(slug, `${where} needs photo: (a library id) or src: (a URL)`);
  if (!alt) fail(slug, `${where} needs alt: (what the picture shows)`);
  return id ? { photo: id, alt } : { src, alt };
}

function isoDate(v: unknown): string {
  if (v instanceof Date && !Number.isNaN(v.valueOf())) return v.toISOString().slice(0, 10);
  if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v)) return v.slice(0, 10);
  return '';
}

let cache: Promise<Project[]> | null = null;

/** Every project, newest first. Throws at build time on a malformed file, naming it. */
export function getProjects(): Promise<Project[]> {
  cache ??= Promise.all(
    Object.entries(files).map(async ([path, mod]): Promise<Project> => {
      const slug = path.replace(/^.*\//, '').replace(/\.md$/, '');
      const f = mod.frontmatter;
      const title = typeof f.title === 'string' ? f.title.trim() : '';
      const summary = typeof f.summary === 'string' ? f.summary.trim() : '';
      if (!title) fail(slug, 'needs a title:');
      if (!summary) fail(slug, 'needs a summary: (one line)');
      const date = isoDate(f.date);
      if (!date) fail(slug, 'needs a date: (YYYY-MM-DD)');
      const status = f.status === 'building' ? 'building' : 'done';
      const model = typeof f.model === 'string' && f.model.trim() ? f.model.trim() : null;
      if (model && !modelFiles.includes(`/src/site/models/files/${model}.glb`))
        fail(slug, `model: ${model} isn't in src/site/models/files (add it with npm run model -- add)`);
      let video: string | null = null;
      if (typeof f.video === 'string' && f.video.trim()) {
        video = youtubeId(f.video.trim());
        if (!video) fail(slug, `video: ${f.video} isn't a YouTube link`);
      }
      const parts = Array.isArray(f.parts) ? f.parts.map(String) : [];
      for (const id of parts) if (!partIds.has(id)) fail(slug, `parts: ${id} isn't in the Parts Cabinet (src/data/parts.ts)`);
      const gallery = Array.isArray(f.gallery) ? f.gallery.map((g, i) => photo(slug, g, `gallery item ${i + 1}`)) : [];
      return {
        slug,
        title,
        summary,
        date,
        status,
        hero: f.hero ? photo(slug, f.hero, 'hero') : null,
        model,
        video,
        parts,
        gallery,
        html: await mod.compiledContent(),
      };
    }),
  ).then((written) => {
    written.sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title));
    // Then the Checklist's ideas that have no file yet, in the Checklist's order.
    const have = new Set(written.map((p) => p.slug));
    const planned = ideas
      .filter((idea) => !have.has(ideaSlug(idea)))
      .map((idea): Project => ({
        slug: ideaSlug(idea),
        title: idea.text,
        summary: '',
        date: '',
        status: idea.done ? 'done' : 'planned',
        skeleton: true,
        hero: null,
        model: null,
        video: null,
        parts: [],
        gallery: [],
        html: '',
      }));
    return [...written, ...planned];
  });
  return cache;
}

/** The projects with a written page (not the Checklist's skeletons). */
export const writtenProjects = async () => (await getProjects()).filter((p) => !p.skeleton);

export const projectMeta = ({ html: _html, ...meta }: Project): ProjectMeta => meta;
