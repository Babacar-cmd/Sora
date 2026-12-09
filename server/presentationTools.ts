import PDFDocumentImport from 'pdfkit';
import PptxGenJSImport from 'pptxgenjs';
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type { PresentationSlide } from '../src/types/sora.ts';

const PDFDocument =
  (PDFDocumentImport as unknown as { default?: typeof PDFDocumentImport }).default ??
  PDFDocumentImport;
const PptxGenJS =
  (PptxGenJSImport as unknown as { default?: typeof PptxGenJSImport }).default ??
  PptxGenJSImport;

export interface PresentationSpec {
  title: string;
  subtitle?: string;
  author?: string;
  slides: PresentationSlide[];
}

function cleanText(input: unknown, maxLen = 600): string {
  if (typeof input !== 'string') return '';
  return input.replace(/\r\n/g, '\n').trim().slice(0, maxLen);
}

export function normalizePresentationSpec(raw: {
  title?: unknown;
  subtitle?: unknown;
  slides?: unknown;
}): PresentationSpec {
  const title = cleanText(raw.title, 160) || 'Présentation préparée par Sora';
  const subtitle = cleanText(raw.subtitle, 240) || undefined;

  const rawSlides = Array.isArray(raw.slides) ? raw.slides.slice(0, 30) : [];
  const slides: PresentationSlide[] = rawSlides
    .map((item, idx) => {
      const obj = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
      const slideTitle = cleanText(obj.title, 140) || `Section ${idx + 1}`;
      const bullets = Array.isArray(obj.bullets)
        ? obj.bullets
            .slice(0, 12)
            .map((b) => cleanText(b, 320))
            .filter(Boolean)
        : [];
      const highlight = cleanText(obj.highlight, 280) || undefined;
      const speakerNotes = cleanText(obj.speakerNotes, 500) || undefined;
      return {
        title: slideTitle,
        bullets: bullets.length > 0 ? bullets : ['Synthèse clé à développer.'],
        highlight,
        speakerNotes,
      };
    })
    .filter((s) => s.title.length > 0);

  if (slides.length === 0) {
    slides.push({
      title: 'Vue d’ensemble',
      bullets: ['Présentation générée avec Sora.'],
    });
  }

  return {
    title,
    subtitle,
    author: 'Sora',
    slides,
  };
}

export async function generatePdfPresentation(
  spec: PresentationSpec
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    // 16:9 widescreen slide format (960 x 540 pt)
    const doc = new PDFDocument({
      size: [960, 540],
      margin: 0,
      info: {
        Title: spec.title,
        Author: spec.author || 'Sora',
        Subject: spec.subtitle || spec.title,
      },
    });

    const chunks: Buffer[] = [];
    doc.on('data', (chunk: Buffer) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const dateStr = new Intl.DateTimeFormat('fr-FR', {
      day: '2-digit',
      month: 'long',
      year: 'numeric',
    }).format(new Date());

    // Cover slide
    doc.rect(0, 0, 960, 540).fill('#18181B');
    doc.rect(0, 0, 14, 540).fill('#0F766E');

    doc
      .fillColor('#5EEAD4')
      .font('Helvetica-Bold')
      .fontSize(12)
      .text('PRÉSENTATION · SORA', 64, 72, { characterSpacing: 1.5 });

    doc
      .fillColor('#FAF9F6')
      .font('Helvetica-Bold')
      .fontSize(34)
      .text(spec.title, 64, 138, { width: 820, lineGap: 6 });

    if (spec.subtitle) {
      doc
        .fillColor('#D4D4D8')
        .font('Helvetica')
        .fontSize(17)
        .text(spec.subtitle, 64, 270, { width: 780, lineGap: 5 });
    }

    doc
      .fillColor('#A1A1AA')
      .font('Helvetica')
      .fontSize(12)
      .text(`${dateStr}  ·  ${spec.slides.length} diapositives`, 64, 468);

    // Content slides
    spec.slides.forEach((slide, idx) => {
      doc.addPage({ size: [960, 540], margin: 0 });
      doc.rect(0, 0, 960, 540).fill('#F6F6F3');
      doc.rect(0, 0, 960, 8).fill('#0F766E');

      const slideNum = `${String(idx + 1).padStart(2, '0')} / ${String(
        spec.slides.length
      ).padStart(2, '0')}`;

      doc
        .fillColor('#0F766E')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text(slideNum, 60, 42);

      doc
        .fillColor('#71717A')
        .font('Helvetica')
        .fontSize(11)
        .text(spec.title, 130, 42, { width: 760, align: 'right' });

      doc
        .fillColor('#18181B')
        .font('Helvetica-Bold')
        .fontSize(24)
        .text(slide.title, 60, 74, { width: 840 });

      doc
        .moveTo(60, 118)
        .lineTo(900, 118)
        .lineWidth(1)
        .strokeColor('#E5E4DE')
        .stroke();

      let cursorY = 142;

      if (slide.highlight) {
        doc.roundedRect(60, cursorY, 840, 52, 8).fill('#FFFFFF');
        doc
          .roundedRect(60, cursorY, 840, 52, 8)
          .lineWidth(1)
          .strokeColor('#0F766E')
          .stroke();
        doc
          .fillColor('#0F766E')
          .font('Helvetica-Bold')
          .fontSize(12.5)
          .text(slide.highlight, 78, cursorY + 17, { width: 804 });
        cursorY += 72;
      }

      for (const bullet of slide.bullets) {
        if (cursorY > 445) break;
        doc.circle(68, cursorY + 7, 3).fill('#0F766E');
        const textHeight = doc.heightOfString(bullet, {
          width: 810,
          lineGap: 4,
        });
        doc
          .fillColor('#27272A')
          .font('Helvetica')
          .fontSize(14.5)
          .text(bullet, 86, cursorY, { width: 810, lineGap: 4 });
        cursorY += Math.max(28, textHeight + 12);
      }

      if (slide.speakerNotes) {
        doc
          .fillColor('#71717A')
          .font('Helvetica-Oblique')
          .fontSize(10.5)
          .text(`Note : ${slide.speakerNotes}`, 60, 484, {
            width: 840,
            height: 36,
            ellipsis: true,
          });
      }
    });

    doc.end();
  });
}

export async function generateWordDocument(
  spec: PresentationSpec
): Promise<Buffer> {
  const dateStr = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  const children: Paragraph[] = [
    new Paragraph({
      text: 'PRÉSENTATION · SORA',
      spacing: { after: 120 },
      children: [
        new TextRun({
          text: 'DOCUMENT STRUCTURÉ · SORA',
          bold: true,
          size: 20,
          color: '0F766E',
        }),
      ],
    }),
    new Paragraph({
      text: spec.title,
      heading: HeadingLevel.TITLE,
      spacing: { after: 160 },
    }),
  ];

  if (spec.subtitle) {
    children.push(
      new Paragraph({
        spacing: { after: 160 },
        children: [
          new TextRun({
            text: spec.subtitle,
            size: 24,
            color: '52525B',
          }),
        ],
      })
    );
  }

  children.push(
    new Paragraph({
      alignment: AlignmentType.LEFT,
      spacing: { after: 360 },
      children: [
        new TextRun({
          text: `Préparé par Sora · ${dateStr} · ${spec.slides.length} sections`,
          size: 20,
          color: '71717A',
        }),
      ],
    })
  );

  spec.slides.forEach((slide, idx) => {
    children.push(
      new Paragraph({
        text: `${String(idx + 1).padStart(2, '0')}. ${slide.title}`,
        heading: HeadingLevel.HEADING_1,
        spacing: { before: 280, after: 140 },
      })
    );

    if (slide.highlight) {
      children.push(
        new Paragraph({
          spacing: { after: 140 },
          children: [
            new TextRun({
              text: `Point clé : ${slide.highlight}`,
              bold: true,
              color: '0F766E',
              size: 22,
            }),
          ],
        })
      );
    }

    for (const bullet of slide.bullets) {
      children.push(
        new Paragraph({
          text: bullet,
          bullet: { level: 0 },
          spacing: { after: 90 },
        })
      );
    }

    if (slide.speakerNotes) {
      children.push(
        new Paragraph({
          spacing: { before: 100, after: 200 },
          children: [
            new TextRun({
              text: `Note de présentation : ${slide.speakerNotes}`,
              italics: true,
              color: '52525B',
              size: 20,
            }),
          ],
        })
      );
    }
  });

  const doc = new Document({
    creator: 'Sora',
    title: spec.title,
    description: spec.subtitle || spec.title,
    sections: [{ children }],
  });

  return Packer.toBuffer(doc);
}

export async function generatePowerPointPresentation(
  spec: PresentationSpec
): Promise<Buffer> {
  const pptx = new PptxGenJS();
  pptx.layout = 'LAYOUT_16x9';
  pptx.author = spec.author || 'Sora';
  pptx.title = spec.title;
  pptx.subject = spec.subtitle || spec.title;

  const dateStr = new Intl.DateTimeFormat('fr-FR', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date());

  // Cover slide
  const cover = pptx.addSlide();
  cover.background = { color: '18181B' };
  cover.addShape('rect', {
    x: 0,
    y: 0,
    w: 0.18,
    h: 5.625,
    fill: { color: '0F766E' },
  });
  cover.addText('PRÉSENTATION · SORA', {
    x: 0.75,
    y: 0.85,
    w: 8.5,
    h: 0.35,
    fontSize: 11,
    bold: true,
    color: '5EEAD4',
    charSpacing: 2,
  });
  cover.addText(spec.title, {
    x: 0.75,
    y: 1.5,
    w: 8.5,
    h: 1.5,
    fontSize: 30,
    bold: true,
    color: 'FAF9F6',
    valign: 'top',
  });
  if (spec.subtitle) {
    cover.addText(spec.subtitle, {
      x: 0.75,
      y: 3.1,
      w: 8.2,
      h: 0.9,
      fontSize: 15,
      color: 'D4D4D8',
      valign: 'top',
    });
  }
  cover.addText(`${dateStr}  ·  ${spec.slides.length} diapositives`, {
    x: 0.75,
    y: 4.95,
    w: 8.0,
    h: 0.3,
    fontSize: 11,
    color: 'A1A1AA',
  });

  // Content slides
  spec.slides.forEach((slideSpec, idx) => {
    const slide = pptx.addSlide();
    slide.background = { color: 'F6F6F3' };
    slide.addShape('rect', {
      x: 0,
      y: 0,
      w: 10,
      h: 0.1,
      fill: { color: '0F766E' },
    });

    const numLabel = `${String(idx + 1).padStart(2, '0')} / ${String(
      spec.slides.length
    ).padStart(2, '0')}`;

    slide.addText(numLabel, {
      x: 0.65,
      y: 0.32,
      w: 1.4,
      h: 0.3,
      fontSize: 11,
      bold: true,
      color: '0F766E',
    });

    slide.addText(spec.title, {
      x: 2.2,
      y: 0.32,
      w: 7.15,
      h: 0.3,
      fontSize: 10,
      color: '71717A',
      align: 'right',
    });

    slide.addText(slideSpec.title, {
      x: 0.65,
      y: 0.68,
      w: 8.7,
      h: 0.55,
      fontSize: 22,
      bold: true,
      color: '18181B',
    });

    let bodyTop = 1.42;

    if (slideSpec.highlight) {
      slide.addShape('roundRect', {
        x: 0.65,
        y: bodyTop,
        w: 8.7,
        h: 0.62,
        fill: { color: 'FFFFFF' },
        line: { color: '0F766E', width: 1 },
        rectRadius: 0.08,
      });
      slide.addText(slideSpec.highlight, {
        x: 0.85,
        y: bodyTop + 0.1,
        w: 8.3,
        h: 0.42,
        fontSize: 12.5,
        bold: true,
        color: '0F766E',
        valign: 'middle',
      });
      bodyTop += 0.82;
    }

    const bulletItems = slideSpec.bullets.map((b) => ({
      text: b,
      options: {
        bullet: { code: '2022', color: '0F766E' },
        paraSpaceAfter: 10,
      },
    }));

    slide.addText(bulletItems, {
      x: 0.65,
      y: bodyTop,
      w: 8.7,
      h: 5.2 - bodyTop,
      fontSize: 14,
      color: '27272A',
      valign: 'top',
    });

    if (slideSpec.speakerNotes) {
      slide.addNotes(slideSpec.speakerNotes);
    }
  });

  const out = await pptx.write({ outputType: 'nodebuffer' });
  return Buffer.isBuffer(out) ? out : Buffer.from(out as ArrayBuffer);
}
