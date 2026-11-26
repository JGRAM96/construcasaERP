"use client";

import Script from "next/script";
import { useEffect } from "react";

type MetaPixelLoaderProps = {
  /** ID inyectado desde el layout (server); ya resuelto al renderizar. */
  pixelId: string;
};

/**
 * Carga el Meta Pixel solo en el cliente (árbol bajo "use client").
 * El init usa JSON.stringify(pixelId) — no se incrusta el ID en un template del snippet completo.
 */
export function MetaPixelLoader({ pixelId }: MetaPixelLoaderProps) {
  // Debug temporal (eliminar en producción cuando deje de hacer falta)
  useEffect(() => {
    console.log(pixelId);
  }, [pixelId]);

  // Snippet fijo; la línea de init concatena el ID con comillas correctas.
  const loader =
    "!function(f,b,e,v,n,t,s){if(f.fbq)return;n=f.fbq=function(){n.callMethod?n.callMethod.apply(n,arguments):n.queue.push(arguments)};if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');";

  const afterLoad =
    "fbq('init'," + JSON.stringify(pixelId) + ");fbq('track','PageView');";

  const inlineScript = loader + afterLoad;

  return (
    <>
      <Script id="meta-pixel" strategy="afterInteractive">
        {inlineScript}
      </Script>
      <noscript>
        <img
          height="1"
          width="1"
          style={{ display: "none" }}
          src={`https://www.facebook.com/tr?id=${encodeURIComponent(pixelId)}&ev=PageView&noscript=1`}
          alt=""
        />
      </noscript>
    </>
  );
}
