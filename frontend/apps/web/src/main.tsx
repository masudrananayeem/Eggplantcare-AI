import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import App from "./App";
import { ServiceProvider } from "./service";
import { I18nProvider } from "./i18n";
import "../../../packages/shared/src/styles.css";
import "./web.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <BrowserRouter>
      <I18nProvider>
        <ServiceProvider>
          <App/>
        </ServiceProvider>
      </I18nProvider>
    </BrowserRouter>
  </React.StrictMode>
);
