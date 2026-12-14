"use client";

import { useState } from "react";
import { ArrowRight, Loader2 } from "lucide-react";
import { Avatar } from "@/components/ui/display";
import { send, useAction } from "@/lib/client";

export interface Persona {
  id: string;
  name: string;
  role: string;
  href: string;
}

/** The demo has no passwords: pick who to be. */
export function Personas({ people }: { people: Persona[] }) {
  const { run } = useAction();
  const [entering, setEntering] = useState<string | null>(null);
  const enter = async (person: Persona) => {
    setEntering(person.id);
    if (await run(() => send("POST", "/api/demo/login", { userId: person.id }))) window.location.assign(person.href);
    else setEntering(null);
  };
  return (
    <>
      <ul className="-mx-3 space-y-1">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="button"
              disabled={entering !== null}
              onClick={() => void enter(person)}
              className="group flex w-full items-center gap-3.5 rounded-xl px-3 py-3 text-left transition-colors hover:bg-sunken disabled:opacity-60"
            >
              <Avatar name={person.name} className="size-11 bg-marigold text-sm text-forest" />
              <span className="min-w-0 flex-1">
                <span className="block text-base font-bold">{person.name}</span>
                <span className="block text-soft">{person.role}</span>
              </span>
              {entering === person.id ? (
                <Loader2 className="size-5 animate-spin text-faint" aria-hidden />
              ) : (
                <ArrowRight className="size-5 text-faint transition-transform group-hover:translate-x-0.5" aria-hidden />
              )}
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-8 text-soft">This is the demo, so there are no passwords, and nothing you send leaves this computer.</p>
    </>
  );
}
