import { defineRouting } from 'next-intl/routing';

export const routing = defineRouting({
  locales: ['fr', 'en'],
  defaultLocale: 'fr', // français par défaut ; l'anglais reste accessible à tout moment
  localePrefix: 'always',
});

export type Locale = (typeof routing.locales)[number];
