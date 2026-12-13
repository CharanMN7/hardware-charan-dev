import { getCourses } from '@/lib/courses';

/** The Courses app's index: every course and its lessons, without the documents. */
export function GET() {
  return Response.json(getCourses().map(({ html: _html, ...meta }) => meta));
}
