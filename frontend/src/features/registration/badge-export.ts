import { toPng } from 'html-to-image';
import { saveBlob } from '@/lib/api';

async function render(node: HTMLElement) {
  // Wait for images (logos, QR) so they are included in the capture.
  await Promise.all(
    Array.from(node.querySelectorAll('img')).map((img) =>
      img.complete ? Promise.resolve() : new Promise((r) => { img.onload = img.onerror = () => r(null); }),
    ),
  );
  return toPng(node, { pixelRatio: 3, cacheBust: true, backgroundColor: '#ffffff' });
}

export async function downloadBadgePng(node: HTMLElement, regNo: string) {
  const dataUrl = await render(node);
  const blob = await (await fetch(dataUrl)).blob();
  saveBlob(blob, `${regNo}-badge.png`);
}

/** A6 portrait PDF containing the badge image, centred, at print resolution. */
export async function downloadBadgePdf(node: HTMLElement, regNo: string) {
  const [{ jsPDF }, dataUrl] = await Promise.all([import('jspdf'), render(node)]);
  const pdf = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a6' });
  const pageW = 105;
  const pageH = 148;
  const margin = 4;
  const ratio = node.offsetHeight / node.offsetWidth;
  let w = pageW - margin * 2;
  let h = w * ratio;
  if (h > pageH - margin * 2) {
    h = pageH - margin * 2;
    w = h / ratio;
  }
  pdf.addImage(dataUrl, 'PNG', (pageW - w) / 2, (pageH - h) / 2, w, h);
  pdf.setProperties({ title: `${regNo} — BIT–CNII 2026 badge` });
  pdf.save(`${regNo}-badge.pdf`);
}
