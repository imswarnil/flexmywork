// The browser extension (apps/extension): what it takes from the app, where it may fill, and which field gets what.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import '../../extension/packet.js';
import '../../extension/match.js';
import { SENSITIVE } from '../../../services/app/src/check.mjs';
import { boardOf } from '../../../services/app/src/boards.mjs';
import { fillsAlone } from '../src/data/apply-fields.ts';

const { checkPacket, samePlace, formOf, known, matchField, valueOf, pickOf } = globalThis.FMW;
const UUID = '01234567-89ab-cdef-0123-456789abcdef';
const good = { v: 1, url: 'https://jobs.lever.co/example/' + UUID, title: 'Engineer', company: 'Example', fields: { firstName: 'Ada', email: 'ada@example.com' }, answers: [{ q: 'Why us?', a: 'Maps.' }], file: { name: 'Ada.docx', type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', data: 'QUJD' } };
const manifest = JSON.parse(readFileSync(new URL('../../extension/manifest.json', import.meta.url), 'utf8'));

test('a packet with anything unexpected in it is refused whole', () => {
  assert.deepEqual(checkPacket(good), good);
  assert.equal(checkPacket({ ...good, file: null }).file, null);
  for (const bad of [null, 'x', [], { ...good, v: 2 }, { ...good, more: 1 }, { ...good, url: 'http://jobs.lever.co/a' }, { ...good, url: 'javascript:alert(1)' }, { ...good, url: 'https://a:b@jobs.lever.co/a' }, { ...good, fields: { gender: 'x' } }, { ...good, fields: { email: 5 } },
    { ...good, fields: { email: 'a'.repeat(161) } }, { ...good, answers: [{ q: 'a', a: 'b', c: 1 }] }, { ...good, answers: Array(31).fill({ q: 'a', a: 'b' }) }, { ...good, file: { ...good.file, name: '../a.docx' } }, { ...good, file: { ...good.file, name: 'a.exe' } },
    { ...good, file: { ...good.file, type: 'text/html' } }, { ...good, file: { ...good.file, data: '<script>' } }]) assert.equal(checkPacket(bad), null, JSON.stringify(bad)?.slice(0, 120));
});

test('only the page of the job itself is filled', () => {
  const job = good.url;
  for (const yes of [job, `${job}/apply`, `${job}/apply?x=1#y`]) assert.ok(samePlace(job, yes), yes);
  for (const no of ['https://jobs.lever.co/other/' + UUID, 'https://jobs.lever.co.evil.example/example/' + UUID, 'http://jobs.lever.co/example/' + UUID, 'https://evil.example/jobs.lever.co/example', 'https://jobs.ashbyhq.com/example', '', 'about:blank']) assert.ok(!samePlace(job, no), no);
  assert.ok(samePlace('https://jobs.smartrecruiters.com/Example/123', 'https://jobs.smartrecruiters.com/oneclick-ui/company/Example/publication/1'));
  assert.ok(!samePlace('https://jobs.smartrecruiters.com/Example/123', 'https://jobs.smartrecruiters.com/oneclick-ui/company/Other/publication/1'));
  assert.ok(samePlace('https://careers.example.com/jobs/1', 'https://careers.example.com/apply/1'));
  assert.ok(!samePlace('https://careers.example.com/jobs/1', 'https://example.com/apply/1'));
});

test('the page of the form, and the systems of the manifest are the ones the app reads', () => {
  assert.equal(formOf(good.url), `${good.url}/apply`);
  assert.equal(formOf(`${good.url}/apply`), `${good.url}/apply`);
  assert.equal(formOf(`https://jobs.ashbyhq.com/example/${UUID}`), `https://jobs.ashbyhq.com/example/${UUID}/application`);
  assert.equal(formOf('https://apply.workable.com/example/j/ABC123/'), 'https://apply.workable.com/example/j/ABC123/apply/');
  assert.equal(formOf('https://example.recruitee.com/o/engineer'), 'https://example.recruitee.com/o/engineer/c/new');
  assert.equal(formOf('https://careers.example.com/1'), 'https://careers.example.com/1');
  // many companies have Greenhouse send a posting on to their own site: the form alone is asked for
  for (const at of ['job-boards', 'boards']) assert.equal(formOf(`https://${at}.greenhouse.io/example/jobs/12?gh_src=x`), 'https://job-boards.greenhouse.io/embed/job_app?for=example&token=12');
  assert.equal(formOf('https://boards.eu.greenhouse.io/example/jobs/12'), 'https://job-boards.eu.greenhouse.io/embed/job_app?for=example&token=12');
  assert.equal(formOf('https://jobs.smartrecruiters.com/Example/123-engineer'), 'https://jobs.smartrecruiters.com/Example/123-engineer?oga=true');
  for (const u of ['https://job-boards.greenhouse.io/example/jobs/1', 'https://boards.greenhouse.io/example/jobs/1', good.url, 'https://jobs.smartrecruiters.com/Example/1']) assert.ok(samePlace(u, formOf(u)), u);
  assert.ok(!samePlace('https://boards.greenhouse.io/example/jobs/1', 'https://job-boards.greenhouse.io/embed/job_app?for=other&token=1'));
  assert.ok(!samePlace('https://boards.greenhouse.io/example/jobs/1', 'https://job-boards.greenhouse.io/embed/job_app?token=1'));
  for (const m of manifest.host_permissions.slice(1)) { const at = m.replace('*.', 'example.').replace('/*', '/example'); assert.ok(known(at), at); assert.ok(fillsAlone(at), at); assert.ok(boardOf(at), at); }
  for (const u of ['https://careers.example.com/x', 'https://app.recruitee.com/x', 'https://jobs.lever.co.evil.example/a']) assert.equal(fillsAlone(u), known(u), u);
  assert.ok(!known('https://careers.example.com/x')); assert.ok(!known('https://app.recruitee.com/x'));
});

test('the extension asks for little: no page of its own choosing, no code from elsewhere, one app', () => {
  assert.deepEqual(manifest.permissions, ['storage', 'scripting', 'activeTab', 'alarms']);
  assert.deepEqual(manifest.content_scripts.map((c) => c.matches), [['https://app.flexmywork.com/*']]);
  assert.equal(manifest.host_permissions[0], 'https://app.flexmywork.com/*');   // where it already listens: so that open tabs hear of it at once
  assert.ok(manifest.host_permissions.slice(1).every((h) => /^https:\/\/(\*\.recruitee\.com|[a-z.-]+)\/\*$/.test(h)));
  assert.equal(manifest.externally_connectable, undefined);
  const code = ['background', 'bridge', 'fill', 'match', 'packet', 'page', 'popup'].map((f) => readFileSync(new URL(`../../extension/${f}.js`, import.meta.url), 'utf8')).join('\n');
  for (const never of [/\.submit\(/, /requestSubmit/, /\.click\(/, /\beval\(/, /new Function/, /innerHTML/, /\bfetch\(/, /XMLHttpRequest/, /storage\.(local|sync)/]) assert.doesNotMatch(code, never);
});

test('each field gets what it asks for', () => {
  const at = (label, type = 'text', more = {}) => matchField({ type, label, ...more }).key;
  for (const [label, key] of [['First Name *', 'firstName'], ['Given name', 'firstName'], ['Surname', 'lastName'], ['Full name', 'fullName'], ['Name', 'fullName'], ['Your name', 'fullName'], ['Email address', 'email'], ['E-mail', 'email'], ['Mobile number', 'phone'], ['LinkedIn Profile URL', 'linkedin'],
    ['GitHub URL', 'github'], ['Portfolio / personal website', 'website'], ['Current location', 'location'], ['City', 'city'], ['Country', 'country'], ['What is your notice period?', 'notice'], ['How soon can you join?', 'notice'], ['Current CTC', 'payNow'], ['Expected CTC', 'payWanted'], ['What are your salary expectations?', 'payWanted'],
    ['Expected annual salary', 'payWanted'], ['Desired compensation', 'payWanted'], ['Are you willing to relocate?', 'relocate'], ['Do you have the right to work in the UK?', 'permission'],
    ['Current company name', 'nowCompany'], ['Who is your current or previous employer?*', 'nowCompany'], ['What is your current or previous job title?*', 'nowTitle'], ['Github profile', 'github']]) assert.equal(at(label), key, label);
  assert.equal(at('Resume/CV', 'file'), 'file'); assert.equal(at('Cover letter', 'file'), undefined);
  assert.equal(at('', 'text', { name: 'job_application[first_name]' }), 'firstName'); assert.equal(at('', 'text', { autocomplete: 'section-a family-name' }), 'lastName');
});

test('what is not sure, private or a consent is left alone', () => {
  const why = (label, type = 'text', more = {}) => matchField({ type, label, ...more }).why;
  for (const l of ['Gender', 'Race / Ethnicity', 'Are you Hispanic or Latino?', 'Disability status', 'Veteran status', 'Have you ever been convicted of a felony?', 'Date of birth', 'Passport number', 'Pronouns', 'PAN card number', 'Password']) assert.equal(why(l), 'sensitive', l);
  assert.equal(why('Anything', 'text', { name: 'candidate[gender]' }), 'sensitive');
  for (const l of ['Name of your referrer', 'Reference email', 'Emergency contact phone', 'Why are you leaving your current company?', 'Company', 'Hiring manager name', 'University name', 'Middle name', 'How did you hear about us?', 'Tell us about a time you emailed a customer who was unhappy with the name we gave a product in their own country']) assert.equal(why(l), 'unknown', l);
  assert.equal(why('I agree to the privacy policy', 'text'), 'consent'); assert.equal(why('Password', 'password'), 'type'); assert.equal(why('I agree', 'checkbox'), 'type'); assert.equal(why('Enter the captcha'), 'off');
  for (const l of ['Do you need relocation assistance?', 'Will you require sponsorship?', 'Will you require us to sponsor you for a work permit?']) assert.equal(why(l, 'select'), 'unknown', l);
  assert.equal(why('Are you authorized to work in India?', 'select'), 'unknown');
  assert.equal(why('Are you open to relocation?', 'radio'), 'unknown');
  assert.equal(why('If located in the US, in what city and state do you reside?'), 'unknown');
  assert.equal(why('Share 2 to 3 of your open-source contributions with links (GitHub pull requests are fine)', 'textarea'), 'unknown');
  assert.equal(why('Will you now or in the future require us to sponsor you for a work visa?'), 'unknown');
  assert.equal(why('Autofill from resume. Upload your resume here', 'file'), 'off');
});

test('an answer they saved is used for the same question, and for no other', () => {
  const saved = [{ q: 'Are you authorized to work in India?', a: 'Yes' }, { q: 'What is your gender?', a: 'x' }];
  assert.deepEqual(matchField({ type: 'select', label: 'Are you authorized to work in India? *' }, saved), { answer: 'Yes' });
  assert.notEqual(matchField({ type: 'select', label: 'Are you authorized to work in Germany?' }, saved).answer, 'Yes');
  assert.notEqual(matchField({ type: 'select', label: 'Are you not authorized to work in India?' }, saved).answer, 'Yes');
  assert.equal(matchField({ type: 'text', label: 'What is your gender?' }, saved).why, 'sensitive');
  assert.equal(pickOf(['Select', 'Yes', 'No'], 'yes'), 1); assert.equal(pickOf(['Yes, now', 'No'], 'Yes'), -1);
  assert.equal(valueOf({ key: 'fullName' }, { firstName: 'Ada', lastName: 'Example' }), 'Ada Example'); assert.equal(valueOf({ key: 'location' }, { city: 'Pune' }), 'Pune'); assert.equal(valueOf({ key: 'phone' }, {}), '');
});

test('the line about what is never kept is the same on the server and in the extension', () => {
  assert.equal(globalThis.FMW.SENSITIVE.source, SENSITIVE.source);
});

test('what the app hands over is what the extension takes', async () => {
  const { packetOf, suggested, safeName, filledRows } = await import('../src/data/apply-fields.ts');
  const a = suggested({ name: 'Ada Maria Example', place: 'Pune, India', links: ['ada.example', 'https://github.com/ada-example', 'linkedin.com/in/ada-example'] }, 'ada@example.com');
  assert.deepEqual([a.firstName, a.lastName, a.city, a.country, a.website, a.github, a.linkedin, a.phone], ['Ada Maria', 'Example', 'Pune', 'India', 'ada.example', 'https://github.com/ada-example', 'linkedin.com/in/ada-example', '']);
  assert.equal(suggested({ name: 'Ada' }, '').lastName, '');
  assert.ok(filledRows(a).every((r) => r.value));
  for (const name of ['Ada Example, Résumé / 2026', '../..', '', 'x'.repeat(300)]) {
    const p = packetOf({ title: 'Engineer', company: 'Example', url: good.url }, { ...a, answers: [{ q: 'Why?', a: 'Because.\nReally.', id: 'x' }] }, { ...good.file, name: safeName(name, 'docx') });
    assert.ok(checkPacket(p), JSON.stringify(p).slice(0, 200));
  }
});
