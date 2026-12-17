'use client';

import { useEffect, useRef, useState } from 'react';
import { ApiError } from '@/lib/api-client';

/** Editing and the actions of one row of a list. */
export function useRow() {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const editButton = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  // closing the editor unmounts the focused control: go back to where it started
  useEffect(() => {
    if (wasEditing.current && !editing) editButton.current?.focus();
    wasEditing.current = editing;
  }, [editing]);

  async function run(action: () => Promise<unknown>) {
    setError(null);
    try {
      await action();
    } catch (cause) {
      setError(
        cause instanceof ApiError
          ? cause.message
          : 'Something went wrong. Please try again.',
      );
    }
  }

  return { editing, setEditing, error, editButton, run };
}
