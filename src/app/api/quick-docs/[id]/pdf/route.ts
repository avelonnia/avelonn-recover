import React from 'react';
import { NextResponse } from 'next/server';
import { Document, Page, Text, View, StyleSheet, renderToBuffer } from '@react-pdf/renderer';
import { createClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/billing/money';
import { formatDateISO } from '@/lib/billing/dates';
import type { QuickDocumentLine } from '@/lib/types';

const styles = StyleSheet.create({
  page: { padding: 40, fontSize: 10, fontFamily: 'Helvetica', color: '#141720' },
  header: { flexDirection: 'row', justifyContent: 'space-between', marginBottom: 28, borderBottomWidth: 1, borderBottomColor: '#E6E8F0', paddingBottom: 14 },
  title: { fontSize: 20, fontWeight: 'bold', color: '#111318' },
  sub: { fontSize: 10, color: '#5C6475', marginTop: 4 },
  row: { flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: '#F0F1F5', paddingVertical: 8 },
  headerRow: { flexDirection: 'row', backgroundColor: '#F4F5F9', paddingVertical: 8, paddingHorizontal: 6, fontWeight: 'bold' },
  colLabel: { flex: 4 },
  colQty: { flex: 1, textAlign: 'right' },
  colUnit: { flex: 2, textAlign: 'right' },
  colTotal: { flex: 2, textAlign: 'right' },
  totalBox: { marginTop: 20, alignItems: 'flex-end' },
  totalText: { fontSize: 14, fontWeight: 'bold', color: '#5B46F6' },
  notes: { marginTop: 24, padding: 12, backgroundColor: '#F7F8FC', borderRadius: 6, color: '#5C6475' },
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const { data: workspace } = await supabase
    .from('workspaces')
    .select('id, company_name, reply_to_email, default_locale, payment_instructions')
    .eq('owner_id', user.id)
    .single();
  if (!workspace) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });

  const { data: doc } = await supabase
    .from('quick_documents')
    .select('*, contacts(display_name, email_primary)')
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .single();
  if (!doc) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const locale = (workspace.default_locale === 'en' ? 'en' : 'fr') as 'fr' | 'en';
  const contact = Array.isArray(doc.contacts) ? doc.contacts[0] : doc.contacts;
  const lines = (Array.isArray(doc.lines_json) ? doc.lines_json : []) as QuickDocumentLine[];
  const docTitle = doc.doc_kind === 'QUOTE'
    ? (locale === 'fr' ? 'Devis' : 'Quote')
    : (locale === 'fr' ? 'Facture' : 'Invoice');

  const pdfElement = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      { size: 'A4', style: styles.page },
      React.createElement(
        View,
        { style: styles.header },
        React.createElement(
          View,
          null,
          React.createElement(Text, { style: styles.title }, `${docTitle} ${doc.temp_reference || ''}`),
          React.createElement(Text, { style: styles.sub }, workspace.company_name),
          React.createElement(Text, { style: styles.sub }, workspace.reply_to_email)
        ),
        React.createElement(
          View,
          { style: { alignItems: 'flex-end' } },
          React.createElement(Text, null, contact?.display_name ?? ''),
          React.createElement(Text, { style: styles.sub }, contact?.email_primary ?? ''),
          React.createElement(Text, { style: styles.sub }, `${locale === 'fr' ? 'Émis le' : 'Issued'}: ${formatDateISO(doc.issue_date, locale)}`),
          doc.due_date ? React.createElement(Text, { style: styles.sub }, `${locale === 'fr' ? 'Échéance' : 'Due'}: ${formatDateISO(doc.due_date, locale)}`) : null
        )
      ),
      React.createElement(
        View,
        { style: styles.headerRow },
        React.createElement(Text, { style: styles.colLabel }, locale === 'fr' ? 'Prestation' : 'Description'),
        React.createElement(Text, { style: styles.colQty }, locale === 'fr' ? 'Qté' : 'Qty'),
        React.createElement(Text, { style: styles.colUnit }, locale === 'fr' ? 'P.U.' : 'Unit'),
        React.createElement(Text, { style: styles.colTotal }, 'Total')
      ),
      ...lines.map((line, idx) =>
        React.createElement(
          View,
          { key: String(idx), style: styles.row },
          React.createElement(Text, { style: styles.colLabel }, line.label),
          React.createElement(Text, { style: styles.colQty }, String(line.quantity)),
          React.createElement(Text, { style: styles.colUnit }, formatMoney(line.unit_price_cents, doc.currency, locale)),
          React.createElement(Text, { style: styles.colTotal }, formatMoney(Math.round(line.quantity * line.unit_price_cents), doc.currency, locale))
        )
      ),
      React.createElement(
        View,
        { style: styles.totalBox },
        React.createElement(Text, { style: styles.totalText }, `Total : ${formatMoney(doc.total_cents, doc.currency, locale)}`)
      ),
      doc.notes || workspace.payment_instructions
        ? React.createElement(
            View,
            { style: styles.notes },
            doc.notes ? React.createElement(Text, null, doc.notes) : null,
            workspace.payment_instructions ? React.createElement(Text, { style: { marginTop: 6 } }, workspace.payment_instructions) : null
          )
        : null
    )
  );

  const buffer = await renderToBuffer(pdfElement);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${(doc.temp_reference || 'document').replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf"`,
    },
  });
}
