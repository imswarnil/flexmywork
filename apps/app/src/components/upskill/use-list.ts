// The list behind the Upskill page: what is there, what we suggest, and saving with a plain line when it fails.
import { lineOf, useLoad } from '@/data/use-load';
import { useUpskill, type UpskillDraft, type UpskillItem } from '@/data/upskill';

export function useUpskillList() {
  const upskill = useUpskill();
  const list = useLoad(() => upskill.list()), next = useLoad(() => upskill.ideas());
  const again = () => { upskill.list().then(list.setData, () => {}); next.reload(); };
  return {
    items: list.data ?? [], loading: list.loading && !list.data, failed: list.data ? null : list.error, reload: () => { list.reload(); next.reload(); },
    ideas: next.data?.ideas ?? [], basis: next.data?.basis, thinking: next.loading && !next.data, unread: next.data ? null : next.error,
    /** The saved item, or a line that says why it was not saved. */
    save: async (d: UpskillDraft): Promise<UpskillItem | string> => {
      try {
        const one = await upskill.save(d);
        list.setData((all) => (all?.some((x) => x.id === one.id) ? all.map((x) => (x.id === one.id ? one : x)) : [one, ...(all ?? [])]));
        if (!d.id || d.status || d.name) again();
        return one;
      } catch (e) { return lineOf(e); }
    },
    remove: async (id: string): Promise<string | null> => { try { await upskill.remove(id); again(); return null; } catch (e) { return lineOf(e); } },
  };
}
export type UpskillList = ReturnType<typeof useUpskillList>;
