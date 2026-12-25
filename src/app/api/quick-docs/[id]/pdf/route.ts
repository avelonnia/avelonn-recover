import React from 'react';
import { NextResponse } from 'next/server';
import { z } from 'zod';
import { Document, Image, Page, StyleSheet, Text, View, renderToBuffer } from '@react-pdf/renderer';
import { createClient } from '@/lib/supabase/server';
import { formatMoney } from '@/lib/billing/money';
import { formatDateISO } from '@/lib/billing/dates';
import { computeDocumentTotals, computeLineTotals, formatVatRateLabel } from '@/lib/billing/invoice-math';
import { buildEpcSepaPayload, formatIbanDisplay, generateEpcQrDataUrl } from '@/lib/billing/sepa';
import {
  DEFAULT_BRAND_PRIMARY,
  DEFAULT_BRAND_SECONDARY,
  lightenHex,
  normalizeHexColor,
} from '@/lib/branding/workspace-theme';
import type { QuickDocumentLine, QuickDocumentRow, WorkspaceRow } from '@/lib/types';
import { fetchUserWorkspace } from '@/lib/supabase/workspace-resolver';

export const runtime = 'nodejs';

function pdfSafeText(str: string): string {
  return str.replace(/[\u202F\u00A0]/g, ' ');
}

function pdfMoney(cents: number, currency: string): string {
  return pdfSafeText(formatMoney(cents, currency, 'fr'));
}

const styles = StyleSheet.create({
  page: {
    padding: 36,
    fontSize: 9.5,
    fontFamily: 'Helvetica',
    color: '#111318',
    lineHeight: 1.4,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 22,
    borderBottomWidth: 1,
    borderBottomColor: '#E5E7EB',
    paddingBottom: 14,
  },
  emitterBox: {
    width: '56%',
  },
  docMetaBox: {
    width: '40%',
    alignItems: 'flex-end',
  },
  brandTitle: {
    fontSize: 15,
    fontFamily: 'Helvetica-Bold',
    color: '#111318',
    marginBottom: 4,
  },
  muted: {
    color: '#5B6270',
    fontSize: 8.5,
  },
  docKindBadge: {
    fontSize: 15,
    fontFamily: 'Helvetica-Bold',
    color: '#D95D24',
    marginBottom: 4,
  },
  docNumber: {
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
    marginBottom: 6,
  },
  partiesRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 18,
  },
  clientBox: {
    width: '54%',
    backgroundColor: '#F8F9FB',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    padding: 10,
  },
  termsBox: {
    width: '42%',
    padding: 10,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
  },
  sectionLabel: {
    fontSize: 7.5,
    fontFamily: 'Helvetica-Bold',
    textTransform: 'uppercase',
    color: '#5B6270',
    marginBottom: 4,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#F1F3F6',
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: '#D1D5DB',
    paddingVertical: 6,
    paddingHorizontal: 6,
    fontSize: 8,
    fontFamily: 'Helvetica-Bold',
  },
  tableRow: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderColor: '#EFEFEF',
    paddingVertical: 7,
    paddingHorizontal: 6,
    fontSize: 9,
  },
  colDesc: { width: '38%' },
  colQty: { width: '9%', textAlign: 'right' },
  colUnit: { width: '9%', textAlign: 'center' },
  colPrice: { width: '14%', textAlign: 'right' },
  colDisc: { width: '8%', textAlign: 'right' },
  colVat: { width: '8%', textAlign: 'right' },
  colTotal: { width: '14%', textAlign: 'right', fontFamily: 'Helvetica-Bold' },
  totalsSection: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 16,
  },
  notesCol: {
    width: '52%',
    paddingRight: 14,
  },
  totalsBox: {
    width: '44%',
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    padding: 10,
    backgroundColor: '#FAFBFD',
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  totalGrand: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: '#D1D5DB',
    marginTop: 6,
    paddingTop: 6,
    fontSize: 11,
    fontFamily: 'Helvetica-Bold',
  },
  paymentSection: {
    marginTop: 18,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E5E7EB',
    borderRadius: 4,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  paymentDetails: {
    width: '72%',
  },
  qrBox: {
    width: 82,
    alignItems: 'center',
  },
  qrImage: {
    width: 74,
    height: 74,
  },
  signatureBox: {
    marginTop: 20,
    padding: 12,
    borderWidth: 1,
    borderColor: '#D1D5DB',
    borderStyle: 'dashed',
    borderRadius: 4,
    minHeight: 68,
  },
  footerLegal: {
    position: 'absolute',
    bottom: 24,
    left: 36,
    right: 36,
    borderTopWidth: 1,
    borderTopColor: '#E5E7EB',
    paddingTop: 8,
    fontSize: 7.5,
    color: '#6B7280',
    lineHeight: 1.35,
  },
});

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!z.string().uuid().safeParse(id).success) {
    return NextResponse.json({ error: 'INVALID_ID' }, { status: 400 });
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: 'UNAUTHORIZED' }, { status: 401 });

  const workspaceRaw = await fetchUserWorkspace(supabase, user.id, { userEmail: user.email });
  if (!workspaceRaw) return NextResponse.json({ error: 'WORKSPACE_NOT_FOUND' }, { status: 404 });
  const workspace = workspaceRaw as WorkspaceRow;
  const { getBestDbClient } = await import('@/lib/supabase/admin');
  const db = getBestDbClient(supabase);

  const { data: docRaw } = await db
    .from('quick_documents')
    .select('*, contacts(display_name, first_name, email_primary)')
    .eq('id', id)
    .eq('workspace_id', workspace.id)
    .maybeSingle();

  if (!docRaw) return NextResponse.json({ error: 'NOT_FOUND' }, { status: 404 });

  const doc = docRaw as QuickDocumentRow & {
    contacts?: { display_name?: string; first_name?: string; email_primary?: string } | null;
  };

  const lines = (Array.isArray(doc.lines_json) ? doc.lines_json : []) as QuickDocumentLine[];
  const vatExempt293b = Boolean(workspace.vat_exempt_293b);
  const computed = computeDocumentTotals(lines, vatExempt293b);
  const subtotalHtCents = doc.subtotal_ht_cents ?? computed.subtotalHtCents;
  const vatTotalCents = doc.vat_total_cents ?? computed.vatTotalCents;
  const totalTtcCents = doc.total_cents ?? computed.totalTtcCents;
  const vatBreakdown =
    Array.isArray(doc.vat_breakdown_json) && doc.vat_breakdown_json.length > 0
      ? doc.vat_breakdown_json
      : computed.vatBreakdown;

  const amountPaidCents = doc.amount_paid_cents ?? 0;
  const remainingCents = Math.max(0, totalTtcCents - amountPaidCents);
  const docNumber = doc.doc_number ?? doc.temp_reference ?? 'BROUILLON';
  const normalizedKind = doc.doc_kind === 'QUICK_INVOICE' ? 'INVOICE' : doc.doc_kind;
  const kindLabel =
    normalizedKind === 'QUOTE' ? 'DEVIS' : normalizedKind === 'CREDIT_NOTE' ? 'AVOIR' : 'FACTURE';

  const clientName = doc.client_name ?? doc.contacts?.display_name ?? 'Client';
  const clientEmail = doc.client_email ?? doc.contacts?.email_primary ?? null;

  const emitterAddressParts = [
    workspace.address_line1,
    workspace.address_line2,
    [workspace.postal_code, workspace.city].filter(Boolean).join(' '),
  ].filter((part): part is string => Boolean(part && part.trim().length > 0));

  const emitterLegalLine = [
    workspace.legal_form,
    workspace.share_capital ? `Capital : ${workspace.share_capital}` : null,
    workspace.siren_siret ? `SIREN/SIRET : ${workspace.siren_siret}` : null,
    workspace.rcs_city ? `RCS ${workspace.rcs_city}` : null,
    workspace.vat_number ? `TVA : ${workspace.vat_number}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  let qrDataUrl: string | null = null;
  if (
    normalizedKind === 'INVOICE' &&
    remainingCents > 0 &&
    workspace.show_sepa_qr_on_pdf &&
    workspace.bank_iban &&
    workspace.bank_bic &&
    doc.currency.toUpperCase() === 'EUR'
  ) {
    const epcPayload = buildEpcSepaPayload({
      beneficiaryName: workspace.bank_account_holder || workspace.company_name,
      iban: workspace.bank_iban,
      bic: workspace.bank_bic,
      amountCents: remainingCents,
      currency: 'EUR',
      reference: docNumber,
    });
    if (epcPayload) {
      qrDataUrl = await generateEpcQrDataUrl(epcPayload);
    }
  }

  const issueFormatted = pdfSafeText(formatDateISO(doc.issue_date, 'fr'));
  const dueFormatted = doc.due_date ? pdfSafeText(formatDateISO(doc.due_date, 'fr')) : null;

  const lateNotice =
    workspace.legal_late_notice_fr?.trim() ||
    `En cas de retard de paiement professionnel, des pénalités de retard (${
      workspace.late_penalty_rate_text || '3 fois le taux d’intérêt légal'
    }) ainsi qu’une indemnité forfaitaire de 40 EUR pour frais de recouvrement s’appliquent de plein droit.`;

  const docBranding = workspace.document_branding;
  const brandPrimary = normalizeHexColor(
    docBranding?.accent_color ?? workspace.brand_primary_color,
    DEFAULT_BRAND_PRIMARY
  );
  const brandSecondary = normalizeHexColor(workspace.brand_secondary_color, DEFAULT_BRAND_SECONDARY);
  const brandSoft = lightenHex(brandPrimary, 0.91);
  const boxRadius = docBranding?.corner_style === 'sharp' ? 0 : 5;
  const boxBg = docBranding?.box_style === 'tinted' ? brandSoft : '#FFFFFF';
  const tpl = docBranding?.template ?? 'moderne';
  const logoHeight =
    docBranding?.logo_size === 'sm' ? 28 : docBranding?.logo_size === 'lg' ? 52 : 38;

  let logoDataUri: string | null = null;
  if (docBranding?.logo_path && docBranding.logo_path.startsWith(`${workspace.id}/`)) {
    try {
      const { createSupabaseAdmin } = await import('@/lib/supabase/admin');
      const admin = createSupabaseAdmin();
      const { data: blob } = await admin.storage
        .from('workspace-assets')
        .download(docBranding.logo_path);
      if (blob) {
        const buf = Buffer.from(await blob.arrayBuffer());
        const mime = docBranding.logo_path.endsWith('.png')
          ? 'image/png'
          : docBranding.logo_path.endsWith('.webp')
          ? 'image/webp'
          : 'image/jpeg';
        logoDataUri = `data:${mime};base64,${buf.toString('base64')}`;
      }
    } catch {
      // Non-blocking if logo cannot be fetched
    }
  }

  const pdfElement = React.createElement(
    Document,
    null,
    React.createElement(
      Page,
      {
        size: 'A4',
        style: {
          ...styles.page,
          borderWidth: tpl === 'corporate' ? 1 : 0,
          borderColor: tpl === 'corporate' ? '#D1D5DB' : 'transparent',
        },
      },
      // Header
      React.createElement(
        View,
        {
          style: {
            ...styles.headerRow,
            borderBottomColor: brandPrimary,
            borderBottomWidth: tpl === 'signature' ? 2 : 1.5,
            backgroundColor: tpl === 'moderne' && boxBg !== '#FFFFFF' ? boxBg : undefined,
            padding: tpl === 'moderne' && boxBg !== '#FFFFFF' ? 10 : undefined,
            borderRadius: tpl === 'moderne' ? boxRadius : undefined,
          },
        },
        React.createElement(
          View,
          { style: styles.emitterBox },
          logoDataUri
            ? React.createElement(Image, {
                src: logoDataUri,
                style: { height: logoHeight, width: 'auto', objectFit: 'contain', marginBottom: 8 },
              })
            : null,
          React.createElement(
            Text,
            { style: { ...styles.brandTitle, color: brandSecondary } },
            pdfSafeText(workspace.company_name)
          ),
          emitterAddressParts.map((line, i) =>
            React.createElement(Text, { key: `addr-${i}`, style: styles.muted }, pdfSafeText(line))
          ),
          emitterLegalLine
            ? React.createElement(Text, { style: styles.muted }, pdfSafeText(emitterLegalLine))
            : null,
          React.createElement(
            Text,
            { style: styles.muted },
            pdfSafeText(workspace.response_notification_email || workspace.reply_to_email)
          )
        ),
        React.createElement(
          View,
          { style: styles.docMetaBox },
          React.createElement(
            Text,
            { style: { ...styles.docKindBadge, color: brandPrimary } },
            kindLabel
          ),
          React.createElement(
            Text,
            { style: { ...styles.docNumber, color: brandSecondary } },
            pdfSafeText(docNumber)
          ),
          React.createElement(Text, { style: styles.muted }, `Date d'émission : ${issueFormatted}`),
          dueFormatted
            ? React.createElement(
                Text,
                { style: styles.muted },
                `${normalizedKind === 'QUOTE' ? 'Valable jusqu’au' : 'Échéance de paiement'} : ${dueFormatted}`
              )
            : null,
          doc.purchase_order_ref
            ? React.createElement(
                Text,
                { style: styles.muted },
                `Bon de commande : ${pdfSafeText(doc.purchase_order_ref)}`
              )
            : null
        )
      ),

      // Parties
      React.createElement(
        View,
        { style: styles.partiesRow },
        React.createElement(
          View,
          { style: styles.clientBox },
          React.createElement(Text, { style: styles.sectionLabel }, 'Client / Destinataire'),
          React.createElement(
            Text,
            { style: { fontFamily: 'Helvetica-Bold', marginBottom: 2 } },
            pdfSafeText(clientName)
          ),
          doc.client_first_name
            ? React.createElement(
                Text,
                { style: styles.muted },
                `À l’attention de ${pdfSafeText(doc.client_first_name)}`
              )
            : null,
          doc.client_address
            ? React.createElement(Text, { style: styles.muted }, pdfSafeText(doc.client_address))
            : null,
          clientEmail ? React.createElement(Text, { style: styles.muted }, pdfSafeText(clientEmail)) : null,
          doc.client_siren
            ? React.createElement(Text, { style: styles.muted }, `SIREN/SIRET : ${pdfSafeText(doc.client_siren)}`)
            : null,
          doc.client_vat
            ? React.createElement(Text, { style: styles.muted }, `TVA intra : ${pdfSafeText(doc.client_vat)}`)
            : null
        ),
        React.createElement(
          View,
          { style: styles.termsBox },
          React.createElement(Text, { style: styles.sectionLabel }, 'Conditions'),
          React.createElement(
            Text,
            { style: styles.muted },
            pdfSafeText(doc.payment_terms_text || 'Règlement à 30 jours date de facture')
          ),
          normalizedKind === 'INVOICE'
            ? React.createElement(
                Text,
                { style: { ...styles.muted, marginTop: 4 } },
                'Aucun escompte accordé pour paiement anticipé.'
              )
            : null
        )
      ),

      // Table Header
      React.createElement(
        View,
        { style: { ...styles.tableHeader, backgroundColor: brandSoft, borderColor: brandPrimary } },
        React.createElement(Text, { style: styles.colDesc }, 'Désignation'),
        React.createElement(Text, { style: styles.colQty }, 'Qté'),
        React.createElement(Text, { style: styles.colUnit }, 'Unité'),
        React.createElement(Text, { style: styles.colPrice }, 'PU HT'),
        React.createElement(Text, { style: styles.colDisc }, 'Remise'),
        React.createElement(Text, { style: styles.colVat }, 'TVA'),
        React.createElement(Text, { style: styles.colTotal }, 'Total HT')
      ),

      // Table Rows
      lines.map((line, idx) => {
        const lineCalc = computeLineTotals(line, vatExempt293b);
        return React.createElement(
          View,
          { key: `line-${idx}`, style: styles.tableRow },
          React.createElement(Text, { style: styles.colDesc }, pdfSafeText(line.label)),
          React.createElement(Text, { style: styles.colQty }, String(line.quantity)),
          React.createElement(Text, { style: styles.colUnit }, pdfSafeText(line.unit || '-')),
          React.createElement(Text, { style: styles.colPrice }, pdfMoney(line.unit_price_cents, doc.currency)),
          React.createElement(
            Text,
            { style: styles.colDisc },
            line.discount_pct && line.discount_pct > 0 ? `${line.discount_pct}%` : '-'
          ),
          React.createElement(
            Text,
            { style: styles.colVat },
            vatExempt293b ? '0%' : pdfSafeText(formatVatRateLabel(lineCalc.effectiveVatBps))
          ),
          React.createElement(Text, { style: styles.colTotal }, pdfMoney(lineCalc.lineHtCents, doc.currency))
        );
      }),

      // Totals & Notes
      React.createElement(
        View,
        { style: styles.totalsSection },
        React.createElement(
          View,
          { style: styles.notesCol },
          doc.notes
            ? React.createElement(
                View,
                null,
                React.createElement(Text, { style: styles.sectionLabel }, 'Notes'),
                React.createElement(Text, { style: styles.muted }, pdfSafeText(doc.notes))
              )
            : null,
          vatExempt293b
            ? React.createElement(
                Text,
                { style: { ...styles.muted, marginTop: 8, fontFamily: 'Helvetica-Bold' } },
                'TVA non applicable, art. 293 B du CGI.'
              )
            : null
        ),
        React.createElement(
          View,
          { style: styles.totalsBox },
          React.createElement(
            View,
            { style: styles.totalRow },
            React.createElement(Text, null, 'Total HT'),
            React.createElement(Text, null, pdfMoney(subtotalHtCents, doc.currency))
          ),
          !vatExempt293b
            ? vatBreakdown.map((v, i) =>
                React.createElement(
                  View,
                  { key: `vat-${i}`, style: styles.totalRow },
                  React.createElement(
                    Text,
                    { style: styles.muted },
                    `TVA ${pdfSafeText(formatVatRateLabel(v.rate_bps))} (base ${pdfMoney(v.base_ht_cents, doc.currency)})`
                  ),
                  React.createElement(Text, { style: styles.muted }, pdfMoney(v.vat_cents, doc.currency))
                )
              )
            : null,
          React.createElement(
            View,
            { style: styles.totalRow },
            React.createElement(Text, null, 'Total TVA'),
            React.createElement(Text, null, pdfMoney(vatExempt293b ? 0 : vatTotalCents, doc.currency))
          ),
          React.createElement(
            View,
            { style: { ...styles.totalGrand, borderTopColor: brandPrimary } },
            React.createElement(Text, { style: { color: brandSecondary } }, normalizedKind === 'CREDIT_NOTE' ? 'Total Avoir TTC' : 'Total TTC'),
            React.createElement(Text, { style: { color: brandPrimary } }, pdfMoney(totalTtcCents, doc.currency))
          ),
          amountPaidCents > 0
            ? React.createElement(
                View,
                null,
                React.createElement(
                  View,
                  { style: { ...styles.totalRow, marginTop: 6 } },
                  React.createElement(Text, { style: styles.muted }, 'Déjà réglé'),
                  React.createElement(Text, { style: styles.muted }, `- ${pdfMoney(amountPaidCents, doc.currency)}`)
                ),
                React.createElement(
                  View,
                  { style: styles.totalRow },
                  React.createElement(Text, { style: { fontFamily: 'Helvetica-Bold' } }, 'Reste à payer'),
                  React.createElement(
                    Text,
                    { style: { fontFamily: 'Helvetica-Bold' } },
                    pdfMoney(remainingCents, doc.currency)
                  )
                )
              )
            : null
        )
      ),

      // Quote agreement block OR Invoice direct SEPA payment block
      normalizedKind === 'QUOTE'
        ? React.createElement(
            View,
            { style: styles.signatureBox },
            React.createElement(Text, { style: styles.sectionLabel }, 'Acceptation du devis'),
            React.createElement(
              Text,
              { style: styles.muted },
              'Bon pour accord, date, cachet et signature du client :'
            )
          )
        : normalizedKind === 'INVOICE'
        ? React.createElement(
            View,
            { style: styles.paymentSection },
            React.createElement(
              View,
              { style: styles.paymentDetails },
              React.createElement(Text, { style: styles.sectionLabel }, 'Règlement direct (0 % d’intermédiaire)'),
              React.createElement(
                Text,
                { style: styles.muted },
                `Bénéficiaire : ${pdfSafeText(workspace.bank_account_holder || workspace.company_name)}`
              ),
              workspace.bank_iban
                ? React.createElement(
                    Text,
                    { style: { fontFamily: 'Helvetica-Bold', marginTop: 2 } },
                    `IBAN : ${pdfSafeText(formatIbanDisplay(workspace.bank_iban))}`
                  )
                : null,
              workspace.bank_bic
                ? React.createElement(Text, { style: styles.muted }, `BIC : ${pdfSafeText(workspace.bank_bic)}`)
                : null,
              React.createElement(
                Text,
                { style: styles.muted },
                `Référence à indiquer sur le virement : ${pdfSafeText(docNumber)}`
              ),
              workspace.payment_instructions
                ? React.createElement(
                    Text,
                    { style: { ...styles.muted, marginTop: 4 } },
                    pdfSafeText(workspace.payment_instructions)
                  )
                : null
            ),
            qrDataUrl
              ? React.createElement(
                  View,
                  { style: styles.qrBox },
                  React.createElement(Image, { style: styles.qrImage, src: qrDataUrl }),
                  React.createElement(Text, { style: { fontSize: 6.5, color: '#5B6270', marginTop: 2 } }, 'QR Virement SEPA')
                )
              : null
          )
        : null,

      // Legal footer
      React.createElement(
        View,
        { style: styles.footerLegal },
        normalizedKind === 'INVOICE' ? React.createElement(Text, null, pdfSafeText(lateNotice)) : null,
        React.createElement(
          Text,
          { style: { marginTop: 2 } },
          pdfSafeText(
            `${workspace.company_name}${emitterLegalLine ? ` · ${emitterLegalLine}` : ''} · Document généré via Avelonn Recover.`
          )
        )
      )
    )
  );

  const buffer = await renderToBuffer(pdfElement);
  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="${docNumber}.pdf"`,
      'Cache-Control': 'no-store',
    },
  });
}
