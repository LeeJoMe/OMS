import { useEffect } from "react";

const APP_NAME = "OMS";

// Sets the browser tab title. Pass the page name, or leave it empty for the app name alone.
export function useDocumentTitle(pageName?: string) {
  useEffect(() => {
    document.title = pageName ? `${pageName} · ${APP_NAME}` : APP_NAME;
  }, [pageName]);
}