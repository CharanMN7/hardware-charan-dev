/**
 * Things Charan wants to build, in the order he wrote them down, shown by the
 * Checklist app and /checklist. Finished one? Set `done: true` and it gets
 * struck through.
 *
 * Every idea is also a project: the Checklist links to /projects/<slug>, and
 * until content/projects/<slug>.md is written the Projects app shows that
 * project as a skeleton of its page (photo, 3D, How to, Gallery).
 */
export interface Idea {
  text: string;
  done?: boolean;
  /** Its project's address: /projects/<slug> and content/projects/<slug>.md. Default: from the text. */
  slug?: string;
}

export const ideas: Idea[] = [
  { text: 'Breadboard Flip Camera', slug: 'breadboard-flip-camera' },
  { text: 'Transforming Sharingan Eye', slug: 'transforming-sharingan-eye' },
  { text: 'Breadboard Shortcut Deck', slug: 'breadboard-shortcut-deck' },
];

/** "Breadboard Flip Camera" → "breadboard-flip-camera" (or the idea's own `slug`). */
export const ideaSlug = (idea: Idea): string =>
  idea.slug ??
  idea.text
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-');
