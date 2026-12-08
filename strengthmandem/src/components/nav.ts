import { router, type Href } from 'expo-router';

/**
 * Go back if there is a screen to go back to; otherwise open `fallback`.
 * A screen opened directly (a reminder notification, a web link or a reload)
 * has no history, and a bare router.back() would do nothing.
 */
export function goBack(fallback: Href = '/') {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}
