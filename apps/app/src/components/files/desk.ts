// The pointer and the keyboard on the Documents page. Phones have neither: there a tap opens and a
// long press picks, which the items do themselves. The browser's version is `desk.web.ts`.
import type { ComponentRef, RefObject } from 'react';
import type { View } from 'react-native';

export type Point = { x: number; y: number; w: number; h: number };
export type DeskEvents = {
  /** Off while the page is not on screen or a panel is open over it. */
  on: boolean;
  selected: string[];
  /** A click on one: `flip` with cmd or ctrl, `span` with shift, `touch` from a finger. */
  onClick: (key: string, how: { flip: boolean; span: boolean; touch: boolean }) => void;
  onOpen: (key: string) => void;
  /** A finger held on one. */
  onHold: (key: string) => void;
  onBox: (keys: string[]) => void;
  onClear: () => void;
  can: (keys: string[], into: string) => boolean;
  liftText: (keys: string[]) => string;
  onMove: (keys: string[], into: string) => void;
  /** Files are held over the page; `into` is the folder under them, or null for the page itself. */
  onHover: (over: { into: string | null } | null) => void;
  onFiles: (files: File[], into: string | null, folders: number) => void;
  onMenu: (key: string | null, at: Point) => void;
  onKey: (what: 'open' | 'rename' | 'remove' | 'all' | 'undo' | 'escape') => void;
  onStep: (key: string, extend: boolean) => void;
};
export function useDesk(_root: RefObject<ComponentRef<typeof View> | null>, _events: DeskEvents) {}
export function focusKey(_key: string) {}
