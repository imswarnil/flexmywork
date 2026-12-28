// "What a program reads": the resume as an applicant system gets it, words only, in reading order, with the things such a
// system looks for first. It is the same text as the plain text file, so there is nothing to believe: it is shown.
import { useState } from 'react';

import { Icon } from '@/components/icon';
import { readBy } from '@/data/resume-advice';
import { toText, type Doc } from '@/data/resume-doc';
import { layoutOf } from '@/data/resume-layout';

import { Btn, IconBtn } from './parts';
import { Window } from './window';

export function Reader({ doc, onClose }: { doc: Doc; onClose: () => void }) {
  const text = toText(doc), found = readBy(doc), plain = layoutOf(doc.design).plain, [said, setSaid] = useState('Copy the text');
  const copy = async () => { try { await navigator.clipboard.writeText(text); setSaid('Copied'); } catch { setSaid('Could not copy'); } };
  return (
    <Window label="What a program reads" onClose={onClose} className="rd">
      <header><h2>What a program reads</h2><IconBtn icon="x" label="Close" onPress={onClose} /></header>
      <p>Many companies put a resume through a program first. It sees words, in this order, and none of the design.</p>
      <ul>{found.map((f) => <li key={f.what} className={f.ok ? undefined : 'is-low'}><Icon name={f.ok ? 'check' : 'alert-triangle'} size={14} color="currentColor" /><b>{f.what}</b><span>{f.says}</span></li>)}</ul>
      {!plain && <p className="ed-warn">Your page has two columns or a designed layout. Most programs read it as below, some mix the columns up. For an online form, send the Word file or take a plain template.</p>}
      <pre tabIndex={0} aria-label="The words of your resume">{text}</pre>
      <footer><Btn icon="copy" onPress={() => void copy()}>{said}</Btn><Btn main onPress={onClose}>Close</Btn></footer>
    </Window>
  );
}
