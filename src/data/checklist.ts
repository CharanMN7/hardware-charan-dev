/**
 * Things Charan wants to build, in the order he wrote them down, shown by the
 * Checklist app and /checklist. Finished one? Set `done: true` and it gets
 * struck through.
 */
export interface Idea {
  text: string;
  done?: boolean;
}

export const ideas: Idea[] = [];
