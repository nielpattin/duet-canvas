import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { EngineApp } from "./engine/app/EngineApp.tsx";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <EngineApp />
  </StrictMode>,
);
