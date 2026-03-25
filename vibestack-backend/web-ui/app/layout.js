import './globals.css';
import { Space_Grotesk, IBM_Plex_Sans } from 'next/font/google';

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-display',
});
const ibmPlexSans = IBM_Plex_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-body',
});

export const metadata = {
  title: 'VibeStack - AI 创业者技术选型加速器',
  description: '输入需求，自动推荐 GitHub 优质项目与技术方案',
};

export default function RootLayout({ children }) {
  return (
    <html lang="zh-CN">
      <body className={`${spaceGrotesk.variable} ${ibmPlexSans.variable} font-body`}>
        {children}
      </body>
    </html>
  );
}
