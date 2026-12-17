import type { Metadata } from "next";
import { SUPPORT_EMAIL, SUPPORT_PHONE, resolveSupportPhone } from "@/lib/contact";
import "./globals.css";
import React from 'react';

import Script from 'next/script';
import prisma from "@/lib/prisma";
import { getSystemSettingsMap } from "@/lib/settings";
import OneSignalRegistry from "./components/OneSignalRegistry";
import { GlobalPlayerProvider } from "./components/GlobalPlayerProvider";
import PendingActionRunner from "./components/PendingActionRunner";
import NavHistoryTracker from "./components/NavHistoryTracker";
import { Suspense } from "react";
import SiteWidgets from "./components/SiteWidgets";
import StaleBuildReloader from "./components/StaleBuildReloader";
import AnnouncementBar from "./components/AnnouncementBar";
import { announcementFromSettings, type Announcement } from "@/lib/announcement";
import AnalyticsTags from "./components/AnalyticsTags";
import { analyticsFromSettings, type AnalyticsConfig } from "@/lib/analytics-config";
import VyomaDialogHost from "./components/VyomaDialogHost";
import CookieConsent from "./components/CookieConsent";
import { buildOrganizationSchema, buildWebSiteSchema, getBaseUrl, serializeJsonLd } from "@/lib/seo-schema";

export const metadata: Metadata = {
  metadataBase: new URL(getBaseUrl()),
  title: {
    default: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
    template: '%s | Vyoma Sanskrit OTT',
  },
  description:
    'Stream Ramayana, Mahabharata, bhajans, audiobooks & e-books on Digital Sanskrit, or master grammar, shlokas & certification through Sanskrit From Home.',
  keywords: [
    'Digital Sanskrit',
    'Sanskrit From Home',
    'Vyoma Sanskrit OTT',
    'Sanskrit video streaming',
    'learn Sanskrit online',
    'Sanskrit courses certification',
  ],
  openGraph: {
    title: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
    description:
      'Stream Sanskrit epics, bhajans, stotras & audiobooks on Digital Sanskrit, or enroll in Sanskrit From Home structured online courses and certifications.',
    url: '/',
    siteName: 'Vyoma Sanskrit OTT',
    images: [
      {
        url: '/assets/Balakanda.jpg',
        width: 1200,
        height: 630,
        alt: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
      },
    ],
    locale: 'en_IN',
    type: 'website',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vyoma Sanskrit OTT — Digital Sanskrit & Sanskrit From Home',
    description:
      'Digital Sanskrit OTT streaming and Sanskrit From Home structured learning, quizzes & certification.',
    images: ['/assets/Balakanda.jpg'],
  },
};

// Upper bound for pages that end up static (home, explore, client-rendered pages): they are
// regenerated at least every 60 s, so admin theme/settings changes apply without a redeploy.
// Pages marked force-dynamic are unaffected.
export const revalidate = 60;

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // No request-time APIs (headers/cookies/session) here: this layout wraps every page, and using
  // them would make every page render per request and disable page caching. The forced
  // password-change redirect lives in NavBar (via /api/auth/status) and the admin-only widget
  // hiding in SiteWidgets (client side).
  let oneSignalAppId = "";
  let chatbotEnabled = true;
  let chatbotMode = "BUILTIN";
  let chatbotCustomEmbedCode = "";
  let contactSettings = {
    widgetEnabled: true,
    phoneEnabled: true,
    phoneNumber: SUPPORT_PHONE,
    whatsappEnabled: true,
    whatsappNumber: SUPPORT_PHONE,
    whatsappMessage: "Namaste! I have a question about Vyoma Sanskrit OTT.",
    emailEnabled: true,
    emailAddress: SUPPORT_EMAIL
  };

  let themePrimary = '#f26422';
  let themeBg = '#030b17';
  let themeCardBg = '#0f1624';
  let themeFontFamily = 'Futura';
  let themeFontSize = '16px';
  let themeButtonRadius = '8px';
  let announcement: Announcement | null = null;
  let analytics: AnalyticsConfig = { gtmId: null, ga4Id: null, linkerDomains: [] };

  try {
    const settingsMap = await getSystemSettingsMap();
    announcement = announcementFromSettings(settingsMap);
    analytics = analyticsFromSettings(settingsMap);
    oneSignalAppId = settingsMap.get('ONESIGNAL_APP_ID') || "";

    // AI Settings
    if (settingsMap.has('CHATBOT_ENABLED')) {
      chatbotEnabled = settingsMap.get('CHATBOT_ENABLED') !== 'false';
    }
    if (settingsMap.has('CHATBOT_MODE')) {
      chatbotMode = settingsMap.get('CHATBOT_MODE') || 'BUILTIN';
    }
    if (settingsMap.has('CHATBOT_CUSTOM_EMBED_CODE')) {
      chatbotCustomEmbedCode = settingsMap.get('CHATBOT_CUSTOM_EMBED_CODE') || '';
    }

    // Contact Widget Settings
    if (settingsMap.has('CONTACT_WIDGET_ENABLED')) {
      contactSettings.widgetEnabled = settingsMap.get('CONTACT_WIDGET_ENABLED') === 'true';
    }
    if (settingsMap.has('CONTACT_PHONE_ENABLED')) {
      contactSettings.phoneEnabled = settingsMap.get('CONTACT_PHONE_ENABLED') === 'true';
    }
    if (settingsMap.has('CONTACT_PHONE_NUMBER')) {
      contactSettings.phoneNumber = resolveSupportPhone(settingsMap.get('CONTACT_PHONE_NUMBER'));
    }
    if (settingsMap.has('CONTACT_WHATSAPP_ENABLED')) {
      contactSettings.whatsappEnabled = settingsMap.get('CONTACT_WHATSAPP_ENABLED') === 'true';
    }
    if (settingsMap.has('CONTACT_WHATSAPP_NUMBER')) {
      contactSettings.whatsappNumber = resolveSupportPhone(settingsMap.get('CONTACT_WHATSAPP_NUMBER'));
    }
    if (settingsMap.has('CONTACT_WHATSAPP_MESSAGE')) {
      contactSettings.whatsappMessage = settingsMap.get('CONTACT_WHATSAPP_MESSAGE') || "Namaste! I have a question about Vyoma Sanskrit OTT.";
    }
    if (settingsMap.has('CONTACT_EMAIL_ENABLED')) {
      contactSettings.emailEnabled = settingsMap.get('CONTACT_EMAIL_ENABLED') === 'true';
    }
    if (settingsMap.has('CONTACT_EMAIL_ADDRESS')) {
      contactSettings.emailAddress = settingsMap.get('CONTACT_EMAIL_ADDRESS') || SUPPORT_EMAIL;
    }

    if (settingsMap.has('THEME_PRIMARY_COLOR')) themePrimary = settingsMap.get('THEME_PRIMARY_COLOR')!;
    if (settingsMap.has('THEME_BACKGROUND_COLOR')) themeBg = settingsMap.get('THEME_BACKGROUND_COLOR')!;
    if (settingsMap.has('THEME_CARD_BG')) themeCardBg = settingsMap.get('THEME_CARD_BG')!;
    if (settingsMap.has('THEME_FONT_FAMILY')) themeFontFamily = settingsMap.get('THEME_FONT_FAMILY')!;
    if (settingsMap.has('THEME_FONT_SIZE_BASE')) themeFontSize = settingsMap.get('THEME_FONT_SIZE_BASE')!;
    if (settingsMap.has('THEME_BUTTON_RADIUS')) themeButtonRadius = settingsMap.get('THEME_BUTTON_RADIUS')!;

    if (settingsMap.has('ONESIGNAL_APP_ID')) {
      oneSignalAppId = settingsMap.get('ONESIGNAL_APP_ID') || "";
    }
  } catch(e) {}

  // Construct dynamic font URL based on the user's selected font family (Shobhika is bundled locally in /fonts/, Futura pairs with Jost webfont)
  const fontUrl = themeFontFamily === 'Shobhika' 
    ? null 
    : themeFontFamily === 'Futura'
    ? 'https://fonts.googleapis.com/css2?family=Jost:wght@300;400;500;600;700;800;900&family=Outfit:wght@300;400;500;600;700;800&display=swap'
    : `https://fonts.googleapis.com/css2?family=${themeFontFamily.replace(/ /g, '+')}:wght@300;400;500;600;700;800&display=swap`;

  const dynamicFontFamilyCSS = themeFontFamily === 'Futura'
    ? "'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Outfit', 'Futura', 'Shobhika', sans-serif"
    : `"${themeFontFamily}", "Shobhika", sans-serif`;

  return (
    <html lang="en">
      <head>
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content={themePrimary} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preload" href="/fonts/Shobhika-Regular.otf" as="font" type="font/otf" crossOrigin="anonymous" />
        {fontUrl && <link href={fontUrl} rel="stylesheet" />}
        <style dangerouslySetInnerHTML={{ __html: `
          :root {
            --primary: ${themePrimary} !important;
            --background: ${themeBg} !important;
            --card-bg: ${themeCardBg} !important;
            --font-family-dynamic: ${dynamicFontFamilyCSS} !important;
            --font-size-base: ${themeFontSize} !important;
            --button-radius: ${themeButtonRadius} !important;
            --font-sanskrit: "Shobhika", "Shobhika-Full", serif !important;
            --font-futura: 'Jost', 'Segoe UI', -apple-system, BlinkMacSystemFont, 'Outfit', 'Futura', sans-serif !important;
          }
          
          body, button, input, select, textarea {
            font-family: var(--font-family-dynamic) !important;
            font-size: var(--font-size-base) !important;
          }

          body {
            background: var(--background) !important;
          }

          /* Global Enforcements */
          button, .btn, a.btn, input[type="submit"] {
            border-radius: var(--button-radius) !important;
          }
        `}} />
      </head>
      <body>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: serializeJsonLd([buildOrganizationSchema(), buildWebSiteSchema()]),
          }}
        />
        <AnalyticsTags config={analytics} />
        <GlobalPlayerProvider>
          <AnnouncementBar announcement={announcement} />
          {children}
          <SiteWidgets
            chatbotEnabled={chatbotEnabled}
            chatbotMode={chatbotMode}
            chatbotCustomEmbedCode={chatbotCustomEmbedCode}
            contactSettings={contactSettings}
          />
          <VyomaDialogHost />
          {oneSignalAppId && <OneSignalRegistry appId={oneSignalAppId} />}
          <Script id="register-sw" strategy="lazyOnload">
            {`
              if ('serviceWorker' in navigator) {
                navigator.serviceWorker.register('/sw.js').then(function(reg) {
                  console.log('Vyoma SW active');
                }).catch(function(e) {
                  console.error('SW error', e);
                });
              }
            `}
          </Script>
          <CookieConsent />
          <StaleBuildReloader />
          <Suspense fallback={null}>
            <PendingActionRunner />
            <NavHistoryTracker />
          </Suspense>
        </GlobalPlayerProvider>
      </body>
    </html>
  );
}
