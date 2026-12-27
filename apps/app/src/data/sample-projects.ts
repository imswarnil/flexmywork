// The made-up projects told as case studies, and the made-up companies' icons (a few plain shapes drawn
// for this, no company's logo). All of it is invented, like everyone in sample.ts.
import type { ProjectKind, ProjectResult } from './live';

export const COMPANY_ICONS: Record<string, string> = {
  'Quillmate Logistics': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAA/ElEQVR42u3YwQ2DMAwF0AzTmboFqzAOK6DOwAzMQA+RUNWmsWP/r/jgyFesRxRim/J4vkJFSVCCEjQYy3ps+1ljWQ8vqKazUbb9vFqrn1AGiSmGNKJJBRo13U8ZTEWfWm+6dMsLUpo021NX84yX0eyiqX96xFTF8Lp90wRQ38QFGa4T7hmymYhfmc1EvIfMJtZNzdinfokt7JIJrvbAMs7th3gme4NGMrk6RobJ28LCTYCeGmvCNPlAE2zqQJmQYxDEBJ7L/Cb8oOg0USZXj4k1Sv8zifWVONs3TTNBTdNk0K9pPujLFAL0aYoCuk2BQNUUC5Q/PROUoAjxBlyA82a2hTABAAAAAElFTkSuQmCC',
  'Fernhollow Health': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAABLklEQVR42u2YuxGDMBBEtxOX5pxmnFCKqqAEmrEDZgiQOEm3exoGwyghgac9ae+D78UePEC3BErrMqX59Xkf1pTmtC5DgdK65BxFshFARVWMJVHrFKgLRcgEIY2ECXyktEzwneLqkgFJaBiRECEPIxK0p4cXCRHxuiiQz77/AGjLuNua0ry/jgbKM39+Z1uwNEDFP52ZiI0luPaOYsFgYo3R2KvPFKjUQVZ2RSa4U719FBq/01R+8B7THvr8OxCqLYk7fFtU0eR7g0N2I158hoHjKHTZYG/U6o1iNQOctZFRQPtfD8mS56CA4grLOwJpe4HLAXVce6H7CYxxmEiyCVpQq+QH4kUqpiBqxkgyhQw93UyBU9heJru4k42FG+272pqJ59T8APmZ5D9A7PMDBhLivCpI5H8AAAAASUVORK5CYII=',
  'Mossgate Systems': 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAADAAAAAwCAIAAADYYG7QAAAAc0lEQVR42u3Yuw3AIAxFUZp0dEQpmIkZ2IVt2CB7ZQImAPGzZIUrvdo6lYtr7sermgEECBAgxaAYnNBmQDG4772E1jABAgRIHSgn2/9vcrLioPZbWz8CCBAgQIAAAQIECNBfQLXYMFoztsUG+hAgQIBOBRWNCXeoJJ7tvwAAAABJRU5ErkJggg==',
};
export const COMPANY_SITES: Record<string, string> = { 'Quillmate Logistics': 'https://quillmate.example', 'Fernhollow Health': 'https://fernhollow.example', 'Mossgate Systems': 'https://mossgate.example' };

export type Story = { kind?: ProjectKind; problem?: string; features?: string[]; /** What she did on it. */ did?: string[]; learned?: string; results?: ({ label: string } & Partial<ProjectResult>)[]; captions?: string[]; links?: { label: string; url: string }[]; start?: string };
/** By the project's name in sample.ts. `captions` also says how many pictures it has. */
export const STORIES: Record<string, Story> = {
  'Postgres 16 migration': {
    problem: 'The old database server was near the end of its support, and every service wrote to it. Nobody wanted a night of downtime.',
    did: ['Wrote the plan and the runbook', 'Moved the tables one by one, the largest last', 'Backfilled 40 million rows and checked every table'],
    features: ['Writes go to both servers during the move', 'Backfill in small batches that can be stopped', 'A checksum for every table', 'A runbook with a way back at each step'],
    results: [{ label: 'Rows moved', value: '40 million' }, { label: 'Tables that did not match', value: '0', how: 'A checksum for every table' }],
    learned: 'The checks took longer to write than the move itself, and they were the part that let everyone sleep.', captions: ['The order of the move, table by table', 'Rows checked against rows copied', 'The way back at each step'],
  },
  'Tracking API': {
    problem: 'Customers asked the API for every shipment again and again, because nothing told them when one had changed.',
    did: ['Designed and built the webhooks', 'Found the slow query behind the shipment list', 'Reviewed the work of the rest of the team'],
    features: ['Signed webhooks with retries', 'Rate limits for each customer', 'Idempotency keys, so a retry never makes a second shipment', 'A shipment list that answers fast'],
    learned: 'A clear error message saves more support time than a clever retry.', captions: ['One shipment, from order to door', 'A webhook with its signature'],
    links: [{ label: 'Webhook docs', url: 'https://docs.example.com/webhook-docs' }, { label: 'Shipment list fix', url: 'https://docs.example.com/shipment-list-fix' }],
  },
  Pagewatch: {
    kind: 'open-source', problem: 'I ran a few small sites and heard they were down from the people using them.',
    did: ['Wrote it in Go, evenings and weekends', 'Published version 0.4 with a status page', 'Answers every question people open'],
    features: ['Checks on a schedule', 'A status page made of plain files', 'Alerts by webhook'], learned: 'Go, and how much of an open-source project is answering questions kindly.',
    results: [{ label: 'Sites watched', value: '9', how: 'My own and those of three friends' }],
    captions: ['The status page', 'One check, as it runs', 'An alert'], links: [{ label: '', url: 'https://github.com/example/pagewatch' }, { label: 'Live demo', url: 'https://pagewatch.example' }], start: '2025-09',
  },
  'Queue Notes': { kind: 'study', learned: 'Writing an example that runs shows what you did not understand.', links: [{ label: '', url: 'https://queue-notes.example' }] },
  Learning: { kind: 'study' },
};
