/**
 * Places Charan learns from, shown by the Resources app and /resources.
 * Add one when it has earned it: `summary` says what it is, `note` is why he likes it.
 * Groups appear in the order they are first used.
 */
export interface Resource {
  title: string;
  href: string;
  group: string;
  summary: string;
  note?: string;
}

export const resources: Resource[] = [
  {
    title: 'Hackster.io',
    href: 'https://www.hackster.io/',
    group: 'Communities',
    summary:
      'A community of more than 2 million people who build hardware and share how they did it: the write-up, the parts list, the schematics and the code. It also runs competitions, usually around a board or a theme. Pitch an idea early and you can often get the hardware for free, then submit what you built for prizes.',
    note: 'I like it for the cool competitions it hosts.',
  },
];

/** Resources by group, in order. */
export function resourceGroups(list: Resource[] = resources): { title: string; items: Resource[] }[] {
  const groups = new Map<string, Resource[]>();
  for (const r of list) groups.set(r.group, [...(groups.get(r.group) ?? []), r]);
  return [...groups].map(([title, items]) => ({ title, items }));
}
