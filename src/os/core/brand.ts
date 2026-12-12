/**
 * The system's own user-visible name, in one place, so a fork can rebrand by
 * editing this file. Themes use it wherever the OS names itself (system menu,
 * the leading menu-bar mark's label, launcher hints). App names stay in their
 * manifests.
 */
export const BRAND = {
  /** Short system name, e.g. in "Close all windows in os" or an aria-label. */
  name: 'Hardware with Charan',
  /** First item of the system menu; opens the About app. */
  about: 'About This Site',
} as const
