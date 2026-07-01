import React, { useState } from "react";
import CosmologyExplorer from "./CosmologyExplorer.jsx";
import GalacticHabitability from "./GalacticHabitability.jsx";

const TABS = [
  { id: "expansion", label: "Expansion History", el: <CosmologyExplorer /> },
  { id: "habitability", label: "Galactic Habitability", el: <GalacticHabitability /> },
];

export default function App() {
  const [tab, setTab] = useState("expansion");
  const mono = "'IBM Plex Mono', ui-monospace, monospace";

  return (
    <div style={{ background: "#080b14", minHeight: "100vh" }}>
      <nav className="flex gap-1 px-5 pt-4"
           style={{ borderBottom: "1px solid #1b2436", background: "#080b14" }}>
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
                  className="px-4 py-2 text-sm rounded-t"
                  style={{
                    fontFamily: mono,
                    background: tab === t.id ? "#0b0f1c" : "transparent",
                    border: "1px solid",
                    borderColor: tab === t.id ? "#26324a" : "transparent",
                    borderBottom: "none",
                    color: tab === t.id ? "#e9c46a" : "#5f6f88",
                  }}>
            {t.label}
          </button>
        ))}
      </nav>
      {TABS.find((t) => t.id === tab).el}
    </div>
  );
}
