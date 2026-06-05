import * as Print from "expo-print";
import * as Sharing from "expo-sharing";

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");

const qrUrl = (value: string) =>
  `https://quickchart.io/qr?text=${encodeURIComponent(value)}&size=220&margin=1`;

export const exportKKQrPdf = async (
  villageName: string,
  kkList: Array<{ id: string; nama: string; alamat?: string; rt?: string }>
) => {
  const cards = kkList
    .map((kk) => {
      const alamat = kk.alamat || kk.rt || "";
      return `
        <article class="card">
          <img src="${qrUrl(kk.id)}" />
          <h2>${escapeHtml(kk.nama)}</h2>
          <p>${escapeHtml(alamat)}</p>
          <strong>${escapeHtml(kk.id)}</strong>
        </article>
      `;
    })
    .join("");

  const html = `
    <!doctype html>
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          @page { margin: 18px; }
          body { font-family: Arial, sans-serif; color: #111; }
          header { margin-bottom: 14px; border-bottom: 2px solid #111; padding-bottom: 8px; }
          h1 { font-size: 20px; margin: 0; }
          .meta { margin-top: 4px; font-size: 11px; color: #444; }
          .grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; }
          .card { border: 1px solid #222; border-radius: 6px; padding: 10px; text-align: center; page-break-inside: avoid; }
          img { width: 128px; height: 128px; object-fit: contain; }
          h2 { font-size: 13px; margin: 7px 0 4px; }
          p { min-height: 28px; font-size: 10px; margin: 0 0 6px; color: #333; }
          strong { display: block; font-size: 11px; letter-spacing: 1px; }
        </style>
      </head>
      <body>
        <header>
          <h1>QR Jimpitan - ${escapeHtml(villageName)}</h1>
          <div class="meta">Total ${kkList.length} KK</div>
        </header>
        <section class="grid">${cards}</section>
      </body>
    </html>
  `;

  const file = await Print.printToFileAsync({ html, base64: false });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(file.uri, {
      mimeType: "application/pdf",
      dialogTitle: "Bagikan PDF QR KK",
      UTI: "com.adobe.pdf",
    });
  }
  return file.uri;
};
