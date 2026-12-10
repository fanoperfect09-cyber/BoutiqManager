import type { ReactNode } from 'react';

// Le <html> est rendu par src/app/[locale]/layout.tsx (attribut lang dépendant de la langue).
export default function RootLayout({ children }: { children: ReactNode }) {
  return children;
}
