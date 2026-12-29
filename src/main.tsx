import React from "react";
import ReactDOM from "react-dom/client";
import "./index.css";
import App from "./App";
import Acceso from "./components/Acceso";
import { Toaster } from "./components/ui/sonner";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <Acceso>
      <App />
    </Acceso>
    <Toaster />
  </React.StrictMode>
);
