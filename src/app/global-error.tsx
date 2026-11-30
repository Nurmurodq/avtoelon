"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";

export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="uz">
      <body
        style={{
          fontFamily: "system-ui, sans-serif",
          display: "grid",
          placeItems: "center",
          minHeight: "100vh",
          margin: 0,
        }}
      >
        <div style={{ textAlign: "center" }}>
          <h1>Nimadir noto‘g‘ri ketdi</h1>
          <p>Something went wrong. Что-то пошло не так.</p>
          <button
            type="button"
            onClick={reset}
            style={{ padding: "10px 18px", borderRadius: 10, border: 0, background: "#1d4ed8", color: "#fff" }}
          >
            Qayta urinish
          </button>
        </div>
      </body>
    </html>
  );
}
