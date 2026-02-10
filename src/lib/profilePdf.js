import { jsPDF } from "jspdf";

function wrapText(doc, text, maxWidth) {
  return doc.splitTextToSize(String(text || ""), maxWidth);
}

export async function generateProfilePdfFromMarkdown(markdownString = "") {
  // PDF is derived from the canonical Markdown export for portability.
  const doc = new jsPDF({ unit: "pt", format: "letter" });
  const margin = 48;
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const maxWidth = pageWidth - margin * 2;

  let y = margin;

  function ensureSpace(height) {
    if (y + height > pageHeight - margin) {
      doc.addPage();
      y = margin;
    }
  }

  function renderLine(text, size, bold, indent = 0, spacing = 4) {
    const lineHeight = Math.round(size * 1.35);
    doc.setFont("Times", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lines = wrapText(doc, text, maxWidth - indent);
    lines.forEach((line) => {
      ensureSpace(lineHeight);
      doc.text(line, margin + indent, y);
      y += lineHeight;
    });
    y += spacing;
  }

  const lines = String(markdownString || "").replace(/\r\n/g, "\n").replace(/\r/g, "\n").split("\n");

  lines.forEach((line) => {
    const rawLine = line || "";
    const trimmed = rawLine.trim();

    if (!trimmed) {
      y += 8;
      return;
    }

    if (trimmed.startsWith("# ") && !trimmed.startsWith("## ")) {
      renderLine(trimmed.replace(/^#\s+/, ""), 18, true, 0, 8);
      return;
    }

    if (trimmed.startsWith("## ")) {
      renderLine(trimmed.replace(/^##\s+/, ""), 14, true, 0, 6);
      return;
    }

    if (trimmed.startsWith("### ")) {
      renderLine(trimmed.replace(/^###\s+/, ""), 12, true, 0, 4);
      return;
    }

    const bulletMatch = rawLine.match(/^(\s*)-\s+(.*)$/);
    if (bulletMatch) {
      const indentLevel = Math.floor(bulletMatch[1].length / 2);
      const indent = indentLevel * 14;
      const content = `- ${bulletMatch[2].trim()}`;
      renderLine(content, 11, false, indent, 2);
      return;
    }

    renderLine(trimmed, 11, false, 0, 2);
  });

  return doc.output("blob");
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}
