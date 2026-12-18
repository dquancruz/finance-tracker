export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-400"
    >
      {message}
    </div>
  );
}

export const CANCEL =
  'min-h-11 rounded-lg px-4 py-2 text-sm text-zinc-500 hover:bg-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500 dark:text-zinc-400 dark:hover:bg-zinc-800';

export const CARD_NOTE =
  'Paying an installment charges it to the card, as on its statement, so what you owe on it goes up. When you pay the card itself, record a transfer to it in Movements.';
