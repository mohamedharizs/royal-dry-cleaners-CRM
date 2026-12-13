import html2canvas from 'html2canvas';
import { jsPDF } from 'jspdf';
import { createRoot } from 'react-dom/client';
import {
  ReceiptBackCard,
  ReceiptFrontCard,
  type ReceiptPreviewData,
} from '../components/ReceiptCards';
import { buildPdfFilename } from './format';

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export async function generateA6ReceiptPdfBlob(
  data: ReceiptPreviewData
): Promise<{ blob: Blob; filename: string }> {
  // Mount an offscreen unscaled container so html2canvas captures exact 397x559px A6 proportions
  const container = document.createElement('div');
  container.style.position = 'fixed';
  container.style.left = '-99999px';
  container.style.top = '0';
  container.style.zIndex = '-1';
  container.style.backgroundColor = '#ffffff';
  document.body.appendChild(container);

  const frontWrapper = document.createElement('div');
  const backWrapper = document.createElement('div');
  container.appendChild(frontWrapper);
  container.appendChild(backWrapper);

  const frontRoot = createRoot(frontWrapper);
  const backRoot = createRoot(backWrapper);

  try {
    frontRoot.render(<ReceiptFrontCard data={data} />);
    backRoot.render(<ReceiptBackCard />);

    // Wait two animation frames for React to flush DOM & layout
    await new Promise<void>((resolve) =>
      requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
    );

    // Ensure any <img> (like /logo.png) is fully loaded before html2canvas captures
    const images = Array.from(container.querySelectorAll('img'));
    await Promise.all(
      images.map((img) => {
        if (img.complete && img.naturalWidth > 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
        });
      })
    );

    const frontCanvas = await html2canvas(
      frontWrapper.firstElementChild as HTMLElement,
      {
        scale: 3,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      }
    );

    const backCanvas = await html2canvas(
      backWrapper.firstElementChild as HTMLElement,
      {
        scale: 3,
        useCORS: true,
        backgroundColor: '#ffffff',
        logging: false,
      }
    );

    // Exact A6 Portrait: 105mm x 148mm
    const pdf = new jsPDF({
      orientation: 'portrait',
      unit: 'mm',
      format: 'a6',
    });

    const frontImg = frontCanvas.toDataURL('image/png');
    pdf.addImage(frontImg, 'PNG', 0, 0, 105, 148);

    pdf.addPage('a6', 'portrait');
    const backImg = backCanvas.toDataURL('image/png');
    pdf.addImage(backImg, 'PNG', 0, 0, 105, 148);

    const filename = buildPdfFilename(data.customerName, data.billNo);
    const blob = pdf.output('blob');
    return { blob, filename };
  } finally {
    frontRoot.unmount();
    backRoot.unmount();
    document.body.removeChild(container);
  }
}

export async function generateA6ReceiptPdf(
  data: ReceiptPreviewData
): Promise<string> {
  const { blob, filename } = await generateA6ReceiptPdfBlob(data);
  downloadBlob(blob, filename);
  return filename;
}
