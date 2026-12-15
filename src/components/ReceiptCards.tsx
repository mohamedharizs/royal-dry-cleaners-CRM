import React from 'react';
import { BUSINESS_INFO, RECEIPT_CONDITIONS } from '../constants';
import type { BillItem } from '../types';
import {
  formatBillNo,
  formatDateDDMMYYYY,
  formatPlainNumber,
} from '../utils/format';

export interface ReceiptPreviewData {
  billNo: number;
  customerName: string;
  customerPhone: string;
  bookingDate: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  items: BillItem[];
  totalQty: number;
  subTotal: number;
  additionalCharges: number;
  discount: number;
  netAmount: number;
  advance: number;
  balance: number;
}

const CARD_WIDTH = 397; // 105mm at 96dpi
const CARD_HEIGHT = 559; // 148mm at 96dpi

const baseCardStyle: React.CSSProperties = {
  width: `${CARD_WIDTH}px`,
  height: `${CARD_HEIGHT}px`,
  backgroundColor: '#ffffff',
  color: '#111827',
  fontFamily: 'Arial, Helvetica, sans-serif',
  boxSizing: 'border-box',
  padding: '10px 10px 6px 10px',
  display: 'flex',
  flexDirection: 'column',
  justifyContent: 'space-between',
  position: 'relative',
  overflow: 'hidden',
  lineHeight: 1.2,
};

export const ReceiptFrontCard: React.FC<{ data: ReceiptPreviewData }> = ({
  data,
}) => {
  const validItems = data.items.filter(
    (item) => item.clothName.trim() !== '' || item.rate > 0 || item.qty > 0
  );
  const displayItems = validItems.length > 0 ? validItems : data.items.slice(0, 1);
  // Pad empty rows so the classic receipt table looks structured without overflowing A6 height
  const minRows = 4;
  const emptyRowsCount = Math.max(0, minRows - displayItems.length);

  return (
    <div className="rdc-receipt-card" style={baseCardStyle}>
      {/* Outer double border box */}
      <div
        style={{
          border: '2px solid #0f172a',
          padding: '2px',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            border: '1px solid #0f172a',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            padding: '7px 8px 5px 8px',
          }}
        >
          {/* Top Header matching website lockup */}
          <div
            style={{
              borderBottom: '1.5px solid #14532d',
              paddingBottom: '5px',
              marginBottom: '5px',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '10px',
              }}
            >
              <img
                src="/logo.png"
                alt="RDC"
                style={{
                  height: '24px',
                  width: 'auto',
                  objectFit: 'contain',
                  display: 'block',
                  flexShrink: 0,
                }}
              />
              <div style={{ textAlign: 'left' }}>
                <span
                  style={{
                    display: 'block',
                    fontSize: '14.5px',
                    fontWeight: 800,
                    letterSpacing: '0.6px',
                    lineHeight: 1.2,
                    marginBottom: '2px',
                    color: '#0f172a',
                  }}
                >
                  {BUSINESS_INFO.name}
                </span>
                <span
                  style={{
                    display: 'block',
                    fontSize: '6.8px',
                    fontWeight: 700,
                    letterSpacing: '0.8px',
                    lineHeight: 1.2,
                    color: '#14532d',
                  }}
                >
                  {BUSINESS_INFO.tagline}
                </span>
              </div>
            </div>
            <div
              style={{
                fontSize: '7.2px',
                fontWeight: 600,
                color: '#1e293b',
                marginTop: '3px',
                lineHeight: 1.25,
                textAlign: 'center',
              }}
            >
              {BUSINESS_INFO.address}
            </div>
            <div
              style={{
                fontSize: '8.2px',
                fontWeight: 700,
                color: '#0f172a',
                marginTop: '2px',
                textAlign: 'center',
              }}
            >
              Tel: {BUSINESS_INFO.phones[0]} / {BUSINESS_INFO.phones[1]}
            </div>
          </div>

          {/* Customer & Bill Grid */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              fontSize: '8.5px',
              lineHeight: 1.35,
              paddingBottom: '6px',
              marginBottom: '6px',
              gap: '6px',
            }}
          >
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: '3px' }}>
              <div>
                <span style={{ fontWeight: 600 }}>Customer&apos;s Name : </span>
                <span style={{ fontWeight: 700 }}>
                  Mrs / Mr {data.customerName ? data.customerName.toUpperCase() : '________'}
                </span>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>Contact Number : </span>
                <span style={{ fontWeight: 700 }}>
                  {data.customerPhone || '__________'}
                </span>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>Booking Date : </span>
                <span style={{ fontWeight: 700 }}>
                  {formatDateDDMMYYYY(data.bookingDate)}
                </span>
              </div>
            </div>

            <div
              style={{
                width: '122px',
                display: 'flex',
                flexDirection: 'column',
                gap: '3px',
                textAlign: 'right',
              }}
            >
              <div>
                <span style={{ fontWeight: 600 }}>Bill No : </span>
                <span style={{ fontWeight: 800, fontSize: '9.5px' }}>
                  {formatBillNo(data.billNo)}
                </span>
              </div>
              <div>
                <span style={{ fontWeight: 600 }}>Due Date : </span>
                <span style={{ fontWeight: 700 }}>
                  {formatDateDDMMYYYY(data.dueDate)}
                </span>
              </div>
            </div>
          </div>

          {/* Horizontal Divider */}
          <div
            style={{
              height: '1px',
              backgroundColor: '#0f172a',
              marginBottom: '6px',
              flexShrink: 0,
            }}
          />

          {/* Items Table */}
          <div
            style={{
              flex: 1,
              display: 'flex',
              flexDirection: 'column',
              border: '1px solid #0f172a',
            }}
          >
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '8.2px',
                tableLayout: 'fixed',
              }}
            >
              <thead>
                <tr
                  style={{
                    backgroundColor: '#f1f5f9',
                    borderBottom: '1px solid #0f172a',
                  }}
                >
                  <th
                    style={{
                      width: '30px',
                      borderRight: '1px solid #0f172a',
                      padding: '5px 4px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'center',
                      fontWeight: 700,
                    }}
                  >
                    S.No
                  </th>
                  <th
                    style={{
                      borderRight: '1px solid #0f172a',
                      padding: '5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'left',
                      fontWeight: 700,
                    }}
                  >
                    Particulars
                  </th>
                  <th
                    style={{
                      width: '34px',
                      borderRight: '1px solid #0f172a',
                      padding: '5px 4px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'center',
                      fontWeight: 700,
                    }}
                  >
                    Qty
                  </th>
                  <th
                    style={{
                      width: '46px',
                      borderRight: '1px solid #0f172a',
                      padding: '5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 700,
                    }}
                  >
                    Rate
                  </th>
                  <th
                    style={{
                      width: '56px',
                      padding: '5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 700,
                    }}
                  >
                    Amount
                  </th>
                </tr>
              </thead>
              <tbody>
                {displayItems.map((item, idx) => (
                  <tr
                    key={item.id || idx}
                    style={{ borderBottom: '1px solid #cbd5e1' }}
                  >
                    <td
                      style={{
                        borderRight: '1px solid #0f172a',
                        padding: '5px 4px',
                        lineHeight: 1.35,
                        textAlign: 'center',
                        verticalAlign: 'middle',
                      }}
                    >
                      {idx + 1}
                    </td>
                    <td
                      style={{
                        borderRight: '1px solid #0f172a',
                        padding: '5px 6px',
                        lineHeight: 1.35,
                        verticalAlign: 'middle',
                      }}
                    >
                      <div
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center',
                          gap: '6px',
                        }}
                      >
                        <span style={{ fontWeight: 600 }}>
                          {item.clothName ? item.clothName.toUpperCase() : '—'}
                        </span>
                        <span style={{ fontWeight: 800, flexShrink: 0 }}>
                          {item.serviceCode}
                        </span>
                      </div>
                    </td>
                    <td
                      style={{
                        borderRight: '1px solid #0f172a',
                        padding: '5px 4px',
                        lineHeight: 1.35,
                        textAlign: 'center',
                        verticalAlign: 'middle',
                      }}
                    >
                      {item.qty}
                    </td>
                    <td
                      style={{
                        borderRight: '1px solid #0f172a',
                        padding: '5px 6px',
                        lineHeight: 1.35,
                        textAlign: 'right',
                        verticalAlign: 'middle',
                      }}
                    >
                      {item.rate > 0 ? formatPlainNumber(item.rate) : '0'}
                    </td>
                    <td
                      style={{
                        padding: '5px 6px',
                        lineHeight: 1.35,
                        textAlign: 'right',
                        verticalAlign: 'middle',
                        fontWeight: 600,
                      }}
                    >
                      {formatPlainNumber(item.amount)}
                    </td>
                  </tr>
                ))}

                {Array.from({ length: emptyRowsCount }).map((_, idx) => (
                  <tr
                    key={`empty-${idx}`}
                    style={{ borderBottom: '1px solid #e2e8f0' }}
                  >
                    <td style={{ borderRight: '1px solid #0f172a', padding: '5px 4px', lineHeight: 1.35, verticalAlign: 'middle' }}>&nbsp;</td>
                    <td style={{ borderRight: '1px solid #0f172a', padding: '5px 6px', lineHeight: 1.35, verticalAlign: 'middle' }}>&nbsp;</td>
                    <td style={{ borderRight: '1px solid #0f172a', padding: '5px 4px', lineHeight: 1.35, verticalAlign: 'middle' }}>&nbsp;</td>
                    <td style={{ borderRight: '1px solid #0f172a', padding: '5px 6px', lineHeight: 1.35, verticalAlign: 'middle' }}>&nbsp;</td>
                    <td style={{ padding: '5px 6px', lineHeight: 1.35, verticalAlign: 'middle' }}>&nbsp;</td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* Spacer to push totals to bottom of table */}
            <div style={{ flex: 1 }} />

            {/* Totals Section */}
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: '8.2px',
                borderTop: '1.5px solid #0f172a',
                tableLayout: 'fixed',
              }}
            >
              <tbody>
                <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                  <td style={{ width: '30px' }} />
                  <td
                    style={{
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 700,
                      borderRight: '1px solid #0f172a',
                    }}
                  >
                    Total
                  </td>
                  <td
                    style={{
                      width: '34px',
                      padding: '3.5px 4px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'center',
                      fontWeight: 800,
                      borderRight: '1px solid #0f172a',
                    }}
                  >
                    {data.totalQty}
                  </td>
                  <td
                    style={{
                      width: '46px',
                      borderRight: '1px solid #0f172a',
                    }}
                  />
                  <td
                    style={{
                      width: '56px',
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 700,
                    }}
                  >
                    {formatPlainNumber(data.subTotal)}
                  </td>
                </tr>

                {data.additionalCharges > 0 && (
                  <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                    <td
                      colSpan={4}
                      style={{
                        padding: '3.5px 6px',
                        lineHeight: 1.35,
                        verticalAlign: 'middle',
                        textAlign: 'right',
                      }}
                    >
                      Additional Charges
                    </td>
                    <td
                      style={{
                        width: '56px',
                        padding: '3.5px 6px',
                        lineHeight: 1.35,
                        verticalAlign: 'middle',
                        textAlign: 'right',
                        borderLeft: '1px solid #0f172a',
                      }}
                    >
                      {formatPlainNumber(data.additionalCharges)}
                    </td>
                  </tr>
                )}

                {data.discount > 0 && (
                  <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                    <td
                      colSpan={4}
                      style={{
                        padding: '3.5px 6px',
                        lineHeight: 1.35,
                        verticalAlign: 'middle',
                        textAlign: 'right',
                      }}
                    >
                      Discount
                    </td>
                    <td
                      style={{
                        width: '56px',
                        padding: '3.5px 6px',
                        lineHeight: 1.35,
                        verticalAlign: 'middle',
                        textAlign: 'right',
                        borderLeft: '1px solid #0f172a',
                      }}
                    >
                      -{formatPlainNumber(data.discount)}
                    </td>
                  </tr>
                )}

                <tr
                  style={{
                    borderBottom: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                  }}
                >
                  <td
                    colSpan={4}
                    style={{
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 800,
                    }}
                  >
                    Net Amount
                  </td>
                  <td
                    style={{
                      width: '56px',
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 800,
                      borderLeft: '1px solid #0f172a',
                    }}
                  >
                    {formatPlainNumber(data.netAmount)}
                  </td>
                </tr>

                <tr style={{ borderBottom: '1px solid #cbd5e1' }}>
                  <td
                    colSpan={4}
                    style={{
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                    }}
                  >
                    Advance
                  </td>
                  <td
                    style={{
                      width: '56px',
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      borderLeft: '1px solid #0f172a',
                    }}
                  >
                    {formatPlainNumber(data.advance)}
                  </td>
                </tr>

                <tr>
                  <td
                    colSpan={4}
                    style={{
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 800,
                    }}
                  >
                    Balance
                  </td>
                  <td
                    style={{
                      width: '56px',
                      padding: '3.5px 6px',
                      lineHeight: 1.35,
                      verticalAlign: 'middle',
                      textAlign: 'right',
                      fontWeight: 800,
                      borderLeft: '1px solid #0f172a',
                    }}
                  >
                    {formatPlainNumber(data.balance)}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* Card Footer inside box */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              paddingTop: '10px',
              fontSize: '8.5px',
              fontWeight: 700,
              color: '#0f172a',
              flexShrink: 0,
            }}
          >
            <span>P.T.O</span>
            <span>For {BUSINESS_INFO.name}</span>
          </div>
        </div>
      </div>

      {/* Centered outside bottom border */}
      <div
        style={{
          textAlign: 'center',
          fontSize: '8px',
          fontWeight: 700,
          color: '#0f172a',
          paddingTop: '4px',
          letterSpacing: '0.3px',
        }}
      >
        Working Hours : {BUSINESS_INFO.workingHours}
      </div>
    </div>
  );
};

export const ReceiptBackCard: React.FC = () => {
  return (
    <div className="rdc-receipt-card" style={baseCardStyle}>
      <div
        style={{
          border: '2px solid #0f172a',
          padding: '2px',
          flex: 1,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div
          style={{
            border: '1px solid #0f172a',
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            padding: '14px 14px 12px 14px',
          }}
        >
          {/* Centered boxed title */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'center',
              marginBottom: '14px',
            }}
          >
            <div
              style={{
                border: '1.5px solid #0f172a',
                padding: '4px 18px',
                fontSize: '12px',
                fontWeight: 800,
                letterSpacing: '1.2px',
                color: '#0f172a',
                backgroundColor: '#f8fafc',
              }}
            >
              CONDITIONS
            </div>
          </div>

          {/* Numbered list 1 to 8 */}
          <ol
            style={{
              margin: 0,
              paddingLeft: '16px',
              display: 'flex',
              flexDirection: 'column',
              gap: '9px',
              fontSize: '9px',
              lineHeight: 1.42,
              color: '#0f172a',
            }}
          >
            {RECEIPT_CONDITIONS.map((cond, idx) => (
              <li key={idx} style={{ paddingLeft: '3px' }}>
                {cond}
              </li>
            ))}
          </ol>

          <div style={{ flex: 1 }} />

          <div
            style={{
              borderTop: '1px solid #cbd5e1',
              paddingTop: '6px',
              textAlign: 'center',
              fontSize: '8px',
              fontWeight: 700,
              color: '#334155',
            }}
          >
            {BUSINESS_INFO.name} • AVADI, CHENNAI 600071
          </div>
        </div>
      </div>

      {/* Bottom spacer matching Front card's outside footer height */}
      <div
        style={{
          textAlign: 'center',
          fontSize: '8px',
          fontWeight: 700,
          color: '#0f172a',
          paddingTop: '4px',
          letterSpacing: '0.3px',
        }}
      >
        Thank You! Visit Again
      </div>
    </div>
  );
};

