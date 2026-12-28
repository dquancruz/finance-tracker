'use client';

import { useId, useRef, useState } from 'react';
import { SYSTEM_CATEGORIES } from '@finance-tracker/shared';
import { useDropdownDismiss } from '@/lib/hooks/use-dropdown-dismiss';
import { useDropdownKeyboard } from '@/lib/hooks/use-dropdown-keyboard';

const CATEGORY_EMOJIS = [
  ...new Set(SYSTEM_CATEGORIES.map((category) => category.icon)),
];

const EXTRA_EMOJIS = [
  '🏷️', '💰', '💳', '🏦', '📱', '☕', '🍕', '🎮', '🎵', '🏋️',
  '🐾', '🌿', '🎁', '🔧', '👕', '💊', '🚌', '⛽', '📺', '🧾',
];

export const EMOJI_OPTIONS = [...new Set([...CATEGORY_EMOJIS, ...EXTRA_EMOJIS])];

interface EmojiPickerProps {
  id: string;
  value: string;
  onChange: (emoji: string) => void;
}

export function EmojiPicker({ id, value, onChange }: EmojiPickerProps) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const listId = useId();

  const { activeIndex, handleKeyDown, resetIndex } = useDropdownKeyboard({
    itemCount: EMOJI_OPTIONS.length,
    enabled: open,
    onClose: () => setOpen(false),
    onSelect: (index) => {
      const emoji = EMOJI_OPTIONS[index];
      if (emoji) {
        onChange(emoji);
        setOpen(false);
      }
    },
    getOptionLabel: (index) => EMOJI_OPTIONS[index] ?? '',
  });

  useDropdownDismiss(open, rootRef, () => setOpen(false));

  return (
    <div ref={rootRef} className="relative">
      <label htmlFor={id} className="block text-xs font-medium text-foreground">
        Icon
      </label>
      <button
        id={id}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        onClick={() => {
          setOpen((current) => {
            if (!current) resetIndex();
            return !current;
          });
        }}
        onKeyDown={(event) => {
          if (!open && (event.key === 'ArrowDown' || event.key === 'ArrowUp')) {
            event.preventDefault();
            setOpen(true);
            resetIndex();
            return;
          }
          handleKeyDown(event);
        }}
        className="mt-1 flex h-10 w-full items-center justify-center gap-2 rounded-lg border border-input bg-surface px-3 text-lg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <span aria-hidden="true">{value || '🏷️'}</span>
        <span className="text-xs font-medium text-muted-foreground">
          Choose emoji
        </span>
      </button>

      {open && (
        <ul
          id={listId}
          role="listbox"
          aria-label="Category emoji"
          className="absolute left-0 z-20 mt-1 grid max-h-48 w-full grid-cols-6 gap-1 overflow-y-auto rounded-lg border border-border bg-surface p-2 shadow-lg"
        >
          {EMOJI_OPTIONS.map((emoji, index) => {
            const selected = emoji === value;
            return (
              <li key={emoji} role="presentation">
                <button
                  type="button"
                  role="option"
                  aria-selected={selected}
                  onClick={() => {
                    onChange(emoji);
                    setOpen(false);
                  }}
                  className={`flex h-9 w-full items-center justify-center rounded-md text-lg transition-colors hover:bg-surface-muted focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary ${
                    activeIndex === index || selected
                      ? 'bg-primary-muted ring-1 ring-primary/40'
                      : ''
                  }`}
                >
                  {emoji}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
