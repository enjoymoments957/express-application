const fs = require("fs");
const PDFDocument = require("pdfkit");

function createInvoice(invoice, path) {
  let doc = new PDFDocument({ size: "A4", margin: 50 });

  generateHeader(doc);
  generateCustomerInformation(doc, invoice);
  generateInvoiceDetails(doc, invoice);
  generateFooter(doc);

  doc.end();
  doc.pipe(fs.createWriteStream(path));
}

function generateHeader(doc) {
  doc
    .image("logo.png", 50, 45, { width: 50 })
    .fillColor("#444444")
    .fontSize(20)
    .text("Moments", 110, 57)
    .fontSize(10)
    .text("Tin Bazar Chowk", 200, 50, { align: "right" })
    .text("Dumka", 200, 65, { align: "right" })
    .text("Jharkhand, 814101", 200, 80, { align: "right" })
    .moveDown();
}

function generateCustomerInformation(doc, invoice) {
  doc
    .fillColor("#444444")
    .fontSize(20)
    .text("Invoice", 50, 160);

  generateHr(doc, 185);

  const customerInformationTop = 200;

  doc
    .fontSize(10)
    .text("Ticket Number:", 50, customerInformationTop)
    .font("Helvetica-Bold")
    .text(invoice.merchant_transaction_id, 150, customerInformationTop)
    .font("Helvetica")
    .text("Invoice Date:", 50, customerInformationTop + 15)
    .text(formatDate(new Date()), 150, customerInformationTop + 15)
    .font("Helvetica-Bold")
    .text(`${invoice.first_name} ${invoice.last_name}`, 300, customerInformationTop)
    .font("Helvetica")
    .text(invoice.address, 300, customerInformationTop + 15)
    .moveDown();

  generateHr(doc, 252);
}

function generateInvoiceDetails(doc, invoice) {
  const invoiceDetailsTop = 330;

  doc.font("Helvetica-Bold");
  generateTableRow(
    doc,
    invoiceDetailsTop,
    "Item",
    "Description",
    "Quantity",
    "Amount"
  );
  generateHr(doc, invoiceDetailsTop + 20);
  doc.font("Helvetica");

  generateTableRow(
    doc,
    invoiceDetailsTop + 30,
    "Group Tickets",
    "",
    invoice.group_count,
    formatCurrency(invoice.group_count * 899)
  );

  generateTableRow(
    doc,
    invoiceDetailsTop + 60,
    "Family Tickets",
    "",
    invoice.family_count,
    formatCurrency(invoice.family_count * 599)
  );

  generateTableRow(
    doc,
    invoiceDetailsTop + 90,
    "Couple Tickets",
    "",
    invoice.couple_count,
    formatCurrency(invoice.couple_count * 349)
  );

  generateTableRow(
    doc,
    invoiceDetailsTop + 120,
    "Stag Tickets",
    "",
    invoice.stag_count,
    formatCurrency(invoice.stag_count * 199)
  );

  const totalPosition = invoiceDetailsTop + 150;
  doc.font("Helvetica-Bold");
  generateTableRow(
    doc,
    totalPosition,
    "",
    "",
    "Total",
    formatCurrency(invoice.sub_total)
  );
  doc.font("Helvetica");
}

function generateFooter(doc) {
  doc
    .fontSize(10)
    .text(
      "This is a computer generated ticket, to purchase physical ticket contact 8210616911 on Whatsapp and we will deliver it to you within two days. Don't share this ticket number with anyone else.",
      50,
      750,
      { align: "center", width: 500 }
    );
}

function generateTableRow(
  doc,
  y,
  item,
  description,
  quantity,
  amount
) {
  doc
    .fontSize(10)
    .text(item, 50, y)
    .text(description, 150, y)
    .text(quantity, 280, y, { width: 90, align: "right" })
    .text(amount, 370, y, { width: 90, align: "right" });
}

function generateHr(doc, y) {
  doc
    .strokeColor("#aaaaaa")
    .lineWidth(1)
    .moveTo(50, y)
    .lineTo(550, y)
    .stroke();
}

function formatCurrency(amount) {
  return "Rs." + parseFloat(amount).toFixed(2);
}

function formatDate(date) {
  const day = date.getDate();
  const month = date.getMonth() + 1;
  const year = date.getFullYear();

  return year + "/" + month + "/" + day;
}

// createInvoice(invoice, "invoice.pdf");

module.exports = { createInvoice };

