import jsPDF from 'jspdf';
import type {
  CardStudioTemplate,
  CredentialFormat,
  CredentialTierDef,
} from '../types/cardStudio';

export interface ExportCredentialPayload {
  format: CredentialFormat;
  side?: 'front' | 'back';
  businessName: string;
  holderName: string;
  holderSubline: string;
  code: string;
  issuedAt: string;
  expiresAt?: string;
  bookingId?: string;
  template: CardStudioTemplate;
  tier: CredentialTierDef;
  qrDataUrl: string;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return [15, 92, 77];
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return [
    Number.isFinite(r) ? r : 15,
    Number.isFinite(g) ? g : 92,
    Number.isFinite(b) ? b : 77,
  ];
}

export async function exportCredentialPdf(payload: ExportCredentialPayload): Promise<void> {
  const {
    format,
    side = 'front',
    businessName,
    holderName,
    holderSubline,
    code,
    issuedAt,
    expiresAt,
    bookingId,
    template,
    tier,
    qrDataUrl,
  } = payload;

  const [pr, pg, pb] = hexToRgb(tier.primaryHex);
  const [sr, sg, sb] = hexToRgb(tier.secondaryHex);
  const [ar, ag, ab] = hexToRgb(tier.accentHex);

  if (format === 'id_card') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [85.6, 54] });

    if (side === 'front') {
      doc.setFillColor(255, 253, 248);
      doc.rect(0, 0, 85.6, 54, 'F');

      // Left accent band
      doc.setFillColor(pr, pg, pb);
      doc.rect(0, 0, 4.5, 54, 'F');
      doc.setFillColor(ar, ag, ab);
      doc.rect(4.5, 0, 1, 54, 'F');

      // Header
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(sr, sg, sb);
      doc.text(businessName.slice(0, 34), 9, 9);

      doc.setFontSize(5.5);
      doc.setTextColor(100, 116, 139);
      doc.text(template.idCardHeading.toUpperCase(), 9, 13.5);

      // Holder Name
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(11);
      doc.setTextColor(15, 23, 42);
      doc.text(holderName.slice(0, 28), 9, 23);

      // Tier pill
      doc.setFillColor(pr, pg, pb);
      doc.roundedRect(9, 26, 34, 5.8, 2.5, 2.5, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(6);
      doc.text(tier.label.toUpperCase(), 26, 30, { align: 'center' });

      // Metadata lines
      doc.setTextColor(51, 65, 85);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.8);
      doc.text(`ID No: ${code}`, 9, 37.5);
      doc.text(holderSubline.slice(0, 38), 9, 41.5);
      doc.text(`Issued: ${issuedAt}${expiresAt ? `   Expires: ${expiresAt}` : ''}`, 9, 47.5);

      // QR Code
      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', 61, 22, 19, 19);
        doc.setFontSize(4.5);
        doc.setTextColor(100, 116, 139);
        doc.text('SCAN TO VERIFY', 70.5, 43.5, { align: 'center' });
      }
    } else {
      // Back side
      doc.setFillColor(sr, sg, sb);
      doc.rect(0, 0, 85.6, 14, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.5);
      doc.text(businessName.slice(0, 28), 6, 8);
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(5.2);
      doc.text(template.organizationTagline.slice(0, 48), 6, 11.5);

      doc.setFillColor(255, 255, 255);
      doc.rect(0, 14, 85.6, 33, 'F');

      doc.setTextColor(pr, pg, pb);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(5.8);
      doc.text(template.benefitsHeading.toUpperCase(), 6, 20);

      doc.setTextColor(30, 41, 59);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(5.2);
      template.benefitsList.slice(0, 5).forEach((b, i) => {
        doc.text(`• ${b.slice(0, 46)}`, 6, 24.5 + i * 4.1);
      });

      if (qrDataUrl) {
        doc.addImage(qrDataUrl, 'PNG', 62, 18.5, 17, 17);
        doc.setFontSize(4.4);
        doc.setTextColor(71, 85, 105);
        doc.text('Verify at:', 70.5, 38.5, { align: 'center' });
        doc.text(template.verifyUrlLabel.slice(0, 26), 70.5, 41.2, { align: 'center' });
      }

      doc.setFillColor(pr, pg, pb);
      doc.rect(0, 47, 85.6, 7, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(6.5);
      doc.text(code, 42.8, 51.6, { align: 'center' });
    }

    doc.save(`${code}-${side}.pdf`);
    return;
  }

  if (format === 'certificate') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });

    doc.setFillColor(255, 253, 247);
    doc.rect(0, 0, 297, 210, 'F');

    // Outer & inner frames
    doc.setDrawColor(pr, pg, pb);
    doc.setLineWidth(4);
    doc.rect(10, 10, 277, 190);
    doc.setDrawColor(ar, ag, ab);
    doc.setLineWidth(1);
    doc.rect(16, 16, 265, 178);

    // Org Name
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(sr, sg, sb);
    doc.text(businessName, 148.5, 38, { align: 'center' });

    // Certificate Heading
    doc.setFont('times', 'bold');
    doc.setFontSize(28);
    doc.setTextColor(pr, pg, pb);
    doc.text(template.certificateHeading.toUpperCase(), 148.5, 58, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(71, 85, 105);
    doc.text(template.certificateIntro, 148.5, 72, { align: 'center' });

    // Holder Name
    doc.setFont('times', 'italic');
    doc.setFontSize(34);
    doc.setTextColor(15, 23, 42);
    doc.text(holderName, 148.5, 92, { align: 'center' });

    // Tier ribbon banner
    doc.setFillColor(ar, ag, ab);
    doc.roundedRect(98.5, 104, 100, 13, 2, 2, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(15, 23, 42);
    doc.text(tier.label.toUpperCase(), 148.5, 112.5, { align: 'center' });

    // Citation
    doc.setFont('times', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(51, 65, 85);
    const wrapped = doc.splitTextToSize(template.certificateCitation, 190);
    doc.text(wrapped, 148.5, 130, { align: 'center' });

    // QR Code left
    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 30, 148, 28, 28);
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(71, 85, 105);
    doc.text(`Certificate No: ${code}`, 64, 162);
    doc.text(`Issued: ${issuedAt}`, 64, 168);

    // Signature right
    doc.setDrawColor(100, 116, 139);
    doc.setLineWidth(0.5);
    doc.line(205, 166, 267, 166);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42);
    doc.text(template.signatoryName, 236, 172, { align: 'center' });
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(template.signatoryTitle, 236, 177.5, { align: 'center' });

    doc.save(`${code}-certificate.pdf`);
    return;
  }

  if (format === 'ticket') {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: [180, 72] });
    doc.setFillColor(255, 253, 248);
    doc.rect(0, 0, 180, 72, 'F');
    doc.setFillColor(pr, pg, pb);
    doc.rect(0, 0, 38, 72, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text(businessName.slice(0, 18), 19, 28, { align: 'center' });
    doc.setFontSize(7);
    doc.text('E-TICKET PASS', 19, 36, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(14);
    doc.text(template.eventTitle.slice(0, 34), 46, 18);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(`${template.eventDateRange}  ·  ${template.eventVenue}`, 46, 26);

    doc.setFillColor(pr, pg, pb);
    doc.roundedRect(46, 32, 46, 8, 3, 3, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.text(tier.label.toUpperCase(), 69, 37.3, { align: 'center' });

    doc.setTextColor(15, 23, 42);
    doc.setFontSize(9);
    doc.text(`Holder: ${holderName}`, 46, 49);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.text(`Ticket No: ${code}`, 46, 56);
    if (bookingId) doc.text(`Booking Ref: ${bookingId}`, 46, 62);

    if (qrDataUrl) {
      doc.addImage(qrDataUrl, 'PNG', 136, 14, 34, 34);
    }
    doc.setFontSize(7.5);
    doc.setTextColor(pr, pg, pb);
    doc.setFont('helvetica', 'bold');
    doc.text('VERIFIED E-TICKET', 153, 55, { align: 'center' });

    doc.save(`${code}-ticket.pdf`);
    return;
  }

  // Lanyard / Delegate Badge (portrait 90 x 135 mm)
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: [90, 135] });
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, 90, 135, 'F');
  doc.setFillColor(pr, pg, pb);
  doc.rect(0, 0, 90, 34, 'F');
  doc.setFillColor(ar, ag, ab);
  doc.rect(0, 34, 90, 2.5, 'F');

  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(businessName.slice(0, 24), 45, 19, { align: 'center' });
  doc.setFontSize(8);
  doc.setFont('helvetica', 'normal');
  doc.text(template.eventTitle.slice(0, 34), 45, 26, { align: 'center' });

  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(15);
  doc.text(holderName.slice(0, 24), 45, 62, { align: 'center' });

  doc.setFillColor(pr, pg, pb);
  doc.roundedRect(14, 70, 62, 10, 4, 4, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(9.5);
  doc.text(tier.label.toUpperCase(), 45, 76.5, { align: 'center' });

  doc.setTextColor(71, 85, 105);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(holderSubline.slice(0, 36), 45, 88, { align: 'center' });

  if (qrDataUrl) {
    doc.addImage(qrDataUrl, 'PNG', 30, 94, 30, 30);
  }
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.setTextColor(15, 23, 42);
  doc.text(code, 45, 129, { align: 'center' });

  doc.save(`${code}-badge.pdf`);
}
