import { serve } from 'https://deno.land/std@0.224.0/http/server.ts';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

interface WhatsAppBillRequest {
  phone: string;
  customerName: string;
  billNo: string;
  totalPieces: number | string;
  netAmount: number | string;
  balance: number | string;
  dueDate: string;
  pdfUrl: string;
  filename?: string;
}

serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const whatsappToken = Deno.env.get('WHATSAPP_TOKEN');
    const phoneNumberId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID');

    if (!whatsappToken || !phoneNumberId) {
      return new Response(
        JSON.stringify({
          success: false,
          error:
            'Missing WHATSAPP_TOKEN or WHATSAPP_PHONE_NUMBER_ID in Supabase Edge Function secrets.',
        }),
        {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const body = (await req.json()) as WhatsAppBillRequest;
    const {
      phone,
      customerName,
      billNo,
      totalPieces,
      netAmount,
      balance,
      dueDate,
      pdfUrl,
      filename,
    } = body;

    if (!phone || !customerName || !billNo || !pdfUrl) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'Missing required fields: phone, customerName, billNo, or pdfUrl.',
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    const digits = phone.replace(/\D/g, '');
    const toPhone = digits.length === 10 ? `91${digits}` : digits;

    const cleanName = customerName
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '_')
      .replace(/[^A-Z0-9_]/g, '');
    const documentFilename =
      filename || `RDC_${cleanName || 'CUSTOMER'}_${billNo}.pdf`;

    const metaPayload = {
      messaging_product: 'whatsapp',
      to: toPhone,
      type: 'template',
      template: {
        name: 'rdc_bill_receipt',
        language: { code: 'en' },
        components: [
          {
            type: 'header',
            parameters: [
              {
                type: 'document',
                document: {
                  link: pdfUrl,
                  filename: documentFilename,
                },
              },
            ],
          },
          {
            type: 'body',
            parameters: [
              { type: 'text', text: String(customerName) },
              { type: 'text', text: String(billNo) },
              { type: 'text', text: String(totalPieces) },
              { type: 'text', text: String(netAmount) },
              { type: 'text', text: String(balance) },
              { type: 'text', text: String(dueDate) },
            ],
          },
        ],
      },
    };

    const metaResponse = await fetch(
      `https://graph.facebook.com/v26.0/${phoneNumberId}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${whatsappToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(metaPayload),
      }
    );

    const metaResult = await metaResponse.json();

    if (!metaResponse.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          status: metaResponse.status,
          error: metaResult?.error?.message || 'Meta WhatsApp API error',
          details: metaResult,
        }),
        {
          status: metaResponse.status,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        }
      );
    }

    return new Response(
      JSON.stringify({
        success: true,
        whatsapp_sent: true,
        messageId: metaResult?.messages?.[0]?.id ?? null,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  } catch (err) {
    return new Response(
      JSON.stringify({
        success: false,
        error: err instanceof Error ? err.message : 'Unexpected server error',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      }
    );
  }
});

