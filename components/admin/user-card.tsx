import { Avatar } from "./avatar";

/** Karta přihlášeného uživatele v levém panelu: avatar, jméno, role. */
export function UserCard({ name, roleLabel }: { name: string; roleLabel: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl bg-canvas p-4">
      <Avatar name={name} />
      <div className="min-w-0">
        <p className="truncate text-[15px] font-semibold text-ink">{name}</p>
        <p className="truncate text-[13px] text-muted">{roleLabel}</p>
      </div>
    </div>
  );
}
