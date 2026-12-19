import { getProjects, projectMeta } from '@/lib/projects';

/** The Projects app's index: every project's card and pictures, newest first, without the How-to. */
export async function GET() {
  return Response.json((await getProjects()).map(projectMeta));
}
