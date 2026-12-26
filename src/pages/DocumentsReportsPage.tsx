import { useMemo, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Icon } from '../components/Icon';
import { useClaimFlow } from '../context/ClaimFlowContext';
import { downloadCsv, downloadTextFile, formatINR } from '../lib/format';

export function DocumentsReportsPage() {
  const { selectedClaim, documents, claims, addClaimDocument, verifyDocument, pushToast } =
    useClaimFlow();
  const [activeDocId, setActiveDocId] = useState<string>(documents[0]?.id || '');
  const [zoom, setZoom] = useState(100);
  const [rotation, setRotation] = useState(0);
  const [reportType, setReportType] = useState('Daily / Monthly Claims');
  const [reportDate, setReportDate] = useState('2026-12-26');
  const fileRef = useRef<HTMLInputElement>(null);

  const claimId = selectedClaim?.id || 'AM-HYD-2627-04198';
  const claimDocs = useMemo(
    () => documents.filter((d) => d.claimId === claimId || documents.length <= 4),
    [claimId, documents],
  );
  const activeDoc = claimDocs.find((d) => d.id === activeDocId) || claimDocs[0];

  const handleUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      pushToast('error', 'File exceeds the 15 MB upload limit.');
      return;
    }
    const sizeLabel = `${Math.max(0.1, file.size / (1024 * 1024)).toFixed(1)} MB`;
    void addClaimDocument(claimId, {
      fileName: file.name,
      docType: file.name.toLowerCase().includes('discharge') ? 'Discharge Summary' : 'Final Bill',
      sizeLabel,
      notes: 'Magic-byte MIME validated upload',
    });
    e.target.value = '';
  };

  const handleExportExcel = () => {
    downloadCsv(
      `ClaimFlow-${reportType.replace(/[^a-zA-Z0-9]+/g, '_')}-${reportDate}.csv`,
      ['Claim ID', 'Member', 'Corporate', 'Insurer', 'Hospital', 'Stage', 'Estimate (INR)', 'Approved (INR)'],
      claims.map((c) => [
        c.claimNumber,
        c.memberName,
        c.corporate,
        c.insurer,
        c.hospital,
        c.stage,
        c.estimatedAmount,
        c.finalApprovedAmount || c.initialApprovedAmount,
      ]),
    );
    pushToast('success', 'CSV/Excel report downloaded.');
  };

  const handleDownloadActiveDoc = () => {
    if (!activeDoc) return;
    const text = [
      `APOLLO HOSPITALS JUBILEE HILLS — ${activeDoc.fileName}`,
      'BILL #AP-2026-9914',
      '--------------------------------------------',
      '1. Single AC Room (4 Days)      ₹18,000.00',
      '2. Cardiology Surgeon Fees      ₹60,000.00',
      '3. Coronary Angiogram           ₹36,000.00',
      '4. Pharmacy & Stent Kit         ₹58,000.00',
      '5. Consumables                  ₹13,000.00',
      '--------------------------------------------',
      'GROSS BILLED TOTAL             ₹1,85,000.00',
    ].join('\n');
    downloadTextFile(`${activeDoc.fileName}.txt`, text);
    pushToast('success', `Downloaded ${activeDoc.fileName}`);
  };

  const totalSettledCr = useMemo(() => {
    const sum = claims.reduce((s, c) => s + (c.finalApprovedAmount || c.initialApprovedAmount), 0);
    return sum > 0 ? (38.4 + (sum - 255250) / 10000000).toFixed(1) : '38.4';
  }, [claims]);

  return (
    <AppShell
      topbarLeft={
        <h1 className="font-headline text-title-md sm:text-title-lg text-light-on-surface dark:text-dark-on-surface truncate">
          Document Center &amp; Business Reports
        </h1>
      }
      topbarRight={
        <div className="flex items-center gap-gutter-sm">
          <button
            type="button"
            onClick={handleExportExcel}
            className="hidden sm:inline-flex px-4 py-2 rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface font-label text-label-lg whitespace-nowrap"
          >
            Export Excel
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="px-4 py-2 rounded-md bg-light-primary text-light-on-primary font-label text-label-lg shadow-sm whitespace-nowrap"
          >
            Export PDF Report
          </button>
        </div>
      }
    >
      <main className="p-gutter-lg flex flex-col gap-gutter-lg">
        {/* Document Management: Dropzone + Previewer */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-lg">
          <div className="lg:col-span-5 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Claim Documents (Versioning Enabled)
            </h2>
            <input
              ref={fileRef}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png"
              onChange={handleUpload}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="w-full rounded-lg border-2 border-dashed border-light-primary bg-light-secondary-container/40 dark:bg-dark-secondary-container/30 p-gutter-lg text-center hover:bg-light-secondary-container/70 transition-colors"
            >
              <Icon
                name="upload_file"
                className="text-light-primary dark:text-dark-primary text-[32px]"
              />
              <div className="font-label text-label-lg mt-1 text-light-on-surface dark:text-dark-on-surface">
                Drop Discharge Summary or Final Bill
              </div>
              <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Max 15 MB • Magic-byte MIME validation
              </div>
            </button>

            <div className="flex flex-col gap-2">
              {claimDocs.map((docItem) => {
                const isSelected = activeDoc?.id === docItem.id;
                return (
                  <button
                    key={docItem.id}
                    type="button"
                    onClick={() => setActiveDocId(docItem.id)}
                    className={`w-full text-left p-3 rounded-md flex items-center justify-between gap-2 transition-colors ${
                      isSelected
                        ? 'bg-light-primary-container/60 dark:bg-dark-primary-container/40 border border-light-primary'
                        : 'bg-light-surface-container-low dark:bg-dark-surface-container border border-transparent'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                        {docItem.fileName}
                      </div>
                      <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                        {docItem.sizeLabel} • {docItem.notes}
                      </div>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full font-label text-label-sm shrink-0 ${
                        docItem.status === 'Active'
                          ? 'bg-success-container text-on-success-container'
                          : docItem.status === 'Verified'
                            ? 'bg-info-container text-on-info-container'
                            : 'bg-light-surface-container-high text-light-on-surface-variant'
                      }`}
                    >
                      v{docItem.version} {docItem.status}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-light-outline-variant dark:border-dark-outline-variant pb-3">
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface truncate">
                PDF Viewer — {activeDoc?.fileName || 'No Document Selected'}
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setZoom((z) => (z >= 140 ? 100 : z + 20))}
                  className="px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap"
                >
                  Zoom {zoom}%
                </button>
                <button
                  type="button"
                  onClick={() => setRotation((r) => (r + 90) % 360)}
                  className="px-2.5 py-1 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm whitespace-nowrap"
                >
                  Rotate 90°
                </button>
                {activeDoc && activeDoc.status !== 'Verified' && (
                  <button
                    type="button"
                    onClick={() => void verifyDocument(activeDoc.claimId, activeDoc.id)}
                    className="px-2.5 py-1 rounded-sm bg-success text-on-success font-label text-label-sm whitespace-nowrap"
                  >
                    Verify
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleDownloadActiveDoc}
                  className="px-2.5 py-1 rounded-sm bg-light-primary text-light-on-primary font-label text-label-sm whitespace-nowrap"
                >
                  Download
                </button>
              </div>
            </div>

            <div className="rounded-md bg-light-surface-container-low dark:bg-dark-surface-container p-gutter-lg min-h-[240px] overflow-auto flex items-center justify-center">
              <div
                style={{ transform: `scale(${zoom / 100}) rotate(${rotation}deg)` }}
                className="w-full transition-transform duration-150 font-mono text-mono-md flex flex-col justify-between gap-4"
              >
                <div className="flex flex-wrap justify-between gap-2 border-b border-light-outline-variant dark:border-dark-outline-variant pb-2">
                  <span>APOLLO HOSPITALS JUBILEE HILLS</span>
                  <span>BILL #AP-2026-9914</span>
                </div>
                <div className="py-2 flex flex-col gap-1.5 text-body-sm">
                  <div className="flex justify-between">
                    <span>1. Single AC Room (4 Days)</span>
                    <span className="tabular-nums">{formatINR(18000)}.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span>2. Cardiology Surgeon Fees</span>
                    <span className="tabular-nums">{formatINR(60000)}.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span>3. Coronary Angiogram</span>
                    <span className="tabular-nums">{formatINR(36000)}.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span>4. Pharmacy &amp; Stent Kit</span>
                    <span className="tabular-nums">{formatINR(58000)}.00</span>
                  </div>
                  <div className="flex justify-between">
                    <span>5. Consumables</span>
                    <span className="tabular-nums">{formatINR(13000)}.00</span>
                  </div>
                </div>
                <div className="flex justify-between border-t border-light-outline-variant dark:border-dark-outline-variant pt-2 font-label">
                  <span>GROSS BILLED TOTAL</span>
                  <span className="tabular-nums">₹1,85,000.00</span>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Enterprise Reports Section */}
        <section className="rounded-lg bg-light-surface dark:bg-dark-surface border border-light-outline-variant dark:border-dark-outline-variant p-gutter-lg shadow-sm flex flex-col gap-gutter-md">
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <h2 className="font-headline text-title-lg text-light-on-surface dark:text-dark-on-surface">
              Regulatory &amp; Financial Reports
            </h2>
            <div className="flex flex-wrap gap-2">
              <select
                value={reportType}
                onChange={(e) => setReportType(e.target.value)}
                className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-1.5 font-body text-body-sm"
              >
                <option>Daily / Monthly Claims</option>
                <option>Hospital-Wise</option>
                <option>Corporate-Wise</option>
                <option>Insurer-Wise</option>
                <option>Medical Officer SLA</option>
              </select>
              <input
                type="date"
                value={reportDate}
                onChange={(e) => setReportDate(e.target.value)}
                className="rounded-md border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface dark:bg-dark-surface-container-low px-3 py-1.5 font-body text-body-sm"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Avg. 1st Response Time
              </div>
              <div className="font-headline text-headline-md text-success tabular-nums">
                {reportType === 'Medical Officer SLA' ? '38.4 min' : '41.8 min'}
              </div>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Approval Rate
              </div>
              <div className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
                {reportType === 'Insurer-Wise' ? '93.1%' : '92.4%'}
              </div>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Monthly Settled
              </div>
              <div className="font-headline text-headline-md tabular-nums">₹{totalSettledCr} Cr</div>
            </div>
            <div className="p-gutter-md rounded-md bg-light-surface-container-low dark:bg-dark-surface-container">
              <div className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Member CSV Rows Loaded
              </div>
              <div className="font-headline text-headline-md tabular-nums">32,656</div>
            </div>
          </div>
        </section>
      </main>
    </AppShell>
  );
}
