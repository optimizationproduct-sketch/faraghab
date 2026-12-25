import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThesisLab } from "@/components/thesis-lab";
import "./styles.css";

const root = document.getElementById("root");
if (!root) throw new Error("root missing");

createRoot(root).render(
  <StrictMode>
    <ThesisLab />
  </StrictMode>,
);
