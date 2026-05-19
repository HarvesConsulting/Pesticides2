
import { jsPDF } from 'jspdf';

// URL for Roboto Regular (Cyrillic supported)
const ROBOTO_REGULAR_URL = 'https://fonts.gstatic.com/s/roboto/v30/KFOmCnqEu92Fr1Mu4mxK.woff2';
// Note: jsPDF prefers TTF, but modern browsers can handle WOFF2 if we convert properly, 
// however, TTF is safer for jsPDF. 
const ROBOTO_TTF_URL = 'https://raw.githubusercontent.com/googlefonts/roboto/main/src/hinted/Roboto-Regular.ttf';

export async function addCyrillicFont(doc: jsPDF) {
  try {
    const response = await fetch(ROBOTO_TTF_URL);
    const buffer = await response.arrayBuffer();
    const base64 = arrayBufferToBase64(buffer);
    
    doc.addFileToVFS('Roboto-Regular.ttf', base64);
    doc.addFont('Roboto-Regular.ttf', 'Roboto', 'normal');
    doc.setFont('Roboto');
    return true;
  } catch (e) {
    console.error("Failed to load Cyrillic font:", e);
    return false;
  }
}

function arrayBufferToBase64(buffer: ArrayBuffer) {
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const len = bytes.byteLength;
  for (let i = 0; i < len; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return window.btoa(binary);
}
