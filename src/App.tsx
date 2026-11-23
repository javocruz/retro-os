import { useState } from "react";
import { MachineView } from "./launcher/MachineView";
import { SYSTEMS, chronological } from "./systems";

export function App() {
  const [id, setId] = useState<string | undefined>();
  const spec = SYSTEMS.find((s) => s.id === id);
  return (
    <main className="shell">
      <h1>Retro OS</h1>
      <nav>
        {chronological()
          .filter((s) => s.distribution !== "bring-your-own")
          .map((s) => (
            <button key={s.id} type="button" onClick={() => setId(s.id)} aria-pressed={s.id === id}>
              {s.year} {s.name}
            </button>
          ))}
      </nav>
      {spec && <MachineView key={spec.id} spec={spec} />}
    </main>
  );
}
