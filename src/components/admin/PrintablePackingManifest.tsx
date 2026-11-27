'use client';
import React from 'react';
import { Order, OrderItem } from '@/types';
import { formatNaira } from '@/utils/format';
import { OrderDispatchMeta } from '@/utils/dispatch';

interface PrintablePackingManifestProps {
  orders: Order[];
  itemsByOrderId?: Record<string, OrderItem[]>;
  dispatchMetaByOrderId?: Record<string, OrderDispatchMeta>;
  onClose: () => void;
}

export default function PrintablePackingManifest({
  orders,
  itemsByOrderId = {},
  dispatchMetaByOrderId = {},
  onClose,
}: PrintablePackingManifestProps) {
  const isMultiOrder = orders.length > 1;
  const printDate = new Date().toLocaleDateString('en-NG', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
  const printTime = new Date().toLocaleTimeString('en-NG', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const totalRunValue = orders.reduce((sum, o) => sum + o.total_amount, 0);

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <style jsx global>{`
        @media print {
          body * {
            visibility: hidden !important;
          }
          #ggn-printable-manifest,
          #ggn-printable-manifest * {
            visibility: visible !important;
          }
          #ggn-printable-manifest {
            position: absolute !important;
            left: 0 !important;
            top: 0 !important;
            width: 100% !important;
            margin: 0 !important;
            padding: 16px !important;
            background: white !important;
            box-shadow: none !important;
            border: none !important;
          }
          .no-print {
            display: none !important;
          }
          .page-break {
            page-break-after: always;
          }
        }
      `}</style>

      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-5xl max-h-[96vh] overflow-hidden flex flex-col border border-gray-200">
        {/* MODAL CONTROL HEADER (Hidden when printing) */}
        <div className="p-4 sm:p-5 border-b border-gray-200 bg-gray-50 flex flex-wrap justify-between items-center gap-3 no-print">
          <div className="flex items-center gap-3">
            <span className="p-2 rounded-xl bg-[#0F3024] text-white text-lg">🖨️</span>
            <div>
              <h2 className="text-base font-black text-gray-900">
                {isMultiOrder ? `Dispatch Run-Sheet (${orders.length} Stops)` : `Packing Slip: ${orders[0]?.tracking_number}`}
              </h2>
              <p className="text-xs text-gray-500">
                Print on standard A4 or thermal printer for packhouse staging and dispatch handover.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrint}
              className="inline-flex items-center gap-2 bg-[#0F3024] hover:bg-[#164332] text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-sm"
            >
              <span>🖨️</span> Print Document
            </button>
            <button
              type="button"
              onClick={onClose}
              className="text-gray-500 hover:text-gray-800 text-xs font-bold px-3 py-2 rounded-xl border border-gray-200 hover:bg-gray-100 transition-colors"
            >
              Close
            </button>
          </div>
        </div>

        {/* PRINTABLE CONTENT CONTAINER */}
        <div id="ggn-printable-manifest" className="p-6 sm:p-8 overflow-y-auto bg-white flex-1 text-black font-sans">
          
          {/* ================================================================= */}
          {/* VIEW 1: MULTI-ORDER DISPATCH RUN-SHEET (WHEN 2+ ORDERS ARE SELECTED) */}
          {/* ================================================================= */}
          {isMultiOrder ? (
            <div>
              {/* BRAND HEADER */}
              <div className="border-b-2 border-black pb-4 mb-6 flex justify-between items-start">
                <div>
                  <h1 className="text-2xl font-black uppercase tracking-tight text-black">
                    GREEN GROWN NATURAL
                  </h1>
                  <p className="text-xs font-bold uppercase tracking-wider text-gray-700">
                    Agro Logistics & Delivery Run-Sheet
                  </p>
                  <p className="text-[11px] text-gray-600 mt-1">
                    Farm Dispatch Hub: Lagos & Ogun Regional Agro Fulfillment
                  </p>
                </div>
                <div className="text-right text-xs">
                  <p className="font-bold">Printed: {printDate} @ {printTime}</p>
                  <p className="text-gray-600 font-medium mt-0.5">Manifest #{Date.now().toString().slice(-6)}</p>
                  <p className="font-black text-sm mt-1 text-black">
                    {orders.length} Stops • Total: {formatNaira(totalRunValue)}
                  </p>
                </div>
              </div>

              {/* RUN-SHEET STOPS TABLE */}
              <table className="w-full text-left border-collapse text-xs border border-gray-300 mb-6">
                <thead>
                  <tr className="bg-gray-100 border-b border-gray-300 font-bold uppercase">
                    <th className="p-2 border-r border-gray-300 w-10 text-center">Stop</th>
                    <th className="p-2 border-r border-gray-300 w-28">Order ID</th>
                    <th className="p-2 border-r border-gray-300 w-44">Recipient & Phone</th>
                    <th className="p-2 border-r border-gray-300">Delivery Address</th>
                    <th className="p-2 border-r border-gray-300 w-24 text-right">Payment</th>
                    <th className="p-2 border-r border-gray-300 w-24">Assigned Rider</th>
                    <th className="p-2 w-28 text-center">Recipient Sign</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-300">
                  {orders.map((ord, idx) => {
                    const meta = dispatchMetaByOrderId[ord.id] || {};
                    const riderName = meta.rider_name || ord.rider_name || 'Fleet Assigned';
                    return (
                      <tr key={ord.id} className="hover:bg-gray-50">
                        <td className="p-2 border-r border-gray-300 text-center font-black text-sm">
                          {idx + 1}
                        </td>
                        <td className="p-2 border-r border-gray-300">
                          <p className="font-bold">{ord.tracking_number}</p>
                          <p className="text-[10px] text-gray-500">{new Date(ord.created_at).toLocaleDateString()}</p>
                        </td>
                        <td className="p-2 border-r border-gray-300">
                          <p className="font-bold">{ord.first_name} {ord.last_name}</p>
                          <p className="font-mono text-gray-700">{ord.contact_phone}</p>
                          {ord.additional_phone && (
                            <p className="text-[10px] text-gray-500">Alt: {ord.additional_phone}</p>
                          )}
                        </td>
                        <td className="p-2 border-r border-gray-300">
                          <p className="font-medium leading-snug">{ord.shipping_address}</p>
                          {ord.landmark && (
                            <p className="text-[10px] text-gray-600 italic">Near: {ord.landmark}</p>
                          )}
                          <p className="text-[10px] font-bold text-gray-700 mt-0.5">{ord.lga}, {ord.state}</p>
                        </td>
                        <td className="p-2 border-r border-gray-300 text-right">
                          <p className="font-bold">{formatNaira(ord.total_amount)}</p>
                          <span
                            className={`inline-block text-[9px] font-bold uppercase px-1 rounded ${
                              ord.payment_status === 'paid' ? 'bg-gray-200 text-black' : 'bg-black text-white'
                            }`}
                          >
                            {ord.payment_status === 'paid' ? 'PAID' : 'COLLECT CASH'}
                          </span>
                        </td>
                        <td className="p-2 border-r border-gray-300">
                          <p className="font-bold">{riderName}</p>
                          <p className="text-[10px] text-gray-500">{meta.rider_vehicle || ord.rider_vehicle || ''}</p>
                        </td>
                        <td className="p-2 text-center align-bottom">
                          <div className="border-b border-dotted border-gray-400 h-8"></div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>

              {/* RUN-SHEET FOOTER SIGN-OFF */}
              <div className="grid grid-cols-3 gap-6 pt-4 border-t border-gray-300 text-xs">
                <div>
                  <p className="font-bold uppercase tracking-wider text-gray-600">Packhouse Lead Sign-off:</p>
                  <div className="border-b border-black mt-8"></div>
                  <p className="text-[10px] text-gray-500 mt-1">Name & Signature</p>
                </div>
                <div>
                  <p className="font-bold uppercase tracking-wider text-gray-600">Rider Handover Receipt:</p>
                  <div className="border-b border-black mt-8"></div>
                  <p className="text-[10px] text-gray-500 mt-1">Rider Signature & Time</p>
                </div>
                <div>
                  <p className="font-bold uppercase tracking-wider text-gray-600">Return & Reconciliation:</p>
                  <div className="border-b border-black mt-8"></div>
                  <p className="text-[10px] text-gray-500 mt-1">Cash Reconciled & Logged</p>
                </div>
              </div>
            </div>
          ) : (
            /* ================================================================= */
            /* VIEW 2: INDIVIDUAL PACKING SLIP & CUSTOMER DELIVERY NOTE (1 ORDER) */
            /* ================================================================= */
            <div>
              {orders.map((ord) => {
                const meta = dispatchMetaByOrderId[ord.id] || {};
                const items = itemsByOrderId[ord.id] || ord.order_items || [];
                const riderName = meta.rider_name || ord.rider_name || 'In-House Fleet Rider';
                const riderPhone = meta.rider_phone || ord.rider_phone || 'Customer Care: 0800-446-3276';
                const riderVehicle = meta.rider_vehicle || ord.rider_vehicle || 'Standard Dispatch Bike';

                return (
                  <div key={ord.id} className="space-y-6">
                    {/* SLIP HEADER */}
                    <div className="border-b-2 border-black pb-4 flex justify-between items-start">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="w-8 h-8 rounded-lg bg-black text-white font-black flex items-center justify-center text-sm">
                            GGN
                          </span>
                          <h1 className="text-2xl font-black uppercase tracking-tight">GREEN GROWN NATURAL</h1>
                        </div>
                        <p className="text-xs font-bold uppercase tracking-wider text-gray-700 mt-1">
                          Official Produce Packing Slip & Delivery Manifest
                        </p>
                        <p className="text-[11px] text-gray-600">
                          Organic Farm Produce • Direct Harvest to Kitchen • Lagos, Nigeria
                        </p>
                      </div>

                      <div className="text-right">
                        <div className="border-2 border-black px-3 py-1 font-mono font-black text-sm uppercase">
                          {ord.tracking_number}
                        </div>
                        <p className="text-xs text-gray-600 mt-1 font-medium">Order Date: {new Date(ord.created_at).toLocaleDateString()}</p>
                        <p className="text-xs text-gray-600 font-medium">Dispatch Date: {printDate}</p>
                      </div>
                    </div>

                    {/* TWO-COLUMN METADATA GRID */}
                    <div className="grid grid-cols-2 gap-4 text-xs">
                      {/* RECIPIENT CARD */}
                      <div className="p-4 border border-black rounded-xl bg-gray-50/50">
                        <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">
                          Deliver To (Recipient):
                        </p>
                        <p className="text-sm font-black text-black">
                          {ord.first_name} {ord.last_name}
                        </p>
                        <p className="font-mono text-gray-900 mt-0.5">📞 {ord.contact_phone}</p>
                        {ord.additional_phone && (
                          <p className="text-[11px] text-gray-600">Alt Phone: {ord.additional_phone}</p>
                        )}
                        <p className="text-[11px] text-gray-600">✉️ {ord.email || 'No email provided'}</p>
                        
                        <div className="mt-2 pt-2 border-t border-gray-200">
                          <p className="font-bold text-gray-900 leading-snug">{ord.shipping_address}</p>
                          {ord.landmark && (
                            <p className="text-[11px] text-gray-600 italic">Landmark: {ord.landmark}</p>
                          )}
                          <p className="font-bold text-gray-800 text-[11px] mt-0.5">
                            {ord.lga}, {ord.state}
                          </p>
                        </div>
                      </div>

                      {/* LOGISTICS & FINANCIAL CARD */}
                      <div className="p-4 border border-black rounded-xl bg-gray-50/50 flex flex-col justify-between">
                        <div>
                          <p className="font-bold uppercase tracking-wider text-gray-500 mb-1">
                            Dispatch Logistics & Payment:
                          </p>
                          <p className="text-xs font-bold text-black">
                            🚴 Assigned Rider: <span className="font-black">{riderName}</span>
                          </p>
                          <p className="text-xs text-gray-700">📞 Rider Contact: {riderPhone}</p>
                          <p className="text-xs text-gray-700">🚚 Vehicle: {riderVehicle}</p>

                          {meta.dispatch_notes && (
                            <p className="text-[11px] text-gray-700 italic mt-1 bg-yellow-50 p-1 rounded border border-yellow-200">
                              📌 Note: {meta.dispatch_notes}
                            </p>
                          )}
                        </div>

                        <div className="mt-3 pt-2 border-t border-gray-200 flex justify-between items-end">
                          <div>
                            <p className="text-[10px] font-bold uppercase text-gray-500">Payment Status:</p>
                            <span
                              className={`inline-block text-xs font-black uppercase px-2 py-0.5 rounded ${
                                ord.payment_status === 'paid'
                                  ? 'bg-black text-white'
                                  : 'bg-yellow-200 text-yellow-900 border border-yellow-400'
                              }`}
                            >
                              {ord.payment_status === 'paid' ? 'PAID IN FULL (ONLINE)' : 'PAY ON DELIVERY'}
                            </span>
                          </div>

                          <div className="text-right">
                            <p className="text-[10px] font-bold uppercase text-gray-500">Total Amount:</p>
                            <p className="text-lg font-black text-black">{formatNaira(ord.total_amount)}</p>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* ITEM PACKING LIST TABLE */}
                    <div>
                      <div className="flex justify-between items-center mb-2">
                        <h3 className="text-xs font-black uppercase tracking-wider">
                          Packed Items Manifest & Verification
                        </h3>
                        <span className="text-[11px] text-gray-500 italic">
                          Packer: Check [✓] each item as it is loaded into the delivery crate.
                        </span>
                      </div>

                      <table className="w-full text-left border-collapse text-xs border border-black">
                        <thead>
                          <tr className="bg-gray-100 border-b border-black font-bold uppercase">
                            <th className="p-2 border-r border-black w-10 text-center">Chk</th>
                            <th className="p-2 border-r border-black">Produce Description</th>
                            <th className="p-2 border-r border-black w-24 text-center">Packaging / Unit</th>
                            <th className="p-2 border-r border-black w-20 text-center">Quantity</th>
                            <th className="p-2 border-r border-black w-28 text-right">Unit Price</th>
                            <th className="p-2 w-28 text-right">Total (NGN)</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-200">
                          {items.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="p-4 text-center text-gray-400 italic">
                                Standard fresh harvest basket matching tracking ID.
                              </td>
                            </tr>
                          ) : (
                            items.map((item, iIdx) => (
                              <tr key={iIdx}>
                                <td className="p-2 border-r border-black text-center align-middle font-mono font-bold text-base">
                                  [ ]
                                </td>
                                <td className="p-2 border-r border-black">
                                  <p className="font-bold text-black">{item.product_name}</p>
                                </td>
                                <td className="p-2 border-r border-black text-center uppercase font-bold text-[10px]">
                                  {item.purchase_type}
                                </td>
                                <td className="p-2 border-r border-black text-center font-black text-sm">
                                  {item.quantity}
                                </td>
                                <td className="p-2 border-r border-black text-right font-mono">
                                  {formatNaira(item.price_at_purchase)}
                                </td>
                                <td className="p-2 text-right font-black font-mono">
                                  {formatNaira(item.quantity * item.price_at_purchase)}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-black bg-gray-50 font-black">
                            <td colSpan={5} className="p-2 text-right uppercase">
                              Order Total:
                            </td>
                            <td className="p-2 text-right font-mono text-sm">{formatNaira(ord.total_amount)}</td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>

                    {/* SPECIAL HANDLING NOTICE */}
                    <div className="p-3 bg-gray-50 border border-gray-300 rounded-xl text-[11px] leading-relaxed">
                      <strong>⚠️ Produce Care Notice:</strong> Keep leafy greens upright and shaded from direct sun. Transport tubers and root crops on level crates. If customer notes any damaged or bruised produce during handover, please contact farm support desk immediately for same-day replacement.
                    </div>

                    {/* THREE-COLUMN SIGNATURE BLOCK */}
                    <div className="grid grid-cols-3 gap-6 pt-4 border-t-2 border-black text-xs">
                      <div>
                        <p className="font-bold uppercase tracking-wider text-gray-700">1. Warehouse Packer:</p>
                        <div className="border-b border-black mt-8"></div>
                        <p className="text-[10px] text-gray-500 mt-1">Packer Signature & Date</p>
                      </div>

                      <div>
                        <p className="font-bold uppercase tracking-wider text-gray-700">2. Dispatch Rider Handover:</p>
                        <div className="border-b border-black mt-8"></div>
                        <p className="text-[10px] text-gray-500 mt-1">Rider Signature & Departure Time</p>
                      </div>

                      <div>
                        <p className="font-bold uppercase tracking-wider text-gray-700">3. Customer Acknowledgment:</p>
                        <div className="border-b border-black mt-8"></div>
                        <p className="text-[10px] text-gray-500 mt-1">Received in Fresh Condition (Sign & Date)</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

        </div>
      </div>
    </div>
  );
}
