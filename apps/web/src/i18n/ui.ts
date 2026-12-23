// Lightweight i18n dictionary. English is the source of truth; hi/es fall back to en.
export const languages = {
  en: 'English',
  hi: 'हिन्दी',
  es: 'Español',
} as const;

export const defaultLang: Lang = 'en';
export type Lang = keyof typeof languages;

/** Languages that read right-to-left (none yet; ready for Arabic/Hebrew later). */
export const rtlLangs = new Set<Lang>([]);

export const ui = {
  en: {
    'meta.title': 'Flexmywork — Log your work. Get your next job.',
    'meta.description': 'A daily work journal that quietly becomes your résumé, project portfolio and career plan. Join the early-access waitlist for product updates and the changelog.',
    'hero.eyebrow': 'coming soon',
    'hero.title1': 'Log your work.',
    'hero.title2': 'Get your next job.',
    'hero.lead': 'A 60-second daily journal that quietly becomes your résumé, portfolio and career plan.',
    'hero.scroll': 'what’s coming',
    'form.placeholder': 'you@email.com',
    'form.button': 'Join the waitlist',
    'form.micro': 'Get product updates & the changelog. No spam — unsubscribe any time.',
    'form.invalid': 'Please enter a valid email.',
    'form.adding': 'Adding you…',
    'form.ok': 'You’re on the list. We’ll be in touch. 🎉',
    'form.already': 'You’re already on the list — nice.',
    'form.error': 'Something went wrong. Please try again.',
    'form.network': 'Network error — please try again.',
    'form.soon': 'Thanks! The waitlist opens shortly — check back soon.',
    'idea.eyebrow': 'the idea',
    'idea.1.title': 'Log, don’t document',
    'idea.1.desc': 'One short note a day — worked on, learned, shipped, the impact. The habit does the work.',
    'idea.2.title': 'Résumé on tap',
    'idea.2.desc': 'Your entries become tailored résumé bullets and a portfolio — generated, not re-typed.',
    'idea.3.title': 'Plan the switch',
    'idea.3.desc': 'Track target roles, see your readiness, and get a roadmap of what to learn next.',
    'idea.4.title': 'Yours, private',
    'idea.4.desc': 'Open-source and self-hostable. Your career data stays on your account, not sold on.',
    'footer.rights': '© 2026 Flexmywork',
    'footer.unsub': 'Unsubscribe',
    'footer.oss': 'Open source',
    'nav.cta': 'Join waitlist',
  },
  hi: {
    'meta.title': 'Flexmywork — अपना काम लिखें। अगली नौकरी पाएँ।',
    'meta.description': 'एक रोज़ाना वर्क जर्नल जो चुपचाप आपका रेज़्यूमे, प्रोजेक्ट पोर्टफोलियो और करियर प्लान बन जाता है। प्रोडक्ट अपडेट और चेंजलॉग के लिए अर्ली-एक्सेस वेटलिस्ट में शामिल हों।',
    'hero.eyebrow': 'जल्द आ रहा है',
    'hero.title1': 'अपना काम लिखें।',
    'hero.title2': 'अगली नौकरी पाएँ।',
    'hero.lead': 'हर दिन 60 सेकंड का जर्नल जो चुपचाप आपका रेज़्यूमे, पोर्टफोलियो और करियर प्लान बन जाता है।',
    'hero.scroll': 'आगे क्या है',
    'form.placeholder': 'you@email.com',
    'form.button': 'वेटलिस्ट जॉइन करें',
    'form.micro': 'प्रोडक्ट अपडेट और चेंजलॉग पाएँ। कोई स्पैम नहीं — कभी भी अनसब्सक्राइब करें।',
    'form.invalid': 'कृपया एक सही ईमेल दर्ज करें।',
    'form.adding': 'जोड़ा जा रहा है…',
    'form.ok': 'आप लिस्ट में शामिल हैं। हम जल्द संपर्क करेंगे। 🎉',
    'form.already': 'आप पहले से लिस्ट में हैं — बढ़िया।',
    'form.error': 'कुछ गड़बड़ हो गई। कृपया फिर से कोशिश करें।',
    'form.network': 'नेटवर्क एरर — कृपया फिर से कोशिश करें।',
    'form.soon': 'धन्यवाद! वेटलिस्ट जल्द ही खुलेगी — जल्द वापस आएँ।',
    'idea.eyebrow': 'आइडिया',
    'idea.1.title': 'डॉक्युमेंट नहीं, बस लॉग करें',
    'idea.1.desc': 'दिन में एक छोटा नोट — क्या किया, क्या सीखा, क्या शिप किया और उसका असर। आदत बाकी काम कर देती है।',
    'idea.2.title': 'रेज़्यूमे तुरंत तैयार',
    'idea.2.desc': 'आपकी एंट्रियाँ अपने-आप टेलर्ड रेज़्यूमे बुलेट और पोर्टफोलियो बन जाती हैं — दोबारा टाइप करने की ज़रूरत नहीं।',
    'idea.3.title': 'स्विच की तैयारी',
    'idea.3.desc': 'टारगेट रोल ट्रैक करें, अपनी तैयारी देखें, और आगे क्या सीखना है उसका रोडमैप पाएँ।',
    'idea.4.title': 'आपका, निजी',
    'idea.4.desc': 'ओपन-सोर्स और सेल्फ-होस्टेबल। आपका करियर डेटा आपके अकाउंट में रहता है, बेचा नहीं जाता।',
    'footer.rights': '© 2026 Flexmywork',
    'footer.unsub': 'अनसब्सक्राइब',
    'footer.oss': 'ओपन सोर्स',
    'nav.cta': 'वेटलिस्ट जॉइन करें',
  },
  es: {
    'meta.title': 'Flexmywork — Registra tu trabajo. Consigue tu próximo empleo.',
    'meta.description': 'Un diario de trabajo diario que se convierte en tu currículum, portafolio de proyectos y plan de carrera. Únete a la lista de acceso anticipado para novedades y el changelog.',
    'hero.eyebrow': 'próximamente',
    'hero.title1': 'Registra tu trabajo.',
    'hero.title2': 'Consigue tu próximo empleo.',
    'hero.lead': 'Un diario de 60 segundos que se convierte en tu currículum, portafolio y plan de carrera.',
    'hero.scroll': 'lo que viene',
    'form.placeholder': 'tu@email.com',
    'form.button': 'Unirme a la lista',
    'form.micro': 'Recibe novedades del producto y el changelog. Sin spam — cancela cuando quieras.',
    'form.invalid': 'Introduce un correo válido.',
    'form.adding': 'Añadiéndote…',
    'form.ok': 'Estás en la lista. Te escribiremos. 🎉',
    'form.already': 'Ya estás en la lista — genial.',
    'form.error': 'Algo salió mal. Inténtalo de nuevo.',
    'form.network': 'Error de red — inténtalo de nuevo.',
    'form.soon': '¡Gracias! La lista abre pronto — vuelve en breve.',
    'idea.eyebrow': 'la idea',
    'idea.1.title': 'Registra, no documentes',
    'idea.1.desc': 'Una nota corta al día — en qué trabajaste, qué aprendiste, qué lanzaste y su impacto. El hábito hace el trabajo.',
    'idea.2.title': 'Currículum al instante',
    'idea.2.desc': 'Tus entradas se convierten en viñetas de currículum a medida y un portafolio — generados, no reescritos.',
    'idea.3.title': 'Planifica el cambio',
    'idea.3.desc': 'Sigue los puestos que buscas, mira tu preparación y recibe una hoja de ruta de qué aprender.',
    'idea.4.title': 'Tuyo, privado',
    'idea.4.desc': 'Open-source y autoalojable. Tus datos de carrera se quedan en tu cuenta, no se venden.',
    'footer.rights': '© 2026 Flexmywork',
    'footer.unsub': 'Cancelar suscripción',
    'footer.oss': 'Open source',
    'nav.cta': 'Unirme',
  },
} as const;

/** Short phrases the hero headline cycles through (teasing what's coming). */
export const heroRotations: Record<Lang, string[]> = {
  en: ['Log your work.', 'Get your next job.', 'Build your résumé.', 'Plan your switch.'],
  hi: ['अपना काम लिखें।', 'अगली नौकरी पाएँ।', 'रेज़्यूमे बनाएँ।', 'स्विच प्लान करें।'],
  es: ['Registra tu trabajo.', 'Consigue tu empleo.', 'Crea tu currículum.', 'Planifica tu cambio.'],
};

export type UIKey = keyof typeof ui['en'];

export function getLangFromUrl(url: URL): Lang {
  const seg = url.pathname.split('/')[1];
  return (seg in languages ? seg : defaultLang) as Lang;
}

export function useTranslations(lang: Lang) {
  return function t(key: UIKey): string {
    return (ui[lang] as Record<UIKey, string>)[key] ?? ui[defaultLang][key];
  };
}

/** Localized path: default locale has no prefix, others are /<lang>/… */
export function localizedPath(path: string, lang: Lang): string {
  const clean = path.replace(/^\/+/, '');
  return lang === defaultLang ? `/${clean}` : `/${lang}/${clean}`;
}
