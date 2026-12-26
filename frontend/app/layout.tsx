import type { Metadata } from 'next';
import { Inter, Noto_Kufi_Arabic } from 'next/font/google';
import './globals.css';
import { QueryProvider } from '@/providers/QueryProvider';
import { AuthProvider } from '@/providers/AuthProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ConfirmHost } from '@/components/ui/confirm';
import { Toaster } from '@/components/ui/toaster';
import { InvalidMarks } from '@/components/ui/invalid-marks';
import { LocaleProvider } from '@/providers/LocaleProvider';

const inter = Inter({ subsets: ['latin'], variable: '--font-sans', adjustFontFallback: false });
/** Both without a fallback of their own: Arial would take the Arabic text before this font is asked. */
const kufi = Noto_Kufi_Arabic({ subsets: ['arabic'], variable: '--font-arabic', adjustFontFallback: false });

export const metadata: Metadata = {
  title: 'ERP System',
  description: 'Enterprise Resource Planning',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${kufi.variable} ${inter.className}`}>
        <InvalidMarks />
        <ThemeProvider>
          <LocaleProvider>
            <QueryProvider>
              <AuthProvider>
                <TooltipProvider>
                {children}
                <ConfirmHost />
                <Toaster />
                </TooltipProvider>
              </AuthProvider>
            </QueryProvider>
          </LocaleProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
