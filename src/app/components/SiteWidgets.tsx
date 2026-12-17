"use client";

import dynamic from 'next/dynamic';
import { usePathname } from 'next/navigation';
import ContactWidget from './ContactWidget';
import CustomEmbedChatbot from './CustomEmbedChatbot';

// Lazy-load the chatbot so its logic does not block the first paint
const AiChatWidget = dynamic(() => import('./AiChatWidget'));

type ContactSettings = React.ComponentProps<typeof ContactWidget>['settings'];

/**
 * Site-wide chatbot / contact widgets, hidden on admin pages and on the sign-in / sign-up forms.
 *
 * Decided in the browser (usePathname) instead of in the root layout: reading the request
 * path on the server made every page render per request and blocked page caching.
 */
export default function SiteWidgets({
  chatbotEnabled,
  chatbotMode,
  chatbotCustomEmbedCode,
  contactSettings,
}: {
  chatbotEnabled: boolean;
  chatbotMode: string;
  chatbotCustomEmbedCode: string;
  contactSettings: ContactSettings;
}) {
  const pathname = usePathname() || '';
  if (pathname.startsWith('/admin')) return null;
  // Sign-in / sign-up forms: the floating button would sit on top of the form fields on phones
  if (/^\/(login|register|forgot-password|reset-password|change-password)(\/|$)/.test(pathname)) return null;

  const showContactWidget =
    contactSettings.widgetEnabled &&
    (!chatbotEnabled || chatbotMode === 'CUSTOM_EMBED');

  return (
    <>
      {chatbotEnabled && (
        chatbotMode === 'CUSTOM_EMBED'
          ? <CustomEmbedChatbot htmlCode={chatbotCustomEmbedCode} />
          : <AiChatWidget contactSettings={contactSettings} aiEnabled={true} />
      )}
      {showContactWidget && <ContactWidget settings={contactSettings} />}
    </>
  );
}
