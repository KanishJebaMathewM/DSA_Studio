export function PetDialogue({ message }: { message: string }) {
  return (
    <div className="relative rounded-2xl border border-amber-200/90 bg-amber-50 px-3.5 py-2.5 text-center text-sm font-medium leading-snug text-amber-950 shadow-2xs dark:border-amber-400/30 dark:bg-[#2b2319] dark:text-amber-100">
      <span
        aria-hidden="true"
        className="absolute -top-[7px] left-1/2 size-3 -translate-x-1/2 rotate-45 border-l border-t border-amber-200/90 bg-amber-50 dark:border-amber-400/30 dark:bg-[#2b2319]"
      />
      <p className="relative">{message}</p>
    </div>
  );
}
