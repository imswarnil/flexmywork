// Where the resume is kept right now, in a few words. Used on wide windows and on phones.
import type { ResumeState } from '@/data/resume-doc';

export function savedLine(live: boolean, state: ResumeState): { icon: 'info' | 'check' | 'more-horizontal' | 'cloud' | 'cloud-off' | 'alert-circle'; text: string; retry?: boolean } {
  if (!live) return { icon: 'info', text: 'Guest, kept until you reload' };
  if (state.conflict) return { icon: 'alert-circle', text: 'Changed somewhere else' };
  switch (state.sync) {
    case 'loading': return { icon: 'more-horizontal', text: 'Reading your account' };
    case 'waiting': case 'saving': return { icon: 'more-horizontal', text: 'Saving' };
    case 'saved': return { icon: 'cloud', text: 'Saved' };
    case 'offline': return { icon: 'cloud-off', text: 'Saved on this device, will be sent later', retry: true };
    case 'error': return { icon: 'alert-circle', text: `Saved on this device only. ${state.note || 'Your account did not take it.'}`, retry: true };
    default: return { icon: state.saved ? 'check' : 'more-horizontal', text: state.saved ? 'Saved on this device' : 'Saving' };
  }
}
