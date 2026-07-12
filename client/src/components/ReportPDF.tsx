import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export interface LeaveReportData {
  id: string;
  startDate: string;
  endDate: string;
  type: string;
  status: string;
  reason: string;
  reviewedAt: string | null;
  reviewNote: string | null;
  user: {
    name: string;
    role: string;
    department: {
      name: string;
    } | null;
  };
  reviewer: {
    name: string;
  } | null;
}

export function generateLeaveReportPDF(
  leaves: LeaveReportData[],
  filters: {
    memberName?: string;
    departmentName?: string;
    month?: string;
  }
) {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // --- PAGE 1: COVER PAGE ---
  doc.setFillColor(37, 99, 235); // #2563EB
  doc.rect(0, 0, 210, 15, 'F');

  // Brand Name
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.text('GFIX DIGITAL', 15, 10);

  // Decorative Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.text('OPERATIONS PORTAL', 170, 10);

  // Cover Page Title
  doc.setTextColor(30, 41, 59); // #1E293B
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(28);
  doc.text('Leave & Absence Report', 15, 80);

  // Subtitle
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(12);
  doc.setTextColor(100, 116, 139); // #64748B
  doc.text('Summary of organization-wide leave requests and approvals.', 15, 90);

  // Separator Line
  doc.setDrawColor(226, 232, 240); // #E2E8F0
  doc.setLineWidth(0.5);
  doc.line(15, 98, 195, 98);

  // Metadata Panel
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.text('REPORT DETAILS', 15, 115);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(71, 85, 105); // #475569

  let y = 125;
  const addMetaRow = (label: string, value: string) => {
    doc.setFont('helvetica', 'bold');
    doc.text(label, 15, y);
    doc.setFont('helvetica', 'normal');
    doc.text(value, 60, y);
    y += 8;
  };

  let monthLabel = 'All Time';
  if (filters.month) {
    const parts = filters.month.split('-');
    if (parts.length === 2) {
      const year = parseInt(parts[0], 10);
      const month = parseInt(parts[1], 10);
      const date = new Date(year, month - 1, 1);
      if (!isNaN(date.getTime())) {
        monthLabel = date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
      }
    }
  }

  addMetaRow('Scope:', filters.memberName ? `Member: ${filters.memberName}` : filters.departmentName ? `Department: ${filters.departmentName}` : 'Organization-wide');
  addMetaRow('Period:', monthLabel);
  addMetaRow('Generated:', new Date().toLocaleString());
  addMetaRow('Status:', 'Official Operations Document');

  // Decorative Accent Block
  doc.setFillColor(248, 250, 252); // #F8FAFC
  doc.rect(15, 165, 180, 40, 'F');
  doc.setDrawColor(226, 232, 240);
  doc.rect(15, 165, 180, 40, 'D');

  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9);
  doc.setTextColor(100, 116, 139);
  doc.text(
    'This document contains private human resource data for GFix Digital internal operations.\nUnauthorized distribution or disclosure is strictly prohibited under organization policy.',
    20,
    180
  );

  // Footer on cover page
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(148, 163, 184); // #94A3B8
  doc.text('GFix Digital Operations Portal © ' + new Date().getFullYear(), 15, 285);

  // --- PAGE 2: DATA TABLE ---
  doc.addPage();

  // Page Header
  doc.setFillColor(37, 99, 235);
  doc.rect(0, 0, 210, 15, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.text('Leave & Absence Report', 15, 10);
  doc.setFont('helvetica', 'normal');
  doc.text(monthLabel, 175, 10);

  // Title on Page 2
  doc.setTextColor(30, 41, 59);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(16);
  doc.text('Leave Logs', 15, 30);

  // Generate rows
  const tableRows = leaves.map((leave) => {
    const start = leave.startDate ? new Date(leave.startDate) : new Date();
    const end = leave.endDate ? new Date(leave.endDate) : new Date();
    const diffTime = isNaN(start.getTime()) || isNaN(end.getTime()) ? 0 : Math.abs(end.getTime() - start.getTime());
    const durationDays = isNaN(start.getTime()) || isNaN(end.getTime()) ? 0 : Math.ceil(diffTime / (1000 * 60 * 60 * 24)) + 1;

    const startStr = !isNaN(start.getTime()) ? start.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }) : 'N/A';
    const endStr = !isNaN(end.getTime()) ? end.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' }) : 'N/A';
    const dateRangeStr = `${startStr} - ${endStr}`;

    return [
      leave.user?.name ?? 'Unknown',
      leave.user?.department?.name ?? 'Unassigned',
      leave.type ?? 'N/A',
      dateRangeStr,
      durationDays > 0 ? durationDays.toString() : 'N/A',
      leave.status ?? 'N/A',
      leave.reviewer?.name ?? 'N/A',
    ];
  });

  // Render AutoTable
  // Fields in the table: Member name | Dept | Leave type | Date range | Duration (days) | Status | Reviewed by
  autoTable(doc, {
    startY: 38,
    head: [['Member Name', 'Dept', 'Leave Type', 'Date Range', 'Duration (days)', 'Status', 'Reviewed By']],
    body: tableRows,
    theme: 'grid',
    headStyles: {
      fillColor: [37, 99, 235], // Brand primary
      textColor: [255, 255, 255],
      fontSize: 9,
      fontStyle: 'bold',
      halign: 'left',
    },
    bodyStyles: {
      fontSize: 8.5,
      textColor: [51, 65, 85], // #334155
    },
    columnStyles: {
      0: { fontStyle: 'bold' },
      4: { halign: 'center' },
      5: { fontStyle: 'bold' },
    },
    didDrawPage: (data: any) => {
      // Add footer on every page of the table
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text('GFix Digital Operations Portal', 15, 285);
      doc.text('Page ' + data.pageNumber, 185, 285);
    },
  });

  // Save the PDF
  const filename = `Leave_Report_${filters.month || 'AllTime'}_${Date.now()}.pdf`;
  doc.save(filename);
}
