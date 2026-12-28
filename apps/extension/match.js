// Which of the person's details a field of a form asks for. Decided from the words around the field (its label, name and
// autocomplete), by fixed rules. When it is not sure it says nothing and the field stays empty: a wrong answer in somebody's
// name is worse than a missing one. No browser calls, so that the tests can run it.
(() => {
  const FMW = (globalThis.FMW ??= {});
  // Never filled, whatever was saved. The server refuses to keep such an answer by the same line (services/app/src/check.mjs, SENSITIVE).
  const SENSITIVE = /\b(gender|sex|sexual|pronouns?|transgender|lgbt\w*|race|racial|ethnic\w*|hispanic|latin[oax]|caste|religio\w*|disab\w*|veterans?|marital|pregnan\w*|health|medical|criminal|convict\w*|felony|arrest\w*|date of birth|birth ?date|dob|age|social security|ssn|passport|aadhaa?r|pan (card|number)|national id\w*|tax id\w*|driver'?s? licen[cs]e|bank|iban|card number|password|passcode)\b/i;
  const OFF = /\b(captcha|recaptcha|hcaptcha|turnstile|honeypot|verification code|security code|one[- ]time code)\b/i;
  const CONSENT = /\b(i (agree|accept|consent|confirm|acknowledge|certify|have read)|privacy (policy|notice)|terms (of|and)|consent|gdpr|data protection|marketing|newsletter|signature|sign here)\b/i;
  const OTHERS = /\b(refer\w*|references?|emergency|managers?|supervisor|recruiter|spouse|parents?|father|mother|school|university|college|company|companies|employers?|organi[sz]ation|middle|maiden|friend|contact person|how did you)\b/i;
  const IMPORT = /\b(auto ?fill\w*|import|parse)\b/i;   // "upload your resume and we fill this in": theirs would write over ours
  const TYPES = ['text', 'email', 'tel', 'url', 'textarea', 'select', 'radio', 'file', 'number', 'search', ''];

  // job_application[first_name] and firstName both read "first name"
  const words = (v) => String(v || '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_[\]./:*()?!,"-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
  const AUTO = { 'given-name': 'firstName', 'family-name': 'lastName', name: 'fullName', email: 'email', tel: 'phone', 'tel-national': 'phone', 'address-level2': 'city', 'country-name': 'country', country: 'country' };
  const RULES = [
    ['nowCompany', /^(who is |what is |what s )?(your )?(the )?(name of )?(your )?(current|present|most recent|latest)( or (previous|most recent|last))? (company|employer|organi[sz]ation)( name)?$/],
    ['nowTitle', /^(what is |what s )?(your )?(current|present|most recent|latest)( or (previous|most recent|last))? (job title|title|role|position|designation)$/],
    ['linkedin', /\blinked ?in\b/], ['github', /\bgit ?hub\b/],
    ['payNow', /\b(current|present|existing|last)\b.*\b(ctc|salary|compensation|pay|package)\b/],
    ['payWanted', /\b(ctc|salary|compensation|pay|remuneration|package)\b.*\b(expect\w*|desired|requirements?|wanted|target)\b|\b(expect\w*|desired|target)\b.*\b(ctc|salary|compensation|pay|remuneration|package)\b/],
    ['notice', /\bnotice period\b|\b(how soon|when)\b.*\b(start|join)\b|\bearliest (start|joining)\b|\bavailability to (start|join)\b/],
    ['relocate', /\b(willing|open|able|happy|ready)\b.*\brelocat\w*\b(?!.*\b(help|assist\w*|support|package)\b)/],
    ['permission', /^(?!.*\bsponsor)(?=.*\S).*\b(work (permit|authori[sz]ation|visa)|right to work|visa status|authori[sz]ed to work)\b/],
    ['email', /\be ?mail\b/], ['phone', /\b(phone|mobile|telephone|cell|whatsapp)\b/],
    ['firstName', /\b(first|given|fore) ?names?\b/], ['lastName', /\b(last|family|sur) ?names?\b/],
    ['fullName', /^(your |candidate |applicant |legal )?(full |legal |complete )?name( required)?$|\bfull (legal )?name\b|^first (and|&) last name\b/],
    ['website', /\b(website|portfolio|personal (site|page|url)|blog|web page)\b/],
    ['location', /\b(current |your )?location\b|\bwhere (are you|do you) (based|located|live)\b|\bcity (and|state|country)\b/],
    ['city', /\bcity\b|\btown\b/], ['country', /\bcountry\b/],
  ];
  const SHORT = 90;   // a name or a phone number is asked in a few words; in a long question the same word means something else
  const PLAIN = ['firstName', 'lastName', 'fullName', 'email', 'phone', 'city', 'country', 'location', 'website'];
  const RESUME = /\b(resume|résumé|cv|curriculum vitae)\b/i;

  const LITTLE = new Set('a an the you your are is do does did to of for in on and or we us our please this that with will would have has be i my me at it as any if required optional'.split(' '));
  const said = (v) => new Set(words(v).split(' ').filter((w) => w && !LITTLE.has(w)));
  /** The same question: the same words that carry meaning. One word more or less ("not", another country) and it is another question. */
  function same(a, b) { const x = said(a), y = said(b); return x.size > 0 && x.size === y.size && [...x].every((w) => y.has(w)); }

  /** `field`: { type, label, name, id, autocomplete, placeholder }. Answers { why } when it is left alone, { key } or { answer }. */
  function matchField(field, answers = []) {
    const type = String(field.type || '').toLowerCase(), label = words(field.label), about = [label, words(field.name), words(field.id), words(field.placeholder)].filter(Boolean).join(' | ');
    if (!TYPES.includes(type)) return { why: 'type' };
    if (SENSITIVE.test(about)) return { why: 'sensitive' };
    if (OFF.test(about)) return { why: 'off' };
    if (CONSENT.test(label)) return { why: 'consent' };
    if (type === 'file' && IMPORT.test(label)) return { why: 'off' };
    if (type === 'file') return RESUME.test(`${label} | ${words(field.name)} | ${words(field.id)}`) && !/\bcover\b/.test(label) ? { key: 'file' } : { why: 'unknown' };
    if (label) {   // an answer they wrote themselves for this very question comes first
      const own = answers.find((x) => same(x.q, field.label));
      if (own) return { answer: own.a };
    }
    if (type === 'radio') return { why: 'unknown' };   // a choice is only made by an answer they saved for it
    const auto = AUTO[String(field.autocomplete || '').toLowerCase().split(' ').pop()];
    if (auto && !OTHERS.test(label)) return { key: auto };
    // the label is what a person reads, so it decides; the name in the code only when there is no label
    for (const said of [label, label ? '' : words(field.placeholder), label ? '' : words(field.name) || words(field.id)]) {
      if (!said) continue;
      for (const [key, re] of RULES) if (re.test(said)) {
        if (PLAIN.includes(key) && (said.length > SHORT || /^if\b/.test(said) || (OTHERS.test(said) && key !== 'website'))) return { why: 'unknown' };
        if (['linkedin', 'github'].includes(key) && said.length > 60) return { why: 'unknown' };   // a question about their work there, not the address
        // yes or no to one country says nothing about another: only a saved answer to that question picks from a list
        if (key === 'permission' && type === 'select') return { why: 'unknown' };
        return { key };
      }
      if (type === 'email' && !OTHERS.test(said)) return { key: 'email' };
      if (type === 'tel' && !OTHERS.test(said)) return { key: 'phone' };
      break;
    }
    return { why: 'unknown' };
  }

  /** The value for a field, or "" when there is none. City and country make a location, first and last a full name. */
  function valueOf(m, f) {
    if (m.answer) return m.answer;
    if (m.key === 'fullName') return f.fullName || [f.firstName, f.lastName].filter(Boolean).join(' ');
    if (m.key === 'location') return f.location || [f.city, f.country].filter(Boolean).join(', ');
    return f[m.key] || '';
  }
  /** Which of a list's choices says the same as the answer: its place, or -1. Only the same words count, never "nearly". */
  const pickOf = (choices, value) => { const v = words(value); return v ? choices.findIndex((c) => words(c) === v) : -1; };

  Object.assign(FMW, { SENSITIVE, CONSENT, RESUME, matchField, valueOf, pickOf, same, words });
})();
