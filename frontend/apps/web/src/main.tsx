import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ServiceProvider } from "./service";
import "../../../packages/shared/src/styles.css";
import "./web.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <ServiceProvider>
        <App/>
      </ServiceProvider>
    </BrowserRouter>
  </React.StrictMode>
);
