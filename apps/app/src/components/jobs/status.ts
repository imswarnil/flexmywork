// The five places a job can be, their words and colours.
import { Brand } from '@/constants/theme';
import type { JobStatus } from '@/data/live';

export const STATUS: Record<JobStatus, { label: string; color: string }> = {
  saved: { label: 'Saved', color: '#8a8d95' }, applied: { label: 'Applied', color: Brand.sun }, interview: { label: 'Interview', color: Brand.orange },
  offer: { label: 'Offer', color: Brand.teal }, closed: { label: 'Closed', color: '#5d616b' },
};
