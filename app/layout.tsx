import type { Metadata } from "next";
import { Geist, Geist_Mono, Libre_Baskerville } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const libreBaskerville = Libre_Baskerville({
  variable: "--font-libre-baskerville",
  subsets: ["latin"],
  weight: "700",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL("https://lexiscope-word-lab.ariana0926-liu.chatgpt.site"),
  title: "LexiScope｜专业英语随身词典",
  description: "查询专业英语，收藏中文释义与自定义知识点，并通过复习卡和测试巩固记忆。",
  openGraph: {
    title: "LexiScope｜专业英语随身词典",
    description: "收藏释义与知识点，用双卡复习和测试巩固专业英语。",
    images: [
      {
        url: "/lexiscope-social.png",
        width: 1730,
        height: 909,
        alt: "LexiScope 双卡复习界面插画",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    images: ["/lexiscope-social.png"],
  },
  icons: {
    icon: "/favicon.svg",
    shortcut: "/favicon.svg",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN">
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${libreBaskerville.variable} antialiased`}
      >
        {children}
      </body>
    </html>
  );
}
